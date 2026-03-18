import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Trophy } from 'lucide-react'
import { api } from '../api/client'
import { LeaderboardEntry } from '../types'
import { useAuth } from '../hooks/useAuth'

const WINDOWS = [
  { value: 'alltime' as const, label: 'All Time' },
  { value: 'weekly' as const, label: 'This Week' },
  { value: 'daily' as const, label: 'Today' },
]

export default function Leaderboard() {
  const { user } = useAuth()
  const [window, setWindow] = useState<'alltime' | 'weekly' | 'daily'>('alltime')
  const [entries, setEntries] = useState<LeaderboardEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)

  useEffect(() => {
    setLoading(true)
    api.leaderboard.get(window, page)
      .then((d) => { setEntries(d.entries); setPages(d.pages) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [window, page])

  return (
    <div>
      <div className="flex items-center gap-3 mb-5">
        <Trophy size={20} className="text-amber-400" />
        <div>
          <h1 className="text-xl font-bold">Leaderboard</h1>
          <p className="text-sm text-[#8a8aa0]">Who's forecasting best?</p>
        </div>
      </div>

      <div className="flex items-center gap-1 bg-[#16161c] border border-white/[0.07] rounded-lg p-1 w-fit mb-5">
        {WINDOWS.map((w) => (
          <button key={w.value} onClick={() => { setWindow(w.value); setPage(1) }}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${window === w.value ? 'bg-brand-600 text-white' : 'text-[#8a8aa0] hover:text-white'}`}>
            {w.label}
          </button>
        ))}
      </div>

      <div className="bg-[#16161c] border border-white/[0.07] rounded-2xl overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-12"><div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>
        ) : entries.length === 0 ? (
          <p className="text-center py-12 text-sm text-[#55556a]">No entries yet for this period.</p>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/[0.07]">
                <th className="text-left text-[11px] font-medium text-[#55556a] uppercase tracking-wide px-4 py-2.5">Rank</th>
                <th className="text-left text-[11px] font-medium text-[#55556a] uppercase tracking-wide px-4 py-2.5">Player</th>
                <th className="text-right text-[11px] font-medium text-[#55556a] uppercase tracking-wide px-4 py-2.5">Score</th>
                <th className="text-right text-[11px] font-medium text-[#55556a] uppercase tracking-wide px-4 py-2.5">Accuracy</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className={`border-b border-white/[0.04] last:border-0 hover:bg-white/[0.02] transition-colors ${e.id === user?.id ? 'bg-brand-600/5' : ''}`}>
                  <td className="px-4 py-3">
                    <span className={`text-sm font-mono font-semibold ${e.rank === 1 ? 'text-amber-400' : e.rank === 2 ? 'text-slate-300' : e.rank === 3 ? 'text-amber-700' : 'text-[#55556a]'}`}>
                      #{e.rank}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <Link to={`/profile/${e.id}`} className="text-sm font-medium hover:text-brand-400 transition-colors">
                      {e.name} {e.id === user?.id && <span className="text-[10px] text-brand-400">(you)</span>}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm font-semibold text-brand-400">{e.scorePoints.toLocaleString()}</td>
                  <td className="px-4 py-3 text-right text-sm text-[#8a8aa0]">{e.accuracy != null ? `${e.accuracy}%` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {pages > 1 && (
        <div className="flex justify-center gap-2 mt-4">
          <button disabled={page === 1} onClick={() => setPage((p) => p - 1)} className="text-xs px-3 py-1.5 bg-[#16161c] border border-white/[0.07] rounded-lg disabled:opacity-40 hover:bg-white/5">Prev</button>
          <span className="text-xs text-[#8a8aa0] py-1.5">Page {page} / {pages}</span>
          <button disabled={page === pages} onClick={() => setPage((p) => p + 1)} className="text-xs px-3 py-1.5 bg-[#16161c] border border-white/[0.07] rounded-lg disabled:opacity-40 hover:bg-white/5">Next</button>
        </div>
      )}
    </div>
  )
}
