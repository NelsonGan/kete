import type { Geometry } from './format.ts'

export type Part = 'lip' | 'wing' | 'bars' | 'box' | 'topbox' | 'basket'
type Point = [number, number, number]
type Ring = Point[]
type Level = [y: number, halfLength: number, halfWidth: number, x?: number]

// Intersect the skin with a vertical plane. Sampling the triangles matters on
// broad panels where the nearest vertex can be half a metre away.
function section({ vertices, indices, kind }: Geometry, z: number) {
  const v = new Int16Array(vertices.buffer, vertices.byteOffset, vertices.length / 2)
  const lines: number[] = []
  const material = kind === 'cycle' ? 3 : 0
  for (let i = 0; i < indices.length; i += 3) {
    const a = (indices[i] as number) * 8,
      b = (indices[i + 1] as number) * 8,
      c = (indices[i + 2] as number) * 8
    if (vertices[a * 2 + 9] !== material) continue
    const az = (v[a + 2] as number) >= z * 10,
      bz = (v[b + 2] as number) >= z * 10,
      cz = (v[c + 2] as number) >= z * 10
    if (az === bz && az === cz) continue
    const start = az === bz ? c : az === cz ? b : a
    for (const end of [start === a ? b : a, start === c ? b : c]) {
      const t =
        (z * 10 - (v[start + 2] as number)) / ((v[end + 2] as number) - (v[start + 2] as number))
      lines.push(
        ((v[start] as number) * (1 - t) + (v[end] as number) * t) / 10,
        ((v[start + 1] as number) * (1 - t) + (v[end + 1] as number) * t) / 10,
      )
    }
  }
  return (x: number) => {
    let y = 0
    for (let i = 0; i < lines.length; i += 4) {
      const a = lines[i] as number,
        b = lines[i + 2] as number
      if (x < Math.min(a, b) || x >= Math.max(a, b)) continue
      y = Math.max(
        y,
        (lines[i + 1] as number) +
          (((lines[i + 3] as number) - (lines[i + 1] as number)) * (x - a)) / (b - a),
      )
    }
    return y
  }
}

function direction(a: Point, b: Point): Point {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2]
  const length = Math.hypot(x, y, z) || 1
  return [x / length, y / length, z / length]
}

// Each ring goes anticlockwise as seen from the far end of the loft.
// Equal weight for both tangents keeps the bevels smooth beside long faces.
function builder(paint: boolean) {
  const bytes = new Uint8Array(1500 * 16),
    data = new DataView(bytes.buffer)
  const indices: number[] = []
  let count = 0,
    top = 0,
    valid = true
  function loft(rows: Ring[], closed = true) {
    const n = rows[0]?.length ?? 0
    for (const [j, row] of rows.entries()) {
      for (const [i, p] of row.entries()) {
        const next = (i + 1) % n
        const a = direction(row[(i + n - 1) % n] as Point, p),
          b = direction(p, row[next] as Point)
        const c = direction(rows[j - 1]?.[i] ?? p, p),
          d = direction(p, rows[j + 1]?.[i] ?? p)
        const [x, y, z] = direction([-a[0], -a[1], -a[2]], b)
        const [u, v, w] = direction([-c[0], -c[1], -c[2]], d)
        const normal = direction([0, 0, 0], [y * w - z * v, z * u - x * w, x * v - y * u])
        const offset = count * 16
        for (let k = 0; k < 3; k++) {
          const value = Math.round((p[k] as number) * 10)
          if (!(Math.abs(value) <= 32767)) valid = false
          data.setInt16(offset + k * 2, value, true)
          data.setInt8(offset + 6 + k, Math.round((normal[k] as number) * 127))
        }
        bytes[offset + 9] = 4
        bytes[offset + 14] = bytes[offset + 15] = paint ? 0 : 255
        top = Math.max(top, Math.round(p[1] * 10) / 10)
        if (j) {
          const other = count - i + next
          indices.push(count - n, other - n, other, other, count, count - n)
        }
        count++
      }
    }
    if (closed) {
      for (const end of [0, rows.length - 1]) {
        const start = count - rows.length * n + end * n
        for (let i = 1; i < n - 1; i++)
          indices.push(start, start + (end ? i : i + 1), start + (end ? i + 1 : i))
      }
    }
  }
  function oval(x: number, y: number, z: number, l: number, w: number, n = 16, power = 0.48): Ring {
    const curve = (t: number) => Math.sign(t) * Math.abs(t) ** power
    return Array.from({ length: n }, (_, i) => {
      const angle = (2 * Math.PI * i) / n
      return [x + l * curve(Math.cos(angle)), y, z - w * curve(Math.sin(angle))]
    })
  }
  function shell(x: number, z: number, levels: Level[], n = 16, power = 0.48) {
    const rows = levels.map(([y, l, w, dx = 0]) => oval(x + dx, y, z, l, w, n, power))
    loft(rows)
  }
  return {
    loft,
    oval,
    shell,
    finish: () =>
      valid && count
        ? { vertices: bytes.slice(0, count * 16), indices: new Uint16Array(indices), top }
        : null,
  }
}
type Builder = ReturnType<typeof builder>

