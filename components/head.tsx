import type { Metadata } from 'next'
import { PageOwner } from '../utils/useOwner'

export function createMetadata(
  owner: PageOwner,
  pageTitle?: string,
  description = `${PageOwner[owner]} Sparebeat Room`
): Metadata {
  const title = `${PageOwner[owner]} Sparebeat Room｜${pageTitle ?? 'Home'}`

  return {
    title,
    authors: [{ name: 'AC0xRPFS001' }],
    description,
    keywords: ['AC', 'Sparebeat'],
    openGraph: {
      title,
      description,
      type: 'website',
      url: 'http://acspb.vercel.app',
    },
    twitter: {
      card: 'summary',
      title,
      description,
    },
    other: {
      'twitter:url': 'http://acspb.vercel.app',
    },
  }
}
