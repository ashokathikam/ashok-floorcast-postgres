import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { PredictionStatus, PredictionType, Role, AuditActorType } from '@prisma/client'
import { writeAuditLog } from '../services/audit.js'
import { createNotificationsForPrediction } from '../services/notifications.js'
import { calculateScore, isCorrect } from '../services/scoring.js'
import { ScoringRule } from '../types/index.js'

const PAGE_SIZE = 20

const QuerySchema = z.object({
  status: z.enum(['OPEN', 'CLOSED', 'RESOLVED', 'PENDING_APPROVAL']).optional(),
  type: z.enum(['YES_NO', 'MULTIPLE_CHOICE', 'NUMERIC', 'RANKING']).optional(),
  categoryId: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
})

const CreatePredictionSchema = z.object({
  title: z.string().min(5).max(200),
  description: z.string().max(2000).default(''),
  type: z.enum(['YES_NO', 'MULTIPLE_CHOICE', 'NUMERIC', 'RANKING']),
  options: z.array(z.string()).default([]),
  numericConfig: z.object({ unit: z.string().optional(), min: z.number().optional(), max: z.number().optional() }).nullable().optional(),
  scoringRule: z.record(z.unknown()).optional(),
  bonusPoints: z.number().int().min(0).nullable().optional(),
  deadline: z.string().datetime(),
  categoryId: z.string(),
  pendingApproval: z.boolean().default(false),
})

const EntrySchema = z.object({
  answer: z.unknown(),
  stake: z.number().int().min(1),
})

const CommentSchema = z.object({
  body: z.string().min(1).max(1000),
})

const ResolveSchema = z.object({
  outcome: z.unknown(),
})

