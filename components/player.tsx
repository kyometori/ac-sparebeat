'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import styles from '../styles/Play.module.css'
import { useScript } from '../utils/useScript'

interface PlayerProps {
  name: string
  title: string
  folder: 'main' | 'mrsr'
  backHref: string
}

export default function Player({ name, title, folder, backHref }: PlayerProps) {
  useScript('https://sparebeat.com/embed/api.js', () => {
    const encoded = encodeURIComponent(name)
    // @ts-ignore
    window.Sparebeat.load(`/api/maps/${folder}/${encoded}/chart`, `/api/maps/${folder}/${encoded}/track`)
  })

  useEffect(() => {
    document.getElementById('sparebeat')!.style.height = window.outerWidth < 990 ? '1280px' : '640px'
  }, [])

  return (
    <>
      <h1>{title}</h1>
      <iframe id="sparebeat" width="960" src="https://sparebeat.com/embed/" style={{ border: 'none' }} />
      <Link href={backHref}><span id={styles.back}>Back</span></Link>
    </>
  )
}
