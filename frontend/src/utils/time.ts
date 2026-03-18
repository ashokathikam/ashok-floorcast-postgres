export function formatDistanceToNow(date: Date): string {
  const now = Date.now()
  const diff = now - date.getTime()
  const abs = Math.abs(diff)
  const future = diff < 0

  if (abs < 60_000) return 'just now'
  if (abs < 3_600_000) {
    const m = Math.floor(abs / 60_000)
    return future ? `in ${m}m` : `${m}m ago`
  }
  if (abs < 86_400_000) {
    const h = Math.floor(abs / 3_600_000)
    return future ? `in ${h}h` : `${h}h ago`
  }
  const d = Math.floor(abs / 86_400_000)
  return future ? `in ${d}d` : `${d}d ago`
}

export function formatDeadline(deadline: string): string {
  const d = new Date(deadline)
  const diff = d.getTime() - Date.now()
  if (diff <= 0) return 'Closed'
  return `Closes ${formatDistanceToNow(d)}`
}

export function isClosingSoon(deadline: string, hoursThreshold = 24): boolean {
  const diff = new Date(deadline).getTime() - Date.now()
  return diff > 0 && diff < hoursThreshold * 3_600_000
}
