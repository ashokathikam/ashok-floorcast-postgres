export type Role = 'USER' | 'MODERATOR' | 'ADMIN'
export type PredictionType = 'YES_NO' | 'MULTIPLE_CHOICE' | 'NUMERIC' | 'RANKING'
export type PredictionStatus = 'OPEN' | 'CLOSED' | 'RESOLVED' | 'PENDING_APPROVAL'
export type NotificationType = 'NEW_PREDICTION' | 'CLOSING_SOON' | 'RESULT'

export interface User {
  id: string
  name: string
  email: string
  role: Role
  participationPoints: number
  scorePoints: number
  accuracyCorrect?: number
  accuracyTotal?: number
  accuracy?: number | null
  notificationPrefs?: { new: boolean; closingSoon: boolean; result: boolean }
  createdAt?: string
}

export interface Category {
  id: string
  name: string
  createdAt?: string
}

export interface ScoringRule {
  type: 'exact' | 'tolerance' | 'curve' | 'pairwise'
  correctMultiplier?: number
  band?: number
  maxScore?: number
  decayRate?: number
}

export interface NumericConfig {
  unit?: string
  min?: number
  max?: number
}

export interface Prediction {
  id: string
  title: string
  description: string
  type: PredictionType
  options: string[]
  numericConfig?: NumericConfig | null
  scoringRule: ScoringRule
  bonusPoints?: number | null
  deadline: string
  status: PredictionStatus
  outcome?: unknown
  categoryId: string
  category?: Category
  createdById: string
  createdBy?: { id: string; name: string }
  createdByAgent: boolean
  totalStaked: number
  createdAt: string
  closedAt?: string | null
  resolvedAt?: string | null
  _count?: { entries: number }
  entries?: Entry[]
  comments?: Comment[]
  myEntry?: Entry | null
}

export interface Entry {
  id: string
  userId: string
  predictionId: string
  answer: unknown
  stake: number
  scoreAwarded?: number | null
  submittedAt: string
  updatedAt: string
  user?: { id: string; name: string }
  prediction?: Pick<Prediction, 'id' | 'title' | 'type' | 'status' | 'outcome' | 'deadline'>
}

export interface Comment {
  id: string
  userId: string
  predictionId: string
  body: string
  removed: boolean
  createdAt: string
  user?: { id: string; name: string }
}

export interface Notification {
  id: string
  userId: string
  type: NotificationType
  predictionId?: string | null
  read: boolean
  createdAt: string
  prediction?: { id: string; title: string } | null
}

export interface LeaderboardEntry {
  rank: number
  id: string
  name: string
  scorePoints: number
  accuracy: number | null
}

export interface ApiError {
  error: string
  code: string
}
