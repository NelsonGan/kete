import { type Body, drawnLook } from '@kete/shared'
import { load } from '../../../mobile/src/ui/car/format.ts'
import { create, type Model } from '../../../mobile/src/ui/car/renderer.ts'

import { drawnCars } from './drawn.ts'

export type { Model }

/** The app's own drawing of a vehicle, on a web page: the same file and the same shader. */
export interface Car {
  /** Fetches and decodes it, and leaves the one on screen alone. */
  load(look: string, body: Body): Promise<Model>
  /** Puts a loaded one in place of the last. It shows from the next `face`. */
  install(model: Model): void
  face(paint: string, fade: boolean): void
  /** Puts a number plate on both ends, on this vehicle and on any after it. */
  wear(text: string, ev: boolean): void
  /** Turns the front to the visitor when neither plate can be read from where it is. */
  present(): void
  /** Lets go of what is drawn, so that it cannot come back under another name. */
  clear(): void
  /** The vehicle side on, as a picture, in its paint, though it may still be fading to it. */
  picture(): string
  /** Turns it by a drag of so many pixels that began before it was here. */
  slide(pixels: number): void
  /** Turns a little and back, to show that it can. */
  nod(): void
}

const rgb = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
const hex = (parts: number[]) =>
  `#${parts.map((p) => Math.round(p).toString(16).padStart(2, '0')).join('')}`

