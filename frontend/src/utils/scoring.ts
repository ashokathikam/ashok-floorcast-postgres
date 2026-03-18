import { ScoringRule, PredictionType } from '../types'

export function describeScoringRule(_type: PredictionType, rule: ScoringRule): string {
  switch (rule.type) {
    case 'exact':
      return `Correct answer wins ${rule.correctMultiplier}× your stake. Wrong answer = 0 pts (stake consumed).`
    case 'tolerance':
      return `Within ${rule.band} units of the outcome wins ${rule.correctMultiplier}× your stake. Outside = 0 pts.`
    case 'curve':
      return `Score decays with distance from outcome. Max ${rule.maxScore}× stake at perfect answer.`
    case 'pairwise':
      return `Partial credit based on pairwise agreement with the correct ranking. Max ${rule.maxScore}× stake.`
    default:
      return 'Scoring based on accuracy.'
  }
}

export function describeResult(
  type: PredictionType,
  answer: unknown,
  outcome: unknown,
  stake: number,
  scoreAwarded: number | null | undefined,
): string {
  if (scoreAwarded == null) return 'Pending resolution'
  if (scoreAwarded === 0) return `Incorrect — 0 pts (${stake} pts staked)`

  if (type === 'NUMERIC') {
    return `Your answer: ${answer}, Outcome: ${outcome} → ${scoreAwarded} pts earned`
  }
  if (type === 'RANKING') {
    return `Partial credit → ${scoreAwarded} pts earned`
  }
  return `Correct → ${scoreAwarded} pts earned`
}
