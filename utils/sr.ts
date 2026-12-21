// Originated from osu!mania Sunny Star Rating Rebirth, adapted for Sparebeat.

export type ChartRow = string | { bpm?: number; [key: string]: unknown }

export interface SparebeatChart {
  title?: string
  artist?: string
  bpm: number
  map: {
    easy?: ChartRow[]
    normal?: ChartRow[]
    hard?: ChartRow[]
  }
  [key: string]: unknown
}

export interface DifficultyValue {
  nativeSR: number
  /** Math.trunc(2 * 3.5 * nativeSR) / 2 */
  acspbSR: number
  noteCount: number
  attackCount: number
}

export interface DifficultyResult {
  easy: DifficultyValue | null
  medium: DifficultyValue | null
  hard: DifficultyValue | null
}

type Note = { k: number; h: number; t: number; attack?: boolean; pending?: boolean }
type Range = [number, number]
type ParsedChart = { notes: Note[]; attackTimes: number[]; attackCount: number; nonAttackHeadCount: number; bindZones: Range[] }
type LNRepresentation = { points: number[]; cumulative: number[]; values: number[] }

const OD = 9
const BIND_ZONE_BETA = 0.05

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x))
const uniqueSorted = (xs: number[]): number[] => [...new Set(xs)].sort((a, b) => a - b)

function lowerBound(a: number[], x: number): number {
  let l = 0, r = a.length
  while (l < r) {
    const m = (l + r) >>> 1
    if (a[m] < x) l = m + 1
    else r = m
  }
  return l
}

function upperBound(a: number[], x: number): number {
  let l = 0, r = a.length
  while (l < r) {
    const m = (l + r) >>> 1
    if (a[m] <= x) l = m + 1
    else r = m
  }
  return l
}

function interpolate(newX: number[], oldX: number[], oldY: number[]): number[] {
  return newX.map(x => {
    if (x <= oldX[0]) return oldY[0]
    if (x >= oldX[oldX.length - 1]) return oldY[oldY.length - 1]
    const i = upperBound(oldX, x) - 1
    const ratio = (x - oldX[i]) / (oldX[i + 1] - oldX[i])
    return oldY[i] + ratio * (oldY[i + 1] - oldY[i])
  })
}

function stepInterpolate(newX: number[], oldX: number[], oldY: number[]): number[] {
  return newX.map(x => oldY[Math.max(0, Math.min(oldY.length - 1, upperBound(oldX, x) - 1))])
}

function smooth(x: number[], f: number[], window: number, scale = 1, mode: 'sum' | 'avg' = 'sum'): number[] {
  const cumulative = new Array<number>(x.length).fill(0)
  for (let i = 1; i < x.length; i++) cumulative[i] = cumulative[i - 1] + f[i - 1] * (x[i] - x[i - 1])
  const integral = (q: number): number => {
    if (q <= x[0]) return 0
    if (q >= x[x.length - 1]) return cumulative[cumulative.length - 1]
    const i = upperBound(x, q) - 1
    return cumulative[i] + f[i] * (q - x[i])
  }
  return x.map(s => {
    const a = Math.max(s - window, x[0])
    const b = Math.min(s + window, x[x.length - 1])
    const value = integral(b) - integral(a)
    if (mode === 'avg') return b > a ? value / (b - a) : 0
    return scale * value
  })
}

