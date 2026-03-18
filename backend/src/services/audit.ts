import { PrismaClient, AuditActorType } from '@prisma/client'

export async function writeAuditLog(
  prisma: PrismaClient,
  params: {
    actorId?: string
    actorType?: AuditActorType
    action: string
    targetType: string
    targetId?: string
    predictionId?: string
    metadata?: Record<string, unknown>
  },
) {
  await prisma.auditLog.create({
    data: {
      actorId: params.actorId ?? null,
      actorType: params.actorType ?? AuditActorType.USER,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId ?? null,
      predictionId: params.predictionId ?? null,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      metadata: (params.metadata ?? undefined) as any,
    },
  })
}
