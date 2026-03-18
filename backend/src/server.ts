import Fastify from 'fastify'
import cors from '@fastify/cors'
import cron from 'node-cron'
import { PrismaClient } from '@prisma/client'

import prismaPlugin from './plugins/prisma.js'
import authPlugin from './plugins/auth.js'
import authRoutes from './routes/auth.js'
import predictionRoutes from './routes/predictions.js'
import adminRoutes from './routes/admin.js'
import userRoutes from './routes/users.js'
import leaderboardRoutes from './routes/leaderboard.js'
import notificationRoutes from './routes/notifications.js'
import aiRoutes from './routes/ai.js'
import { runWeeklyReset, runClosingSoonNotifications } from './jobs/weeklyReset.js'

const fastify = Fastify({
  logger: {
    transport: process.env.NODE_ENV === 'development'
      ? { target: 'pino-pretty', options: { colorize: true } }
      : undefined,
  },
})

async function build() {
  // CORS
  await fastify.register(cors, {
    origin: process.env.FRONTEND_URL ?? 'http://localhost:5173',
    credentials: true,
  })

  // Plugins
  await fastify.register(prismaPlugin)
  await fastify.register(authPlugin)

  // Routes
  await fastify.register(authRoutes)
  await fastify.register(predictionRoutes)
  await fastify.register(adminRoutes)
  await fastify.register(userRoutes)
  await fastify.register(leaderboardRoutes)
  await fastify.register(notificationRoutes)
  await fastify.register(aiRoutes)

  // Health check
  fastify.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }))

  // GET /categories (public-ish, needs auth)
  fastify.get('/categories', { preHandler: [fastify.authenticate] }, async () => {
    const categories = await fastify.prisma.category.findMany({ orderBy: { name: 'asc' } })
    return { categories }
  })

  return fastify
}

async function start() {
  const app = await build()
  const prismaForJobs = new PrismaClient()

  // Weekly reset — every Monday at midnight (configurable via env)
  const resetHour = process.env.RESET_HOUR ?? '0'
  cron.schedule(`0 ${resetHour} * * 1`, async () => {
    await runWeeklyReset(prismaForJobs)
  }, { timezone: process.env.TZ ?? 'UTC' })

  // Closing-soon notifications — every hour
  cron.schedule('0 * * * *', async () => {
    const hoursAhead = parseInt(process.env.CLOSING_SOON_HOURS ?? '24', 10)
    await runClosingSoonNotifications(prismaForJobs, hoursAhead)
  })

  const port = parseInt(process.env.PORT ?? '3001', 10)
  const host = process.env.HOST ?? '0.0.0.0'

  await app.listen({ port, host })
  console.log(`FloorCast API running on http://${host}:${port}`)
}

start().catch((err) => {
  console.error(err)
  process.exit(1)
})
