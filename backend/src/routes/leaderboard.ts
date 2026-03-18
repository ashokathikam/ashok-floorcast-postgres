import { FastifyInstance } from 'fastify'
import { z } from 'zod'

export default async function leaderboardRoutes(fastify: FastifyInstance) {
  const { prisma } = fastify

  fastify.get('/leaderboards', { preHandler: [fastify.authenticate] }, async (request) => {
    const q = z.object({
      window: z.enum(['daily', 'weekly', 'alltime']).default('alltime'),
      page: z.coerce.number().int().min(1).default(1),
    }).parse(request.query)

    const PAGE = 25
    const now = new Date()

    if (q.window === 'alltime') {
      const [users, total] = await Promise.all([
        prisma.user.findMany({
          select: { id: true, name: true, scorePoints: true, accuracyCorrect: true, accuracyTotal: true },
          orderBy: { scorePoints: 'desc' },
          skip: (q.page - 1) * PAGE,
          take: PAGE,
        }),
        prisma.user.count(),
      ])
      return { window: q.window, entries: users.map((u, i) => ({ rank: (q.page - 1) * PAGE + i + 1, ...u, accuracy: u.accuracyTotal > 0 ? Math.round(u.accuracyCorrect / u.accuracyTotal * 100) : null })), total, page: q.page, pages: Math.ceil(total / PAGE) }
    }

    // daily / weekly: sum scoreAwarded from entries resolved in that window
    const since = new Date(now)
    if (q.window === 'daily') {
      since.setHours(0, 0, 0, 0)
    } else {
      const day = since.getDay()
      since.setDate(since.getDate() - (day === 0 ? 6 : day - 1))
      since.setHours(0, 0, 0, 0)
    }

    const grouped = await prisma.entry.groupBy({
      by: ['userId'],
      where: { scoreAwarded: { not: null }, updatedAt: { gte: since } },
      _sum: { scoreAwarded: true },
      orderBy: { _sum: { scoreAwarded: 'desc' } },
      skip: (q.page - 1) * PAGE,
      take: PAGE,
    })

    const total = await prisma.entry.groupBy({ by: ['userId'], where: { scoreAwarded: { not: null }, updatedAt: { gte: since } } }).then((r) => r.length)

    const userIds = grouped.map((g) => g.userId)
    const users = await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, accuracyCorrect: true, accuracyTotal: true } })
    const userMap = Object.fromEntries(users.map((u) => [u.id, u]))

    const entries = grouped.map((g, i) => {
      const u = userMap[g.userId]
      return {
        rank: (q.page - 1) * PAGE + i + 1,
        id: g.userId,
        name: u?.name ?? 'Unknown',
        scorePoints: g._sum.scoreAwarded ?? 0,
        accuracy: (u?.accuracyTotal ?? 0) > 0 ? Math.round(((u?.accuracyCorrect ?? 0) / (u?.accuracyTotal ?? 1)) * 100) : null,
      }
    })

    return { window: q.window, entries, total, page: q.page, pages: Math.ceil(total / PAGE) }
  })
}
