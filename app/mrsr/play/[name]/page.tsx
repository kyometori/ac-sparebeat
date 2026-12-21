import { readdirSync } from 'fs'
import { createMetadata } from '../../../../components/head'
import Player from '../../../../components/player'
import { PageOwner } from '../../../../utils/useOwner'

export const dynamicParams = false

export function generateStaticParams() {
  return readdirSync('./public/maps/mrsr')
    .filter(file => file.endsWith('.json'))
    .map(mapName => ({ name: mapName.slice(0, -5) }))
}

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }) {
  const name = decodeURIComponent((await params).name)
  const { default: mapData } = await import(`../../../../public/maps/mrsr/${name}.json`)
  return createMetadata(PageOwner.MeowRim, mapData.title)
}

export default async function Playground({ params }: { params: Promise<{ name: string }> }) {
  const name = decodeURIComponent((await params).name)
  const { default: mapData } = await import(`../../../../public/maps/mrsr/${name}.json`)

  return <Player name={name} title={mapData.title} folder="mrsr" backHref="/mrsr" />
}
