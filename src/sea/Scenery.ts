import { Group, MeshLambertMaterial } from 'three'
import type { Mesh } from 'three'
import type { Land, Flat } from './Land'
import { clamp } from './Sea'
import type { Point } from './Sea'
import { Batch, flat, Grid, seeded, shade, snowy } from './Shapes'
import type { Colour, Place } from './Shapes'

export const DARK = 0x26272d, STEEL = 0x8f949c, CREAM = 0xf3ead6, GLASS = 0x2c3f4d, RED = 0xdf3b30, WOOD = 0xb98a57, WHITE = 0xf6f3ea, YELLOW = 0xffbe3d
const SAND = 0xf0d9a4, WET = 0xd3b57f, GRASS = 0x8fb552, MEADOW = 0xa9c25c, MOSS = 0x6f9a48, ROCK = 0x9c968e, SCREE = 0x827c78, PATH = 0xdcc492
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s) }
/** Smooth noise, 0 to 1. */
export function noise(x: number, z: number) {
  const c = Math.floor(x), r = Math.floor(z), u = x - c, v = z - r, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v)
  return (hash(c, r) * (1 - a) + hash(c + 1, r) * a) * (1 - b) + (hash(c, r + 1) * (1 - a) + hash(c + 1, r + 1) * a) * b
}

const STEP = 2.6 // metres between the corners of the ground
/** What the islands are made of: a beach, a bank and some hills, in flat-shaded triangles. */
export class Ground {
  private land: Land; private flats: Flat[]
  /** Lines of points that people walk along. */
  readonly paths: Point[][]
  constructor(land: Land, flats: Flat[], paths: Point[][] = []) { this.land = land; this.flats = flats; this.paths = paths }
  /** How high the ground is (m): below 0 is under water. */
  height(x: number, z: number) {
    const d = -this.land.shore(x, z), isle = this.land.isle(x, z)
    if (isle.kind === 'quay') return d > 0 ? QUAY : -3
    if (d < 0) return d * 0.45
    const rock = isle.kind === 'rock', hill = (isle.hills ?? 4) * smooth(rock ? 3 : 7, rock ? 16 : 27, d) * (0.25 + 0.95 * noise(x / 17 + 7, z / 17))
    let y = rock ? smooth(0, 3.2, d) * (1.5 + noise(x / 4, z / 4) * 1.7) + hill : Math.min(d, 4.5) * 0.17 + smooth(4.5, 7.5, d) * 0.75 + hill
    for (const f of this.flats) { const k = 1 - smooth(f.r, f.r + 7, Math.hypot(f.x - x, f.z - z)); if (k) y += (f.y - y) * k * smooth(0, 5, d) }
    return y
  }
  private track(x: number, z: number) {
    let d = Infinity
    for (const line of this.paths) for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); d = Math.min(d, Math.hypot(x - a.x - dx * t, z - a.z - dz * t)) }
    return d
  }
  private colour(x: number, z: number, d: number, steep: number): Colour {
    const rock = this.land.isle(x, z).kind === 'rock', n = noise(x / 9, z / 9), speck = 0.95 + hash(Math.round(x * 3), Math.round(z * 3)) * 0.1
    if (d < 1.1 && !rock) return shade(WET, speck)
    if (rock && (d < 4.6 + n * 2 || steep > 0.62)) return shade(n > 0.55 ? ROCK : SCREE, speck * 1.04)
    if (d < 4.6 + n * 1.6) return shade(SAND, speck)
    if (steep > 0.85) return shade(ROCK, speck)
    if (this.track(x, z) < 1.7) return shade(PATH, speck)
    return shade(n > 0.6 ? MEADOW : n < 0.32 ? MOSS : GRASS, speck)
  }
  meshes(): Mesh[] {
    const { land } = this, grid = new Grid(48), corner = (c: number, r: number): [number, number] => [(c + (hash(c, r) - 0.5) * 0.55) * STEP, (r + (hash(r + 40, c) - 0.5) * 0.55) * STEP]
    const cols = Math.ceil(land.width / STEP) + 20, rows = Math.ceil(land.depth / STEP) + 20
    for (let r = -20; r < rows; r++) for (let c = -20; c < cols; c++) {
      if (land.shore(c * STEP, r * STEP) > STEP * 2.4 || land.isle(c * STEP, r * STEP).kind === 'quay') continue
      const p = [corner(c, r), corner(c + 1, r), corner(c + 1, r + 1), corner(c, r + 1)].map(([x, z]) => [x, this.height(x, z), z] as const)
      for (const [i, j, k] of hash(c, r + 9) < 0.5 ? [[0, 3, 1], [1, 3, 2]] : [[0, 3, 2], [0, 2, 1]]) {
        const a = p[i], b = p[j], e = p[k]
        if (a[1] < -0.5 && b[1] < -0.5 && e[1] < -0.5) continue
        const x = (a[0] + b[0] + e[0]) / 3, z = (a[2] + b[2] + e[2]) / 3, most = Math.max(a[1], b[1], e[1]), least = Math.min(a[1], b[1], e[1])
        const batch = grid.at(x, z); batch.offset = undefined
        batch.triangle(this.colour(x, z, -land.shore(x, z), (most - least) / STEP), a, b, e)
      }
    }
    return grid.meshes(snowy())
  }
}
export const QUAY = 1.7 // how high a quay stands (m)

