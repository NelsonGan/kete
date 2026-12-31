import { type Custom, customKey } from '@kete/shared'
import { Directory, File, Paths } from 'expo-file-system'
import { type ExpoWebGLRenderingContext, GLView } from 'expo-gl'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import type { Shot } from './CarView'
import * as shop from './custom'
import { load } from './format'
import type { Plate } from './plate'
import { create, extent, type Model } from './renderer'

// EXGL's file loader is stb_image, which cannot read WebP. Keep only the
// distribution asset in the bundle. The prepared PNG belongs to the OS cache.
export async function prepare(meshUri: string, webpUri: string): Promise<Model> {
  const mesh = new File(meshUri)
  const webp = new File(webpUri)
  const digest = webp.md5
  if (!digest) throw new Error('Car texture unavailable')
  const png = new File(Paths.cache, `kcar-${digest}.png`)
  if (!png.exists) {
    const context = ImageManipulator.manipulate(webpUri)
    try {
      const image = await context.renderAsync()
      try {
        const saved = await image.saveAsync({ format: SaveFormat.PNG })
        const temporary = new File(saved.uri)
        if (png.exists) temporary.delete()
        else temporary.move(png)
      } finally {
        image.release()
      }
    } finally {
      context.release()
    }
  }
  return { ...load(await mesh.arrayBuffer()), texture: { localUri: png.uri } }
}

// Serialise misses across the whole garage, even for different vehicles.
let queue = Promise.resolve()
/** The ones with a plate on them, apart from the rest so they can all be let go of at once. */
export const posed = () => new Directory(Paths.cache, 'posed')

/** Its paint, and what else its owner changed. */
export interface Coat {
  paint: string
  custom?: Custom | null
}

/** Where a picture is, or will be. `version` must identify both the model and its revision. */
export function snapshotFile(
  version: string,
  { paint, custom }: Coat,
  width: number,
  pose?: Pose,
): File {
  const own = customKey(custom)
  const name = `kcar-v1-${version}-${paint.slice(1)}${own && `-${own}`}-${width}`
  if (!pose) return new File(Paths.cache, `${name}.png`)
  const { turn, plate } = pose
  const worn = `${plate.ev ? 'e' : ''}-${plate.text.replace(/\W/g, '')}`
  return new File(posed(), `${name}-${turn}${worn}.png`)
}

/** Turned by so many degrees, from a little above, with its plate on. */
export interface Pose {
  turn: number
  plate: Plate
}
/** Side on there is nothing to see of the roof. From the front it gives the car its depth. */
const PITCH = 0.12
/** Pixels in a posed picture. */
const MOST = 500_000

type Save = (file: File) => Promise<string>
/** Draws where nobody sees it. What is drawn when `save` is called becomes that file. */
async function headless<T>(
  width: number,
  height: number,
  work: (gl: ExpoWebGLRenderingContext, save: Save) => Promise<T>,
): Promise<T> {
  const gl = await GLView.createContextAsync()
  try {
    const frame = gl.createFramebuffer()
    if (!frame) throw Error('Could not create car framebuffer')
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    const color = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, color)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0)
    const depth = gl.createRenderbuffer()
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth)
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error('Incomplete car framebuffer')
    return await work(gl, async (file) => {
      gl.flushEXP()
      const saved = await GLView.takeSnapshotAsync(gl, {
        framebuffer: frame,
        format: 'png',
        rect: { x: 0, y: 0, width, height },
      })
      const made = new File(saved.localUri)
      try {
        made.move(file)
      } catch (error) {
        // Signed out meanwhile, and the folder went with the account. So must this.
        if (made.exists) made.delete()
        throw error
      }
      return file.uri
    })
  } finally {
    await GLView.destroyContextAsync(gl)
  }
}

export function snapshot(
  model: Model,
  version: string,
  coat: Coat,
  width = 384,
  pose?: Pose,
): Promise<string> {
  const file = snapshotFile(version, coat, width, pose)
  const task = queue.then(async () => {
    if (file.exists) return file.uri
    if (pose && !posed().exists) posed().create({ intermediates: true, idempotent: true })
    // A headless framebuffer has no MSAA. Render at double resolution for
    // antialiasing when the list image is displayed at its target width.
    width *= 2
    const yaw = ((pose?.turn ?? 0) * Math.PI) / 180
    const pitch = PITCH * Math.abs(Math.sin(yaw))
    const { height: tall, length } = shop.stance(model, coat.custom)
    const { across, up } = extent({ ...model, height: tall, length }, yaw, pitch)
    let height = pose ? (width * up) / (across * 1.1) / 0.94 : (width * tall) / length / 0.94
    if (pose) {
      // From the front a motorcycle is far taller than it is wide, and a widget may only
      // hold so much picture.
      const fit = Math.min(1, Math.sqrt(MOST / (width * height)))
      width = Math.round(width * fit)
      height *= fit
    }
    height = Math.ceil(height)
    return headless(width, height, async (gl, save) => {
      const car = create(gl, model, shop)
      try {
        if (pose) car.wear(pose.plate)
        car.draw({ width, height, ...coat, shadow: true, yaw, pitch, close: Boolean(pose) })
        return await save(file)
      } finally {
        car.dispose()
      }
    })
  })
  queue = task.then(
    () => undefined,
    () => undefined,
  )
  return task
}

/** The vehicle with one thing changed, small, to choose by. */
export interface Trial {
  coat: Coat
  shot: Shot
}
const tried = () => new Directory(Paths.cache, 'tried')
/** Twice what a tile shows at, for the same smoothing as the others. */
const TRIAL = { width: 480, height: 300 }

export function trialFile(version: string, { coat, shot }: Trial): File {
  const from = [shot.turn, shot.pitch ?? 0, shot.zoom ?? 1].join('_')
  return new File(
    tried(),
    `${version}-${coat.paint.slice(1)}-${customKey(coat.custom) || 'stock'}-${from}.png`,
  )
}

/** Nobody goes back to these once the choice is made. */
export function forgetTrials(): void {
  if (tried().exists) tried().delete()
}

/** Draws those that are missing in one go, and says as each is there. Stops when `live` is false. */
export function tryOn(
  model: Model,
  version: string,
  trials: readonly Trial[],
  live: () => boolean,
  onMade: () => void,
): Promise<void> {
  const task = queue.then(async () => {
    const missing = trials.filter((trial) => !trialFile(version, trial).exists)
    if (!live() || !missing.length) return
    if (!tried().exists) tried().create({ intermediates: true, idempotent: true })
    const { width, height } = TRIAL
    await headless(width, height, async (gl, save) => {
      const car = create(gl, model, shop)
      try {
        for (const trial of missing) {
          if (!live()) return
          const { turn, pitch = 0, zoom, at } = trial.shot
          const yaw = (turn * Math.PI) / 180
          const look = { yaw, pitch: (pitch * Math.PI) / 180, zoom, at }
          car.draw({ width, height, ...trial.coat, ...look, shadow: true })
          const file = trialFile(version, trial)
          if (!file.exists) await save(file)
          if (live()) onMade()
        }
      } finally {
        car.dispose()
      }
    })
  })
  queue = task.catch(() => undefined)
  return task
}