function rack(mesh: Builder, model: Geometry, back: number, front: number, box: boolean) {
  const span = front - back
  if (span < 800) return
  const centre = (back + front) / 2
  const spacing = Math.min(475, span * 0.32)
  const roof = section(model, 0)
  const barY = model.height + 51
  for (const x of [centre - spacing, centre + spacing]) {
    let foot = model.width * 0.36
    while (foot > model.width * 0.21 && section(model, foot)(x) < roof(x) - 58) foot -= 30
    const base = section(model, foot)(x)
    if (base < barY - 255) return false
    for (const side of [-1, 1])
      mesh.shell(
        x,
        side * foot,
        [
          [base - 32, 84, 47],
          [base + 10, 80, 44],
          [barY - 22, 49, 30],
          [barY, 45, 29],
        ],
        12,
      )
    const width = foot + 88
    mesh.loft(
      [-1, -0.995, -0.98, -0.75, 0, 0.75, 0.98, 0.995, 1].map((t) => {
        const scale = Math.abs(t) === 1 ? 0.04 : Math.abs(t) > 0.99 ? 0.85 : 1
        return mesh
          .oval(x, 0, 0, 48 * scale, 19 * scale, 12, 0.72)
          .map(([a, , b]): Point => [a, barY - b, t * width])
      }),
    )
  }
  if (box) {
    const l = Math.min(925, span * 0.68),
      w = Math.min(415, l * 0.54),
      h = Math.min(365, l * 0.44)
    mesh.shell(
      centre,
      0,
      (
        [
          [0, 0.78, 0.82, 0],
          [0.04, 0.88, 0.94, 0],
          [0.25, 0.98, 0.99, 0.01],
          [0.34, 1, 1, 0],
          [0.38, 0.985, 0.985, 0],
          [0.41, 1, 1, 0],
          [0.51, 0.98, 0.998, -0.015],
          [0.76, 0.81, 0.94, -0.095],
          [0.94, 0.55, 0.78, -0.17],
          [1, 0.34, 0.51, -0.17],
        ] satisfies Level[]
      ).map(([y, a, b, x]): Level => [barY + 17 + y * h, a * l, b * w, x * l]),
      32,
      0.68,
    )
  }
  return true
}