function parseChart(initialBpm: number, rows: ChartRow[]): ParsedChart {
  if (!Number.isFinite(initialBpm) || initialBpm <= 0) throw new Error('Invalid Sparebeat BPM.')
  let bpm = initialBpm, time = 0, triplet = false, bindStart: number | null = null
  const rawNotes: Note[] = [], attackTimes: number[] = [], bindZones: Range[] = []
  const tick = (): number => 60000 / bpm / (triplet ? 6 : 4)

  for (const row of rows) {
    if (typeof row !== 'string') {
      if (row && typeof row === 'object' && typeof row.bpm === 'number' && Number.isFinite(row.bpm) && row.bpm > 0) bpm = row.bpm
      continue
    }
    for (const ch of row) {
      if (ch === '(') { triplet = true; continue }
      if (ch === ')') { triplet = false; continue }
      if (ch === ',') { time += tick(); continue }
      if (ch === '[') { if (bindStart === null) bindStart = time; continue }
      if (ch === ']') {
        if (bindStart !== null) { bindZones.push([bindStart, time]); bindStart = null }
        continue
      }
      // 1-4: normal note in lane 0-3; 5-8: attack note in the same original lane.
      if (ch >= '1' && ch <= '8') {
        const value = Number(ch), attack = value >= 5
        rawNotes.push({ k: attack ? value - 5 : value - 1, h: time, t: -1, attack })
        if (attack) attackTimes.push(time)
        continue
      }
      // a-d: long-note head.
      if (ch >= 'a' && ch <= 'd') {
        rawNotes.push({ k: ch.charCodeAt(0) - 97, h: time, t: -1, pending: true })
        continue
      }
      // e-h: matching long-note tail.
      if (ch >= 'e' && ch <= 'h') {
        const lane = ch.charCodeAt(0) - 101
        for (let i = rawNotes.length - 1; i >= 0; i--) {
          const note = rawNotes[i]
          if (note.k === lane && note.pending && note.h < time) { note.t = time; note.pending = false; break }
        }
      }
    }
    // Gap between chart rows is one 16th-note interval.
    time += tick()
  }
  if (bindStart !== null) bindZones.push([bindStart, time])

  const notes = rawNotes
    .filter(n => !n.pending)
    .map(n => ({ k: n.k, h: n.h, t: n.t, attack: n.attack }))
    .sort((a, b) => a.h - b.h || a.k - b.k)
  return { notes, attackTimes: uniqueSorted(attackTimes), attackCount: attackTimes.length, nonAttackHeadCount: notes.filter(n => !n.attack).length, bindZones }
}

function makeCorners(T: number, notes: Note[], zones: Range[]) {
  const baseSet = new Set<number>([0, T])
  const aSet = new Set<number>([0, T])
  for (const note of notes) {
    const times = note.t >= 0 ? [note.h, note.t] : [note.h]
    for (const t of times) {
      for (const v of [t, t + 501, t - 499, t + 1]) baseSet.add(v)
      for (const v of [t, t + 1000, t - 1000]) aSet.add(v)
    }
  }
  for (const [start, end] of zones) { baseSet.add(start); baseSet.add(end) }
  const base = [...baseSet].filter(t => t >= 0 && t <= T).sort((a, b) => a - b)
  const aCorners = [...aSet].filter(t => t >= 0 && t <= T).sort((a, b) => a - b)
  return { base, aCorners, all: uniqueSorted([...base, ...aCorners]) }
}

function byColumn(K: number, notes: Note[]): Note[][] {
  const columns = Array.from({ length: K }, () => [] as Note[])
  for (const note of notes) columns[note.k].push(note)
  for (const column of columns) column.sort((a, b) => a.h - b.h || a.k - b.k)
  return columns
}

function computeKeyUsage(K: number, T: number, notes: Note[], base: number[]): boolean[][] {
  const usage = Array.from({ length: K }, () => new Array<boolean>(base.length).fill(false))
  for (const note of notes) {
    const start = Math.max(note.h - 150, 0)
    const end = note.t < 0 ? note.h + 150 : Math.min(note.t + 150, T - 1)
    const left = lowerBound(base, start), right = lowerBound(base, end)
    for (let i = left; i < right; i++) usage[note.k][i] = true
  }
  return usage
}

function computeKeyUsage400(K: number, T: number, notes: Note[], base: number[]): number[][] {
  const usage = Array.from({ length: K }, () => new Array<number>(base.length).fill(0))
  for (const note of notes) {
    const start = Math.max(note.h, 0)
    const end = note.t < 0 ? note.h : Math.min(note.t, T - 1)
    const left400 = lowerBound(base, start - 400), left = lowerBound(base, start)
    const right = lowerBound(base, end), right400 = lowerBound(base, end + 400)
    const central = 3.75 + Math.min(end - start, 1500) / 150
    for (let i = left; i < right; i++) usage[note.k][i] += central
    for (let i = left400; i < left; i++) usage[note.k][i] += 3.75 - (3.75 / 400 ** 2) * (base[i] - start) ** 2
    for (let i = right; i < right400; i++) usage[note.k][i] += 3.75 - (3.75 / 400 ** 2) * Math.abs(base[i] - end) ** 2
  }
  return usage
}

