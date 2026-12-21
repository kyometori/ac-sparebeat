import { NextResponse } from 'next/server'
import { getMaps, isMapFolder } from '../../../../utils/maps'

export async function GET(_req: Request, { params }: { params: Promise<{ folder: string }> }) {
  const { folder } = await params
  if (!isMapFolder(folder)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(getMaps(folder))
}
