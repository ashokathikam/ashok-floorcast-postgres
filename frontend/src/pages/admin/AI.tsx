import { useState, useEffect } from 'react'
import { Bot, CheckCircle, XCircle, Loader } from 'lucide-react'
import { api } from '../../api/client'
import { Prediction, Category } from '../../types'
import { formatDeadline } from '../../utils/time'

export default function AdminAI() {
  const [context, setContext] = useState('')
  const [categories, setCategories] = useState<Category[]>([])
  const [categoryId, setCategoryId] = useState('')
  const [draft, setDraft] = useState<Record<string, unknown> | null>(null)
  const [_draftRaw, setDraftRaw] = useState('')
  const [generating, setGenerating] = useState(false)
  const [queue, setQueue] = useState<Prediction[]>([])
  const [queueLoading, setQueueLoading] = useState(true)
  const [working, setWorking] = useState<string | null>(null)

  useEffect(() => {
    api.admin.getCategories().then((d) => { setCategories(d.categories); if (d.categories[0]) setCategoryId(d.categories[0].id) }).catch(() => {})
    loadQueue()
  }, [])

  async function loadQueue() {
    setQueueLoading(true)
    api.admin.aiQueue().then((d) => setQueue(d.predictions)).catch(() => {}).finally(() => setQueueLoading(false))
  }

  async function generate() {
    if (!context.trim()) return
    setGenerating(true)
    setDraft(null)
    setDraftRaw('')
    try {
      const res = await api.admin.aiGenerate(context)
      setDraft(res.draft)
      setDraftRaw(res.raw)
    } catch (err: any) { alert(err.message) }
    finally { setGenerating(false) }
  }

  async function useDraft() {
    if (!draft || !categoryId) return
    setGenerating(true)
    try {
      const deadline = new Date()
      deadline.setDate(deadline.getDate() + (Number(draft.suggestedDeadlineDays) || 7))
      await api.admin.createPrediction({
        title: draft.title,
        description: draft.description,
        type: draft.type,
        options: draft.options ?? [],
        numericConfig: draft.numericConfig ?? null,
        scoringRule: draft.scoringRule ?? { type: 'exact', correctMultiplier: 2 },
        deadline: deadline.toISOString(),
        categoryId,
      })
      setDraft(null)
      setContext('')
      alert('Prediction created!')
    } catch (err: any) { alert(err.message) }
    finally { setGenerating(false) }
  }

  async function handleQueueAction(id: string, action: 'approve' | 'reject') {
    setWorking(id)
    try { await api.admin.aiQueueAction(id, action); loadQueue() }
    catch (err: any) { alert(err.message) }
    finally { setWorking(null) }
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-5">
        <Bot size={18} className="text-brand-400" />
        <h1 className="text-xl font-bold">AI Assistant</h1>
      </div>

      {/* Draft section */}
      <div className="bg-[#16161c] border border-white/[0.07] rounded-2xl p-5 mb-5">
        <h2 className="text-sm font-semibold mb-3">Draft a prediction</h2>
        <textarea
          value={context}
          onChange={(e) => setContext(e.target.value)}
          placeholder="Describe the topic, team context, or question you have in mind…"
          rows={3}
          className="w-full px-3 py-2.5 bg-[#1e1e28] border border-white/[0.09] rounded-lg text-sm focus:outline-none focus:border-brand-500 resize-none mb-3"
        />

        <div className="flex items-center gap-2 mb-3">
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="flex-1 px-2.5 py-2 bg-[#1e1e28] border border-white/[0.09] rounded-lg text-sm focus:outline-none focus:border-brand-500">
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button onClick={generate} disabled={generating || !context.trim()} className="flex items-center gap-1.5 px-3 py-2 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white text-sm rounded-lg font-medium transition-colors">
            {generating ? <Loader size={14} className="animate-spin" /> : <Bot size={14} />}
            {generating ? 'Generating…' : 'Generate'}
          </button>
        </div>

        {draft && (
          <div className="bg-brand-600/5 border border-brand-600/20 rounded-xl p-4 mt-2">
            <p className="text-xs font-semibold text-brand-400 mb-2">Draft result</p>
            <p className="text-sm font-semibold mb-1">{String(draft.title ?? '')}</p>
            <p className="text-xs text-[#8a8aa0] mb-2">{String(draft.description ?? '')}</p>
            <div className="flex flex-wrap gap-1.5 mb-3">
              <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#1e1e28] rounded">{String(draft.type ?? '')}</span>
              {(draft.options as string[] ?? []).map((o, i) => <span key={i} className="text-[10px] px-1.5 py-0.5 bg-[#1e1e28] rounded text-[#8a8aa0]">{o}</span>)}
            </div>
            <button onClick={useDraft} disabled={generating} className="text-xs px-3 py-1.5 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white rounded-lg font-medium transition-colors">
              Use this draft
            </button>
          </div>
        )}
      </div>

      {/* Approval queue */}
      <div>
        <h2 className="text-sm font-semibold mb-3 text-[#8a8aa0] uppercase tracking-wide">AI Approval Queue</h2>
        {queueLoading ? (
          <div className="flex justify-center py-6"><div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>
        ) : queue.length === 0 ? (
          <p className="text-sm text-[#55556a] text-center py-8">No pending AI proposals.</p>
        ) : (
          <div className="space-y-2">
            {queue.map((p) => (
              <div key={p.id} className="bg-[#16161c] border border-amber-500/20 rounded-xl p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium line-clamp-2">{p.title}</p>
                    <p className="text-xs text-[#55556a] mt-0.5">{p.type} · {p.category?.name} · {formatDeadline(p.deadline)}</p>
                  </div>
                  <div className="flex gap-1.5 flex-shrink-0">
                    <button
                      onClick={() => handleQueueAction(p.id, 'approve')}
                      disabled={working === p.id}
                      className="flex items-center gap-1 text-xs px-2.5 py-1.5 bg-emerald-600/20 border border-emerald-600/30 text-emerald-400 rounded-lg hover:bg-emerald-600/30 disabled:opacity-50"
                    >
                      <CheckCircle size={12} /> Approve
                    </button>
                    <button
                      onClick={() => handleQueueAction(p.id, 'reject')}
                      disabled={working === p.id}
                      className="flex items-center gap-1 text-xs px-2.5 py-1.5 bg-red-600/20 border border-red-600/30 text-red-400 rounded-lg hover:bg-red-600/30 disabled:opacity-50"
                    >
                      <XCircle size={12} /> Reject
                    </button>
                  </div>
                </div>
                {p.description && <p className="text-xs text-[#8a8aa0] mt-2 line-clamp-2">{p.description}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