function computeAnchor(K: number, usage: number[][], base: number[]): number[] {
  return base.map((_, i) => {
    const values = Array.from({ length: K }, (_, k) => usage[k][i]).filter(v => v !== 0).sort((a, b) => b - a)
    let anchor = 0
    if (values.length > 1) {
      let walk = 0, maxWalk = 0
      for (let j = 0; j < values.length - 1; j++) {
        walk += values[j] * (1 - 4 * (0.5 - values[j + 1] / values[j]) ** 2)
        maxWalk += values[j]
      }
      anchor = walk / maxWalk
    }
    return 1 + Math.min(anchor - 0.18, 5 * (anchor - 0.22) ** 3)
  })
}

function makeLNRepresentation(longNotes: Note[], T: number): LNRepresentation {
  const diff = new Map<number, number>()
  for (const note of longNotes) {
    const t0 = Math.min(note.h + 60, note.t), t1 = Math.min(note.h + 120, note.t)
    diff.set(t0, (diff.get(t0) ?? 0) + 1.3)
    diff.set(t1, (diff.get(t1) ?? 0) - 0.3)
    diff.set(note.t, (diff.get(note.t) ?? 0) - 1)
  }
  const points = uniqueSorted([0, T, ...diff.keys()])
  const values: number[] = [], cumulative = [0]
  let current = 0
  for (let i = 0; i < points.length - 1; i++) {
    current += diff.get(points[i]) ?? 0
    const value = Math.min(current, 2.5 + 0.5 * current)
    values.push(value)
    cumulative.push(cumulative[cumulative.length - 1] + (points[i + 1] - points[i]) * value)
  }
  return { points, cumulative, values }
}

function lnSum(a: number, b: number, rep: LNRepresentation): number {
  const { points, cumulative, values } = rep
  const i = Math.min(Math.max(0, upperBound(points, a) - 1), values.length - 1)
  const j = Math.min(Math.max(0, upperBound(points, b) - 1), values.length - 1)
  if (i === j) return (b - a) * values[i]
  return (points[i + 1] - a) * values[i] + (cumulative[j] - cumulative[i + 1]) + (b - points[j]) * values[j]
}

// Jbar: same-lane pressure
function computeJ(K: number, x: number, columns: Note[][], base: number[]) {
  const dks: number[][] = [], jProfiles: number[][] = []
  for (let k = 0; k < K; k++) {
    const profile = new Array<number>(base.length).fill(0)
    const deltaAt = new Array<number>(base.length).fill(1e9)
    const notes = columns[k]
    for (let j = 0; j < notes.length - 1; j++) {
      const left = lowerBound(base, notes[j].h), right = lowerBound(base, notes[j + 1].h)
      if (left >= right) continue
      const delta = 0.001 * (notes[j + 1].h - notes[j].h)
      const jackFactor = 1 - 7e-5 * (0.15 + Math.abs(delta - 0.08)) ** -4
      const value = delta ** -1 * (delta + 0.11 * x ** 0.25) ** -1 * jackFactor
      for (let i = left; i < right; i++) { profile[i] = value; deltaAt[i] = delta }
    }
    dks.push(deltaAt)
    jProfiles.push(smooth(base, profile, 500, 0.001))
  }
  const Jbar = base.map((_, i) => {
    let numerator = 0, denominator = 0
    for (let k = 0; k < K; k++) {
      const weight = 1 / dks[k][i]
      numerator += Math.max(jProfiles[k][i], 0) ** 5 * weight
      denominator += weight
    }
    return (numerator / Math.max(1e-9, denominator)) ** 0.2
  })
  return { dks, Jbar }
}

