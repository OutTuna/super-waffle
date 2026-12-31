import { useEffect, useRef, useState } from 'react'

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Tape noise over the whole picture. `burst` drowns the picture in it.
export function Noise({ burst = false }: { burst?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!context) return
    const { width, height } = context.canvas
    const frame = context.createImageData(width, height)
    const pixels = new Uint32Array(frame.data.buffer)
    const draw = () => {
      for (let i = 0; i < pixels.length; i++) {
        const v = (Math.random() * 255) | 0
        pixels[i] = 0xff000000 | (v << 16) | (v << 8) | v
      }
      context.putImageData(frame, 0, 0)
    }
    draw()
    if (still()) return
    const timer = window.setInterval(draw, 80)
    return () => window.clearInterval(timer)
  }, [])
  return (
    <canvas
      ref={canvas}
      className={`noise ${burst ? 'burst' : ''}`}
      width={560}
      height={350}
      aria-hidden="true"
    />
  )
}

const started = Date.now()

// The camcorder's own display: recording light, running time, battery.
export function Viewfinder({ charge }: { charge: () => number }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const seconds = Math.floor((Date.now() - started) / 1000)
  const time = [seconds / 3600, (seconds / 60) % 60, seconds % 60]
    .map((part) => String(Math.floor(part)).padStart(2, '0'))
    .join(':')
  const bars = Math.max(1, Math.ceil(charge() * 5))
  return (
    <div className="finder" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
      <span className="rec">rec</span>
      <span className="power">
        {time}
        <b className={bars === 1 ? 'low' : ''}>
          {[1, 2, 3, 4, 5].map((bar) => (
            <s key={bar} className={bar <= bars ? 'on' : ''} />
          ))}
        </b>
      </span>
    </div>
  )
}