export default async function predictionRoutes(fastify: FastifyInstance) {
  const { prisma } = fastify

  // ─── GET /predictions ────────────────────────────────────────────────────────
  fastify.get('/predictions', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const q = QuerySchema.safeParse(request.query)
    if (!q.success) return reply.code(400).send({ error: q.error.issues[0].message, code: 'VALIDATION_ERROR' })
    const { status, type, categoryId, page } = q.data

    const where: Record<string, unknown> = {}
    if (status) where.status = status
    if (type) where.type = type
    if (categoryId) where.categoryId = categoryId

    // Non-admins can't see PENDING_APPROVAL
    const user = request.user as { userId: string; role: Role }
    if (user.role !== Role.ADMIN) {
      where.status = where.status ?? { not: PredictionStatus.PENDING_APPROVAL }
    }

    const [predictions, total] = await Promise.all([
      prisma.prediction.findMany({
        where,
        include: { category: true, createdBy: { select: { id: true, name: true } }, _count: { select: { entries: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.prediction.count({ where }),
    ])

    return { predictions, total, page, pages: Math.ceil(total / PAGE_SIZE) }
  })

  // ─── GET /predictions/:id ────────────────────────────────────────────────────
  fastify.get('/predictions/:id', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const user = request.user as { userId: string; role: Role }

    const prediction = await prisma.prediction.findUnique({
      where: { id },
      include: {
        category: true,
        createdBy: { select: { id: true, name: true } },
        _count: { select: { entries: true } },
        entries: { include: { user: { select: { id: true, name: true } } } },
        comments: { where: { removed: false }, include: { user: { select: { id: true, name: true } } }, orderBy: { createdAt: 'asc' } },
      },
    })

    if (!prediction) return reply.code(404).send({ error: 'Not found', code: 'NOT_FOUND' })
    if (prediction.status === PredictionStatus.PENDING_APPROVAL && user.role !== Role.ADMIN) {
      return reply.code(403).send({ error: 'Forbidden', code: 'FORBIDDEN' })
    }

    // Attach the caller's own entry
    const myEntry = await prisma.entry.findUnique({ where: { userId_predictionId: { userId: user.userId, predictionId: id } } })

    return { ...prediction, myEntry }
  })

  // ─── POST /predictions/:id/entries ───────────────────────────────────────────
  fastify.post('/predictions/:id/entries', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const user = request.user as { userId: string; role: Role }
    const body = EntrySchema.safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: body.error.issues[0].message, code: 'VALIDATION_ERROR' })
    const { answer, stake } = body.data

    const [prediction, caller] = await Promise.all([
      prisma.prediction.findUnique({ where: { id } }),
      prisma.user.findUnique({ where: { id: user.userId }, select: { id: true, participationPoints: true } }),
    ])

    if (!prediction) return reply.code(404).send({ error: 'Not found', code: 'NOT_FOUND' })
    if (prediction.status !== PredictionStatus.OPEN) return reply.code(409).send({ error: 'Prediction is not open', code: 'PREDICTION_CLOSED' })
    if (!caller) return reply.code(404).send({ error: 'User not found', code: 'USER_NOT_FOUND' })
    if (caller.participationPoints <= 0) return reply.code(409).send({ error: 'No participation points remaining until Monday reset', code: 'NO_POINTS' })
    if (stake > caller.participationPoints) return reply.code(409).send({ error: `Stake exceeds balance (${caller.participationPoints} pts)`, code: 'INSUFFICIENT_POINTS' })

    const existing = await prisma.entry.findUnique({ where: { userId_predictionId: { userId: user.userId, predictionId: id } } })
    if (existing) return reply.code(409).send({ error: 'You already have an entry', code: 'ALREADY_ENTERED' })

    const entry = await prisma.$transaction(async (tx) => {
      const e = await tx.entry.create({ data: { userId: user.userId, predictionId: id, answer: answer as any, stake } })
      await tx.user.update({ where: { id: user.userId }, data: { participationPoints: { decrement: stake } } })
      await tx.prediction.update({ where: { id }, data: { totalStaked: { increment: stake } } })
      await tx.activityLog.create({ data: { userId: user.userId, predictionId: id, action: 'ENTER', metadata: { stake } } })
      return e
    })

    // Fetch updated balance
    const updatedUser = await prisma.user.findUnique({ where: { id: user.userId }, select: { participationPoints: true } })
    return reply.code(201).send({ entry, participationPoints: updatedUser?.participationPoints ?? 0 })
  })

  // ─── PUT /predictions/:id/entries ────────────────────────────────────────────
  fastify.put('/predictions/:id/entries', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const user = request.user as { userId: string; role: Role }
    const body = EntrySchema.safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: body.error.issues[0].message, code: 'VALIDATION_ERROR' })
    const { answer, stake: newStake } = body.data

    const [prediction, existing, caller] = await Promise.all([
      prisma.prediction.findUnique({ where: { id } }),
      prisma.entry.findUnique({ where: { userId_predictionId: { userId: user.userId, predictionId: id } } }),
      prisma.user.findUnique({ where: { id: user.userId }, select: { id: true, participationPoints: true } }),
    ])

    if (!prediction) return reply.code(404).send({ error: 'Not found', code: 'NOT_FOUND' })
    if (prediction.status !== PredictionStatus.OPEN) return reply.code(409).send({ error: 'Prediction is not open', code: 'PREDICTION_CLOSED' })
    if (new Date() > prediction.deadline) return reply.code(409).send({ error: 'Deadline has passed', code: 'DEADLINE_PASSED' })
    if (!existing) return reply.code(404).send({ error: 'Entry not found', code: 'ENTRY_NOT_FOUND' })
    if (!caller) return reply.code(404).send({ error: 'User not found', code: 'USER_NOT_FOUND' })

    const oldStake = existing.stake
    const stakeDelta = newStake - oldStake
    const availablePoints = caller.participationPoints + oldStake // refund old stake temporarily
    if (newStake > availablePoints) return reply.code(409).send({ error: `Stake exceeds available balance`, code: 'INSUFFICIENT_POINTS' })

    const entry = await prisma.$transaction(async (tx) => {
      const e = await tx.entry.update({ where: { userId_predictionId: { userId: user.userId, predictionId: id } }, data: { answer: answer as any, stake: newStake } })
      await tx.user.update({ where: { id: user.userId }, data: { participationPoints: { decrement: stakeDelta } } })
      await tx.prediction.update({ where: { id }, data: { totalStaked: { increment: stakeDelta } } })
      return e
    })

    const updatedUser = await prisma.user.findUnique({ where: { id: user.userId }, select: { participationPoints: true } })
    return { entry, participationPoints: updatedUser?.participationPoints ?? 0 }
  })

  // ─── GET /predictions/:id/comments ───────────────────────────────────────────
  fastify.get('/predictions/:id/comments', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const comments = await prisma.comment.findMany({
      where: { predictionId: id, removed: false },
      include: { user: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    })
    return { comments }
  })

  // ─── POST /predictions/:id/comments ──────────────────────────────────────────
  fastify.post('/predictions/:id/comments', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const user = request.user as { userId: string; role: Role }
    const body = CommentSchema.safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: body.error.issues[0].message, code: 'VALIDATION_ERROR' })

    const prediction = await prisma.prediction.findUnique({ where: { id }, select: { id: true, status: true } })
    if (!prediction) return reply.code(404).send({ error: 'Not found', code: 'NOT_FOUND' })

    const comment = await prisma.comment.create({
      data: { userId: user.userId, predictionId: id, body: body.data.body },
      include: { user: { select: { id: true, name: true } } },
    })
    return reply.code(201).send({ comment })
  })

  // ─── POST /predictions/:id/resolve (admin) ───────────────────────────────────
  fastify.post(
    '/predictions/:id/resolve',
    { preHandler: [fastify.authenticate, fastify.requireRole(Role.ADMIN)] },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const user = request.user as { userId: string; role: Role }
      const body = ResolveSchema.safeParse(request.body)
      if (!body.success) return reply.code(400).send({ error: 'outcome is required', code: 'VALIDATION_ERROR' })

      const prediction = await prisma.prediction.findUnique({ where: { id }, include: { entries: true } })
      if (!prediction) return reply.code(404).send({ error: 'Not found', code: 'NOT_FOUND' })
      if (prediction.status === PredictionStatus.RESOLVED) return reply.code(409).send({ error: 'Already resolved', code: 'ALREADY_RESOLVED' })

      const { outcome } = body.data
      const scoringRule = prediction.scoringRule as ScoringRule

      await prisma.$transaction(async (tx) => {
        // Update prediction
        await tx.prediction.update({
          where: { id },
          data: { status: PredictionStatus.RESOLVED, outcome: outcome as any, resolvedAt: new Date() },
        })

        // Score each entry
        for (const entry of prediction.entries) {
          const score = calculateScore(prediction.type, entry.answer, outcome, entry.stake, scoringRule)
          const earlyBonus = prediction.bonusPoints && prediction.entries.indexOf(entry) < 20 ? prediction.bonusPoints : 0
          const totalScore = score + earlyBonus

          await tx.entry.update({ where: { id: entry.id }, data: { scoreAwarded: totalScore } })
          await tx.user.update({
            where: { id: entry.userId },
            data: {
              scorePoints: { increment: totalScore },
              accuracyTotal: { increment: 1 },
              accuracyCorrect: { increment: isCorrect(score) ? 1 : 0 },
            },
          })
        }

        await tx.auditLog.create({
          data: {
            actorId: user.userId,
            actorType: AuditActorType.ADMIN,
            action: 'resolve_prediction',
            targetType: 'Prediction',
            targetId: id,
            predictionId: id,
            metadata: { outcome } as any,
          },
        })
      })

      // Notify entrants
      const entrantIds = prediction.entries.map((e) => e.userId)
      await createNotificationsForPrediction(prisma, id, 'RESULT', entrantIds)

      return { success: true }
    },
  )
}
