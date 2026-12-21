'use client'

import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { useOwner, PageOwner } from '../utils/useOwner'
import { ReactNode } from 'react'

export const Layout = ({ children }: { children: ReactNode }) => {
  const pathname = usePathname()
  const owner = useOwner(pathname)

	return (
		<>
      <div id="title"><h1>{PageOwner[owner]} Sparebeat Room</h1></div>

      <div className="nav">
        {
          owner === PageOwner.AC ?  <MainHeaderNav /> 
            : <MrsrHeaderNav />
        }
      </div>

      <div className="main">
      	{children}

        <div style={{ height: '200px' }} />
      </div>
    </>
	)
}

function MainHeaderNav() {
  return (
    <ul>
      <Link href="/"><li>Main Page</li></Link>
      <Link href="/rating"><li>Rating</li></Link>
      <Link href="/mrsr" id="friend"><li>MeowRim</li></Link>
    </ul>
  )
}

function MrsrHeaderNav() {
  return (
    <ul>
      <Link href="/mrsr"><li>Main Page</li></Link>
      <Link href="/rating"><li>Rating</li></Link>
      <Link href="/" id="friend"><li>AC</li></Link>
    </ul>
  )
}
