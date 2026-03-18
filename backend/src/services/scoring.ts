import { ScoringRule, RankingAnswer } from '../types/index.js'

/**
 * Calculate score awarded for an entry after resolution.
 * Returns score points earned (>= 0). Stake is always consumed.
 */
export function calculateScore(
  type: string,
  answer: unknown,
  outcome: unknown,
  stake: number,
  rule: ScoringRule,
): number {
  switch (type) {
    case 'YES_NO':
    case 'MULTIPLE_CHOICE':
      return scoreExact(answer as string, outcome as string, stake, rule as Extract<ScoringRule, { type: 'exact' }>)

    case 'NUMERIC':
      return scoreNumeric(answer as number, outcome as number, stake, rule as Extract<ScoringRule, { type: 'tolerance' | 'curve' }>)

    case 'RANKING':
      return scoreRanking(answer as RankingAnswer, outcome as RankingAnswer, stake, rule as Extract<ScoringRule, { type: 'pairwise' }>)

    default:
      return 0
  }
}

function scoreExact(
  answer: string,
  outcome: string,
  stake: number,
  rule: Extract<ScoringRule, { type: 'exact' }>,
): number {
  return answer === outcome ? Math.floor(stake * rule.correctMultiplier) : 0
}

function scoreNumeric(
  answer: number,
  outcome: number,
  stake: number,
  rule: Extract<ScoringRule, { type: 'tolerance' | 'curve' }>,
): number {
  if (rule.type === 'tolerance') {
    const diff = Math.abs(answer - outcome)
    return diff <= rule.band ? Math.floor(stake * rule.correctMultiplier) : 0
  }
  // continuous exponential decay curve
  const diff = Math.abs(answer - outcome)
  const multiplier = rule.maxScore * Math.exp(-rule.decayRate * diff)
  return Math.max(0, Math.floor(stake * multiplier))
}

function scoreRanking(
  answer: RankingAnswer,
  outcome: RankingAnswer,
  stake: number,
  rule: Extract<ScoringRule, { type: 'pairwise' }>,
): number {
  if (!Array.isArray(answer) || !Array.isArray(outcome) || answer.length !== outcome.length) return 0

  // Count pairs that are ordered the same in both answer and outcome
  let agreeing = 0
  let total = 0
  for (let i = 0; i < outcome.length; i++) {
    for (let j = i + 1; j < outcome.length; j++) {
      total++
      const answerI = answer.indexOf(outcome[i])
      const answerJ = answer.indexOf(outcome[j])
      if (answerI !== -1 && answerJ !== -1 && answerI < answerJ) {
        agreeing++
      }
    }
  }
  if (total === 0) return 0
  const ratio = agreeing / total
  return Math.floor(stake * rule.maxScore * ratio)
}

/**
 * For accuracy tracking: a prediction counts as "correct" if score > 0
 */
export function isCorrect(score: number): boolean {
  return score > 0
}
