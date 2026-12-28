import { load } from '../../../mobile/src/ui/car/format.ts'
import { create } from '../../../mobile/src/ui/car/renderer.ts'

/** The app's own drawing of a vehicle, on a web page: the same file and the same shader. */
export interface Car {
  /** False when another was asked for before this one had arrived. */
  load(look: string): Promise<boolean>
  face(paint: string, fade: boolean): void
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
  let wanted = ''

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
    if (down.button) return
    turn += 1
    speed = 0
    const from = yaw
    let last = { x: down.clientX, at: down.timeStamp }
    stage.setPointerCapture(down.pointerId)
    const move = (e: PointerEvent) => {
      const width = stage.clientWidth
      set(from - ((e.clientX - down.clientX) * Math.PI) / width)
      const ms = e.timeStamp - last.at
      if (ms > 0) speed = 0.6 * speed + 0.4 * ((-(e.clientX - last.x) * Math.PI) / width / ms)
      last = { x: e.clientX, at: e.timeStamp }
    }
    const end = (e: PointerEvent) => {
      stage.removeEventListener('pointermove', move)
      stage.removeEventListener('pointerup', end)
      stage.removeEventListener('pointercancel', end)
      if (e.type === 'pointerup' && Math.abs(e.clientX - down.clientX) < 4) sideOn()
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
    stage.addEventListener('pointercancel', end)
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
  canvas.addEventListener('webglcontextlost', () => {
    drawing = null
    canvas.hidden = true
    const picture = stage.querySelector('img')
    if (picture) picture.style.visibility = ''
  })

  return {
    async load(look) {
      wanted = look
      index ??= fetch('/cars/index.json').then((r) => r.json())
      const version = (await index)[look]
      if (!version) throw new Error(`Not drawn: ${look}`)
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
      if (wanted !== look) return false
      drawing?.dispose()
      const geometry = load(mesh)
      drawing = create(gl, { ...geometry, texture })
      limit = geometry.kind === 'card' ? Math.PI / 6 : Number.POSITIVE_INFINITY
      turn += 1
      yaw = 0
      return true
    },
    face(next, fade) {
      const from = rgb(paint)
      const to = rgb(next)
      if (!fade) {
        paint = next
        draw()
        return
      }
      const start = performance.now()
      const tick = (now: number) => {
        const at = Math.min(1, Math.max(0, (now - start) / 260))
        paint = hex(from.map((f, i) => f + ((to[i] ?? 0) - f) * at))
        ask()
        if (at < 1) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    },
    nod() {
      run(2200, (at) => set(Math.sin(at * Math.PI) ** 2 * 0.62))
    },
  }
}
