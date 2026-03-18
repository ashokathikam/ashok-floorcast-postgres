import { Role, PredictionType, PredictionStatus, NotificationType, AuditActorType } from '@prisma/client'

export { Role, PredictionType, PredictionStatus, NotificationType, AuditActorType }

export interface JwtPayload {
  userId: string
  role: Role
}

export interface AuthenticatedRequest {
  user: JwtPayload
}

// Scoring rule shapes
export type ScoringRule =
  | { type: 'exact'; correctMultiplier: number }
  | { type: 'tolerance'; band: number; correctMultiplier: number }
  | { type: 'curve'; maxScore: number; decayRate: number }
  | { type: 'pairwise'; maxScore: number }

export interface NumericConfig {
  unit?: string
  min?: number
  max?: number
}

// Answer shapes per prediction type
export type YesNoAnswer = 'Yes' | 'No'
export type ChoiceAnswer = string
export type RankingAnswer = string[]
export type NumericAnswer = number

export type Answer = YesNoAnswer | ChoiceAnswer | RankingAnswer | NumericAnswer

// Notification preferences
export interface NotificationPrefs {
  new: boolean
  closingSoon: boolean
  result: boolean
}
