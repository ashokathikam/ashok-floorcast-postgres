import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, Trophy, Target, Zap } from 'lucide-react'
import { api } from '../api/client'
import { User, Entry } from '../types'
import { formatDistanceToNow } from '../utils/time'


export default function Profile() {
  const { id } = useParams<{ id: string }>()
  const [user, setUser] = useState<User | null>(null)
  const [entries, setEntries] = useState<Entry[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!id) return
    api.users.profile(id)
      .then((d) => { setUser(d.user); setEntries(d.entries) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [id])

  if (loading) return <div className="flex justify-center py-20"><div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>
  if (!user) return <div className="text-center py-20 text-[#55556a]">User not found</div>

  const accuracy = user.accuracyTotal! > 0 ? Math.round((user.accuracyCorrect! / user.accuracyTotal!) * 100) : null

  return (
    <div className="max-w-2xl mx-auto">
      <Link to="/" className="inline-flex items-center gap-1.5 text-xs text-[#8a8aa0] hover:text-white mb-5 transition-colors">
        <ArrowLeft size={13} />
        Back
      </Link>

      {/* Profile header */}
      <div className="bg-[#16161c] border border-white/[0.07] rounded-2xl p-5 mb-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-brand-600/30 flex items-center justify-center text-lg font-bold text-brand-400">
            {user.name.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <h1 className="text-xl font-bold">{user.name}</h1>
            <p className="text-xs text-[#55556a] capitalize">{user.role.toLowerCase()}</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 mt-5">
          <div className="bg-[#1e1e28] rounded-xl p-3 text-center">
            <Trophy size={14} className="text-amber-400 mx-auto mb-1" />
            <p className="text-lg font-bold font-mono">{user.scorePoints.toLocaleString()}</p>
            <p className="text-[11px] text-[#55556a]">Score pts</p>
          </div>
          <div className="bg-[#1e1e28] rounded-xl p-3 text-center">
            <Zap size={14} className="text-brand-400 mx-auto mb-1" />
            <p className="text-lg font-bold font-mono">{user.participationPoints}</p>
            <p className="text-[11px] text-[#55556a]">Pts remaining</p>
          </div>
          <div className="bg-[#1e1e28] rounded-xl p-3 text-center">
            <Target size={14} className="text-emerald-400 mx-auto mb-1" />
            <p className="text-lg font-bold font-mono">{accuracy != null ? `${accuracy}%` : '—'}</p>
            <p className="text-[11px] text-[#55556a]">Accuracy</p>
          </div>
        </div>
      </div>

      {/* Recent predictions */}
      <h2 className="text-sm font-semibold mb-3 text-[#8a8aa0] uppercase tracking-wide">Recent Predictions</h2>
      {entries.length === 0 ? (
        <p className="text-sm text-[#55556a]">No predictions yet.</p>
      ) : (
        <div className="space-y-2">
          {entries.map((e) => (
            <Link key={e.id} to={`/predictions/${e.predictionId}`} className="block bg-[#16161c] border border-white/[0.07] rounded-xl p-3.5 hover:border-white/[0.14] transition-all">
              <p className="text-sm font-medium line-clamp-1">{e.prediction?.title ?? 'Unknown prediction'}</p>
              <div className="flex items-center gap-3 mt-1.5 text-xs text-[#55556a]">
                <span>Stake: {e.stake} pts</span>
                {e.prediction?.status === 'RESOLVED' && e.scoreAwarded != null ? (
                  <span className={e.scoreAwarded > 0 ? 'text-emerald-400' : 'text-red-400'}>
                    {e.scoreAwarded > 0 ? `+${e.scoreAwarded} pts` : '0 pts'}
                  </span>
                ) : (
                  <span className="capitalize">{e.prediction?.status?.toLowerCase()}</span>
                )}
                <span>{formatDistanceToNow(new Date(e.submittedAt))}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
