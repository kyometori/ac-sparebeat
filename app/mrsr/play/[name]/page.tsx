import { notFound } from 'next/navigation'
import { createMetadata } from '../../../../components/head'
import Player from '../../../../components/player'
import { getChartWithSR, listMapNames } from '../../../../utils/maps'
import { PageOwner } from '../../../../utils/useOwner'

export const dynamicParams = false

export function generateStaticParams() {
  return listMapNames('mrsr').map(name => ({ name }))
}

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }) {
  const name = decodeURIComponent((await params).name)
  const mapData = getChartWithSR('mrsr', name)
  return createMetadata(PageOwner.MeowRim, mapData?.title)
}

export default async function Playground({ params }: { params: Promise<{ name: string }> }) {
  const name = decodeURIComponent((await params).name)
  const mapData = getChartWithSR('mrsr', name)
  if (!mapData) notFound()
  return <Player name={name} title={mapData.title ?? name} folder="mrsr" backHref="/mrsr" />
}
