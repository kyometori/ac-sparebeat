import { NextResponse } from 'next/server'
import { getChartWithSR, isMapFolder } from '../../../../../../utils/maps'

export async function GET(_req: Request, { params }: { params: Promise<{ folder: string; name: string }> }) {
  const { folder, name: rawName } = await params
  if (!isMapFolder(folder)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const chart = getChartWithSR(folder, decodeURIComponent(rawName))
  if (!chart) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(chart)
}
