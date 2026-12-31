import { useEffect, useRef, useState, type FormEvent } from 'react'
import { unlock, type Content } from '../vault'
import { mark } from '../mark.json'
import day from '../assets/asylum-day.webp'
import night from '../assets/asylum-night.webp'
import Stage from './Stage'
import { Noise, Viewfinder } from './Tape'

// The same view as two pictures, for when the 3D one cannot run.
function Still() {
  const sight = useRef<HTMLDivElement>(null)

  // Night vision only reaches where the camera points: at the cursor, or
  // sweeping the building by itself until there is one.
  useEffect(() => {
    let aim = { x: 0.5, y: 0.3 }
    let at = { ...aim }
    let led = false
    let frame = 0
    const place = () => {
      sight.current?.style.setProperty('--x', `${at.x * 100}%`)
      sight.current?.style.setProperty('--y', `${at.y * 100}%`)
    }
    const follow = (event: PointerEvent) => {
      led = true
      aim = {
        x: event.clientX / window.innerWidth,
        y: event.clientY / window.innerHeight,
      }
    }
    const step = (now: number) => {
      if (!led)
        aim = {
          x: 0.5 + 0.3 * Math.sin(now / 2900),
          y: 0.36 + 0.16 * Math.sin(now / 1900),
        }
      at = { x: at.x + (aim.x - at.x) * 0.09, y: at.y + (aim.y - at.y) * 0.09 }
      place()
      frame = requestAnimationFrame(step)
    }
    place()
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    window.addEventListener('pointermove', follow, { passive: true })
    window.addEventListener('pointerdown', follow, { passive: true })
    frame = requestAnimationFrame(step)
    return () => {
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('pointerdown', follow)
      cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <>
      <div className="scene day" style={{ backgroundImage: `url(${day})` }} />
      <div
        ref={sight}
        className="scene night"
        style={{ backgroundImage: `url(${night})` }}
      />
    </>
  )
}

export default function Gate({ onOpen }: { onOpen: (content: Content) => void }) {
  const [phrase, setPhrase] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'wrong' | 'open'>('idle')
  const [misses, setMisses] = useState(0)
  const [flash, setFlash] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!phrase.trim() || state === 'busy' || state === 'open') return
    setState('busy')
    const content = await unlock(phrase).catch(() => null)
    if (content) {
      setState('open')
      window.setTimeout(() => onOpen(content), 700)
      return
    }
    setPhrase('')
    setState('wrong')
    setMisses((count) => count + 1)
    setFlash(true)
    window.setTimeout(() => setFlash(false), 260)
    input.current?.focus()
  }

  return (
    <main className={`gate ${flash ? 'seen' : ''}`}>
      <Stage place="asylum" seen={flash}>
        <Still />
      </Stage>
      <Noise burst={state === 'open' || flash} />
      <Viewfinder charge={() => 1 - misses * 0.2} />
      <form className={state} onSubmit={submit}>
        <input
          ref={input}
          id="password"
          type="password"
          aria-label="password"
          aria-invalid={state === 'wrong'}
          placeholder={state === 'wrong' ? 'wrong.' : 'password.'}
          value={phrase}
          readOnly={state === 'busy' || state === 'open'}
          onChange={(event) => {
            setPhrase(event.target.value)
            setState('idle')
          }}
          onPointerDown={() => state === 'wrong' && setState('idle')}
          autoComplete="current-password"
          autoCapitalize="none"
          enterKeyHint="go"
        />
        <button type="submit">enter.</button>
        <span className="sr" role="status">
          {state === 'wrong' && 'wrong'}
        </span>
      </form>
      {mark && <p className="mark">{mark}</p>}
    </main>
  )
}
