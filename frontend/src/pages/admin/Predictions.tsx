import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Plus, X } from 'lucide-react'
import { api } from '../../api/client'
import { Prediction, Category, PredictionType } from '../../types'
import { formatDeadline } from '../../utils/time'

const TYPE_OPTIONS: { value: PredictionType; label: string }[] = [
  { value: 'YES_NO', label: 'Yes / No' },
  { value: 'MULTIPLE_CHOICE', label: 'Multiple Choice' },
  { value: 'NUMERIC', label: 'Numeric' },
  { value: 'RANKING', label: 'Ranking' },
]

const DEFAULT_SCORING: Record<PredictionType, object> = {
  YES_NO: { type: 'exact', correctMultiplier: 2 },
  MULTIPLE_CHOICE: { type: 'exact', correctMultiplier: 2 },
  NUMERIC: { type: 'tolerance', band: 5, correctMultiplier: 2 },
  RANKING: { type: 'pairwise', maxScore: 3 },
}

export default function AdminPredictions() {
  const [predictions, setPredictions] = useState<Prediction[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [resolveTarget, setResolveTarget] = useState<Prediction | null>(null)
  const [resolveOutcome, setResolveOutcome] = useState('')
  const [working, setWorking] = useState(false)

  // Form state
  const [form, setForm] = useState({
    title: '', description: '', type: 'YES_NO' as PredictionType,
    options: ['Yes', 'No'], deadline: '', categoryId: '', bonusPoints: '',
    numericMin: '', numericMax: '', numericUnit: '',
  })

  useEffect(() => {
    load()
    api.admin.getCategories().then((d) => setCategories(d.categories)).catch(() => {})
  }, [])

  async function load() {
    setLoading(true)
    api.predictions.list({ page: 1 }).then((d) => setPredictions(d.predictions)).catch(() => {}).finally(() => setLoading(false))
  }

  function handleTypeChange(type: PredictionType) {
    const opts = type === 'YES_NO' ? ['Yes', 'No'] : type === 'MULTIPLE_CHOICE' ? ['Option A', 'Option B'] : type === 'RANKING' ? ['Item 1', 'Item 2', 'Item 3'] : []
    setForm((f) => ({ ...f, type, options: opts }))
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setWorking(true)
    try {
      const body: Record<string, unknown> = {
        title: form.title, description: form.description, type: form.type,
        options: form.options.filter(Boolean), deadline: new Date(form.deadline).toISOString(),
        categoryId: form.categoryId, scoringRule: DEFAULT_SCORING[form.type],
      }
      if (form.bonusPoints) body.bonusPoints = parseInt(form.bonusPoints)
      if (form.type === 'NUMERIC') body.numericConfig = { unit: form.numericUnit || undefined, min: form.numericMin ? Number(form.numericMin) : undefined, max: form.numericMax ? Number(form.numericMax) : undefined }
      await api.admin.createPrediction(body)
      setShowCreate(false)
      load()
    } catch (err: any) { alert(err.message) }
    finally { setWorking(false) }
  }

  async function handleStatusChange(id: string, status: 'OPEN' | 'CLOSED') {
    await api.admin.updatePrediction(id, { status })
    load()
  }

  async function handleResolve() {
    if (!resolveTarget || !resolveOutcome.trim()) return
    setWorking(true)
    try {
      let outcome: unknown = resolveOutcome
      if (resolveTarget.type === 'NUMERIC') outcome = parseFloat(resolveOutcome)
      if (resolveTarget.type === 'RANKING' || resolveTarget.type === 'MULTIPLE_CHOICE') outcome = resolveOutcome
      await api.admin.resolvePrediction(resolveTarget.id, outcome)
      setResolveTarget(null)
      setResolveOutcome('')
      load()
    } catch (err: any) { alert(err.message) }
    finally { setWorking(false) }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-xl font-bold">Predictions</h1>
        <button onClick={() => setShowCreate(true)} className="flex items-center gap-1.5 text-sm px-3 py-1.5 bg-brand-600 hover:bg-brand-500 text-white rounded-lg font-medium transition-colors">
          <Plus size={14} /> New Prediction
        </button>
      </div>

      {/* Create modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => setShowCreate(false)}>
          <div className="bg-[#16161c] border border-white/[0.09] rounded-2xl p-5 w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-base font-semibold">New Prediction</h2>
              <button onClick={() => setShowCreate(false)}><X size={16} className="text-[#8a8aa0]" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <input value={form.title} onChange={(e) => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Question title" required className="w-full px-3 py-2 bg-[#1e1e28] border border-white/[0.09] rounded-lg text-sm focus:outline-none focus:border-brand-500" />
              <textarea value={form.description} onChange={(e) => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Context / description" rows={3} className="w-full px-3 py-2 bg-[#1e1e28] border border-white/[0.09] rounded-lg text-sm focus:outline-none focus:border-brand-500 resize-none" />

              <div className="grid grid-cols-2 gap-2">
                <select value={form.type} onChange={(e) => handleTypeChange(e.target.value as PredictionType)} className="px-2.5 py-2 bg-[#1e1e28] border border-white/[0.09] rounded-lg text-sm focus:outline-none focus:border-brand-500">
                  {TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
                <select value={form.categoryId} onChange={(e) => setForm(f => ({ ...f, categoryId: e.target.value }))} required className="px-2.5 py-2 bg-[#1e1e28] border border-white/[0.09] rounded-lg text-sm focus:outline-none focus:border-brand-500">
                  <option value="">Category…</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>

              {(form.type === 'MULTIPLE_CHOICE' || form.type === 'RANKING') && (
                <div>
                  <label className="text-xs text-[#8a8aa0] mb-1 block">Options (one per line)</label>
                  <textarea value={form.options.join('\n')} onChange={(e) => setForm(f => ({ ...f, options: e.target.value.split('\n') }))} rows={4} className="w-full px-3 py-2 bg-[#1e1e28] border border-white/[0.09] rounded-lg text-sm font-mono focus:outline-none focus:border-brand-500 resize-none" />
                </div>
              )}

              {form.type === 'NUMERIC' && (
                <div className="grid grid-cols-3 gap-2">
                  <input value={form.numericUnit} onChange={(e) => setForm(f => ({ ...f, numericUnit: e.target.value }))} placeholder="Unit (e.g. days)" className="px-2.5 py-2 bg-[#1e1e28] border border-white/[0.09] rounded-lg text-sm focus:outline-none focus:border-brand-500" />
                  <input type="number" value={form.numericMin} onChange={(e) => setForm(f => ({ ...f, numericMin: e.target.value }))} placeholder="Min" className="px-2.5 py-2 bg-[#1e1e28] border border-white/[0.09] rounded-lg text-sm focus:outline-none focus:border-brand-500" />
                  <input type="number" value={form.numericMax} onChange={(e) => setForm(f => ({ ...f, numericMax: e.target.value }))} placeholder="Max" className="px-2.5 py-2 bg-[#1e1e28] border border-white/[0.09] rounded-lg text-sm focus:outline-none focus:border-brand-500" />
                </div>
              )}

              <input type="datetime-local" value={form.deadline} onChange={(e) => setForm(f => ({ ...f, deadline: e.target.value }))} required className="w-full px-3 py-2 bg-[#1e1e28] border border-white/[0.09] rounded-lg text-sm focus:outline-none focus:border-brand-500" />
              <input type="number" value={form.bonusPoints} onChange={(e) => setForm(f => ({ ...f, bonusPoints: e.target.value }))} placeholder="Early bonus pts (optional)" className="w-full px-3 py-2 bg-[#1e1e28] border border-white/[0.09] rounded-lg text-sm focus:outline-none focus:border-brand-500" />

              <button type="submit" disabled={working} className="w-full py-2.5 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors">
                {working ? 'Creating…' : 'Create Prediction'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Resolve modal */}
      {resolveTarget && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => setResolveTarget(null)}>
          <div className="bg-[#16161c] border border-white/[0.09] rounded-2xl p-5 w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold mb-1">Resolve Prediction</h2>
            <p className="text-sm text-[#8a8aa0] mb-4 line-clamp-2">{resolveTarget.title}</p>

            {resolveTarget.type === 'YES_NO' && (
              <div className="flex gap-2 mb-4">
                {['Yes', 'No'].map((o) => (
                  <button key={o} onClick={() => setResolveOutcome(o)} className={`flex-1 py-2 rounded-lg text-sm font-medium border ${resolveOutcome === o ? 'bg-brand-600 border-brand-500 text-white' : 'bg-[#1e1e28] border-white/[0.09] text-[#8a8aa0]'}`}>{o}</button>
                ))}
              </div>
            )}
            {(resolveTarget.type === 'MULTIPLE_CHOICE' || resolveTarget.type === 'RANKING') && (
              <div className="space-y-1.5 mb-4">
                {resolveTarget.options.map((o) => (
                  <button key={o} onClick={() => setResolveOutcome(o)} className={`w-full text-left px-3 py-2 rounded-lg text-sm border ${resolveOutcome === o ? 'bg-brand-600/20 border-brand-500/50 text-brand-300' : 'bg-[#1e1e28] border-white/[0.09] text-[#8a8aa0]'}`}>{o}</button>
                ))}
              </div>
            )}
            {resolveTarget.type === 'NUMERIC' && (
              <input type="number" value={resolveOutcome} onChange={(e) => setResolveOutcome(e.target.value)} placeholder={`Actual value (${resolveTarget.numericConfig?.unit ?? 'number'})`} className="w-full px-3 py-2 mb-4 bg-[#1e1e28] border border-white/[0.09] rounded-lg text-sm focus:outline-none focus:border-brand-500" />
            )}

            <div className="flex gap-2">
              <button onClick={() => setResolveTarget(null)} className="flex-1 py-2 text-sm text-[#8a8aa0] bg-[#1e1e28] border border-white/[0.09] rounded-lg hover:text-white">Cancel</button>
              <button onClick={handleResolve} disabled={working || !resolveOutcome} className="flex-1 py-2 text-sm text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-lg font-semibold transition-colors">
                {working ? 'Resolving…' : 'Resolve'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table */}
      {loading ? <div className="flex justify-center py-12"><div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div> : (
        <div className="space-y-2">
          {predictions.map((p) => (
            <div key={p.id} className="bg-[#16161c] border border-white/[0.07] rounded-xl p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <Link to={`/predictions/${p.id}`} className="text-sm font-medium hover:text-brand-400 transition-colors line-clamp-1">{p.title}</Link>
                  <p className="text-xs text-[#55556a] mt-0.5">{p.type} · {p.category?.name} · {formatDeadline(p.deadline)} · {p._count?.entries ?? 0} entries</p>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {p.status === 'OPEN' && (
                    <button onClick={() => handleStatusChange(p.id, 'CLOSED')} className="text-[11px] px-2 py-1 rounded bg-[#1e1e28] border border-white/[0.09] text-[#8a8aa0] hover:text-white">Close</button>
                  )}
                  {p.status === 'CLOSED' && (
                    <>
                      <button onClick={() => handleStatusChange(p.id, 'OPEN')} className="text-[11px] px-2 py-1 rounded bg-[#1e1e28] border border-white/[0.09] text-[#8a8aa0] hover:text-white">Reopen</button>
                      <button onClick={() => { setResolveTarget(p); setResolveOutcome('') }} className="text-[11px] px-2 py-1 rounded bg-emerald-600/20 border border-emerald-600/30 text-emerald-400 hover:bg-emerald-600/30">Resolve</button>
                    </>
                  )}
                  <span className={`text-[11px] font-mono px-1.5 py-0.5 rounded ${p.status === 'OPEN' ? 'text-emerald-400 bg-emerald-500/10' : p.status === 'RESOLVED' ? 'text-brand-400 bg-brand-500/10' : 'text-[#8a8aa0] bg-white/5'}`}>{p.status}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
