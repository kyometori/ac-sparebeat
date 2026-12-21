import { readFileSync } from 'fs'
import { NextResponse } from 'next/server'
import { getTrackPath, isMapFolder } from '../../../../../../utils/maps'

export async function GET(req: Request, { params }: { params: Promise<{ folder: string; name: string }> }) {
  const { folder, name: rawName } = await params
  if (!isMapFolder(folder)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const filePath = getTrackPath(folder, decodeURIComponent(rawName))
  if (!filePath) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const data = readFileSync(filePath)
  const total = data.length
  const range = req.headers.get('range')
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim())
    const start = match?.[1] ? Number(match[1]) : 0
    const end = match?.[2] ? Math.min(Number(match[2]), total - 1) : total - 1
    if (!match || !Number.isInteger(start) || !Number.isInteger(end) || start > end || start >= total) {
      return new NextResponse(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } })
    }
    return new NextResponse(data.subarray(start, end + 1), {
      status: 206,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Accept-Ranges': 'bytes',
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Content-Length': String(end - start + 1),
      },
    })
  }
  return new NextResponse(data, {
    headers: { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Content-Length': String(total) },
  })
}
