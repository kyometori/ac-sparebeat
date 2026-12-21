import Link from 'next/link'
import styles from '../../styles/Home.module.css'
import { createMetadata } from '../../components/head'
import { PageOwner } from '../../utils/useOwner'
import { readdirSync } from 'fs'
import { compareDiff } from '../../utils/mapDiffCompare'
import type { MapData } from '../../utils/mapType'

export const metadata = createMetadata(PageOwner.MeowRim)

async function getMaps(): Promise<Array<MapData>> {
  const mapNames = readdirSync('./public/maps/mrsr').filter(file => file.endsWith('.json')).map(n => n.slice(0, -5))
  const mapData: Array<MapData> = []

  for (const mapName of mapNames) {
    const { default: map } = await import(`../../public/maps/mrsr/${mapName}.json`)

    mapData.push({
      name: mapName,
      title: map.title,
      artist: map.artist,
      level: map.level,
      in: map.in ?? false
    })
  }

  return mapData.sort((a, b) => compareDiff(a.level, b.level))
}

export default async function Home() {
  const data = await getMaps()

  return (
    <>
      <h1>Maps</h1>
      <table className={styles.list}>
        <thead>
          <tr><th>Title</th><th>Artist</th><th>Easy</th><th>Normal</th><th>Hard</th></tr>
        </thead>
        <tbody>
        {
          data.map((d) => (
            <tr key={d.name} className={d.in ? styles.in : ''}>
              <td><Link href={`/mrsr/play/${d.name}`}>{d.title}</Link></td>
              <td>{d.artist}</td>
              <td>{d.level.easy || "-"}</td>
              <td>{d.level.normal || "-"}</td>
              <td>{d.level.hard || "-"}</td>
            </tr>
          ))
        }
        </tbody>
      </table>
    </>
  )
}
