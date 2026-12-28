/**
 * KCAR v1, little endian. 32-byte header: ASCII KCAR, u8 version, u8 kind
 * (0 solid, 1 card), u16 vertex and index counts, u16 length/height/width
 * in mm, then two wheel records (u16 distance from tail, centre height,
 * outer radius, tyre width in mm). Cards have zeroed wheel records.
 *
 * Each 16-byte vertex: i16 xyz in tenths of mm relative to ground centre
 * (+x nose, +y up, +z visible side), snorm8 normal xyz, u8 material
 * (0 body, 1 wheel, 2 wheel well, 3 card, 4 mirror), unorm16 local uv, unorm8
 * weights for end and overhead projections. Then u16 triangle indices, and for
 * a car two places for a number plate, front then rear: i16 x, height and lean (how
 * much further forward its top is than its foot) in mm. Older files stop before them.
 * Neighbouring WebP contains side, front/rear pair, plan in equal rows.
 * Alpha 64 = paint, 255 = fixed detail, 0 = cutout. The nonzero floor
 * preserves paint detail through premultiplied native image decoders.
 */
const PLATES = 12

export function load(buffer: ArrayBuffer) {
  const data = new DataView(buffer)
  const u16 = (offset: number) => data.getUint16(offset, true)
  if (
    buffer.byteLength < 32 ||
    data.getUint32(0) !== 0x4b434152 ||
    data.getUint8(4) !== 1 ||
    data.getUint8(5) > 1
  )
    throw new Error('Unsupported KCAR header')
  const kind = data.getUint8(5) === 1 ? 'card' : 'solid'
  const count = u16(6),
    size = u16(8)
  const length = u16(10),
    height = u16(12),
    width = u16(14)
  if (
    !length ||
    !height ||
    !width ||
    !count ||
    !size ||
    size % 3 ||
    ![0, PLATES].includes(buffer.byteLength - (32 + count * 16 + size * 2))
  )
    throw new Error('Invalid KCAR dimensions or counts')
  const vertices = new Uint8Array(buffer, 32, count * 16)
  const indices = new Uint16Array(buffer, 32 + vertices.byteLength, size)
  for (const i of indices) if (i >= count) throw new Error('Invalid KCAR index')
  const wheels =
    kind === 'card'
      ? []
      : [16, 24].map((offset) => ({
          x: u16(offset) - length / 2,
          y: u16(offset + 2),
          radius: u16(offset + 4),
          width: u16(offset + 6),
        }))
  const end = 32 + vertices.byteLength + size * 2
  const plates =
    kind === 'card' || buffer.byteLength === end
      ? []
      : [0, 6].map((offset) => ({
          x: data.getInt16(end + offset, true),
          y: data.getInt16(end + offset + 2, true),
          lean: data.getInt16(end + offset + 4, true),
        }))
  return { kind, length, height, width, wheels, plates, vertices, indices } as const
}
export type Geometry = ReturnType<typeof load>
