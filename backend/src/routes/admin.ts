import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { PredictionStatus, Role, AuditActorType } from '@prisma/client'
import { writeAuditLog } from '../services/audit.js'
import { createNotificationsForPrediction } from '../services/notifications.js'

const CreatePredictionSchema = z.object({
  title: z.string().min(5).max(200),
  description: z.string().max(2000).default(''),
  type: z.enum(['YES_NO', 'MULTIPLE_CHOICE', 'NUMERIC', 'RANKING']),
  options: z.array(z.string()).default([]),
  numericConfig: z.object({ unit: z.string().optional(), min: z.number().optional(), max: z.number().optional() }).nullable().optional(),
  scoringRule: z.record(z.unknown()).default({ type: 'exact', correctMultiplier: 2 }),
  bonusPoints: z.number().int().min(0).nullable().optional(),
  deadline: z.string().datetime(),
  categoryId: z.string(),
  pendingApproval: z.boolean().default(false),
})

const UpdatePredictionSchema = z.object({
  title: z.string().min(5).max(200).optional(),
  description: z.string().max(2000).optional(),
  deadline: z.string().datetime().optional(),
  status: z.enum(['OPEN', 'CLOSED']).optional(),
  categoryId: z.string().optional(),
})

const CategorySchema = z.object({ name: z.string().min(1).max(60) })

const SettingsSchema = z.object({
  resetHour: z.number().int().min(0).max(23).optional(),
  resetDay: z.number().int().min(0).max(6).optional(),
  closingSoonHours: z.number().int().min(1).max(168).optional(),
})

