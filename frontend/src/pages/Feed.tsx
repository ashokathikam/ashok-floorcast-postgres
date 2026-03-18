import { useState, useEffect } from 'react'
import { api } from '../api/client'
import { Prediction, Category } from '../types'
import PredictionCard from '../components/PredictionCard'
import { useAuth } from '../hooks/useAuth'

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'OPEN', label: 'Open' },
  { value: 'CLOSED', label: 'Closed' },
  { value: 'RESOLVED', label: 'Resolved' },
]

const TYPE_OPTIONS = [
  { value: '', label: 'All types' },
  { value: 'YES_NO', label: 'Yes / No' },
  { value: 'MULTIPLE_CHOICE', label: 'Choice' },
  { value: 'NUMERIC', label: 'Numeric' },
  { value: 'RANKING', label: 'Ranking' },
]

export default function Feed() {
  useAuth()
  const [predictions, setPredictions] = useState<Prediction[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)

  useEffect(() => {
    api.categories.list().then((d) => setCategories(d.categories)).catch(() => {})
  }, [])

  useEffect(() => {
    setLoading(true)
    const params: Record<string, string | number> = { page }
    if (statusFilter) params.status = statusFilter
    if (typeFilter) params.type = typeFilter
    if (categoryFilter) params.categoryId = categoryFilter

    api.predictions.list(params as any)
      .then((d) => { setPredictions(d.predictions); setPages(d.pages) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [statusFilter, typeFilter, categoryFilter, page])

  function resetFilters() {
    setStatusFilter('')
    setTypeFilter('')
    setCategoryFilter('')
    setPage(1)
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-xl font-bold">Predictions</h1>
          <p className="text-sm text-[#8a8aa0] mt-0.5">What does the team think will happen?</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 mb-5">
        {/* Status tabs */}
        <div className="flex items-center gap-1 bg-[#16161c] border border-white/[0.07] rounded-lg p-1">
          {STATUS_TABS.map((t) => (
            <button
              key={t.value}
              onClick={() => { setStatusFilter(t.value); setPage(1) }}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                statusFilter === t.value ? 'bg-brand-600 text-white' : 'text-[#8a8aa0] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <select
          value={typeFilter}
          onChange={(e) => { setTypeFilter(e.target.value); setPage(1) }}
          className="text-xs px-2.5 py-1.5 bg-[#16161c] border border-white/[0.07] rounded-lg text-[#8a8aa0] focus:outline-none focus:border-brand-500"
        >
          {TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>

        {categories.length > 0 && (
          <select
            value={categoryFilter}
            onChange={(e) => { setCategoryFilter(e.target.value); setPage(1) }}
            className="text-xs px-2.5 py-1.5 bg-[#16161c] border border-white/[0.07] rounded-lg text-[#8a8aa0] focus:outline-none focus:border-brand-500"
          >
            <option value="">All categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}

        {(statusFilter || typeFilter || categoryFilter) && (
          <button onClick={resetFilters} className="text-xs text-[#8a8aa0] hover:text-white underline">
            Clear filters
          </button>
        )}
      </div>

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : predictions.length === 0 ? (
        <div className="text-center py-16 text-[#55556a]">
          <p className="text-sm">No predictions found.</p>
        </div>
      ) : (
        <div className="grid gap-2.5">
          {predictions.map((p) => <PredictionCard key={p.id} prediction={p} />)}
        </div>
      )}

      {/* Pagination */}
      {pages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-6">
          <button disabled={page === 1} onClick={() => setPage((p) => p - 1)} className="text-xs px-3 py-1.5 bg-[#16161c] border border-white/[0.07] rounded-lg disabled:opacity-40 hover:bg-white/5">Prev</button>
          <span className="text-xs text-[#8a8aa0]">Page {page} / {pages}</span>
          <button disabled={page === pages} onClick={() => setPage((p) => p + 1)} className="text-xs px-3 py-1.5 bg-[#16161c] border border-white/[0.07] rounded-lg disabled:opacity-40 hover:bg-white/5">Next</button>
        </div>
      )}
    </div>
  )
}