// Xbar: cross-lane pressure (Sunny Rework cross matrices for 4K and 5K)
function computeX(K: number, x: number, columns: Note[][], active: number[][], base: number[]): number[] {
  const coeff = K === 4 ? [0.175, 0.25, 0.05, 0.25, 0.175] : [0.175, 0.25, 0.175, 0.175, 0.25, 0.175]
  const Xks = Array.from({ length: K + 1 }, () => new Array<number>(base.length).fill(0))
  const fast = Array.from({ length: K + 1 }, () => new Array<number>(base.length).fill(0))

  for (let k = 0; k <= K; k++) {
    const notes = k === 0 ? columns[0] : k === K ? columns[K - 1] : [...columns[k - 1], ...columns[k]].sort((a, b) => a.h - b.h || a.k - b.k)
    for (let j = 1; j < notes.length; j++) {
      const left = lowerBound(base, notes[j - 1].h), right = lowerBound(base, notes[j].h)
      if (left >= right) continue
      const delta = 0.001 * (notes[j].h - notes[j - 1].h)
      let value = 0.16 * Math.max(x, delta) ** -2
      const activeStart = active[left], activeEnd = active[Math.min(right, active.length - 1)]
      if ((!activeStart.includes(k - 1) && !activeEnd.includes(k - 1)) || (!activeStart.includes(k) && !activeEnd.includes(k))) value *= 1 - coeff[k]
      const fastValue = Math.max(0, 0.4 * Math.max(delta, 0.06, 0.75 * x) ** -2 - 80)
      for (let i = left; i < right; i++) { Xks[k][i] = value; fast[k][i] = fastValue }
    }
  }
  const profile = base.map((_, i) => {
    let value = 0
    for (let k = 0; k <= K; k++) value += Xks[k][i] * coeff[k]
    for (let k = 0; k < K; k++) value += Math.sqrt(Math.max(0, fast[k][i] * coeff[k] * fast[k + 1][i] * coeff[k + 1]))
    return value
  })
  return smooth(base, profile, 500, 0.001)
}

// Pbar: pressing intensity
function computeP(x: number, notes: Note[], lnRep: LNRepresentation, anchor: number[], base: number[]): number[] {
  const profile = new Array<number>(base.length).fill(0)
  for (let j = 0; j < notes.length - 1; j++) {
    const leftTime = notes[j].h, rightTime = notes[j + 1].h, deltaTime = rightTime - leftTime
    if (deltaTime < 1e-9) {
      const spike = 1000 * (0.02 * (4 / x - 24)) ** 0.25
      for (let i = lowerBound(base, leftTime); i < upperBound(base, leftTime); i++) profile[i] += spike
      continue
    }
    const left = lowerBound(base, leftTime), right = lowerBound(base, rightTime)
    if (left >= right) continue
    const delta = 0.001 * deltaTime
    const lnValue = 1 + 6 * 0.001 * lnSum(leftTime, rightTime, lnRep)
    const speed = 7.5 / delta
    const streamBoost = speed > 160 && speed < 360 ? 1 + 1.7e-7 * (speed - 160) * (speed - 360) ** 2 : 1
    const offset = delta < (2 * x) / 3 ? delta - x / 2 : x / 6
    const baseIncrement = delta ** -1 * (0.08 * x ** -1 * (1 - 24 * x ** -1 * offset ** 2)) ** 0.25 * Math.max(streamBoost, lnValue)
    for (let i = left; i < right; i++) profile[i] += Math.min(baseIncrement * anchor[i], Math.max(baseIncrement, baseIncrement * 2 - 10))
  }
  return smooth(base, profile, 500, 0.001)
}

// Abar: rhythm irregularity
function computeA(K: number, active: number[][], dks: number[][], aCorners: number[], base: number[]): number[] {
  const differences = Array.from({ length: K - 1 }, () => new Array<number>(base.length).fill(0))
  for (let i = 0; i < base.length; i++) {
    const columns = active[i]
    for (let j = 0; j < columns.length - 1; j++) {
      const k0 = columns[j], k1 = columns[j + 1]
      differences[k0][i] = Math.abs(dks[k0][i] - dks[k1][i]) + 0.4 * Math.max(0, Math.max(dks[k0][i], dks[k1][i]) - 0.11)
    }
  }
  const profile = aCorners.map(time => {
    const index = Math.min(lowerBound(base, time), base.length - 1)
    let value = 1
    const columns = active[index]
    for (let j = 0; j < columns.length - 1; j++) {
      const k0 = columns[j], k1 = columns[j + 1]
      const difference = differences[k0][index], maxDelta = Math.max(dks[k0][index], dks[k1][index])
      if (difference < 0.02) value *= Math.min(0.75 + 0.5 * maxDelta, 1)
      else if (difference < 0.07) value *= Math.min(0.65 + 5 * difference + 0.5 * maxDelta, 1)
    }
    return value
  })
  return smooth(aCorners, profile, 250, 1, 'avg')
}