export default async function adminRoutes(fastify: FastifyInstance) {
  const { prisma } = fastify
  const adminHook = [fastify.authenticate, fastify.requireRole(Role.ADMIN)]
  const modHook = [fastify.authenticate, fastify.requireRole(Role.MODERATOR, Role.ADMIN)]

  // ─── Predictions ─────────────────────────────────────────────────────────────

  fastify.post('/admin/predictions', { preHandler: adminHook }, async (request, reply) => {
    const user = request.user as { userId: string; role: Role }
    const body = CreatePredictionSchema.safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: body.error.issues[0].message, code: 'VALIDATION_ERROR' })
    const { pendingApproval, deadline, ...rest } = body.data

    const prediction = await prisma.prediction.create({
      data: {
        ...rest,
        deadline: new Date(deadline),
        status: pendingApproval ? PredictionStatus.PENDING_APPROVAL : PredictionStatus.OPEN,
        createdById: user.userId,
        options: rest.options as any,
        scoringRule: rest.scoringRule as any,
        numericConfig: rest.numericConfig as any ?? null,
      },
      include: { category: true },
    })

    await writeAuditLog(prisma, { actorId: user.userId, actorType: AuditActorType.ADMIN, action: 'create_prediction', targetType: 'Prediction', targetId: prediction.id, predictionId: prediction.id })

    // Notify all users of new open prediction
    if (prediction.status === PredictionStatus.OPEN) {
      const users = await prisma.user.findMany({ select: { id: true } })
      await createNotificationsForPrediction(prisma, prediction.id, 'NEW_PREDICTION', users.map((u) => u.id))
    }

    return reply.code(201).send({ prediction })
  })

  fastify.put('/admin/predictions/:id', { preHandler: adminHook }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const user = request.user as { userId: string; role: Role }
    const body = UpdatePredictionSchema.safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: body.error.issues[0].message, code: 'VALIDATION_ERROR' })

    const existing = await prisma.prediction.findUnique({ where: { id } })
    if (!existing) return reply.code(404).send({ error: 'Not found', code: 'NOT_FOUND' })
    if (existing.status === PredictionStatus.RESOLVED) return reply.code(409).send({ error: 'Cannot edit a resolved prediction', code: 'ALREADY_RESOLVED' })

    const data: Record<string, unknown> = { ...body.data }
    if (body.data.deadline) data.deadline = new Date(body.data.deadline)
    if (body.data.status === 'CLOSED') data.closedAt = new Date()
    if (body.data.status === 'OPEN' && existing.status === PredictionStatus.CLOSED) data.closedAt = null

    const prediction = await prisma.prediction.update({ where: { id }, data: data as any, include: { category: true } })

    await writeAuditLog(prisma, { actorId: user.userId, actorType: AuditActorType.ADMIN, action: `update_prediction_${body.data.status?.toLowerCase() ?? 'edit'}`, targetType: 'Prediction', targetId: id, predictionId: id, metadata: body.data })

    return { prediction }
  })

  // ─── Moderation ──────────────────────────────────────────────────────────────

  fastify.patch('/moderation/comments/:commentId', { preHandler: modHook }, async (request, reply) => {
    const { commentId } = request.params as { commentId: string }
    const user = request.user as { userId: string; role: Role }
    const body = z.object({ removed: z.boolean() }).safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: 'removed boolean required', code: 'VALIDATION_ERROR' })

    const comment = await prisma.comment.update({ where: { id: commentId }, data: { removed: body.data.removed, removedById: body.data.removed ? user.userId : null } })
    await writeAuditLog(prisma, { actorId: user.userId, action: body.data.removed ? 'remove_comment' : 'restore_comment', targetType: 'Comment', targetId: commentId })
    return { comment }
  })

  // ─── Categories ───────────────────────────────────────────────────────────────

  fastify.get('/admin/categories', { preHandler: adminHook }, async () => {
    const categories = await prisma.category.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { predictions: true } } } })
    return { categories }
  })

  fastify.post('/admin/categories', { preHandler: adminHook }, async (request, reply) => {
    const body = CategorySchema.safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: body.error.issues[0].message, code: 'VALIDATION_ERROR' })
    const category = await prisma.category.create({ data: { name: body.data.name } })
    return reply.code(201).send({ category })
  })

  fastify.put('/admin/categories/:id', { preHandler: adminHook }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const body = CategorySchema.safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: body.error.issues[0].message, code: 'VALIDATION_ERROR' })
    const category = await prisma.category.update({ where: { id }, data: { name: body.data.name } })
    return { category }
  })

  fastify.delete('/admin/categories/:id', { preHandler: adminHook }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const count = await prisma.prediction.count({ where: { categoryId: id } })
    if (count > 0) return reply.code(409).send({ error: 'Category has predictions attached', code: 'CATEGORY_IN_USE' })
    await prisma.category.delete({ where: { id } })
    return { success: true }
  })

  // ─── Audit log ────────────────────────────────────────────────────────────────

  fastify.get('/admin/audit-log', { preHandler: adminHook }, async (request) => {
    const q = z.object({
      actorType: z.string().optional(),
      action: z.string().optional(),
      page: z.coerce.number().int().min(1).default(1),
    }).safeParse(request.query)
    if (!q.success) return { logs: [] }
    const { actorType, action, page } = q.data
    const PAGE = 50
    const where: Record<string, unknown> = {}
    if (actorType) where.actorType = actorType
    if (action) where.action = { contains: action, mode: 'insensitive' }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({ where, include: { actor: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * PAGE, take: PAGE }),
      prisma.auditLog.count({ where }),
    ])
    return { logs, total, page, pages: Math.ceil(total / PAGE) }
  })

  // ─── Settings ─────────────────────────────────────────────────────────────────

  fastify.get('/admin/settings', { preHandler: adminHook }, async () => {
    const settings = await prisma.appSetting.findMany()
    return Object.fromEntries(settings.map((s) => [s.key, s.value]))
  })

  fastify.put('/admin/settings', { preHandler: adminHook }, async (request, reply) => {
    const body = SettingsSchema.safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: body.error.issues[0].message, code: 'VALIDATION_ERROR' })
    for (const [key, value] of Object.entries(body.data)) {
      if (value !== undefined) {
        await prisma.appSetting.upsert({ where: { key }, create: { key, value: String(value) }, update: { value: String(value) } })
      }
    }
    return { success: true }
  })

  // ─── AI approval queue ───────────────────────────────────────────────────────

  fastify.get('/admin/ai/queue', { preHandler: adminHook }, async () => {
    const predictions = await prisma.prediction.findMany({
      where: { status: PredictionStatus.PENDING_APPROVAL },
      include: { category: true },
      orderBy: { createdAt: 'desc' },
    })
    return { predictions }
  })

  fastify.post('/admin/ai/queue/:id', { preHandler: adminHook }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const user = request.user as { userId: string; role: Role }
    const body = z.object({ action: z.enum(['approve', 'reject']) }).safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: 'action must be approve or reject', code: 'VALIDATION_ERROR' })

    const newStatus = body.data.action === 'approve' ? PredictionStatus.OPEN : PredictionStatus.CLOSED
    const prediction = await prisma.prediction.update({ where: { id }, data: { status: newStatus } })

    await writeAuditLog(prisma, { actorId: user.userId, actorType: AuditActorType.ADMIN, action: `ai_proposal_${body.data.action}`, targetType: 'Prediction', targetId: id, predictionId: id })

    if (newStatus === PredictionStatus.OPEN) {
      const users = await prisma.user.findMany({ select: { id: true } })
      await createNotificationsForPrediction(prisma, id, 'NEW_PREDICTION', users.map((u) => u.id))
    }

    return { prediction }
  })
}
