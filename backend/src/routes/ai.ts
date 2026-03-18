import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import Anthropic from '@anthropic-ai/sdk'
import { Role, PredictionStatus, AuditActorType } from '@prisma/client'
import { writeAuditLog } from '../services/audit.js'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

// Simple in-memory rate limit: userId → { count, resetAt }
const rateLimitMap = new Map<string, { count: number; resetAt: number }>()
const RATE_LIMIT = 10
const RATE_WINDOW_MS = 60 * 60 * 1000 // 1 hour

function checkRateLimit(userId: string): boolean {
  const now = Date.now()
  const entry = rateLimitMap.get(userId)
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(userId, { count: 1, resetAt: now + RATE_WINDOW_MS })
    return true
  }
  if (entry.count >= RATE_LIMIT) return false
  entry.count++
  return true
}

const DRAFT_SYSTEM_PROMPT = `You are FloorCast, an internal prediction-game assistant.
Given a topic or context, generate a prediction question suitable for a work team.
Return a JSON object with these fields:
{
  "title": "string (the prediction question, max 200 chars)",
  "description": "string (background context, max 500 chars)",
  "type": "YES_NO | MULTIPLE_CHOICE | NUMERIC | RANKING",
  "options": ["array of strings for MULTIPLE_CHOICE or RANKING, empty otherwise"],
  "numericConfig": { "unit": "string", "min": number, "max": number } or null,
  "scoringRule": { "type": "exact|tolerance|curve|pairwise", ...params },
  "suggestedDeadlineDays": number
}
Keep questions specific, measurable, and work-safe.`

export default async function aiRoutes(fastify: FastifyInstance) {
  const { prisma } = fastify
  const adminHook = [fastify.authenticate, fastify.requireRole(Role.ADMIN)]

  // POST /admin/ai/draft — stream a prediction draft
  fastify.post('/admin/ai/draft', { preHandler: adminHook }, async (request, reply) => {
    const user = request.user as { userId: string }
    const body = z.object({ context: z.string().min(5).max(500) }).safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: body.error.issues[0].message, code: 'VALIDATION_ERROR' })

    if (!checkRateLimit(user.userId)) {
      return reply.code(429).send({ error: 'Rate limit exceeded (10 drafts/hour)', code: 'RATE_LIMITED' })
    }

    const stream = await client.messages.stream({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: DRAFT_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: body.data.context }],
    })

    reply.raw.setHeader('Content-Type', 'text/event-stream')
    reply.raw.setHeader('Cache-Control', 'no-cache')
    reply.raw.setHeader('Connection', 'keep-alive')

    for await (const chunk of stream) {
      if (chunk.type === 'content_block_delta' && chunk.delta.type === 'text_delta') {
        reply.raw.write(`data: ${JSON.stringify({ text: chunk.delta.text })}\n\n`)
      }
    }

    reply.raw.write('data: [DONE]\n\n')
    reply.raw.end()

    await writeAuditLog(prisma, {
      actorId: user.userId,
      actorType: AuditActorType.ADMIN,
      action: 'ai_draft',
      targetType: 'AI',
      metadata: { context: body.data.context },
    })
  })

  // POST /admin/ai/generate — non-streaming full draft (easier for form prefill)
  fastify.post('/admin/ai/generate', { preHandler: adminHook }, async (request, reply) => {
    const user = request.user as { userId: string }
    const body = z.object({ context: z.string().min(5).max(500) }).safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: body.error.issues[0].message, code: 'VALIDATION_ERROR' })

    if (!checkRateLimit(user.userId)) {
      return reply.code(429).send({ error: 'Rate limit exceeded (10 drafts/hour)', code: 'RATE_LIMITED' })
    }

    const message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: DRAFT_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: body.data.context }],
    })

    const text = message.content[0].type === 'text' ? message.content[0].text : ''
    let draft: Record<string, unknown> = {}
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/)
      if (jsonMatch) draft = JSON.parse(jsonMatch[0])
    } catch { /* return raw text if parse fails */ }

    await writeAuditLog(prisma, { actorId: user.userId, actorType: AuditActorType.ADMIN, action: 'ai_generate', targetType: 'AI', metadata: { context: body.data.context } })

    return { draft, raw: text }
  })

  // POST /admin/ai/agent — create N pending-approval predictions via agent
  fastify.post('/admin/ai/agent', { preHandler: adminHook }, async (request, reply) => {
    const user = request.user as { userId: string }
    const body = z.object({
      context: z.string().min(5).max(1000),
      count: z.number().int().min(1).max(5).default(3),
      categoryId: z.string(),
    }).safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: body.error.issues[0].message, code: 'VALIDATION_ERROR' })

    const prompt = `Generate exactly ${body.data.count} prediction questions for this context: ${body.data.context}\n\nReturn a JSON array of ${body.data.count} objects, each with the same fields as the single-draft format.`

    const message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 3000,
      system: DRAFT_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: prompt }],
    })

    const text = message.content[0].type === 'text' ? message.content[0].text : '[]'
    let drafts: Record<string, unknown>[] = []
    try {
      const jsonMatch = text.match(/\[[\s\S]*\]/)
      if (jsonMatch) drafts = JSON.parse(jsonMatch[0])
    } catch { /* return empty */ }

    const created = []
    for (const d of drafts.slice(0, body.data.count)) {
      const deadline = new Date()
      deadline.setDate(deadline.getDate() + (Number(d.suggestedDeadlineDays) || 7))

      const p = await prisma.prediction.create({
        data: {
          title: String(d.title ?? 'AI Generated Prediction').slice(0, 200),
          description: String(d.description ?? '').slice(0, 2000),
          type: (['YES_NO', 'MULTIPLE_CHOICE', 'NUMERIC', 'RANKING'].includes(String(d.type)) ? d.type : 'YES_NO') as any,
          options: Array.isArray(d.options) ? d.options as any : [],
          numericConfig: d.numericConfig as any ?? null,
          scoringRule: (d.scoringRule ?? { type: 'exact', correctMultiplier: 2 }) as any,
          deadline,
          categoryId: body.data.categoryId,
          createdById: user.userId,
          createdByAgent: true,
          status: PredictionStatus.PENDING_APPROVAL,
        },
      })
      created.push(p)
    }

    await writeAuditLog(prisma, { actorId: undefined, actorType: AuditActorType.AI_AGENT, action: 'ai_agent_generate', targetType: 'Prediction', metadata: { count: created.length, context: body.data.context } })

    return { created, count: created.length }
  })

  // PUT /admin/ai/config — guardrails (stored in app settings)
  fastify.put('/admin/ai/config', { preHandler: adminHook }, async (request, reply) => {
    const body = z.object({
      enabled: z.boolean().optional(),
      categoryAllowlist: z.array(z.string()).optional(),
      requireApproval: z.boolean().optional(),
    }).safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: body.error.issues[0].message, code: 'VALIDATION_ERROR' })

    for (const [key, value] of Object.entries(body.data)) {
      if (value !== undefined) {
        await prisma.appSetting.upsert({ where: { key: `ai_${key}` }, create: { key: `ai_${key}`, value: JSON.stringify(value) }, update: { value: JSON.stringify(value) } })
      }
    }
    return { success: true }
  })
}
