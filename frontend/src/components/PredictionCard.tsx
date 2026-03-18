import { Link } from 'react-router-dom'
import { Clock, Users, Coins } from 'lucide-react'
import { Prediction } from '../types'
import { formatDeadline, isClosingSoon } from '../utils/time'

const TYPE_LABELS: Record<string, string> = {
  YES_NO: 'Yes / No',
  MULTIPLE_CHOICE: 'Choice',
  NUMERIC: 'Numeric',
  RANKING: 'Ranking',
}

const TYPE_COLORS: Record<string, string> = {
  YES_NO: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  MULTIPLE_CHOICE: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  NUMERIC: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
  RANKING: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
}

const STATUS_COLORS: Record<string, string> = {
  OPEN: 'text-emerald-400',
  CLOSED: 'text-[#8a8aa0]',
  RESOLVED: 'text-brand-400',
  PENDING_APPROVAL: 'text-amber-400',
}

interface Props {
  prediction: Prediction
  myEntry?: boolean
}

export default function PredictionCard({ prediction, myEntry }: Props) {
  const closingSoon = prediction.status === 'OPEN' && isClosingSoon(prediction.deadline)

  return (
    <Link
      to={`/predictions/${prediction.id}`}
      className="block bg-[#16161c] border border-white/[0.07] rounded-xl p-4 hover:border-white/[0.14] hover:bg-[#1a1a22] transition-all group"
    >
      {/* Header row */}
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-[11px] font-medium font-mono px-2 py-0.5 rounded border ${TYPE_COLORS[prediction.type]}`}>
            {TYPE_LABELS[prediction.type]}
          </span>
          {prediction.category && (
            <span className="text-[11px] text-[#8a8aa0] px-2 py-0.5 rounded bg-white/5 border border-white/[0.07]">
              {prediction.category.name}
            </span>
          )}
          {closingSoon && (
            <span className="text-[11px] font-medium text-orange-400 bg-orange-500/10 border border-orange-500/20 px-2 py-0.5 rounded animate-pulse">
              Closing soon
            </span>
          )}
          {myEntry && (
            <span className="text-[11px] font-medium text-brand-400 bg-brand-500/10 border border-brand-500/20 px-2 py-0.5 rounded">
              Entered
            </span>
          )}
        </div>
        <span className={`text-[11px] font-medium flex-shrink-0 ${STATUS_COLORS[prediction.status]}`}>
          {prediction.status}
        </span>
      </div>

      {/* Title */}
      <h3 className="text-sm font-semibold text-[#f0f0f4] leading-snug mb-3 group-hover:text-white transition-colors line-clamp-2">
        {prediction.title}
      </h3>

      {/* Footer stats */}
      <div className="flex items-center gap-4 text-[11px] text-[#55556a]">
        <span className="flex items-center gap-1">
          <Clock size={11} />
          {formatDeadline(prediction.deadline)}
        </span>
        <span className="flex items-center gap-1">
          <Users size={11} />
          {prediction._count?.entries ?? 0} entries
        </span>
        <span className="flex items-center gap-1">
          <Coins size={11} />
          {prediction.totalStaked} pts pool
        </span>
      </div>
    </Link>
  )
}
