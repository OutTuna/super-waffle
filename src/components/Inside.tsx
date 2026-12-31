import { useEffect, useState } from 'react'
import type { Content } from '../vault'
import empty from '../assets/corridor-empty.webp'
import someone from '../assets/corridor-night.webp'
import Stage from './Stage'
import { Noise, Viewfinder } from './Tape'

export default function Inside({
  content,
  charge,
}: {
  content: Content
  charge: () => number
}) {
  const [copied, setCopied] = useState('')
  const [burst, setBurst] = useState(true)
  const [watched, setWatched] = useState(false)

  // The picture breaks up now and then. Sometimes it comes back different.
  useEffect(() => {
    const timers: number[] = []
    const later = (run: () => void, delay: number) =>
      timers.push(window.setTimeout(run, delay))
    later(() => setBurst(false), 350)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      return () => timers.forEach(clearTimeout)
    const cut = (there: boolean) => {
      setBurst(true)
      later(() => setWatched(there), 120)
      later(() => setBurst(false), 240)
      later(() => cut(!there), there ? 3500 : 9000 + Math.random() * 9000)
    }
    later(() => cut(true), 7000)
    return () => timers.forEach(clearTimeout)
  }, [])

  // Discord has no public link for a username, so that one is copied while
  // Discord opens.
  async function copy(handle: string) {
    try {
      await navigator.clipboard.writeText(handle)
      setCopied(handle)
      window.setTimeout(() => setCopied(''), 2500)
    } catch {
      /* The handle is still on screen to copy by hand. */
    }
  }

  return (
    <main className="inside">
      <Stage place="corridor" someone={watched}>
        <div className="scene" style={{ backgroundImage: `url(${empty})` }} />
        <div
          className={`scene someone ${watched ? 'there' : ''}`}
          style={{ backgroundImage: `url(${someone})` }}
        />
      </Stage>
      <Noise burst={burst} />
      <Viewfinder charge={charge} />
      <div className="card">
        <img src={content.avatar} alt="" width={176} height={176} />
        <h1>{content.caption}</h1>
        <ul>
          {content.links.map((link) => (
            <li key={link.name}>
              <a
                href={link.href}
                target="_blank"
                rel="noreferrer"
                onClick={link.copy ? () => copy(link.handle) : undefined}
              >
                <span>{link.name}</span>
                <span aria-live="polite">
                  {copied === link.handle ? 'copied' : link.handle}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </main>
  )
}
