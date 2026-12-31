import { clearOf } from './Hull'
import type { Post, Wall, Waters } from './Hull'
import { clamp, far } from './Sea'
import type { Point } from './Sea'

/** A lump of land. shape: points round its shore, joined by curves, or by straight lines for a quay. */
export interface Isle {
  name: string; shape: [x: number, z: number][]
  /** quay: flat and square, with walls round it. rock: steep and grey. */
  kind?: 'quay' | 'rock'
  /** How high its hills are (m). */
  hills?: number
}
/** Somewhere flat, for a building or a path. y: how high. */
export interface Flat extends Point { r: number; y: number }

/** A closed curve through the points, with a point every `gap` metres or so. */
export function loop(shape: readonly (readonly [number, number])[], gap = 3): Point[] {
  const n = shape.length, out: Point[] = []
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(k => shape[(i + k + n) % n]), steps = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / gap))
    for (let s = 0; s < steps; s++) {
      const t = s / steps, f = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)
      out.push({ x: f(0), z: f(1) })
    }
  }
  return out
}

const CELL = 1.5 // metres between the points where the distance to the shore is kept
const WAY = 6 // and between the points that routes go through
export const MARGIN = 60 // metres kept past the edge of the map

/** Everything that isn't water, with the distance to the nearest shore from anywhere, and routes round it. */
export class Land implements Waters {
  readonly isles: Isle[]
  readonly outlines: Point[][]
  readonly width: number; readonly depth: number
  readonly cols: number; readonly rows: number
  /** Metres to the shore, below 0 on land: rows of `cols`, starting MARGIN outside the north west corner. */
  readonly field: Float32Array
  /** Which isle is nearest to each of those points. */
  readonly owner: Uint8Array
  readonly cell = CELL
  walls: Wall[]
  posts: Post[]
  private room?: Float32Array
  constructor(isles: Isle[], width: number, depth: number, walls: Wall[] = [], posts: Post[] = []) {
    this.isles = isles; this.width = width; this.depth = depth; this.walls = walls; this.posts = posts
    this.outlines = isles.map(i => i.kind === 'quay' ? i.shape.map(([x, z]) => ({ x, z })) : loop(i.shape))
    const cols = this.cols = Math.ceil((width + MARGIN * 2) / CELL) + 1, rows = this.rows = Math.ceil((depth + MARGIN * 2) / CELL) + 1
    this.field = new Float32Array(cols * rows).fill(80); this.owner = new Uint8Array(cols * rows)
    for (const [k, line] of this.outlines.entries()) {
      const xs = line.map(p => p.x), zs = line.map(p => p.z), near = 40, c0 = Math.max(0, Math.floor((Math.min(...xs) - near + MARGIN) / CELL)), c1 = Math.min(cols - 1, Math.ceil((Math.max(...xs) + near + MARGIN) / CELL)), r0 = Math.max(0, Math.floor((Math.min(...zs) - near + MARGIN) / CELL)), r1 = Math.min(rows - 1, Math.ceil((Math.max(...zs) + near + MARGIN) / CELL))
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const d = offshore({ x: c * CELL - MARGIN, z: r * CELL - MARGIN }, line), i = r * cols + c
        if (d < this.field[i]) { this.field[i] = d; this.owner[i] = k }
      }
    }
  }
  shore(x: number, z: number) {
    const u = clamp((x + MARGIN) / CELL, 0, this.cols - 1.001), v = clamp((z + MARGIN) / CELL, 0, this.rows - 1.001), c = Math.floor(u), r = Math.floor(v), i = r * this.cols + c, f = this.field, a = u - c, b = v - r
    return (f[i] * (1 - a) + f[i + 1] * a) * (1 - b) + (f[i + this.cols] * (1 - a) + f[i + this.cols + 1] * a) * b
  }
  /** The isle that is nearest. */
  isle(x: number, z: number) { return this.isles[this.owner[clamp(Math.round((z + MARGIN) / CELL), 0, this.rows - 1) * this.cols + clamp(Math.round((x + MARGIN) / CELL), 0, this.cols - 1)]] }
  seaward(x: number, z: number) {
    const e = 1.2, dx = this.shore(x + e, z) - this.shore(x - e, z), dz = this.shore(x, z + e) - this.shore(x, z - e), l = Math.hypot(dx, dz) || 1
    return { x: dx / l, z: dz / l }
  }
  /** Metres clear of everything that doesn't move. */
  clear(p: Point) {
    let d = this.shore(p.x, p.z)
    for (const w of this.walls) d = Math.min(d, clearOf(p, w))
    for (const o of this.posts) if (!o.down) d = Math.min(d, far(p, o) - o.r)
    return d
  }
  private get grid() {
    if (this.room) return this.room
    const cols = Math.ceil(this.width / WAY), rows = Math.ceil(this.depth / WAY)
    return this.room = Float32Array.from({ length: cols * rows }, (_, i) => this.clear({ x: (i % cols + 0.5) * WAY, z: (Math.floor(i / cols) + 0.5) * WAY }))
  }
  /** Forget what is in the way, after it has moved. */
  changed() { this.room = undefined }
  /** Whether there's a clear run between two places. */
  straight(a: Point, b: Point, room: number) {
    const d = far(a, b), n = Math.ceil(d / 2)
    for (let i = 1; i < n; i++) { const end = Math.min(i, n - i) * d / n; if (this.clear({ x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n }) < (end < room * 1.5 ? Math.min(room, 2) : room)) return false } // there's less room at either end, by a jetty
    return true
  }
  /** The way from one place to another, keeping `room` metres clear where it can. Undefined if there isn't one. */
  route(from: Point, to: Point, room: number): Point[] | undefined {
    const g = this.grid, cols = Math.ceil(this.width / WAY), rows = Math.ceil(this.depth / WAY), cell = (p: Point) => clamp(Math.floor(p.z / WAY), 0, rows - 1) * cols + clamp(Math.floor(p.x / WAY), 0, cols - 1)
    const at = (i: number) => ({ x: (i % cols + 0.5) * WAY, z: (Math.floor(i / cols) + 0.5) * WAY }), start = cell(from), end = cell(to)
    const cost = new Float32Array(g.length).fill(Infinity), came = new Int32Array(g.length).fill(-1), done = new Uint8Array(g.length), open: [number, number][] = [[0, start]]
    cost[start] = 0
    while (open.length) {
      let k = 0
      for (let i = 1; i < open.length; i++) if (open[i][0] < open[k][0]) k = i
      const [[, i]] = open.splice(k, 1)
      if (i === end) break
      if (done[i]) continue
      done[i] = 1
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const c = i % cols + dx, r = Math.floor(i / cols) + dz, j = r * cols + c
        if (!dx && !dz || c < 0 || r < 0 || c >= cols || r >= rows || done[j]) continue
        const close = far(at(j), to) < room * 2.5 || far(at(j), from) < room * 2.5
        if (g[j] < (close ? Math.min(1, room) : room)) continue
        const next = cost[i] + Math.hypot(dx, dz) * (1 + Math.max(0, 2 - g[j] / room) * 1.6)
        if (next < cost[j]) { cost[j] = next; came[j] = i; open.push([next + far(at(j), to) / WAY, j]) }
      }
    }
    if (came[end] < 0 && start !== end) return
    const cells: Point[] = [to]
    for (let i = end; i !== start && i >= 0; i = came[i]) cells.push(at(i))
    cells.push(from); cells.reverse()
    // Pull it tight.
    const out = [cells[0]]
    for (let i = 0; i < cells.length - 1;) { let j = cells.length - 1; while (j > i + 1 && !this.straight(cells[i], cells[j], room)) j--; out.push(cells[j]); i = j }
    return out
  }
}
/** Metres from the outline, below 0 inside it. */
function offshore(p: Point, line: Point[]) {
  let most = Infinity, inside = false
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
    const a = line[j], b = line[i], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), ex = p.x - a.x - dx * t, ez = p.z - a.z - dz * t
    most = Math.min(most, ex * ex + ez * ez)
    if (a.z > p.z !== b.z > p.z && p.x < dx * (p.z - a.z) / dz + a.x) inside = !inside
  }
  return Math.sqrt(most) * (inside ? -1 : 1)
}
