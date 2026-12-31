import { useEffect, useRef, useState, type ReactNode } from 'react'
import { preload, start, type Place, type Running } from '../film'

/**
 * The living picture of a place. `children` is the still one shown instead
 * where WebGL is missing, too slow, or the visitor asked for less motion.
 */
export default function Stage({
  place,
  seen = false,
  someone = false,
  children,
}: {
  place: Place
  seen?: boolean
  someone?: boolean
  children: ReactNode
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const running = useRef<Running | null>(null)
  const [mode, setMode] = useState<'loading' | 'live' | 'still'>(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'still'
      : 'loading',
  )
  const still = mode === 'still'
  const wanted = useRef(someone)

  useEffect(() => {
    if (still) return
    const leaving = new AbortController()
    const giveUp = () => !leaving.signal.aborted && setMode('still')
    const node = canvas.current!
    node.addEventListener('webglcontextlost', giveUp)
    start(node, place, giveUp, leaving.signal)
      .then((film) => {
        running.current = film
        film.someone(wanted.current)
        setMode('live')
        if (place === 'asylum') preload('corridor')
      })
      .catch((error) => {
        if (leaving.signal.aborted) return
        console.warn(error)
        giveUp()
      })
    return () => {
      leaving.abort()
      node.removeEventListener('webglcontextlost', giveUp)
      running.current?.dispose()
      running.current = null
    }
  }, [place, still])

  useEffect(() => {
    if (seen) running.current?.reveal(260)
  }, [seen])
  useEffect(() => {
    wanted.current = someone
    running.current?.someone(someone)
  }, [someone])

  if (still) return <>{children}</>
  return <canvas ref={canvas} className={`stage ${mode}`} aria-hidden="true" />
}
