import Link from 'next/link'
import styles from '../../styles/Home.module.css'
import { createMetadata } from '../../components/head'
import { PageOwner } from '../../utils/useOwner'
import { getMaps } from '../../utils/maps'

export const metadata = createMetadata(PageOwner.MeowRim)

export default function Home() {
  const data = getMaps('mrsr')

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
