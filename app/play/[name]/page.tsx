import { notFound } from 'next/navigation'
import { createMetadata } from '../../../components/head'
import Player from '../../../components/player'
import { getChartWithSR, listMapNames } from '../../../utils/maps'
import { PageOwner } from '../../../utils/useOwner'

export const dynamicParams = false

export function generateStaticParams() {
  return listMapNames('main').map(name => ({ name }))
}

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }) {
  const name = decodeURIComponent((await params).name)
  const mapData = getChartWithSR('main', name)
  return createMetadata(PageOwner.AC, mapData?.title)
}

export default async function Playground({ params }: { params: Promise<{ name: string }> }) {
  const name = decodeURIComponent((await params).name)
  const mapData = getChartWithSR('main', name)
  if (!mapData) notFound()
  return <Player name={name} title={mapData.title ?? name} folder="main" backHref="/" />
}