function spoiler(mesh: Builder, model: Geometry, edge: number, roof: boolean, wing: boolean) {
  let half = model.width * (roof ? 0.315 : wing ? 0.422 : 0.385)
  const x = edge + (roof ? 34 : 62)
  const height = section(model, 1)(x)
  // Factory wings and spare covers are separate solids. Leave them alone
  // when they already occupy the trailing edge of the deck.
  const { vertices } = model
  const data = new DataView(vertices.buffer, vertices.byteOffset, vertices.byteLength)
  for (let i = 0; i < vertices.length; i += 16) {
    if (
      data.getUint8(i + 9) >= 3 &&
      data.getInt16(i, true) < (x + 160) * 10 &&
      data.getInt16(i + 2, true) > (height + 25) * 10
    )
      return false
  }
  // A ducktail follows the boot all the way out to the shoulders. Stop
  // before it wraps down the sides on cars with a narrow rear window.
  if (!wing) {
    while (half > model.width * 0.23 && section(model, half)(x + 64) < height - 110) half -= 25
  }
  const y = height + (roof ? 102 : 188)
  const blade = x - (roof ? 147 : 68)
  if (wing) {
    for (const sign of [-1, 1]) {
      const z = half * 0.61 * sign
      const foot = section(model, Math.abs(z))(x + 44)
      if (foot < height - 170) return false
      mesh.shell(
        x,
        z,
        [
          [foot - 45, 74, 31, 48],
          [foot + 18, 69, 27, 45],
          [y - 42, 36, 16, blade - x + 46],
          [y - 8, 59, 24, blade - x + 32],
        ],
        12,
      )
      mesh.shell(
        blade,
        half * sign,
        [
          [y - 83, 65, 5, 52],
          [y - 77, 99, 10, 38],
          [y - 48, 126, 11, 34],
          [y + 30, 124, 11, 1],
          [y + 44, 107, 8, -10],
          [y + 47, 82, 4, -23],
        ],
        12,
        0.33,
      )
    }
  }
  const profile: [number, number][] = wing
    ? [
        [-112, 23],
        [-100, 10],
        [55, -25],
        [100, -24],
        [115, -13],
        [110, 0],
        [88, 6],
        [-98, 37],
        [-111, 34],
      ]
    : roof
      ? [
          [-156, 12],
          [-135, -3],
          [32, -42],
          [82, -17],
          [83, -4],
          [35, 7],
          [-130, 34],
          [-153, 31],
        ]
      : [
          [-96, 51],
          [-78, 6],
          [-28, -31],
          [62, -23],
          [74, -6],
          [58, 3],
          [2, 21],
          [-77, 70],
          [-93, 68],
        ]
  const rows: Ring[] = []
  for (const t of [-1, -0.993, -0.97, -0.87, -0.7, -0.45, 0, 0.45, 0.7, 0.87, 0.97, 0.993, 1]) {
    const r = t * t
    const scale = Math.abs(t) === 1 ? 0.025 : Math.abs(t) > 0.99 ? 0.72 : wing ? 1 : 1 - 0.23 * r
    const shift = wing ? 30 * r : 64 * r
    const base = wing ? y - 17 * r : section(model, Math.abs(t) * half)(x + shift)
    if (!wing && base < height - 230) return false
    rows.push(
      profile.map(([a, b]) => [(wing ? blade : x) + shift + a * scale, base + b * scale, t * half]),
    )
  }
  mesh.loft(rows)
  return true
}

