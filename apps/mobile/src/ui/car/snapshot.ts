import { File, Paths } from 'expo-file-system'
import { GLView } from 'expo-gl'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { load } from './format'
import { create, type Model } from './renderer'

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
/** assetVersion must identify both the model and its asset revision. */
export function snapshot(
  model: Model,
  assetVersion: string,
  paint: string,
  width = 384,
): Promise<string> {
  const file = new File(Paths.cache, `kcar-v1-${assetVersion}-${paint.slice(1)}-${width}.png`)
  const task = queue.then(async () => {
    if (file.exists) return file.uri
    // A headless framebuffer has no MSAA. Render at double resolution for
    // antialiasing when the list image is displayed at its target width.
    width *= 2
    const height = Math.ceil((width * model.height) / model.length / 0.94)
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
        car.draw({ width, height, paint, shadow: true, yaw: 0, pitch: 0 })
        gl.flushEXP()
        const saved = await GLView.takeSnapshotAsync(gl, {
          framebuffer: frame,
          format: 'png',
          rect: { x: 0, y: 0, width, height },
        })
        new File(saved.localUri).move(file)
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
