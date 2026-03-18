const BASE = '/api'

function getTokens() {
  return {
    access: localStorage.getItem('fc_access') ?? '',
    refresh: localStorage.getItem('fc_refresh') ?? '',
  }
}

function setTokens(access: string, refresh?: string) {
  localStorage.setItem('fc_access', access)
  if (refresh) localStorage.setItem('fc_refresh', refresh)
}

export function clearTokens() {
  localStorage.removeItem('fc_access')
  localStorage.removeItem('fc_refresh')
}

async function refreshAccessToken(): Promise<string | null> {
  const { refresh } = getTokens()
  if (!refresh) return null
  try {
    const res = await fetch(`${BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: refresh }),
    })
    if (!res.ok) return null
    const data = await res.json()
    setTokens(data.accessToken)
    return data.accessToken
  } catch {
    return null
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  const { access } = getTokens()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> ?? {}),
  }
  if (access) headers['Authorization'] = `Bearer ${access}`

  const res = await fetch(`${BASE}${path}`, { ...options, headers })

  if (res.status === 401 && retry) {
    const newToken = await refreshAccessToken()
    if (newToken) return apiFetch<T>(path, options, false)
    clearTokens()
    window.location.href = '/login'
    throw new Error('Session expired')
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Unknown error', code: 'UNKNOWN' }))
    throw Object.assign(new Error(err.error ?? 'Request failed'), { code: err.code, status: res.status })
  }

  // 204 No Content
  if (res.status === 204) return undefined as T
  return res.json()
}

export const api = {
  auth: {
    register: (body: { name: string; email: string; password: string }) =>
      apiFetch<{ user: import('../types').User; accessToken: string; refreshToken: string }>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
    login: (body: { email: string; password: string }) =>
      apiFetch<{ user: import('../types').User; accessToken: string; refreshToken: string }>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
    me: () => apiFetch<import('../types').User>('/auth/me'),
  },
  predictions: {
    list: (params?: { status?: string; type?: string; categoryId?: string; page?: number }) => {
      const q = new URLSearchParams(Object.entries(params ?? {}).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)]))
      return apiFetch<{ predictions: import('../types').Prediction[]; total: number; page: number; pages: number }>(`/predictions?${q}`)
    },
    get: (id: string) => apiFetch<import('../types').Prediction & { myEntry: import('../types').Entry | null }>(`/predictions/${id}`),
    submitEntry: (id: string, body: { answer: unknown; stake: number }) =>
      apiFetch<{ entry: import('../types').Entry; participationPoints: number }>(`/predictions/${id}/entries`, { method: 'POST', body: JSON.stringify(body) }),
    editEntry: (id: string, body: { answer: unknown; stake: number }) =>
      apiFetch<{ entry: import('../types').Entry; participationPoints: number }>(`/predictions/${id}/entries`, { method: 'PUT', body: JSON.stringify(body) }),
    getComments: (id: string) => apiFetch<{ comments: import('../types').Comment[] }>(`/predictions/${id}/comments`),
    postComment: (id: string, body: string) =>
      apiFetch<{ comment: import('../types').Comment }>(`/predictions/${id}/comments`, { method: 'POST', body: JSON.stringify({ body }) }),
  },
  admin: {
    createPrediction: (body: Record<string, unknown>) =>
      apiFetch<{ prediction: import('../types').Prediction }>('/admin/predictions', { method: 'POST', body: JSON.stringify(body) }),
    updatePrediction: (id: string, body: Record<string, unknown>) =>
      apiFetch<{ prediction: import('../types').Prediction }>(`/admin/predictions/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    resolvePrediction: (id: string, outcome: unknown) =>
      apiFetch<{ success: boolean }>(`/predictions/${id}/resolve`, { method: 'POST', body: JSON.stringify({ outcome }) }),
    getCategories: () => apiFetch<{ categories: import('../types').Category[] }>('/admin/categories'),
    createCategory: (name: string) => apiFetch<{ category: import('../types').Category }>('/admin/categories', { method: 'POST', body: JSON.stringify({ name }) }),
    deleteCategory: (id: string) => apiFetch<{ success: boolean }>(`/admin/categories/${id}`, { method: 'DELETE' }),
    getAuditLog: (params?: { page?: number; actorType?: string; action?: string }) => {
      const q = new URLSearchParams(Object.entries(params ?? {}).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)]))
      return apiFetch<{ logs: unknown[]; total: number; pages: number }>(`/admin/audit-log?${q}`)
    },
    getSettings: () => apiFetch<Record<string, string>>('/admin/settings'),
    aiQueue: () => apiFetch<{ predictions: import('../types').Prediction[] }>('/admin/ai/queue'),
    aiQueueAction: (id: string, action: 'approve' | 'reject') =>
      apiFetch<{ prediction: import('../types').Prediction }>(`/admin/ai/queue/${id}`, { method: 'POST', body: JSON.stringify({ action }) }),
    aiGenerate: (context: string) => apiFetch<{ draft: Record<string, unknown>; raw: string }>('/admin/ai/generate', { method: 'POST', body: JSON.stringify({ context }) }),
    aiAgent: (body: { context: string; count: number; categoryId: string }) =>
      apiFetch<{ created: import('../types').Prediction[]; count: number }>('/admin/ai/agent', { method: 'POST', body: JSON.stringify(body) }),
  },
  categories: {
    list: () => apiFetch<{ categories: import('../types').Category[] }>('/categories'),
  },
  leaderboard: {
    get: (window: 'daily' | 'weekly' | 'alltime' = 'alltime', page = 1) =>
      apiFetch<{ window: string; entries: import('../types').LeaderboardEntry[]; total: number; pages: number }>(`/leaderboards?window=${window}&page=${page}`),
  },
  notifications: {
    list: (page = 1) => apiFetch<{ notifications: import('../types').Notification[]; unreadCount: number; total: number; pages: number }>(`/notifications?page=${page}`),
    markRead: (id: string) => apiFetch<{ success: boolean }>(`/notifications/${id}/read`, { method: 'PUT' }),
    markAllRead: () => apiFetch<{ success: boolean }>('/notifications/read-all', { method: 'PUT' }),
  },
  users: {
    profile: (id: string) => apiFetch<{ user: import('../types').User; entries: import('../types').Entry[] }>(`/users/${id}/profile`),
    updateNotifPrefs: (prefs: { new?: boolean; closingSoon?: boolean; result?: boolean }) =>
      apiFetch<{ notificationPrefs: Record<string, boolean> }>('/users/me/notification-prefs', { method: 'PATCH', body: JSON.stringify(prefs) }),
  },
}

export { setTokens }
