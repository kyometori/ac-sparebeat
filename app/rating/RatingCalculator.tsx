'use client'

import { useMemo, useState } from 'react'
import styles from '../../styles/Rating.module.css'
import type { RatingChartOption } from '../../utils/maps'

const MAX_SCORE = 1_000_000
const ALPHA = 0.8
const BETA = 0.2
const GAMMA = 3

const fmt = (n: number | null, digits = 4): string => (n === null || !Number.isFinite(n) ? '—' : n.toFixed(digits))

const toNonNeg = (raw: string): number => {
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 ? n : 0
}

export default function RatingCalculator({ options }: { options: RatingChartOption[] }) {
  const [selectedId, setSelectedId] = useState(options[0]?.id ?? '')
  const [score, setScore] = useState('')
  const [just, setJust] = useState('')
  const [rush, setRush] = useState('')
  const [cool, setCool] = useState('')
  const [miss, setMiss] = useState('')
  const [hide, setHide] = useState(true)

  const selected = options.find(o => o.id === selectedId) ?? options[0]

  const result = useMemo(() => {
    if (!selected) return null
    const N = selected.noteCount
    const A = selected.attackCount
    const J = toNonNeg(just)
    const R = toNonNeg(rush)
    const C = toNonNeg(cool)
    const M = toNonNeg(miss)
    const S = Math.min(MAX_SCORE, toNonNeg(score))

    const judged = J + R + C + M
    const B = Math.max(0, judged - N)
    const D = N + A + B
    const P = D > 0 ? MAX_SCORE / D : 0
    const G = J + 0.5 * R + 0.5 * C
    // Score is rounded to an integer in-game; snap H to 0.5 units to remove 1/P precision noise.
    const H = P > 0 ? Math.round((S / P - G) * 2) / 2 : 0
    const JQ = N > 0 ? G / N : 0
    const AQ = A > 0 ? H / A : null
    const Q = Math.max(0, AQ !== null ? ALPHA * JQ + BETA * AQ : JQ)
    const rating = selected.nativeSR * Q ** GAMMA

    return { N, A, B, J, R, C, M, S, D, P, G, H, JQ, AQ, Q, rating, judged }
  }, [selected, just, rush, cool, miss, score])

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
            JQ = G / N · AQ = H / A (when A &gt; 0) · Q = {result.A > 0 ? `${ALPHA}·JQ + ${BETA}·AQ` : 'JQ'} · Rating = R · Q^{GAMMA}
          </p>
        </div>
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