// Rbar: long-note release strain
function computeR(x: number, columns: Note[][], tails: Note[], base: number[]): number[] {
  const profile = new Array<number>(base.length).fill(0)
  const releaseIndex = tails.map(note => {
    const column = columns[note.k]
    const index = lowerBound(column.map(n => n.h), note.h)
    const nextHead = index + 1 < column.length ? column[index + 1].h : 1e9
    const headTiming = 0.001 * Math.abs(note.t - note.h - 80) / x
    const tailTiming = 0.001 * Math.abs(nextHead - note.t - 80) / x
    return 2 / (2 + Math.exp(-5 * (headTiming - 0.75)) + Math.exp(-5 * (tailTiming - 0.75)))
  })
  for (let i = 0; i < tails.length - 1; i++) {
    const left = lowerBound(base, tails[i].t), right = lowerBound(base, tails[i + 1].t)
    if (left >= right) continue
    const delta = 0.001 * (tails[i + 1].t - tails[i].t)
    const value = 0.08 * delta ** -0.5 * x ** -1 * (1 + 0.8 * (releaseIndex[i] + releaseIndex[i + 1]))
    for (let j = left; j < right; j++) profile[j] = value
  }
  return smooth(base, profile, 500, 0.001)
}

function computeCAndKs(notes: Note[], usage: boolean[][], base: number[]) {
  const noteTimes = notes.map(n => n.h).sort((a, b) => a - b)
  const C = base.map(time => lowerBound(noteTimes, time + 500) - lowerBound(noteTimes, time - 500))
  const Ks = base.map((_, i) => Math.max(usage.reduce((sum, column) => sum + (column[i] ? 1 : 0), 0), 1))
  return { C, Ks }
}

function weightedPercentile(values: number[], weights: number[], percentile: number): number {
  const pairs = values.map((value, i) => ({ value, weight: weights[i] })).sort((a, b) => a.value - b.value)
  const total = pairs.reduce((sum, p) => sum + p.weight, 0)
  if (total <= 0) return 1
  let acc = 0
  for (const p of pairs) {
    acc += p.weight
    if (acc / total >= percentile) return p.value
  }
  return pairs[pairs.length - 1].value
}

function aggregateSR(D: number[], C: number[], gaps: number[], notes: Note[]): number {
  const pairs = D.map((value, i) => ({ value, weight: C[i] * gaps[i] })).sort((a, b) => a.value - b.value)
  const totalWeight = pairs.reduce((sum, p) => sum + p.weight, 0)
  if (totalWeight <= 0) return 0
  let acc = 0
  const cumulativeWeights = pairs.map(p => (acc += p.weight) / totalWeight)
  const percentiles = [0.945, 0.935, 0.925, 0.915, 0.845, 0.835, 0.825, 0.815]
  const selected = percentiles.map(target => {
    const i = cumulativeWeights.findIndex(v => v >= target)
    return pairs[i < 0 ? pairs.length - 1 : i].value
  })
  const p93 = selected.slice(0, 4).reduce((a, b) => a + b, 0) / 4
  const p83 = selected.slice(4).reduce((a, b) => a + b, 0) / 4
  const weightedMean = (pairs.reduce((sum, p) => sum + p.value ** 5 * p.weight, 0) / totalWeight) ** 0.2
  let sr = 0.25 * (0.88 * p93) + 0.2 * (0.94 * p83) + 0.55 * weightedMean
  const lnAdj = 0.5 * notes.filter(n => n.t >= 0).reduce((sum, n) => sum + Math.min(n.t - n.h, 1000) / 200, 0)
  const totalNotes = notes.length + lnAdj
  sr *= totalNotes / (totalNotes + 60)
  if (sr > 9) sr = 9 + (sr - 9) / 1.2
  return sr * 0.975
}

