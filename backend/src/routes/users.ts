import { FastifyInstance } from 'fastify'
import { z } from 'zod'

export default async function userRoutes(fastify: FastifyInstance) {
  const { prisma } = fastify

  // GET /users/:id/profile
  fastify.get('/users/:id/profile', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        role: true,
        scorePoints: true,
        participationPoints: true,
        accuracyCorrect: true,
        accuracyTotal: true,
        createdAt: true,
      },
    })
    if (!user) return reply.code(404).send({ error: 'User not found', code: 'USER_NOT_FOUND' })

    // Recent 10 entries with prediction info
    const entries = await prisma.entry.findMany({
      where: { userId: id },
      orderBy: { submittedAt: 'desc' },
      take: 10,
      include: {
        prediction: {
          select: { id: true, title: true, type: true, status: true, outcome: true, deadline: true },
        },
      },
    })

    const accuracy = user.accuracyTotal > 0
      ? Math.round((user.accuracyCorrect / user.accuracyTotal) * 100)
      : null

    return { user: { ...user, accuracy }, entries }
  })

  // GET /users/:id/activity
  fastify.get('/users/:id/activity', { preHandler: [fastify.authenticate] }, async (request) => {
    const { id } = request.params as { id: string }
    const page = z.coerce.number().int().min(1).default(1).parse((request.query as any).page)
    const PAGE = 20
    const [logs, total] = await Promise.all([
      prisma.activityLog.findMany({
        where: { userId: id },
        include: { prediction: { select: { id: true, title: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * PAGE,
        take: PAGE,
      }),
      prisma.activityLog.count({ where: { userId: id } }),
    ])
    return { logs, total, page, pages: Math.ceil(total / PAGE) }
  })

  // PATCH /users/me/notification-prefs
  fastify.patch('/users/me/notification-prefs', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const user = request.user as { userId: string }
    const body = z.object({
      new: z.boolean().optional(),
      closingSoon: z.boolean().optional(),
      result: z.boolean().optional(),
    }).safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: body.error.issues[0].message, code: 'VALIDATION_ERROR' })

    const current = await prisma.user.findUnique({ where: { id: user.userId }, select: { notificationPrefs: true } })
    const merged = { ...(current?.notificationPrefs as object ?? {}), ...body.data }
    await prisma.user.update({ where: { id: user.userId }, data: { notificationPrefs: merged } })
    return { notificationPrefs: merged }
  })
}