export function open(canvas: HTMLCanvasElement, stage: HTMLElement, reduced: boolean): Car {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true })
  if (!gl) throw new Error('No WebGL')
  let drawing: ReturnType<typeof create> | null = null
  let yaw = 0
  let speed = 0
  let paint = '#F4F4F2'
  /** What it is fading to, or has. */
  let wanted = paint
  /** Counts what is moving it, so a new touch puts an end to whatever ran before. */
  let turn = 0
  let asked = false
  let fading = 0
  let model: Model | null = null
  let held: number | null = null
  let plate = { text: '', ev: false }
  let presenting = false

  const draw = () => {
    asked = false
    if (!drawing) return
    const scale = Math.min(devicePixelRatio, 2.5)
    const width = Math.round(stage.clientWidth * scale)
    const height = Math.round(stage.clientHeight * scale)
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    drawing.draw({ yaw, pitch: 0, paint, width, height, shadow: true })
    const degrees = Math.round(((((yaw * 180) / Math.PI + 180) % 360) + 360) % 360) - 180
    stage.setAttribute('aria-valuenow', String(degrees))
  }
  const make = (from: Model) => {
    if (gl.isContextLost()) throw new Error('WebGL unavailable')
    const next = create(gl, from)
    next.wear(plate.text ? plate : null)
    drawing?.dispose()
    drawing = next
  }
  const ask = () => {
    if (asked) return
    asked = true
    requestAnimationFrame(draw)
  }
  const set = (angle: number) => {
    yaw = angle
    ask()
  }
  /** Calls back with 0 to 1 over a time, unless something else takes over. */
  const run = (ms: number, step: (at: number) => void) => {
    turn += 1
    const mine = turn
    const start = performance.now()
    const tick = (now: number) => {
      if (mine !== turn) return
      const at = Math.min(1, Math.max(0, (now - start) / ms))
      step(at)
      if (at < 1) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }
  const ease = (at: number) => 1 - (1 - at) ** 3
  const sideOn = () => {
    const from = yaw
    const to = Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI
    if (reduced) set(to)
    else run(280, (at) => set(from + (to - from) * ease(at)))
  }

  stage.addEventListener('pointerdown', (down) => {
    // Until there is something to turn, the page keeps the drag and hands it over.
    if (down.button || held !== null || !drawing) return
    held = down.pointerId
    turn += 1
    speed = 0
    const from = yaw
    let last = { x: down.clientX, at: down.timeStamp }
    stage.setPointerCapture(down.pointerId)
    const move = (e: PointerEvent) => {
      if (e.pointerId !== held) return
      const width = stage.clientWidth
      set(from - ((e.clientX - down.clientX) * Math.PI) / width)
      const ms = e.timeStamp - last.at
      if (ms > 0) speed = 0.6 * speed + 0.4 * ((-(e.clientX - last.x) * Math.PI) / width / ms)
      last = { x: e.clientX, at: e.timeStamp }
    }
    const end = (e: PointerEvent) => {
      if (e.pointerId !== held) return
      held = null
      stage.removeEventListener('pointermove', move)
      stage.removeEventListener('pointerup', end)
      stage.removeEventListener('lostpointercapture', end)
      if (e.type !== 'pointerup') return
      if (Math.abs(e.clientX - down.clientX) < 4) sideOn()
      else if (!reduced && e.timeStamp - last.at < 60) {
        turn += 1
        const mine = turn
        let before = performance.now()
        const coast = (now: number) => {
          if (mine !== turn || Math.abs(speed) < 0.00005) return
          const ms = Math.min(40, now - before)
          before = now
          set(yaw + speed * ms)
          speed *= 0.995 ** ms
          requestAnimationFrame(coast)
        }
        requestAnimationFrame(coast)
      }
    }
    stage.addEventListener('pointermove', move)
    stage.addEventListener('pointerup', end)
    stage.addEventListener('lostpointercapture', end)
  })
  stage.addEventListener('keydown', (e) => {
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]
    if (e.key === 'Home') sideOn()
    else if (by) {
      turn += 1
      set(yaw + (by * Math.PI) / 12)
    } else return
    e.preventDefault()
  })
  new ResizeObserver(ask).observe(stage)
  const present = () => {
    if (!model) return
    // A motorcycle wears its plate at the back only, so it turns the other way.
    const [front, rear] = model.plates.map((place) => place.y > 0)
    if (!(front || rear) || held !== null) return
    // Whatever was turning it stops here, or it would carry the plate out of sight.
    turn += 1
    presenting = true
    const nose = Math.sin(yaw)
    if ((front && nose > 0.5) || (rear && nose < -0.5)) return
    const from = yaw
    const to = Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI + (front ? 0.9 : -0.9)
    if (reduced) set(to)
    else run(600, (at) => set(from + (to - from) * ease(at)))
  }

  // A phone short of memory takes the drawing away, and may give it back.
  const picture = stage.querySelector('img')
  const swap = (drawn: boolean) => {
    canvas.hidden = !drawn
    if (picture) picture.style.visibility = drawn ? 'hidden' : ''
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    drawing = null
    swap(false)
  })
  canvas.addEventListener('webglcontextrestored', () => {
    if (!model) return
    make(model)
    draw()
    swap(true)
  })

  return {
    async load(first, body) {
      const drawn = await drawnCars()
      // Its own drawing, or as the app does: another version of the model, or its sort.
      const look = drawnLook(first, drawn, body)
      if (!look) throw new Error(`Not drawn: ${first}`)
      const version = drawn[look]
      const file = async (ext: string) => {
        const reply = await fetch(`/cars/${look}.${version}.${ext}`)
        if (!reply.ok) throw new Error(`${reply.status}`)
        return reply
      }
      const [mesh, texture] = await Promise.all([
        file('kcar').then((r) => r.arrayBuffer()),
        file('webp')
          .then((r) => r.blob())
          // Its alpha says what is paint, so it must not be multiplied in.
          .then((b) =>
            createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }),
          ),
      ])
      return { ...load(mesh), texture }
    },
    install(next) {
      make(next)
      model = next
      fading += 1
      turn += 1
      // A hand that is turning the old one goes on to turn this one.
      if (held === null) yaw = 0
      presenting = false
    },
    face(next, fade) {
      fading += 1
      wanted = next
      const mine = fading
      const from = rgb(paint)
      const to = rgb(next)
      if (!fade) {
        paint = next
        draw()
        return
      }
      const start = performance.now()
      const tick = (now: number) => {
        if (mine !== fading) return
        const at = Math.min(1, Math.max(0, (now - start) / 260))
        paint = hex(from.map((f, i) => f + ((to[i] ?? 0) - f) * at))
        ask()
        if (at < 1) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    },
    wear(text, ev) {
      if (plate.text === text && plate.ev === ev) return
      plate = { text, ev }
      drawing?.wear(text ? plate : null)
      ask()
    },
    present,
    clear() {
      fading += 1
      turn += 1
      drawing?.dispose()
      drawing = null
      model = null
    },
    picture() {
      const was = { yaw, paint }
      yaw = 0
      paint = wanted
      draw()
      const url = canvas.toDataURL('image/webp', 0.85)
      if (was.yaw !== 0 || was.paint !== wanted) {
        yaw = was.yaw
        paint = was.paint
        draw()
      }
      return url
    },
    slide(pixels) {
      turn += 1
      set(yaw - (pixels * Math.PI) / stage.clientWidth)
    },
    nod() {
      if (presenting) return
      run(2200, (at) => set(Math.sin(at * Math.PI) ** 2 * 0.62))
    },
  }
}
