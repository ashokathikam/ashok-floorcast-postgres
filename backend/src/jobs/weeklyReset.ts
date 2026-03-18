import { PrismaClient, NotificationType } from '@prisma/client'

const WEEKLY_ALLOWANCE = 100

function getMondayKey(date = new Date()): string {
  const d = new Date(date)
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return d.toISOString().slice(0, 10)
}

/**
 * Idempotent weekly reset: resets participationPoints to 100 for all users.
 * Skips if a WeeklyReset record for this Monday already exists.
 */
export async function runWeeklyReset(prisma: PrismaClient): Promise<void> {
  const weekKey = getMondayKey()

  const existing = await prisma.weeklyReset.findUnique({ where: { weekKey } })
  if (existing) {
    console.log(`[weeklyReset] Already ran for week ${weekKey}, skipping.`)
    return
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.updateMany({ data: { participationPoints: WEEKLY_ALLOWANCE } })
    await tx.weeklyReset.create({ data: { weekKey } })
    await tx.auditLog.create({
      data: {
        actorType: 'SYSTEM',
        action: 'weekly_reset',
        targetType: 'User',
        metadata: { weekKey, allowance: WEEKLY_ALLOWANCE },
      },
    })
  })

  console.log(`[weeklyReset] Reset participation points for week ${weekKey}`)
}

/**
 * Sends CLOSING_SOON notifications for predictions closing within the next N hours.
 * Only notifies users who have entered and haven't been notified yet.
 */
export async function runClosingSoonNotifications(prisma: PrismaClient, hoursAhead = 24): Promise<void> {
  const now = new Date()
  const cutoff = new Date(now.getTime() + hoursAhead * 60 * 60 * 1000)

  const predictions = await prisma.prediction.findMany({
    where: { status: 'OPEN', deadline: { gte: now, lte: cutoff } },
    include: { entries: { select: { userId: true } } },
  })

  for (const pred of predictions) {
    const entrantIds = pred.entries.map((e) => e.userId)
    if (entrantIds.length === 0) continue

    // Check who already got a CLOSING_SOON notification for this prediction
    const already = await prisma.notification.findMany({
      where: { predictionId: pred.id, type: NotificationType.CLOSING_SOON, userId: { in: entrantIds } },
      select: { userId: true },
    })
    const alreadyNotified = new Set(already.map((n) => n.userId))
    const toNotify = entrantIds.filter((id) => !alreadyNotified.has(id))

    if (toNotify.length === 0) continue

    // Check notification prefs
    const users = await prisma.user.findMany({ where: { id: { in: toNotify } }, select: { id: true, notificationPrefs: true } })
    const eligible = users.filter((u) => (u.notificationPrefs as any)?.closingSoon !== false)

    if (eligible.length > 0) {
      await prisma.notification.createMany({
        data: eligible.map((u) => ({ userId: u.id, type: NotificationType.CLOSING_SOON, predictionId: pred.id })),
        skipDuplicates: true,
      })
      console.log(`[closingSoon] Notified ${eligible.length} users for prediction ${pred.id}`)
    }
  }
}