function calculateSR(notes: Note[], zones: Range[], K: 4 | 5): number {
  if (notes.length < 2) return 0
  const T = notes.reduce((max, n) => Math.max(max, n.h, n.t >= 0 ? n.t : n.h), 0) + 1
  const { base, aCorners, all } = makeCorners(T, notes, zones)
  const columns = byColumn(K, notes)
  const longNotes = notes.filter(n => n.t >= 0)
  const tails = longNotes.slice().sort((a, b) => a.t - b.t)
  const usage = computeKeyUsage(K, T, notes, base)
  const active = base.map((_, i) => Array.from({ length: K }, (_, k) => usage[k][i] ? k : -1).filter(k => k >= 0))
  const anchor = computeAnchor(K, computeKeyUsage400(K, T, notes, base), base)
  const x0 = 0.3 * Math.sqrt((64.5 - Math.ceil(OD * 3)) / 500)
  const x = Math.min(x0, 0.6 * (x0 - 0.09) + 0.09)
  const { dks, Jbar } = computeJ(K, x, columns, base)
  const J = interpolate(all, base, Jbar)
  const X = interpolate(all, base, computeX(K, x, columns, active, base))
  const P = interpolate(all, base, computeP(x, notes, makeLNRepresentation(longNotes, T), anchor, base))
  const A = interpolate(all, aCorners, computeA(K, active, dks, aCorners, base))
  const R = interpolate(all, base, computeR(x, columns, tails, base))
  const { C, Ks } = computeCAndKs(notes, usage, base)
  const CAll = stepInterpolate(all, base, C)
  const KsAll = stepInterpolate(all, base, Ks)

  const D = all.map((_, i) => {
    const S = (0.4 * (A[i] ** (3 / KsAll[i]) * Math.min(J[i], 8 + 0.85 * J[i])) ** 1.5 + 0.6 * (A[i] ** (2 / 3) * (0.8 * P[i] + R[i] * 35 / (CAll[i] + 8))) ** 1.5) ** (2 / 3)
    const TLocal = A[i] ** (3 / KsAll[i]) * X[i] / (X[i] + S + 1)
    return 2.7 * Math.sqrt(S) * TLocal ** 1.5 + S * 0.27
  })
  const gaps = all.map((_, i) => i === 0 ? (all[1] - all[0]) / 2 : i === all.length - 1 ? (all[i] - all[i - 1]) / 2 : (all[i + 1] - all[i - 1]) / 2)

  // BindZone risk uses time-weighted 95th percentiles.
  const p95C = weightedPercentile(CAll, gaps, 0.95)
  const p95P = weightedPercentile(P, gaps, 0.95)
  const keyProfile = KsAll.map(v => (v - 1) / (K - 1))
  const p95K = weightedPercentile(keyProfile, gaps, 0.95)
  const adjustedD = D.map((value, i) => {
    if (!zones.some(([start, end]) => all[i] >= start && all[i] < end)) return value
    const risk = clamp01(0.45 * clamp01(CAll[i] / Math.max(p95C, 1e-12)) + 0.35 * clamp01(P[i] / Math.max(p95P, 1e-12)) + 0.2 * clamp01(keyProfile[i] / Math.max(p95K, 1e-12)))
    return value * (1 + BIND_ZONE_BETA * risk)
  })
  return aggregateSR(adjustedD, CAll, gaps, notes)
}

export function calculateDifficulty(chart: SparebeatChart): DifficultyResult {
  const calculateOne = (rows: ChartRow[] | undefined): DifficultyValue | null => {
    if (!rows || rows.length === 0 || rows.every(row => typeof row === 'string' && row.trim() === '')) return null
    const parsed = parseChart(chart.bpm, rows)
    if (parsed.notes.length < 2) return null
    const denom = parsed.nonAttackHeadCount + parsed.attackCount
    const attackRate = denom > 0 ? parsed.attackCount / denom : 0
    // 4K keeps notes in original lanes; 5K adds one Space-lane input per unique Attack time.
    const notes4 = parsed.notes.map(n => ({ ...n }))
    const notes5 = [...parsed.notes.map(n => ({ ...n })), ...parsed.attackTimes.map(time => ({ k: 4, h: time, t: -1, attack: true }))].sort((a, b) => a.h - b.h || a.k - b.k)
    const nativeSR = (1 - attackRate) * calculateSR(notes4, parsed.bindZones, 4) + attackRate * calculateSR(notes5, parsed.bindZones, 5)
    const noteCount = parsed.notes.length + parsed.notes.filter(n => n.t >= 0).length
    return { nativeSR, acspbSR: Math.trunc(2 * 3.5 * nativeSR) / 2, noteCount, attackCount: parsed.attackCount }
  }
  return { easy: calculateOne(chart.map.easy), medium: calculateOne(chart.map.normal), hard: calculateOne(chart.map.hard) }
}
