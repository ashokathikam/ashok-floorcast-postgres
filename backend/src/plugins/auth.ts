import fp from 'fastify-plugin'
import fjwt from '@fastify/jwt'
import { Role } from '../types/index.js'

export default fp(async (fastify) => {
  fastify.register(fjwt, {
    secret: process.env.JWT_SECRET ?? 'changeme-set-JWT_SECRET-in-env',
    sign: { expiresIn: '15m' },
  })

  // Decorate authenticate — verifies access token
  fastify.decorate('authenticate', async function (request: any, reply: any) {
    try {
      await request.jwtVerify()
    } catch {
      reply.code(401).send({ error: 'Unauthorized', code: 'UNAUTHORIZED' })
    }
  })

  // Decorate requireRole — checks role after authenticate
  fastify.decorate('requireRole', function (...roles: Role[]) {
    return async function (request: any, reply: any) {
      const user = request.user as { userId: string; role: Role }
      if (!roles.includes(user.role)) {
        reply.code(403).send({ error: 'Forbidden', code: 'FORBIDDEN' })
      }
    }
  })
})

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (request: any, reply: any) => Promise<void>
    requireRole: (...roles: Role[]) => (request: any, reply: any) => Promise<void>
  }
}
