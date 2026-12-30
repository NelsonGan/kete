import { Directory, File, Paths } from 'expo-file-system'
import { GLView } from 'expo-gl'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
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

/** Where a picture is, or will be. `version` must identify both the model and its revision. */
export function snapshotFile(version: string, paint: string, width: number, pose?: Pose): File {
  const name = `kcar-v1-${version}-${paint.slice(1)}-${width}`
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

export function snapshot(
  model: Model,
  version: string,
  paint: string,
  width = 384,
  pose?: Pose,
): Promise<string> {
  const file = snapshotFile(version, paint, width, pose)
  const task = queue.then(async () => {
    if (file.exists) return file.uri
    if (pose && !posed().exists) posed().create({ intermediates: true, idempotent: true })
    // A headless framebuffer has no MSAA. Render at double resolution for
    // antialiasing when the list image is displayed at its target width.
    width *= 2
    const yaw = ((pose?.turn ?? 0) * Math.PI) / 180
    const pitch = PITCH * Math.abs(Math.sin(yaw))
    const { across, up } = extent(model, yaw, pitch)
    let height = pose
      ? (width * up) / (across * 1.1) / 0.94
      : (width * model.height) / model.length / 0.94
    if (pose) {
      // From the front a motorcycle is far taller than it is wide, and a widget may only
      // hold so much picture.
      const fit = Math.min(1, Math.sqrt(MOST / (width * height)))
      width = Math.round(width * fit)
      height *= fit
    }
    height = Math.ceil(height)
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
      const car = create(gl, model)
      try {
        if (pose) car.wear(pose.plate)
        car.draw({ width, height, paint, shadow: true, yaw, pitch, close: Boolean(pose) })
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
      } finally {
        car.dispose()
      }
    } finally {
      await GLView.destroyContextAsync(gl)
    }
  })
  queue = task.then(
    () => undefined,
    () => undefined,
  )
  return task
}