/** Everything that stands on the land, sorted by what it's painted with. */
export class Kit {
  readonly solid = new Grid(48)
  /** No snow settles on it, and it's lit up at night: whatever has to be recognised. */
  readonly clean = new Grid(48)
  readonly leaves = new Grid(48)
  readonly glass = new Grid(48)
  readonly rand: () => number
  private paint = { clean: flat(), leaves: snowy(), glass: new MeshLambertMaterial({ vertexColors: true }) }
  constructor(seed = 4711) { this.rand = seeded(seed) }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.rand() * list.length)] }
  root() {
    const g = new Group()
    g.add(...this.solid.meshes(snowy()), ...this.clean.meshes(this.paint.clean), ...this.leaves.meshes(this.paint.leaves), ...this.glass.meshes(this.paint.glass, false))
    return g
  }
  /** glow: 0 by day to 1 at night. */
  mood(leaves: number, glow: number) {
    this.paint.leaves.color.set(leaves); this.paint.clean.color.setRGB(1 + glow * 1.2, 1 + glow * 0.9, 1 + glow * 0.5)
    this.paint.glass.emissive.set(0xffb454); this.paint.glass.emissiveIntensity = glow * 1.1
  }
}

const WINDOW = 0x5f8494, WALLS = [0xf2ead8, 0xf0a99a, 0x9fd0dc, 0xf6d06a, 0xb9d99a, 0xe98a6a, 0xc9b6e6, 0xffffff], ROOFS = [0x5f6d7c, 0xb5533f, 0x6b7280, 0xa8583f], DOORS = [0x2f6f9f, 0xc4452f, 0x2f7d5b, 0xe0a030, 0x6b4f8c]
/** A painted house with a pitched roof, its front towards `ry` (0 is south). */
export function house(kit: Kit, x: number, z: number, y: number, ry = 0, w = 5.6, d = 5.6, wall: Colour = kit.pick(WALLS), roof: Colour = kit.pick(ROOFS)) {
  const { rand } = kit, b = kit.solid.put({ x, z }, ry, y), g = kit.glass.put({ x, z }, ry, y), H = 3.3 + rand() * 1.3, door = kit.pick(DOORS), rise = 1.8 + rand() * 0.5, f = d / 2
  b.box(shade(wall, 0.8), w + 0.1, 1.2, d + 0.1, { y: -0.9 }).box(wall, w, H, d).gable(roof, wall, w + 0.3, rise, d + 0.9, { y: H }).box(shade(roof, 0.75), w + 0.3, 0.16, 0.28, { y: H + rise - 0.06 })
  for (let k = 1; k < 4; k++) for (const s of [-1, 1]) b.box(shade(roof, 0.86), w + 0.32, 0.05, 0.08, { y: H + rise * (1 - k / 4) - 0.02, z: s * (d + 0.9) / 2 * k / 4, rx: s * Math.atan2(rise, f + 0.45) })
  const c = (rand() < 0.5 ? -1 : 1) * (w / 2 - 0.7), u = rand() < 0.5 ? -1 : 1
  b.box(0xa8604a, 0.8, 1.4, 0.9, { x: c, y: H + rise - 0.7 }).cylinder(0xd08a5c, 0.17, 0.4, { x: c - 0.17, y: H + rise + 0.7 }, 7).cylinder(0xd08a5c, 0.17, 0.4, { x: c + 0.19, y: H + rise + 0.7 }, 7)
  b.box(door, 1, 2.1, 0.14, { x: u * w * 0.26, z: f + 0.02 }).box(CREAM, 1.3, 0.14, 0.5, { x: u * w * 0.26, y: 2.2, z: f + 0.12 })
  for (const [a, h] of [[-u * w * 0.2, 0.9], [-0.25 * w, H - 1.35], [0.25 * w, H - 1.35]]) { b.box(0xffffff, 1.35, 1.15, 0.12, { x: a, y: h, z: f }); g.box(WINDOW, 1.08, 0.88, 0.18, { x: a, y: h + 0.13, z: f }) }
  for (const s of [-1, 1]) { b.box(0xffffff, 0.12, 1.15, 1.35, { x: s * w / 2, y: 1.2 }); g.box(WINDOW, 0.18, 0.88, 1.08, { x: s * w / 2, y: 1.33 }) }
}
export function tree(kit: Kit, x: number, z: number, y: number, big = 1) {
  const { rand } = kit, t = kit.solid.put({ x, z }, rand() * 6, y - 0.4), l = kit.leaves.put({ x, z }, rand() * 6, y)
  t.cylinder(0x7a5a40, 0.24 * big, 1.9 * big, {}, 6)
  if (rand() < 0.55) for (let i = 0; i < 3; i++) l.cone(shade(0xffffff, 0.72 + i * 0.12 + rand() * 0.06), (1.75 - i * 0.42) * big, 1.9 * big, { y: (1 + i * 1.05) * big, ry: i }, 7)
  else { l.blob(shade(0xffffff, 0.85 + rand() * 0.15), 1.55 * big, { y: 2.6 * big, sy: 0.9 }); l.blob(shade(0xffffff, 1.02 + rand() * 0.1), 1.05 * big, { x: 0.6 * big, y: 3.4 * big, z: 0.3 * big }) }
}
export function boulder(kit: Kit, x: number, z: number, y: number, r: number) { const { rand } = kit; kit.solid.put({ x, z }, rand() * 6, y).blob(shade(rand() < 0.5 ? ROCK : SCREE, 0.95 + rand() * 0.15), r, { sy: 0.75, sx: 1 + rand() * 0.4, rx: rand() }, 0) }
/** Trees and boulders wherever there's room: `n` tries. free: false where nothing may stand. */
export function scatter(kit: Kit, land: Land, ground: Ground, n: number, free: (x: number, z: number) => boolean) {
  const { rand } = kit
  for (let i = 0; i < n; i++) {
    const x = rand() * land.width, z = rand() * land.depth, d = -land.shore(x, z)
    if (d < 2.5 || !free(x, z)) continue
    const y = ground.height(x, z), wood = noise(x / 24 + 3, z / 24 + 11), rock = land.isle(x, z).kind === 'rock'
    if (d > 8 && wood > (rock ? 0.68 : 0.46)) tree(kit, x, z, y, 0.8 + rand() * 0.55)
    else if (rand() < (rock ? 0.5 : 0.12)) boulder(kit, x, z, y, 0.4 + rand() * (rock ? 1.3 : 0.6))
    else if (d > 7 && rand() < 0.4) for (let k = 0; k < 3; k++) kit.leaves.put({ x: x + rand() * 2, z: z + rand() * 2 }, rand() * 6, y - 0.1).blob(shade(0xffffff, 0.8 + rand() * 0.3), 0.45 + rand() * 0.3, { sy: 0.7 }, 0)
  }
}
/** A wooden jetty out from the origin along +z, `l` long and `w` wide, with fenders and a flag at the end. */
export function jetty(kit: Kit, p: Point & { yaw: number }, l: number, w: number, colour?: Colour) {
  const b = kit.solid.put(p, p.yaw), y = 1.05
  for (let i = -3; i < l / 0.62; i++) b.box(shade(0xb48a5c, 0.88 + (i * 7 % 5 + 5) % 5 * 0.06), w, 0.14, 0.54, { y, z: 0.31 + i * 0.62 })
  for (const s of [-1, 1]) {
    b.box(0x7a5a40, 0.22, 0.24, l + 1.6, { x: s * (w / 2 - 0.3), y: y - 0.22, z: l / 2 - 0.8 })
    for (let z = 0.8; z <= l; z += (l - 1.2) / Math.max(1, Math.round(l / 5))) b.cylinder(0x6b5140, 0.24, 3.3, { x: s * (w / 2 + 0.05), y: -1.6, z }, 8).cylinder(WHITE, 0.25, 0.14, { x: s * (w / 2 + 0.05), y: 1.7, z }, 8)
  }
  for (const s of [-0.6, 0.6]) b.cylinder(DARK, 0.5, 0.3, { x: s * w / 2, y: 0.55, z: l + 0.05, rx: Math.PI / 2 }, 12)
  if (colour === undefined) return
  const c = kit.clean.put(p, p.yaw)
  c.box(colour, w + 0.06, 0.05, 1.3, { y: y + 0.13, z: l - 0.9 }) // a band of its colour across the end
  c.cylinder(WHITE, 0.11, 6.4, { x: w / 2 - 0.1, y, z: l - 2.4 }, 7).blob(YELLOW, 0.2, { x: w / 2 - 0.1, y: y + 6.5, z: l - 2.4 })
}
/** A sheep, facing +z, with its feet on the origin. */
export function sheep(b: Batch, at: Place = {}, big = 1) {
  const was = b.offset, o = was ?? {}, a = o.ry ?? 0, { x = 0, y = 0, z = 0, ry = 0 } = at
  b.offset = { x: (o.x ?? 0) + x * Math.cos(a) + z * Math.sin(a), y: (o.y ?? 0) + y, z: (o.z ?? 0) - x * Math.sin(a) + z * Math.cos(a), ry: a + ry }
  for (const s of [-1, 1]) for (const e of [-1, 1]) b.box(DARK, 0.14 * big, 0.5 * big, 0.14 * big, { x: s * 0.26 * big, z: e * 0.38 * big })
  b.blob(WHITE, 0.62 * big, { y: 0.86 * big, sz: 1.25, sy: 0.86 }).blob(0xffffff, 0.4 * big, { x: 0.12 * big, y: 1.2 * big, z: -0.22 * big }).blob(0xffffff, 0.36 * big, { x: -0.16 * big, y: 1.18 * big, z: 0.24 * big })
  b.box(DARK, 0.34 * big, 0.4 * big, 0.46 * big, { y: 0.9 * big, z: 0.82 * big }).blob(WHITE, 0.24 * big, { y: 1.34 * big, z: 0.78 * big })
  for (const s of [-1, 1]) b.box(DARK, 0.26 * big, 0.1 * big, 0.12 * big, { x: s * 0.27 * big, y: 1.14 * big, z: 0.76 * big, rz: s * -0.3 }).box(0xffffff, 0.09 * big, 0.09 * big, 0.04 * big, { x: s * 0.1 * big, y: 1.12 * big, z: 1.05 * big })
  b.offset = was
}