function motorcycle(mesh: Builder, model: Geometry, topbox: boolean) {
  const tail = -model.length / 2
  const line = section(model, 1)
  if (topbox) {
    const x = tail + 126
    let highest = 0,
      anchor = 0
    for (let dx = 90; dx <= 330; dx += 10) {
      const y = line(tail + dx)
      if (y > highest) {
        highest = y
        anchor = tail + dx
      }
    }
    if (highest < model.height * 0.38) return false
    mesh.shell(
      anchor,
      0,
      [
        [highest - 65, 42, 45],
        [highest + 22, 56, 65],
      ],
      12,
    )
    mesh.shell(x, 0, [
      [highest + 16, 170, 128],
      [highest + 22, 176, 133],
      [highest + 40, 176, 133],
      [highest + 44, 168, 128],
    ])
    mesh.shell(
      x,
      0,
      (
        [
          [40, 125, 155],
          [49, 155, 180],
          [95, 184, 205],
          [191, 201, 217],
          [202, 202, 217],
          [210, 194, 211],
          [216, 204, 221],
          [231, 205, 221],
          [299, 177, 205, 6],
          [332, 133, 164, 11],
          [339, 86, 115, 12],
        ] satisfies Level[]
      ).map(([y, l, w, dx]): Level => [highest + y, l, w, dx]),
      24,
    )
    // Clasp at the rear, bridging the lid seam.
    mesh.shell(
      x - 199,
      0,
      [
        [highest + 145, 6, 36],
        [highest + 152, 14, 43],
        [highest + 204, 14, 43],
        [highest + 210, 6, 36],
      ],
      12,
    )
    return true
  }
  // A low step-through leaves a clear apron beneath the bars. A faired
  // motorcycle with a tank and screen has nowhere to fix this carrier.
  if (line(140) > model.height * 0.59 || line(180) > model.height * 0.59) return false
  let lamp = 0
  for (let x = 205; x < 550; x += 10) lamp = Math.max(lamp, line(x))
  // A tall screen would put the carrier in the rider’s sight line.
  if (lamp > model.height * 0.96) return false
  const bottom = lamp - 258
  if (bottom < (model.wheels[1]?.radius ?? 0) * 2 + 50) return false
  let nose = 0
  for (let x = 230; x < -tail; x += 5) if (line(x) > bottom - 10) nose = x
  if (!nose || nose + 260 > -tail + 75) return false
  const cx = nose + 132
  mesh.shell(cx, 0, [
    [bottom, 94, 125],
    [bottom + 14, 98, 130],
  ])
  for (const z of [-35, 35])
    mesh.shell(nose - 48, z, [
      [bottom - 7, 121, 14],
      [bottom + 10, 124, 15],
      [bottom + 19, 118, 12],
    ])
  const rim = (t: number) => mesh.oval(cx, bottom + 230 * t, 0, 94 + 30 * t, 125 + 44 * t, 24, 0.55)
  const low = rim(0),
    high = rim(1)
  for (const [i, [x, y, z]] of low.entries()) {
    const [a, b, c] = high[i] as Point
    mesh.loft([mesh.oval(x, y, z, 4, 4, 8, 1), mesh.oval(a, b, c, 4, 4, 8, 1)])
  }
  for (const t of [0, 0.34, 0.68, 1]) {
    const ring = rim(t)
    const rows = ring.map(([x, y, z]) =>
      Array.from({ length: 8 }, (_, j): Point => {
        const angle = (j * Math.PI) / 4,
          r = t === 1 ? 8 : 5
        return [
          x + ((x - cx) / 120) * r * Math.cos(angle),
          y + r * Math.sin(angle),
          (z / 160) * r * Math.cos(angle),
        ]
      }),
    )
    mesh.loft([...rows, rows[0] as Ring], false)
  }
  return true
}

/** Extra vertices in the same 16-byte layout, kind 4, indices starting at 0,
 * and the highest point in mm. Null when it cannot sit on this vehicle. */
export function partMesh(model: Geometry, part: Part) {
  const cycle = part === 'topbox' || part === 'basket'
  if (cycle !== (model.kind === 'cycle')) return null
  const mesh = builder(part === 'lip')
  if (cycle) {
    if (!motorcycle(mesh, model, part === 'topbox')) return null
  } else {
    const { length, height } = model,
      tail = -length / 2
    const line = section(model, 1)
    let back = Infinity,
      front = -Infinity
    for (let x = tail; x < length * 0.35; x += 15) {
      if (line(x) > height * 0.945) {
        back = Math.min(back, x)
        front = x
      }
    }
    if (part === 'bars' || part === 'box') {
      if (!rack(mesh, model, back, front, part === 'box')) return null
    } else {
      // A pickup drops into the bed immediately behind its tailgate. An
      // open cockpit drops away farther forward, leaving a usable boot.
      if (line(tail + length * 0.12) < height * 0.48 && line(tail + length * 0.06) < height * 0.48)
        return null
      const roof = back - tail < length * 0.165
      if (roof && front - back < 650) return null
      let edge = back
      if (!roof) {
        edge = tail + 30
        // Skip bumper ledges and the empty space behind a tail-mounted spare.
        while (
          edge < tail + length * 0.13 &&
          (line(edge) < height * 0.6 || line(edge + 60) - line(edge) > 34)
        )
          edge += 10
        if (line(edge + 62) < height * 0.55) return null
      }
      if (!spoiler(mesh, model, edge, roof, part === 'wing')) return null
    }
  }
  const result = mesh.finish()
  return result && model.vertices.length + result.vertices.length < 65536 * 16 ? result : null
}
