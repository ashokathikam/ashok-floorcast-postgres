import { useState } from 'react'
import { DndContext, closestCenter, DragEndEvent } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import { Prediction } from '../types'
import { describeScoringRule } from '../utils/scoring'
import { useAuth } from '../hooks/useAuth'

interface Props {
  prediction: Prediction
  onSubmit: (answer: unknown, stake: number) => Promise<void>
  initialAnswer?: unknown
  initialStake?: number
  isEdit?: boolean
}

function SortableItem({ id, label }: { id: string; label: string }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="flex items-center gap-2 px-3 py-2 bg-[#16161c] border border-white/[0.09] rounded-lg cursor-grab active:cursor-grabbing"
    >
      <span {...attributes} {...listeners} className="text-[#55556a]">
        <GripVertical size={14} />
      </span>
      <span className="text-sm">{label}</span>
    </div>
  )
}

export default function EntryForm({ prediction, onSubmit, initialAnswer, initialStake = 10, isEdit = false }: Props) {
  const { user } = useAuth()
  const maxStake = user?.participationPoints ?? 0
  const availableStake = isEdit ? maxStake + (initialStake ?? 0) : maxStake

  const [answer, setAnswer] = useState<unknown>(() => {
    if (initialAnswer !== undefined) return initialAnswer
    if (prediction.type === 'YES_NO') return 'Yes'
    if (prediction.type === 'MULTIPLE_CHOICE') return prediction.options[0] ?? ''
    if (prediction.type === 'RANKING') return [...prediction.options]
    if (prediction.type === 'NUMERIC') return prediction.numericConfig?.min ?? 0
    return null
  })
  const [stake, setStake] = useState(Math.min(initialStake, availableStake))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await onSubmit(answer, stake)
    } catch (err: any) {
      setError(err.message ?? 'Failed to submit')
    } finally {
      setLoading(false)
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (over && active.id !== over.id) {
      setAnswer((prev: unknown) => {
        const arr = prev as string[]
        const oldIdx = arr.indexOf(active.id as string)
        const newIdx = arr.indexOf(over.id as string)
        return arrayMove(arr, oldIdx, newIdx)
      })
    }
  }

  const disabled = availableStake === 0 && !isEdit

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Scoring rule info */}
      <div className="px-3 py-2 bg-brand-600/5 border border-brand-600/20 rounded-lg text-xs text-brand-300">
        <span className="font-medium">Scoring: </span>
        {describeScoringRule(prediction.type, prediction.scoringRule)}
      </div>

      {/* Answer input */}
      <div>
        <label className="block text-xs font-medium text-[#8a8aa0] mb-2 uppercase tracking-wide">Your prediction</label>

        {prediction.type === 'YES_NO' && (
          <div className="flex gap-2">
            {['Yes', 'No'].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setAnswer(opt)}
                className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${
                  answer === opt ? 'bg-brand-600 border-brand-500 text-white' : 'bg-[#1e1e28] border-white/[0.09] text-[#8a8aa0] hover:text-white'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        )}

        {prediction.type === 'MULTIPLE_CHOICE' && (
          <div className="space-y-2">
            {prediction.options.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setAnswer(opt)}
                className={`w-full text-left px-3 py-2 rounded-lg text-sm border transition-colors ${
                  answer === opt ? 'bg-brand-600/20 border-brand-500/50 text-brand-300' : 'bg-[#1e1e28] border-white/[0.09] text-[#8a8aa0] hover:text-white'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        )}

        {prediction.type === 'NUMERIC' && (
          <div>
            <input
              type="number"
              value={answer as number}
              onChange={(e) => setAnswer(parseFloat(e.target.value) || 0)}
              min={prediction.numericConfig?.min}
              max={prediction.numericConfig?.max}
              className="w-full px-3 py-2.5 bg-[#1e1e28] border border-white/[0.09] rounded-lg text-sm focus:outline-none focus:border-brand-500"
            />
            {prediction.numericConfig && (
              <p className="text-xs text-[#55556a] mt-1">
                Range: {prediction.numericConfig.min ?? 0} – {prediction.numericConfig.max ?? '∞'} {prediction.numericConfig.unit}
              </p>
            )}
          </div>
        )}

        {prediction.type === 'RANKING' && (
          <div>
            <p className="text-xs text-[#55556a] mb-2">Drag to reorder — 1st place at top</p>
            <DndContext collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={answer as string[]} strategy={verticalListSortingStrategy}>
                <div className="space-y-1.5">
                  {(answer as string[]).map((item) => (
                    <SortableItem key={item} id={item} label={item} />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </div>
        )}
      </div>

      {/* Stake */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs font-medium text-[#8a8aa0] uppercase tracking-wide">Stake</label>
          <span className="text-xs font-mono text-brand-400">{stake} pts</span>
        </div>
        <input
          type="range"
          min={1}
          max={Math.max(1, availableStake)}
          value={stake}
          onChange={(e) => setStake(parseInt(e.target.value))}
          disabled={disabled}
          className="w-full accent-brand-500"
        />
        <div className="flex justify-between text-[11px] text-[#55556a] mt-1">
          <span>1</span>
          <span>Balance: {availableStake} pts</span>
        </div>
        <p className="text-xs text-[#8a8aa0] mt-1">
          Potential win: ~{Math.floor(stake * ((prediction.scoringRule as any).correctMultiplier ?? (prediction.scoringRule as any).maxScore ?? 2))} pts
        </p>
      </div>

      {error && <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}

      {disabled ? (
        <p className="text-sm text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2 text-center">
          You've used all your participation points this week. Resets Monday.
        </p>
      ) : (
        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-semibold text-sm rounded-lg transition-colors"
        >
          {loading ? 'Submitting…' : isEdit ? 'Update Entry' : `Stake ${stake} pts`}
        </button>
      )}
    </form>
  )
}
