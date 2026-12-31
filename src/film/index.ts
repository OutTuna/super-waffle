import { createBloom } from './bloom'
import { compile, target } from './gl'
import { createParticles, type World } from './particles'
import { grade, scene, vertex } from './shader'
import layers from './layers/layers.json'

const files = import.meta.glob('./layers/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>
const info = layers as unknown as Record<string, number> & {
  [view: `${string}-spots`]: { eyes: number[][]; moon: number[]; world: World }
  [view: `${string}-beam`]: number[]
}

export type Place = 'asylum' | 'corridor'
export type Running = Awaited<ReturnType<typeof start>>
type View = 'wide' | 'tall'

// The field of view of each render, as tangents.
const lens = {
  'asylum-wide': [36 / 28, 20.25 / 28],
  'asylum-tall': [20.25 / 30, 36 / 30],
  'corridor-wide': [36 / 21, 20.25 / 21],
  'corridor-tall': [20.25 / 25, 36 / 25],
}
const slots: Record<Place, Record<string, string>> = {
  asylum: { tA: 'moon', tB: 'warm', tC: 'car', tD: 'flash', tN: 'night', tBeam: 'beam', tData: 'data' },
  corridor: { tA: 'tube', tB: 'shaft', tN: 'night', tM: 'night-him', tBeam: 'beam', tData: 'data' },
}

const pick = (): View =>
  window.innerWidth > window.innerHeight * 0.85 ? 'wide' : 'tall'

/** Fetches a place's pictures ahead of time, so that it opens at once. */
export function preload(place: Place) {
  for (const layer of Object.values(slots[place]))
    fetch(files[`./layers/${place}-${pick()}-${layer}.webp`]).catch(() => {})
}

// Where the camera of each corridor render stood, and what it looked at.
const ward = (view: View): World => {
  const eye = [-0.12, 0, 1.55]
  const to = view === 'wide' ? [0.06, 9, 1.32] : [0.12, 9, 1.42]
  const unit = (v: number[]) => v.map((x) => x / Math.hypot(...v))
  const back = unit(eye.map((x, i) => x - to[i]))
  const right = unit([-back[1], back[0], 0])
  const up = [
    back[1] * right[2] - back[2] * right[1],
    back[2] * right[0] - back[0] * right[2],
    back[0] * right[1] - back[1] * right[0],
  ]
  const none = [0, 0, -99]
  return { eye, axes: [right, up, back], pipe: none, head: none, tail: none, ahead: [0, 1, 0] }
}

/** Something faulty: mostly on, with bursts of failing. */
const flicker = (t: number, seed: number) => {
  const wave = (f: number) => Math.sin(t * f + seed * 7) * Math.sin(t * f * 1.73 + seed)
  return wave(0.31) > 0.45 && wave(23) + wave(9.7) > 0.1 ? 0.12 : 0.94 + 0.06 * wave(11)
}

export async function start(
  canvas: HTMLCanvasElement,
  place: Place,
  onSlow: () => void,
  signal: AbortSignal,
) {
  const view = pick()
  const key = `${place}-${view}` as const
  // Layers are stored as light, not colour: no conversion on the way in.
  const pictures = await Promise.all(
    Object.entries(slots[place]).map(async ([slot, layer]) => {
      const response = await fetch(files[`./layers/${key}-${layer}.webp`], { signal })
      return [
        slot,
        await createImageBitmap(await response.blob(), {
          colorSpaceConversion: 'none',
          premultiplyAlpha: 'none',
        }),
      ] as const
    }),
  )
  signal.throwIfAborted()

  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: 'high-performance',
  })
  if (!gl) throw new Error('no WebGL 2')

  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float'))
    throw new Error('no half-float pictures')

  const inside = place === 'corridor'
  const k = (layer: string) => info[`${key}-${layer}`] ?? 1
  const beam = info[`${key}-beam`]
  const world = inside ? ward(view) : info[`${view}-spots`].world
  const picturing = compile(gl, vertex, scene)
  const grading = compile(gl, vertex, grade)
  const particles = createParticles(
    gl,
    lens[key],
    world,
    inside ? [['dust', 2600]] : [['rain', view === 'wide' ? 9000 : 5200], ['smoke', 240]],
  )

  // One triangle that covers the screen.
  const screenful = gl.createVertexArray()
  gl.bindVertexArray(screenful)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const triangle = () => {
    gl.bindVertexArray(screenful)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const light = target(gl)
  const bloom = createBloom(gl, triangle)

  let picture = 16 / 9
  // Unit 0 is left free for the passes that come after.
  let unit = 1
  picturing.use()
  for (const name of ['tA', 'tB', 'tC', 'tD', 'tN', 'tM', 'tBeam', 'tData']) {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    const image = pictures.find(([slot]) => slot === name)?.[1]
    if (image) {
      picture = image.width / image.height
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      image.close()
    } else
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    picturing.int(name, unit++)
  }
  if (inside) picturing.set('k', k('tube'), k('shaft'), 1, 1)
  else picturing.set('k', k('moon'), k('warm'), k('car'), k('flash'))
  picturing.set('kn', k('night'), k('night-him'))
  picturing.set('kb', beam[0], beam[1], beam[2])
  picturing.set('lens', lens[key][0], lens[key][1])
  if (!inside) {
    const { eyes, moon } = info[`${view}-spots`]
    picturing.set('eyes', eyes[0][0], eyes[0][1], eyes[1][0], eyes[1][1])
    picturing.set('moon', moon[0], moon[1])
  }
  particles.painter.use()
  particles.painter.int('tData', unit - 1)
  grading.use()
  grading.int('tScene', 0)
  grading.int('tBloom', unit)
  gl.activeTexture(gl.TEXTURE0 + unit)
  gl.bindTexture(gl.TEXTURE_2D, bloom.result)
  const programs = [picturing, particles.painter, grading]
  const share = (name: string, ...v: number[]) =>
    programs.forEach((program) => {
      program.use()
      program.set(name, ...v)
    })
  share('inside', inside ? 1 : 0)

  let scale = 1
  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio, 2) * scale
    canvas.width = Math.max(2, Math.round(canvas.clientWidth * ratio))
    canvas.height = Math.max(2, Math.round(canvas.clientHeight * ratio))
    gl.activeTexture(gl.TEXTURE0)
    light.resize(canvas.width, canvas.height)
    bloom.resize(canvas.width, canvas.height)
    const screen = canvas.width / canvas.height
    share('size', canvas.width, canvas.height)
    share('cover', Math.min(1, screen / picture), Math.min(1, picture / screen))
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()

  let led = false
  const goal = { x: 0, y: 0.3 }
  const aim = { x: 0, y: 0.3 }
  const follow = (event: PointerEvent) => {
    led = true
    goal.x = (event.clientX / window.innerWidth) * 2 - 1
    goal.y = 1 - (event.clientY / window.innerHeight) * 2
  }
  window.addEventListener('pointermove', follow, { passive: true })
  window.addEventListener('pointerdown', follow, { passive: true })

  const began = performance.now()
  let last = began
  let frame = 0
  let samples: number[] = []
  let heavy = 0
  const pixel = new Uint8Array(4)
  let next = 5
  let struck = -9
  let strike = 0
  let reveal = 0
  let revealUntil = 0
  let someone = 0

  const draw = (now: number) => {
    const delta = Math.min((now - last) / 1000, 0.1)
    const t = (now - began) / 1000
    samples.push(now - last)
    last = now
    // Few frames may only mean that the browser is holding them back. So when
    // they are few, time the work itself: lower the resolution if that is slow,
    // and give up if even then it stays slow.
    let timed = 0
    if (samples.length === 30) {
      const typical = samples.sort((a, b) => a - b)[15]
      samples = []
      if (typical <= 24) heavy = 0
      else if (t > 3 && document.visibilityState === 'visible') {
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
        timed = performance.now()
      }
    }
    if (!led) {
      goal.x = Math.sin(t * 0.33) * 0.45
      goal.y = 0.22 + Math.sin(t * 0.51) * 0.25
    }
    const ease = 1 - Math.exp(-delta * 6)
    aim.x += (goal.x - aim.x) * ease
    aim.y += (goal.y - aim.y) * ease
    reveal += ((now < revealUntil ? 1 : 0) - reveal) * Math.min(1, delta * 22)
    if (t > next) {
      struck = t
      next = t + 9 + Math.random() * 13
      strike = (Math.random() < 0.5 ? -1 : 1) * (view === 'wide' ? 0.35 + Math.random() * 0.4 : 0.18)
    }
    const since = t - struck
    const flash =
      since < 0.08 ? 0.42 : since < 0.15 ? 0.05 : since < 1.2 ? 0.34 * Math.exp(-(since - 0.15) * 5) : 0
    const time = t % 1000
    share('time', time)
    share('aim', aim.x, aim.y)
    share('flash', flash)
    share('strike', strike)
    share('reveal', reveal)
    share('someone', someone)
    share('warm', inside ? (flicker(t * 2.2, 4) > 0.5 ? 0 : 1) : flicker(t, 1))

    particles.move(time, delta)
    light.bind()
    picturing.use()
    triangle()
    particles.painter.use()
    particles.draw()
    bloom.run(light)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, light.texture)
    grading.use()
    triangle()
    gl.bindTexture(gl.TEXTURE_2D, null)

    if (timed) {
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel) // waits for the card
      const cost = performance.now() - timed
      heavy = cost > (scale === 1 ? 20 : 60) ? heavy + 1 : 0
      if (heavy === 3) {
        heavy = 0
        if (scale < 1) return onSlow()
        scale = 0.6
        resize()
      }
    }
  }
  const step = (now: number) => {
    frame = requestAnimationFrame(step)
    draw(now)
  }
  draw(began)
  frame = requestAnimationFrame(step)

  return {
    reveal(ms: number) {
      revealUntil = performance.now() + ms
    },
    someone(there: boolean) {
      someone = there ? 1 : 0
    },
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('pointerdown', follow)
      // Everything lives in this one context: let it all go at once.
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
