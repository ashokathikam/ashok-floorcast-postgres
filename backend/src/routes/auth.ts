import { FastifyInstance } from 'fastify'
import bcrypt from 'bcryptjs'
import { z } from 'zod'

const RegisterBody = z.object({
  name: z.string().min(2).max(60),
  email: z.string().email(),
  password: z.string().min(8),
})

const LoginBody = z.object({
  email: z.string().email(),
  password: z.string(),
})

const RefreshBody = z.object({
  refreshToken: z.string(),
})

export default async function authRoutes(fastify: FastifyInstance) {
  const { prisma } = fastify

  // POST /auth/register
  fastify.post('/auth/register', async (request, reply) => {
    const body = RegisterBody.safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: body.error.issues[0].message, code: 'VALIDATION_ERROR' })
    const { name, email, password } = body.data

    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) return reply.code(409).send({ error: 'Email already registered', code: 'EMAIL_TAKEN' })

    const passwordHash = await bcrypt.hash(password, 12)
    const user = await prisma.user.create({
      data: { name, email, passwordHash },
      select: { id: true, name: true, email: true, role: true, participationPoints: true, scorePoints: true },
    })

    const accessToken = fastify.jwt.sign({ userId: user.id, role: user.role })
    const refreshToken = fastify.jwt.sign({ userId: user.id, role: user.role }, { expiresIn: '30d' })

    return reply.code(201).send({ user, accessToken, refreshToken })
  })

  // POST /auth/login
  fastify.post('/auth/login', async (request, reply) => {
    const body = LoginBody.safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: body.error.issues[0].message, code: 'VALIDATION_ERROR' })
    const { email, password } = body.data

    const user = await prisma.user.findUnique({ where: { email } })
    if (!user) return reply.code(401).send({ error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' })

    const valid = await bcrypt.compare(password, user.passwordHash)
    if (!valid) return reply.code(401).send({ error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' })

    const accessToken = fastify.jwt.sign({ userId: user.id, role: user.role })
    const refreshToken = fastify.jwt.sign({ userId: user.id, role: user.role }, { expiresIn: '30d' })

    return {
      user: { id: user.id, name: user.name, email: user.email, role: user.role, participationPoints: user.participationPoints, scorePoints: user.scorePoints },
      accessToken,
      refreshToken,
    }
  })

  // POST /auth/refresh
  fastify.post('/auth/refresh', async (request, reply) => {
    const body = RefreshBody.safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: 'refreshToken required', code: 'VALIDATION_ERROR' })

    try {
      const payload = fastify.jwt.verify<{ userId: string; role: string }>(body.data.refreshToken)
      const user = await prisma.user.findUnique({ where: { id: payload.userId }, select: { id: true, role: true } })
      if (!user) return reply.code(401).send({ error: 'User not found', code: 'USER_NOT_FOUND' })

      const accessToken = fastify.jwt.sign({ userId: user.id, role: user.role })
      return { accessToken }
    } catch {
      return reply.code(401).send({ error: 'Invalid refresh token', code: 'INVALID_TOKEN' })
    }
  })

  // GET /auth/me
  fastify.get('/auth/me', { preHandler: [fastify.authenticate] }, async (request) => {
    const { userId } = request.user as { userId: string }
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, role: true, participationPoints: true, scorePoints: true, accuracyCorrect: true, accuracyTotal: true, notificationPrefs: true, createdAt: true },
    })
    return user
  })
}
