import { createHash } from 'crypto'
import { existsSync, readdirSync, readFileSync } from 'fs'
import path from 'path'
import { compareDiff } from './mapDiffCompare'
import type { MapData, MapDiffData } from './mapType'
import { calculateDifficulty, type DifficultyResult, type DifficultyValue, type SparebeatChart } from './sr'

export type MapFolder = 'main' | 'mrsr'
export const isMapFolder = (folder: string): folder is MapFolder => folder === 'main' || folder === 'mrsr'
export const isHiddenMap = (name: string): boolean => name.startsWith('$')

export interface RatingChartOption {
  id: string
  folder: MapFolder
  name: string
  title: string
  artist: string
  diff: 'easy' | 'normal' | 'hard'
  label: string
  hash: string
  nativeSR: number
  acspbSR: number
  noteCount: number
  attackCount: number
}

const MAPS_DIR = path.join(process.cwd(), 'maps')
// shortcut: in-memory hash cache resets on server restart; persist to a JSON file if cold starts get slow.
const srCache = new Map<string, DifficultyResult>()

const formatLevel = (d: DifficultyValue | null): string =>
  d === null ? '-' : Number.isInteger(d.acspbSR) ? String(d.acspbSR) : `${Math.trunc(d.acspbSR)}+`

const toLevelData = (sr: DifficultyResult): MapDiffData => ({
  easy: formatLevel(sr.easy),
  normal: formatLevel(sr.medium),
  hard: formatLevel(sr.hard),
})

const isSafeName = (name: string): boolean =>
  !!name && !name.includes('/') && !name.includes('\\') && !name.includes('\0') && name !== '.' && name !== '..'

function getOrComputeSR(raw: Buffer, chart: SparebeatChart): DifficultyResult {
  const hash = createHash('sha256').update(raw).digest('hex')
  let sr = srCache.get(hash)
  if (!sr) {
    sr = calculateDifficulty(chart)
    srCache.set(hash, sr)
  }
  return sr
}

export function listMapNames(folder: MapFolder): string[] {
  return readdirSync(path.join(MAPS_DIR, folder)).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5))
}

export function getChartWithSR(folder: MapFolder, name: string): (SparebeatChart & { level: MapDiffData; in?: boolean }) | null {
  if (!isSafeName(name)) return null
  const filePath = path.join(MAPS_DIR, folder, `${name}.json`)
  if (!existsSync(filePath)) return null
  const raw = readFileSync(filePath)
  const chart = JSON.parse(raw.toString('utf8')) as SparebeatChart & { level: MapDiffData; in?: boolean }
  if (isHiddenMap(name)) return chart
  return { ...chart, level: toLevelData(getOrComputeSR(raw, chart)) }
}

export function getRatingOptions(): RatingChartOption[] {
  const options: RatingChartOption[] = []
  const diffs = [['easy', 'easy'], ['normal', 'medium'], ['hard', 'hard']] as const
  for (const folder of ['main', 'mrsr'] as const) {
    for (const name of listMapNames(folder)) {
      if (isHiddenMap(name)) continue
      const filePath = path.join(MAPS_DIR, folder, `${name}.json`)
      if (!existsSync(filePath)) continue
      const raw = readFileSync(filePath)
      const chart = JSON.parse(raw.toString('utf8')) as SparebeatChart & { level: MapDiffData }
      const sr = getOrComputeSR(raw, chart)
      for (const [diff, key] of diffs) {
        const d = sr[key]
        if (!d) continue
        options.push({
          id: `${folder}/${name}:${diff}`,
          folder,
          name,
          title: chart.title ?? name,
          artist: chart.artist ?? '',
          diff,
          label: formatLevel(d),
          hash: createHash('sha256').update(JSON.stringify(chart.map[diff] ?? [])).digest('hex'),
          nativeSR: d.nativeSR,
          acspbSR: d.acspbSR,
          noteCount: d.noteCount,
          attackCount: d.attackCount,
        })
      }
    }
  }
  return options.sort((a, b) => a.acspbSR - b.acspbSR || a.title.localeCompare(b.title))
}

export function getMaps(folder: MapFolder): MapData[] {
  const result: MapData[] = []
  for (const name of listMapNames(folder)) {
    if (isHiddenMap(name)) continue
    const chart = getChartWithSR(folder, name)
    if (chart) result.push({ name, title: chart.title ?? name, artist: chart.artist ?? '', level: chart.level, in: chart.in ?? false })
  }
  return result.sort((a, b) => compareDiff(a.level, b.level))
}

export function getTrackPath(folder: MapFolder, name: string): string | null {
  if (!isSafeName(name)) return null
  const filePath = path.join(MAPS_DIR, folder, `${name}.mp3`)
  return existsSync(filePath) ? filePath : null
}
