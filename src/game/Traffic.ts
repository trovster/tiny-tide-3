import { closest } from '../sea/Hull'
import type { Wall } from '../sea/Hull'
import { loop } from '../sea/Land'
import { ahead, angle, clamp, far, Wake } from '../sea/Sea'
import type { Point, Pose, Sea } from '../sea/Sea'

export type Kind = 'trawler' | 'speedboat' | 'yacht'
/** Length and width (m), speed (m/s), and how big a wake it leaves (m). */
export const KINDS: Record<Kind, { length: number; width: number; speed: number; wake: number }> = {
  trawler: { length: 14, width: 4.6, speed: 5.4, wake: 0.62 }, speedboat: { length: 7, width: 2.6, speed: 12.5, wake: 0.85 }, yacht: { length: 11, width: 3.6, speed: 3.6, wake: 0.18 },
}
/** Round and round, always the same way. Checked by tests/sim.test.mjs. */
const ROUTES: { kind: Kind; colour: number; path: [number, number][] }[] = [
  { kind: 'trawler', colour: 0x2f6f9f, path: [[300, 196], [340, 193], [430, 190], [446, 180], [430, 156], [340, 148], [296, 140], [262, 112], [200, 104], [130, 106], [104, 140], [104, 200], [140, 236], [250, 236]] },
  { kind: 'speedboat', colour: 0xf2ead8, path: [[200, 124], [250, 126], [284, 160], [280, 204], [240, 226], [150, 224], [120, 190], [124, 142], [160, 126]] },
  { kind: 'yacht', colour: 0xc4552e, path: [[350, 60], [400, 26], [470, 30], [506, 70], [508, 190], [506, 260], [480, 256], [444, 200], [440, 150], [452, 100], [420, 62]] },
  { kind: 'speedboat', colour: 0x8fd13f, path: [[350, 290], [390, 286], [430, 300], [446, 316], [500, 316], [510, 270], [500, 210], [470, 196], [400, 200], [352, 210], [346, 250]] },
]
/** Something to give way to. r: half its width, if it's a ship, which moves anything that doesn't. */
export type Other = Pose & { r?: number }
export class Mover implements Pose {
  readonly kind: Kind; readonly colour: number; readonly path: Point[]
  readonly wake: Wake
  x = 0; z = 0; yaw = 0; speed: number
  private i: number
  hooted = 0
  constructor({ kind, colour, path }: typeof ROUTES[number], from: number) {
    this.kind = kind; this.colour = colour; this.path = loop(path, 4); this.i = Math.floor(this.path.length * from); this.speed = KINDS[kind].speed
    const a = this.path[this.i], b = this.path[(this.i + 1) % this.path.length]
    this.x = a.x; this.z = a.z; this.yaw = Math.atan2(b.x - a.x, b.z - a.z); this.wake = new Wake(KINDS[kind].wake, KINDS[kind].width / 2)
  }
  get wall(): Wall { const { length, width } = KINDS[this.kind], r = width / 2, f = ahead(this, length / 2 - r), b = ahead(this, r - length / 2); return { x0: b.x, z0: b.z, x1: f.x, z1: f.z, r, vx: Math.sin(this.yaw) * this.speed, vz: Math.cos(this.yaw) * this.speed, kind: 'mover' } }
  /** Returns true when it hoots at something in its way. */
  step(dt: number, sea: Sea, others: Other[]) {
    const { length, speed } = KINDS[this.kind], n = this.path.length
    let guard = n
    while (far(this, this.path[this.i]) < length * 0.75 && guard--) this.i = (this.i + 1) % n
    const aim = this.path[this.i], turn = angle(Math.atan2(aim.x - this.x, aim.z - this.z) - this.yaw)
    this.yaw += clamp(turn * 2, -0.9, 0.9) * dt * Math.min(1, this.speed / 3 + 0.2)
    let want = speed * (Math.abs(turn) > 0.7 ? 0.6 : 1), blocked = false
    const nose = ahead(this, length / 2), look = ahead(this, length / 2 + 5 + this.speed * 1.4)
    for (const o of others) { // give way to whatever is in front
      const [a, b] = closest(nose.x, nose.z, look.x, look.z, o.x, o.z, o.x, o.z), d = Math.hypot(a[0] - b[0], a[1] - b[1])
      if (d < (o.r ?? 2.5) + 3) { want = 0; blocked = true }
    }
    this.speed += clamp(want - this.speed, -5 * dt, 2 * dt)
    this.x += Math.sin(this.yaw) * this.speed * dt; this.z += Math.cos(this.yaw) * this.speed * dt
    for (const o of others) if (o.r) { // a ship can't stop, so it's the little boat that gets out of the way
      const w = this.wall, [a, b] = closest(w.x0, w.z0, w.x1, w.z1, o.x, o.z, o.x, o.z), dx = a[0] - b[0], dz = a[1] - b[1], d = Math.hypot(dx, dz) || 1, over = o.r + w.r - d
      if (over > 0) { this.x += dx / d * over; this.z += dz / d * over }
    }
    this.wake.update(sea.time, { ...ahead(this, -length * 0.42), yaw: this.yaw }, this.speed, speed)
    this.hooted -= dt
    if (blocked && this.hooted < 0) { this.hooted = 4; return true }
    return false
  }
}
export class Traffic {
  readonly movers: Mover[]
  constructor(count: number) { this.movers = ROUTES.slice(0, count).map((r, i) => new Mover(r, (i * 0.37) % 1)) }
  /** Everything that is in the way of the boats, and the ones that hooted at it. */
  step(dt: number, sea: Sea, hulls: Other[]) { return this.movers.filter(m => m.step(dt, sea, [...hulls, ...this.movers.filter(o => o !== m)])) }
}
export const routes = ROUTES
