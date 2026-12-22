import type { RatingChartOption } from './maps'

export const MAX_SCORE = 1_000_000
export const ALPHA = 0.9
export const BETA = 0.1
export const GAMMA = 1.5
export const WEIGHT_DECAY = 0.95

export interface RatingRecord {
  id: string
  chartHash: string
  score: number
  just: number
  rush: number
  cool: number
  miss: number
}

export interface RatingJudgementOption {
  score: number
  just: number
  rush: number
  cool: number
  miss: number
}

export interface PRResult {
  N: number
  A: number
  B: number
  J: number
  R: number
  C: number
  M: number
  S: number
  D: number
  P: number
  G: number
  H: number
  JQ: number
  AQ: number | null
  Q: number
  rating: number
  judged: number
}

export interface RankedRatingRecord {
  record: RatingRecord
  option: RatingChartOption
  calc: PRResult
  rank: number
  weight: number
  weighted: number
}

export interface RatingRanking {
  ranked: RankedRatingRecord[]
  totalRating: number
}

export function calculatePR(option: RatingChartOption, judgements: RatingJudgementOption): PRResult {
  const { score: S, just: J, rush: R, cool: C, miss: M } = judgements
  const N = option.noteCount
  const A = option.attackCount
  const clampedS = Math.min(MAX_SCORE, Math.max(0, S))
  const judged = J + R + C + M
  const B = Math.max(0, judged - N)
  const D = N + A + B
  const P = D > 0 ? MAX_SCORE / D : 0
  const G = J + 0.5 * R + 0.5 * C

  // Score is rounded to an integer in-game; snap H to 0.5 units to remove 1/P precision noise.
  const H = P > 0 ? Math.round((clampedS / P - G) * 2) / 2 : 0

  const JQ = N > 0 ? G / N : 0
  const AQ = A > 0 ? H / A : null
  const Q = Math.max(0, AQ !== null ? ALPHA * JQ + BETA * AQ : JQ)
  const rating = option.nativeSR * Q ** GAMMA

  return {
    N, A, B, J, R, C, M,
    S: clampedS,
    D, P, G, H, JQ, AQ, Q, rating, judged,
  }
}

export function calculateRanking(records: RatingRecord[], optionMap: ReadonlyMap<string, RatingChartOption>): RatingRanking {
  const list = records.flatMap(record => {
    const option = optionMap.get(record.id)
    if (!option) return []

    const calc = calculatePR(option, record)

    return [{ record, option, calc }]
  })

  list.sort((a, b) => b.calc.rating - a.calc.rating)

  const ranked = list.map((item, i) => {
    const weight = WEIGHT_DECAY ** i

    return {
      ...item,
      rank: i + 1,
      weight,
      weighted: item.calc.rating * weight,
    }
  })

  const totalRating = ranked.reduce((sum, item) => sum + item.weighted, 0)
  return { ranked, totalRating }
}
