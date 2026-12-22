'use client'

import { useEffect, useMemo, useState } from 'react'
import styles from '../../styles/Rating.module.css'
import type { RatingChartOption } from '../../utils/maps'
import { ALPHA, BETA, GAMMA, MAX_SCORE, calculatePR, calculateRanking, type PRResult, type RatingRecord } from '../../utils/pr'

const STORAGE_KEY = 'acspb-rating-records'

const fmt = (n: number | null, digits = 4): string => (n === null || !Number.isFinite(n) ? '—' : n.toFixed(digits))

const toNonNeg = (raw: string): number => {
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 ? n : 0
}

function loadRecords(): RatingRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveRecords(records: RatingRecord[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records))
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export default function RatingCalculator({ options }: { options: RatingChartOption[] }) {
  const [selectedId, setSelectedId] = useState(options[0]?.id ?? '')
  const [score, setScore] = useState('')
  const [just, setJust] = useState('')
  const [rush, setRush] = useState('')
  const [cool, setCool] = useState('')
  const [miss, setMiss] = useState('')
  const [hide, setHide] = useState(true)
  const [records, setRecords] = useState<RatingRecord[]>([])
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [status, setStatus] = useState('')

  useEffect(() => {
    setRecords(loadRecords())
  }, [])

  const optionMap = useMemo(() => new Map(options.map(o => [o.id, o])), [options])
  const selected = optionMap.get(selectedId) ?? options[0]

  const result = useMemo(() => {
    if (!selected) return null
    return calculatePR(selected, {
      score: toNonNeg(score),
      just: toNonNeg(just),
      rush: toNonNeg(rush),
      cool: toNonNeg(cool),
      miss: toNonNeg(miss)
    })
  }, [selected, just, rush, cool, miss, score])

  const { ranked, totalRating } = useMemo(
    () => calculateRanking(records, optionMap),
    [records, optionMap],
  )

  const canAdd = !!selected && !!result && (result.S > 0 || result.judged > 0)

  const handleAdd = () => {
    if (!selected || !result || !canAdd) return
    const nextRecord: RatingRecord = {
      id: selected.id,
      chartHash: selected.hash,
      score: result.S,
      just: result.J,
      rush: result.R,
      cool: result.C,
      miss: result.M,
    }
    const existing = records.find(r => r.id === selected.id)
    let next: RatingRecord[]
    if (!existing) {
      next = [...records, nextRecord]
      setStatus('Record added')
    } else if (existing.chartHash !== selected.hash) {
      next = records.map(r => (r.id === selected.id ? nextRecord : r))
      setStatus('Chart changed, previous record overwritten')
    } else {
      const { rating: prevRating } = calculatePR(selected, existing)
      if (result.rating > prevRating) {
        next = records.map(r => (r.id === selected.id ? nextRecord : r))
        setStatus('New best recorded')
      } else {
        setStatus('Not a new best')
        return
      }
    }
    setRecords(next)
    saveRecords(next)
  }

  const handleDelete = (id: string) => {
    const next = records.filter(r => r.id !== id)
    setRecords(next)
    saveRecords(next)
    if (expandedId === id) setExpandedId(null)
  }

  const handleClearAll = () => {
    if (!window.confirm('Clear all records?')) return
    setRecords([])
    saveRecords([])
    setExpandedId(null)
    setStatus('All records cleared')
  }

  const grouped = useMemo(() => {
    const map = new Map<string, RatingChartOption[]>()
    for (const o of options) {
      const list = map.get(o.folder) ?? []
      list.push(o)
      map.set(o.folder, list)
    }
    return [...map.entries()]
  }, [options])

  return (
    <>
      <h1>Rating Calculator</h1>

      <section className={styles.panel}>
        <div className={styles.chartRow}>
          <label htmlFor="rating-chart">Chart</label>
          <select id="rating-chart" value={selected?.id ?? ''} onChange={e => setSelectedId(e.target.value)}>
            {grouped.map(([folder, items]) => (
              <optgroup key={folder} label={folder}>
                {items.map(o => (
                  <option key={o.id} value={o.id}>
                    {o.title} [{o.diff.toUpperCase()}] — Lv.{o.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {selected && (
            <span className={styles.chartMeta}>
              Lv.{selected.label} · N={selected.noteCount} · A={selected.attackCount}
            </span>
          )}
        </div>

        <IntField label="Score (S)" value={score} onChange={setScore} placeholder="0 – 1000000" max={MAX_SCORE} />

        <div className={styles.judgeRow}>
          <IntField label="Just (J)" value={just} onChange={setJust} />
          <IntField label="Rush (R)" value={rush} onChange={setRush} />
          <IntField label="Cool (C)" value={cool} onChange={setCool} />
          <IntField label="Miss (M)" value={miss} onChange={setMiss} />
        </div>

        {result && (
          <div className={styles.hint}>
            Total judged (J+R+C+M): {result.judged} / {result.N}
            {result.B > 0 ? ` · B=${result.B} (Bind Zone)` : ''}
          </div>
        )}
      </section>

      <div id={styles.show}>Your Rating: {fmt(result?.rating ?? null, 3)}</div>

      <div className={styles.actionRow}>
        <button type="button" className={styles.addBtn} onClick={handleAdd} disabled={!canAdd}>Add</button>
        {status && <span className={styles.status}>{status}</span>}
      </div>

      <h2 id={styles['detail-button']} onClick={() => setHide(h => !h)}>
        {hide ? '▲' : '▼'} Details {hide ? '▲' : '▼'}
      </h2>

      {result && selected && (
        <div id={styles.detail} style={{ display: hide ? 'none' : 'inherit' }}>
          <table id={styles['detail-table']}>
            <thead>
              <tr><th>Item</th><th>Value</th></tr>
            </thead>
            <tbody>
              <tr><td>SR</td><td>{fmt(selected.nativeSR, 4)}</td></tr>
              <tr><td>Quantized Difficulty</td><td>{selected.label}</td></tr>
              <tr><td>N (notes incl. Hold/End/Attack)</td><td>{result.N}</td></tr>
              <tr><td>A (Attack notes)</td><td>{result.A}</td></tr>
              <tr><td>B = max(0, J + R + C + M − N)</td><td>{result.B}</td></tr>
              <tr><td>D = N + A + B</td><td>{result.D}</td></tr>
              <tr><td>P = 1,000,000 / D</td><td>{fmt(result.P, 2)}</td></tr>
              <tr><td>G = J + 0.5R + 0.5C</td><td>{fmt(result.G, 2)}</td></tr>
              <tr><td>H = S / P − G</td><td>{fmt(result.H, 1)}</td></tr>
              <tr><td>JQ = G / N</td><td>{fmt(result.JQ, 4)}</td></tr>
              <tr><td>AQ = H / A</td><td>{result.AQ === null ? '— (A = 0)' : fmt(result.AQ, 4)}</td></tr>
              <tr><td>Q = {result.A > 0 ? `${ALPHA}·JQ + ${BETA}·AQ` : 'JQ'}</td><td>{fmt(result.Q, 4)}</td></tr>
              <tr><td>Rating = SR · Q^{GAMMA}</td><td>{fmt(result.rating, 4)}</td></tr>
            </tbody>
          </table>
          <p className={styles.formula}>
            B = max(0, J + R + C + M − N) · D = N + A + B · P = 1,000,000 / D · G = J + 0.5R + 0.5C · H = round₀.₅(S / P − G)<br />
            JQ = G / N · AQ = H / A (when A &gt; 0) · Q = {result.A > 0 ? `${ALPHA}·JQ + ${BETA}·AQ` : 'JQ'} · Rating = SR · Q^{GAMMA}
          </p>
        </div>
      )}

      <section className={styles.totalSection}>
        <div className={styles.totalHeader}>
          <h2>Total Rating: {fmt(totalRating, 3)}</h2>
          {records.length > 0 && (
            <button type="button" className={styles.rowBtn} onClick={handleClearAll}>Clear All</button>
          )}
        </div>
        {ranked.length === 0 ? (
          <p className={styles.empty}>No records yet</p>
        ) : (
          <table className={styles.recordTable}>
            <thead>
              <tr>
                <th>#</th>
                <th>Chart</th>
                <th>Rating</th>
                <th>Weight</th>
                <th>Weighted</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map(({ record, option, calc, rank, weight, weighted }) => {
                const isExpanded = expandedId === record.id
                return (
                  <RecordRow
                    key={record.id}
                    rank={rank}
                    record={record}
                    option={option}
                    calc={calc}
                    weight={weight}
                    weighted={weighted}
                    isExpanded={isExpanded}
                    onToggle={() => setExpandedId(isExpanded ? null : record.id)}
                    onDelete={() => handleDelete(record.id)}
                  />
                )
              })}
            </tbody>
          </table>
        )}
      </section>
    </>
  )
}

interface RecordRowProps {
  rank: number
  record: RatingRecord
  option: RatingChartOption
  calc: PRResult
  weight: number
  weighted: number
  isExpanded: boolean
  onToggle: () => void
  onDelete: () => void
}

function RecordRow({ rank, record, option, calc, weight, weighted, isExpanded, onToggle, onDelete }: RecordRowProps) {
  const diffLabel = option.diff[0].toUpperCase() + option.diff.slice(1)
  return (
    <>
      <tr>
        <td>{rank}</td>
        <td className={styles.chartCell}>
          {option.title} [{diffLabel}] {option.label}
        </td>
        <td>{fmt(calc.rating, 3)}</td>
        <td>{fmt(weight, 3)}</td>
        <td>{fmt(weighted, 3)}</td>
        <td className={styles.actionCell}>
          <button type="button" className={styles.rowBtn} onClick={onToggle}>
            {isExpanded ? 'Hide' : 'Details'}
          </button>
          <button type="button" className={styles.rowBtn} onClick={onDelete}>Delete</button>
        </td>
      </tr>
      {isExpanded && (
        <tr className={styles.detailRow}>
          <td colSpan={6}>
            SR: {fmt(option.nativeSR, 4)} · 
            Score: {record.score}
            &nbsp;·&nbsp;Just: {record.just}
            &nbsp;·&nbsp;Rush: {record.rush}
            &nbsp;·&nbsp;Cool: {record.cool}
            &nbsp;·&nbsp;Miss: {record.miss}<br />
            Judgement Quality: {fmt(calc.JQ)}
            &nbsp;·&nbsp;Attack Qulity: {fmt(calc.AQ)}
            &nbsp;·&nbsp;Achieved: {fmt(option.nativeSR > 0 ? (calc.rating / option.nativeSR) * 100 : null, 2)}% 
          </td>
        </tr>
      )}
    </>
  )
}

interface IntFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  max?: number
}

function IntField({ label, value, onChange, placeholder = '0', max }: IntFieldProps) {
  const handleChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '')
    if (!digits) { onChange(''); return }
    const n = Number(digits)
    onChange(max !== undefined && n > max ? String(max) : String(n))
  }
  return (
    <label className={styles.field}>
      <span>{label}</span>
      <input
        type="text"
        inputMode="numeric"
        placeholder={placeholder}
        value={value}
        onFocus={e => e.target.select()}
        onChange={e => handleChange(e.target.value)}
      />
    </label>
  )
}
