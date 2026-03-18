import { useState, useEffect } from 'react'
import { formatDistanceToNow } from '../../utils/time'

interface AuditEntry { id: string; actorType: string; action: string; targetType: string; targetId?: string; metadata?: unknown; createdAt: string; actor?: { id: string; name: string } | null }

export default function AdminAuditLog() {
  const [logs, setLogs] = useState<AuditEntry[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [actionFilter, setActionFilter] = useState('')

  useEffect(() => {
    setLoading(true)
    const params: Record<string, unknown> = { page }
    if (actionFilter) params.action = actionFilter
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    import('../../api/client').then(({ api }) => api.admin.getAuditLog(params as any))
      .then((d) => { setLogs(d.logs as AuditEntry[]); setTotal(d.total); setPages(d.pages) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [page, actionFilter])

  return (
    <div>
      <h1 className="text-xl font-bold mb-5">Audit Log</h1>

      <input value={actionFilter} onChange={(e) => { setActionFilter(e.target.value); setPage(1) }}
        placeholder="Filter by action…" className="mb-4 px-3 py-2 bg-[#16161c] border border-white/[0.09] rounded-lg text-sm focus:outline-none focus:border-brand-500 w-60" />

      {loading ? <div className="flex justify-center py-12"><div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div> : (
        <div className="space-y-1.5">
          {logs.map((l) => (
            <div key={l.id} className="bg-[#16161c] border border-white/[0.07] rounded-xl px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${l.actorType === 'AI_AGENT' ? 'bg-purple-500/10 text-purple-400' : l.actorType === 'ADMIN' ? 'bg-brand-500/10 text-brand-400' : 'bg-white/5 text-[#8a8aa0]'}`}>{l.actorType}</span>
                <span className="text-sm font-medium font-mono">{l.action}</span>
                <span className="text-xs text-[#55556a]">{l.targetType}{l.targetId ? `:${l.targetId.slice(-6)}` : ''}</span>
                <span className="ml-auto text-[11px] text-[#55556a]">{formatDistanceToNow(new Date(l.createdAt))}</span>
              </div>
              {l.actor && <p className="text-xs text-[#55556a] mt-0.5">by {l.actor.name}</p>}
            </div>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="flex gap-2 mt-4">
          <button disabled={page === 1} onClick={() => setPage((p) => p - 1)} className="text-xs px-3 py-1.5 bg-[#16161c] border border-white/[0.07] rounded-lg disabled:opacity-40 hover:bg-white/5">Prev</button>
          <span className="text-xs text-[#8a8aa0] py-1.5">Page {page} / {pages} ({total} entries)</span>
          <button disabled={page === pages} onClick={() => setPage((p) => p + 1)} className="text-xs px-3 py-1.5 bg-[#16161c] border border-white/[0.07] rounded-lg disabled:opacity-40 hover:bg-white/5">Next</button>
        </div>
      )}
    </div>
  )
}
