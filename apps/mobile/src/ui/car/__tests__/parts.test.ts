import type { Geometry } from '../format.ts'
import { type Part, partMesh } from '../parts.ts'

// Each panel spans the full width without a centre vertex. The mounts must
// find the triangles between the corners, even on a sloping roof.
function vehicle(profile: [number, number][], bike = false): Geometry {
  const vertices = new Uint8Array(profile.length * 32)
  const data = new DataView(vertices.buffer)
  const indices: number[] = []
  const width = bike ? 350 : 1700
  for (const [i, [x, y]] of profile.entries()) {
    for (const side of [0, 1]) {
      const offset = (2 * i + side) * 16
      data.setInt16(offset, x * 10, true)
      data.setInt16(offset + 2, y * 10, true)
      data.setInt16(offset + 4, side ? width * 5 : -width * 5, true)
      vertices[offset + 9] = bike ? 3 : 0
    }
    const j = i * 2
    if (i) indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
  }
  return {
    kind: bike ? 'cycle' : 'solid',
    length: bike ? 2000 : 4000,
    height: bike ? 1200 : 1500,
    width,
    wheels: [],
    plates: [],
    vertices,
    indices: new Uint16Array(indices),
  }
}
const saloon = vehicle([
  [-2000, 1020],
  [-1450, 1100],
  [-900, 1450],
  [0, 1500],
  [700, 1440],
  [1450, 900],
])
const bike = vehicle(
  [
    [-1000, 700],
    [-780, 900],
    [0, 620],
    [200, 580],
    [300, 1100],
    [500, 1040],
    [600, 650],
  ],
  true,
)
function bounds(model: Geometry, part: Part) {
  const mesh = partMesh(model, part)
  if (!mesh) throw new Error(`Missing ${part}`)
  const { vertices, indices, top } = mesh
  expect(vertices.length % 16).toBe(0)
  expect(vertices.length / 16).toBeLessThan(1500)
  expect(indices.length % 3).toBe(0)
  expect(Math.max(...indices)).toBeLessThan(vertices.length / 16)
  const data = new DataView(vertices.buffer, vertices.byteOffset)
  const xs: number[] = [],
    ys: number[] = [],
    zs: number[] = []
  let valid = true
  for (let i = 0; i < vertices.length; i += 16) {
    xs.push(data.getInt16(i, true) / 10)
    ys.push(data.getInt16(i + 2, true) / 10)
    zs.push(data.getInt16(i + 4, true) / 10)
    const length = Math.hypot(data.getInt8(i + 6), data.getInt8(i + 7), data.getInt8(i + 8))
    if (
      Math.abs(length - 127) > 1 ||
      vertices[i + 9] !== 4 ||
      vertices[i + 14] !== (part === 'lip' ? 0 : 255)
    )
      valid = false
  }
  expect(valid).toBe(true)
  expect(Math.max(...ys)).toBe(top)
  expect(Math.max(...zs)).toBe(-Math.min(...zs))
  return { back: Math.min(...xs), front: Math.max(...xs), bottom: Math.min(...ys), top }
}
test('spoilers sit on a boot or follow the roof over the rear glass', () => {
  const hatch = vehicle([
    [-2000, 990],
    [-1670, 1450],
    [-500, 1500],
    [600, 1450],
  ])
  for (const part of ['wing', 'lip'] as const) {
    const boot = bounds(saloon, part)
    expect(boot.bottom).toBeLessThan(1050)
    expect(boot.front).toBeLessThan(-1450)
    const roof = bounds(hatch, part)
    expect(roof.bottom).toBeLessThan(1460)
    expect(roof.top).toBeGreaterThan(1450)
  }
})
test('an open bed leaves the cab available and a windscreen alone cannot hold bars', () => {
  const pickup = vehicle([
    [-2000, 350],
    [-800, 350],
    [-780, 1450],
    [0, 1500],
    [700, 1450],
  ])
  const open = vehicle([
    [-2000, 1000],
    [-1350, 1000],
    [-1300, 350],
    [50, 350],
    [100, 1500],
    [700, 900],
  ])
  for (const part of ['lip', 'wing'] as const) expect(partMesh(pickup, part)).toBeNull()
  for (const part of ['bars', 'box'] as const) {
    expect(partMesh(open, part)).toBeNull()
    const rack = bounds(pickup, part)
    expect(rack.top).toBeGreaterThan(1500)
    expect(rack.bottom).toBeLessThan(1500)
  }
  expect(bounds(pickup, 'bars').back).toBeGreaterThan(-780)
  expect(bounds(saloon, 'box').top).toBeGreaterThan(bounds(saloon, 'bars').top + 250)
})
test('the case clears the seat and the basket clears the nose on a step-through', () => {
  const rear = bounds(bike, 'topbox')
  expect(rear.front).toBeLessThan(-600)
  expect(rear.top).toBeGreaterThan(1190)
  expect(bounds(bike, 'basket').front).toBeGreaterThan(650)
  const tank = vehicle(
    [
      [-1000, 700],
      [180, 1000],
      [600, 950],
    ],
    true,
  )
  expect(partMesh(tank, 'basket')).toBeNull()
  for (const part of ['bars', 'box', 'lip', 'wing'] as const)
    expect(partMesh(bike, part)).toBeNull()
  for (const part of ['topbox', 'basket'] as const) expect(partMesh(saloon, part)).toBeNull()
})
test('a combined mesh must still fit 16-bit indices', () => {
  const vertices = new Uint8Array(65530 * 16)
  vertices.set(saloon.vertices)
  expect(partMesh({ ...saloon, vertices }, 'box')).toBeNull()
})

test('a raised factory blade already occupies the boot edge', () => {
  const vertices = new Uint8Array(saloon.vertices.length + 48)
  vertices.set(saloon.vertices)
  const blade = new DataView(vertices.buffer, saloon.vertices.length)
  for (let i = 0; i < 3; i++) {
    blade.setInt16(i * 16, -19000 + i * 200, true)
    blade.setInt16(i * 16 + 2, 11800, true)
    blade.setInt16(i * 16 + 4, i === 1 ? 6500 : -6500, true)
    blade.setUint8(i * 16 + 9, 4)
  }
  const start = saloon.vertices.length / 16
  const indices = new Uint16Array([...saloon.indices, start, start + 1, start + 2])
  for (const part of ['wing', 'lip'] as const)
    expect(partMesh({ ...saloon, vertices, indices }, part)).toBeNull()
})
