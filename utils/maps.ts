import { createHash } from 'crypto'
import { existsSync, readdirSync, readFileSync } from 'fs'
import path from 'path'
import { compareDiff } from './mapDiffCompare'
import type { MapData, MapDiffData } from './mapType'
import { calculateDifficulty, type DifficultyValue, type SparebeatChart } from './sr'

export type MapFolder = 'main' | 'mrsr'
export const isMapFolder = (folder: string): folder is MapFolder => folder === 'main' || folder === 'mrsr'
export const isHiddenMap = (name: string): boolean => name.startsWith('$')

const MAPS_DIR = path.join(process.cwd(), 'maps')
// shortcut: in-memory hash cache resets on server restart; persist to a JSON file if cold starts get slow.
const srCache = new Map<string, { hash: string; level: MapDiffData }>()

const formatLevel = (d: DifficultyValue | null): string =>
  d === null ? '-' : Number.isInteger(d.acspbSR) ? String(d.acspbSR) : `${Math.trunc(d.acspbSR)}+`

const isSafeName = (name: string): boolean =>
  !!name && !name.includes('/') && !name.includes('\\') && !name.includes('\0') && name !== '.' && name !== '..'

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
  const hash = createHash('sha256').update(raw).digest('hex')
  const key = `${folder}/${name}`
  const cached = srCache.get(key)
  let level: MapDiffData
  if (cached?.hash === hash) {
    level = cached.level
  } else {
    const sr = calculateDifficulty(chart)
    level = { easy: formatLevel(sr.easy), normal: formatLevel(sr.medium), hard: formatLevel(sr.hard) }
    srCache.set(key, { hash, level })
  }
  return { ...chart, level }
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
