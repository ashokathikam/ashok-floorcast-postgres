import { PrismaClient, NotificationType } from '@prisma/client'
import { NotificationPrefs } from '../types/index.js'

export async function createNotificationsForPrediction(
  prisma: PrismaClient,
  predictionId: string,
  type: NotificationType,
  userIds: string[],
) {
  if (userIds.length === 0) return

  // Fetch notification prefs for all users in one query
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, notificationPrefs: true },
  })

  const prefKey: keyof NotificationPrefs =
    type === NotificationType.NEW_PREDICTION
      ? 'new'
      : type === NotificationType.CLOSING_SOON
      ? 'closingSoon'
      : 'result'

  const eligible = users.filter((u) => {
    const prefs = u.notificationPrefs as unknown as NotificationPrefs
    return prefs?.[prefKey] !== false
  })

  if (eligible.length === 0) return

  await prisma.notification.createMany({
    data: eligible.map((u) => ({
      userId: u.id,
      type,
      predictionId,
      read: false,
    })),
    skipDuplicates: true,
  })
}
