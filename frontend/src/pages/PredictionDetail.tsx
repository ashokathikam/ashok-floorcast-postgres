import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, Users, Coins, Clock, Bot } from 'lucide-react'
import { api } from '../api/client'
import { Prediction, Comment, Entry } from '../types'
import { useAuth } from '../hooks/useAuth'
import EntryForm from '../components/EntryForm'
import { formatDeadline, formatDistanceToNow } from '../utils/time'
import { describeResult } from '../utils/scoring'

export default function PredictionDetail() {
  const { id } = useParams<{ id: string }>()
  const { user, updatePoints } = useAuth()
  const [prediction, setPrediction] = useState<(Prediction & { myEntry: Entry | null }) | null>(null)
  const [comments, setComments] = useState<Comment[]>([])
  const [loading, setLoading] = useState(true)
  const [commentText, setCommentText] = useState('')
  const [commentLoading, setCommentLoading] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    Promise.all([
      api.predictions.get(id),
      api.predictions.getComments(id),
    ]).then(([p, c]) => {
      setPrediction(p)
      setComments(c.comments)
    }).catch(() => setError('Failed to load prediction'))
    .finally(() => setLoading(false))
  }, [id])

  async function handleEntry(answer: unknown, stake: number) {
    if (!id) return
    const res = editMode
      ? await api.predictions.editEntry(id, { answer, stake })
      : await api.predictions.submitEntry(id, { answer, stake })
    setPrediction((p) => p ? { ...p, myEntry: res.entry, totalStaked: p.totalStaked + (res.entry.stake - (p.myEntry?.stake ?? 0)) } : p)
    updatePoints(res.participationPoints)
    setEditMode(false)
  }

  async function postComment(e: React.FormEvent) {
    e.preventDefault()
    if (!commentText.trim() || !id) return
    setCommentLoading(true)
    try {
      const res = await api.predictions.postComment(id, commentText.trim())
      setComments((c) => [...c, res.comment])
      setCommentText('')
    } catch { /* ignore */ }
    finally { setCommentLoading(false) }
  }

  if (loading) return <div className="flex justify-center py-20"><div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>
  if (error || !prediction) return <div className="text-center py-20 text-[#55556a]">{error || 'Not found'}</div>

  const isOpen = prediction.status === 'OPEN'
  const isResolved = prediction.status === 'RESOLVED'
  const pastDeadline = new Date() > new Date(prediction.deadline)
  const canEnter = isOpen && !pastDeadline && !prediction.myEntry && user?.participationPoints !== 0
  const canEdit = isOpen && !pastDeadline && !!prediction.myEntry

  return (
    <div className="max-w-2xl mx-auto">
      <Link to="/" className="inline-flex items-center gap-1.5 text-xs text-[#8a8aa0] hover:text-white mb-5 transition-colors">
        <ArrowLeft size={13} />
        Back to feed
      </Link>

      {/* Header */}
      <div className="bg-[#16161c] border border-white/[0.07] rounded-2xl p-5 mb-4">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex flex-wrap gap-2">
            {prediction.category && (
              <span className="text-[11px] px-2 py-0.5 rounded bg-white/5 border border-white/[0.07] text-[#8a8aa0]">{prediction.category.name}</span>
            )}
            {prediction.createdByAgent && (
              <span className="text-[11px] px-2 py-0.5 rounded bg-brand-600/10 border border-brand-600/20 text-brand-400 flex items-center gap-1"><Bot size={10} /> AI</span>
            )}
          </div>
          <span className={`text-xs font-semibold ${prediction.status === 'OPEN' ? 'text-emerald-400' : prediction.status === 'RESOLVED' ? 'text-brand-400' : 'text-[#8a8aa0]'}`}>
            {prediction.status}
          </span>
        </div>

        <h1 className="text-lg font-bold mb-2">{prediction.title}</h1>
        {prediction.description && <p className="text-sm text-[#8a8aa0] mb-4 leading-relaxed">{prediction.description}</p>}

        <div className="flex flex-wrap gap-4 text-xs text-[#55556a]">
          <span className="flex items-center gap-1"><Clock size={11} />{formatDeadline(prediction.deadline)}</span>
          <span className="flex items-center gap-1"><Users size={11} />{prediction._count?.entries ?? 0} entries</span>
          <span className="flex items-center gap-1"><Coins size={11} />{prediction.totalStaked} pts pool</span>
        </div>
      </div>

      {/* Resolved outcome */}
      {isResolved && (
        <div className="bg-brand-600/10 border border-brand-600/30 rounded-xl p-4 mb-4">
          <p className="text-xs font-semibold text-brand-400 mb-1">OUTCOME</p>
          <p className="text-sm font-bold">{JSON.stringify(prediction.outcome)}</p>
          {prediction.myEntry && (
            <p className="text-xs text-[#8a8aa0] mt-2">
              {describeResult(prediction.type, prediction.myEntry.answer, prediction.outcome, prediction.myEntry.stake, prediction.myEntry.scoreAwarded)}
            </p>
          )}
        </div>
      )}

      {/* Crowd distribution (open predictions, all entries visible) */}
      {prediction.entries && prediction.entries.length > 0 && !isResolved && (prediction.type === 'YES_NO' || prediction.type === 'MULTIPLE_CHOICE') && (
        <div className="bg-[#16161c] border border-white/[0.07] rounded-xl p-4 mb-4">
          <p className="text-xs font-semibold text-[#8a8aa0] mb-3 uppercase tracking-wide">Crowd so far</p>
          {(() => {
            const counts: Record<string, number> = {}
            prediction.entries.forEach((e) => { const ans = e.answer as string; counts[ans] = (counts[ans] || 0) + 1 })
            const total = prediction.entries.length
            return Object.entries(counts).map(([opt, count]) => (
              <div key={opt} className="mb-2">
                <div className="flex justify-between text-xs mb-1"><span>{opt}</span><span className="text-[#55556a]">{count}/{total}</span></div>
                <div className="h-1.5 bg-[#1e1e28] rounded-full overflow-hidden">
                  <div className="h-full bg-brand-500 rounded-full" style={{ width: `${(count / total) * 100}%` }} />
                </div>
              </div>
            ))
          })()}
        </div>
      )}

      {/* Entry form */}
      {(canEnter || (canEdit && editMode)) && (
        <div className="bg-[#16161c] border border-white/[0.07] rounded-xl p-4 mb-4">
          <h2 className="text-sm font-semibold mb-4">{editMode ? 'Edit your entry' : 'Make your prediction'}</h2>
          <EntryForm
            prediction={prediction}
            onSubmit={handleEntry}
            initialAnswer={prediction.myEntry?.answer}
            initialStake={prediction.myEntry?.stake}
            isEdit={editMode}
          />
          {editMode && <button onClick={() => setEditMode(false)} className="mt-2 text-xs text-[#8a8aa0] hover:text-white w-full text-center">Cancel</button>}
        </div>
      )}

      {/* Existing entry display */}
      {prediction.myEntry && !editMode && (
        <div className="bg-[#16161c] border border-brand-600/20 rounded-xl p-4 mb-4">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs font-semibold text-brand-400">Your entry</p>
            {canEdit && <button onClick={() => setEditMode(true)} className="text-xs text-[#8a8aa0] hover:text-white underline">Edit</button>}
          </div>
          <p className="text-sm font-semibold">{JSON.stringify(prediction.myEntry.answer)}</p>
          <p className="text-xs text-[#55556a] mt-1">Stake: {prediction.myEntry.stake} pts · Submitted {formatDistanceToNow(new Date(prediction.myEntry.submittedAt))}</p>
          {prediction.myEntry.scoreAwarded != null && (
            <p className="text-xs font-semibold mt-1 text-brand-400">Score awarded: {prediction.myEntry.scoreAwarded} pts</p>
          )}
        </div>
      )}

      {/* Comments */}
      <div className="bg-[#16161c] border border-white/[0.07] rounded-xl p-4">
        <h2 className="text-sm font-semibold mb-4">Comments ({comments.length})</h2>

        <div className="space-y-3 mb-4">
          {comments.length === 0 && <p className="text-xs text-[#55556a]">No comments yet.</p>}
          {comments.map((c) => (
            <div key={c.id} className="flex gap-2.5">
              <div className="w-6 h-6 rounded-full bg-brand-600/30 flex items-center justify-center text-[10px] font-semibold text-brand-400 flex-shrink-0">
                {c.user?.name?.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <Link to={`/profile/${c.userId}`} className="text-xs font-semibold hover:text-brand-400 transition-colors">{c.user?.name}</Link>
                  <span className="text-[10px] text-[#55556a]">{formatDistanceToNow(new Date(c.createdAt))}</span>
                </div>
                <p className="text-sm text-[#d0d0dc] mt-0.5">{c.body}</p>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={postComment} className="flex gap-2">
          <input
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Add a comment…"
            className="flex-1 px-3 py-2 bg-[#1e1e28] border border-white/[0.09] rounded-lg text-sm focus:outline-none focus:border-brand-500 placeholder:text-[#55556a]"
          />
          <button type="submit" disabled={commentLoading || !commentText.trim()} className="px-3 py-2 bg-brand-600 hover:bg-brand-500 disabled:opacity-40 text-white text-sm rounded-lg transition-colors font-medium">
            Post
          </button>
        </form>
      </div>
    </div>
  )
}
