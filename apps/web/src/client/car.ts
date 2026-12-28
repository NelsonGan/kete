import { type Body, drawnLook } from '@kete/shared'
import { load } from '../../../mobile/src/ui/car/format.ts'
import { create, type Model } from '../../../mobile/src/ui/car/renderer.ts'

/** The app's own drawing of a vehicle, on a web page: the same file and the same shader. */
export interface Car {
  /** Its length over its height, or null when another was asked for before it arrived. */
  load(look: string, body: Body): Promise<number | null>
  face(paint: string, fade: boolean): void
  /** Puts a number plate on both ends, on this vehicle and on any after it. */
  wear(text: string, ev: boolean): void
  /** Turns the front to the visitor when neither plate can be read from where it is. */
  present(): void
  /** Lets go of what is drawn, so that it cannot come back under another name. */
  clear(): void
  /** The vehicle side on, as a picture, in the paint it has now. */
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
  let index: Promise<Record<string, string>> | null = null
  let drawing: ReturnType<typeof create> | null = null
  let limit = Number.POSITIVE_INFINITY
  let yaw = 0
  let speed = 0
  let paint = '#F4F4F2'
  /** Counts what is moving it, so a new touch puts an end to whatever ran before. */
  let turn = 0
  let asked = false
  /** Counts what is asked for, so that only the last to be asked is ever drawn. */
  let request = 0
  let fading = 0
  let model: Model | null = null
  let held: number | null = null
  let plate = { text: '', ev: false }
  /** Asked to show the plate before there was a vehicle to turn. */
  let due = false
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
    drawing = create(gl, from)
    drawing.wear(plate.text ? plate : null)
  }
  const ask = () => {
    if (asked) return
    asked = true
    requestAnimationFrame(draw)
  }
  const set = (angle: number) => {
    yaw = Math.max(-limit, Math.min(limit, angle))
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
    if (!model) {
      due = true
      return
    }
    if (!model.plates.length || held !== null) return
    // Whatever was turning it stops here, or it would carry the plate out of sight.
    turn += 1
    presenting = true
    if (Math.abs(Math.sin(yaw)) > 0.5) return
    const from = yaw
    const to = Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI + 0.9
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
    async load(wanted, body) {
      request += 1
      const mine = request
      index ??= fetch('/cars/index.json').then((r) => {
        if (!r.ok) throw new Error(`${r.status}`)
        return r.json()
      })
      // A failure is tried again the next time, and not kept as the answer.
      index.catch(() => {
        index = null
      })
      const drawn = await index
      // Its own drawing, or as the app does: another version of the model, or its sort.
      const look = drawnLook(wanted, drawn, body)
      if (!look) throw new Error(`Not drawn: ${wanted}`)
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
      if (mine !== request) return null
      fading += 1
      drawing?.dispose()
      const geometry = load(mesh)
      model = { ...geometry, texture }
      make(model)
      limit = geometry.kind === 'card' ? Math.PI / 6 : Number.POSITIVE_INFINITY
      turn += 1
      yaw = 0
      presenting = false
      if (due) present()
      due = false
      return geometry.length / geometry.height
    },
    face(next, fade) {
      fading += 1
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
      request += 1
      fading += 1
      turn += 1
      drawing?.dispose()
      drawing = null
      model = null
    },
    picture() {
      const was = yaw
      yaw = 0
      draw()
      const url = canvas.toDataURL('image/webp', 0.85)
      yaw = was
      draw()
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
