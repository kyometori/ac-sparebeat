import type { ReactNode } from 'react'
import { createMetadata } from '../../components/head'
import { PageOwner } from '../../utils/useOwner'

export const metadata = createMetadata(PageOwner.AC, 'Rating Calculator')

export default function RatingLayout({ children }: { children: ReactNode }) {
  return children
}
