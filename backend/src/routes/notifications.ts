import { FastifyInstance } from 'fastify'
import { z } from 'zod'

export default async function notificationRoutes(fastify: FastifyInstance) {
  const { prisma } = fastify

  // GET /notifications
  fastify.get('/notifications', { preHandler: [fastify.authenticate] }, async (request) => {
    const user = request.user as { userId: string }
    const page = z.coerce.number().int().min(1).default(1).parse((request.query as any).page)
    const PAGE = 30

    const [notifications, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: user.userId },
        include: { prediction: { select: { id: true, title: true } } },
        orderBy: [{ read: 'asc' }, { createdAt: 'desc' }],
        skip: (page - 1) * PAGE,
        take: PAGE,
      }),
      prisma.notification.count({ where: { userId: user.userId } }),
      prisma.notification.count({ where: { userId: user.userId, read: false } }),
    ])

    return { notifications, total, unreadCount, page, pages: Math.ceil(total / PAGE) }
  })

  // PUT /notifications/:id/read
  fastify.put('/notifications/:id/read', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const user = request.user as { userId: string }
    const notif = await prisma.notification.findUnique({ where: { id } })
    if (!notif || notif.userId !== user.userId) return reply.code(404).send({ error: 'Not found', code: 'NOT_FOUND' })
    await prisma.notification.update({ where: { id }, data: { read: true } })
    return { success: true }
  })

  // PUT /notifications/read-all
  fastify.put('/notifications/read-all', { preHandler: [fastify.authenticate] }, async (request) => {
    const user = request.user as { userId: string }
    await prisma.notification.updateMany({ where: { userId: user.userId, read: false }, data: { read: true } })
    return { success: true }
  })
}
