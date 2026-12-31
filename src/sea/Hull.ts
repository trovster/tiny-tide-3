import { ahead, clamp } from './Sea'
import type { Point, Pose, Sea, Wake } from './Sea'

/** What a boat is like. Masses are in tonnes and forces in kilonewtons, so force over mass is m/s². */
export interface HullDef {
  length: number; width: number; mass: number
  /** Full ahead and full astern (m/s²), with nothing on board. There are no brakes: astern is all there is. */
  thrust: number; astern: number
  /** What the water takes: in proportion to the speed (per s), and to its square (per m). side: the same, going sideways. */
  ease: number; drag: number; side: number
  /** How hard the rudder turns it (rad/s²), and how soon it stops turning (per s). */
  turn: number; settle: number
  /** How far it leans over in a corner (rad per m/s²): outwards, or inwards below 0. squat: how far the bow lifts under power (rad). */
  bank: number; squat: number
}
/** steer: 1 is hard to the right. brake: astern. */
export interface Drive { steer: number; throttle: number; brake: number }
/** A solid edge: a capsule from (x0, z0) to (x1, z1) with radius r. vx and vz are for one that moves (m/s). */
export interface Wall { x0: number; z0: number; x1: number; z1: number; r: number; vx?: number; vz?: number; kind?: string }
/** Something round. gives: it goes over above this speed (m/s), and is `down` from then on. wobble is the speed of the last gentle knock. */
export interface Post extends Point { r: number; kind: string; gives?: number; down: boolean; dx: number; dz: number; wobble: number }
export interface Waters {
  /** Metres to the nearest shore, below 0 on land, and which way is out to sea. */
  shore(x: number, z: number): number
  seaward(x: number, z: number): Point
  walls: Wall[]
  posts: Post[]
}
/** What was hit in the last step, and how hard (m/s). */
export interface Knocks { shore: number; wall: number; post: number; hit?: Wall; felled: Post[] }

/** Closest points between the segments p1-p2 and q1-q2, as x and z pairs: [on p, on q]. */
export function closest(p1x: number, p1z: number, p2x: number, p2z: number, q1x: number, q1z: number, q2x: number, q2z: number) {
  const d1x = p2x - p1x, d1z = p2z - p1z, d2x = q2x - q1x, d2z = q2z - q1z, rx = p1x - q1x, rz = p1z - q1z
  const a = d1x * d1x + d1z * d1z, e = d2x * d2x + d2z * d2z, b = d1x * d2x + d1z * d2z, c = d1x * rx + d1z * rz, f = d2x * rx + d2z * rz, denom = a * e - b * b
  let s = denom > 1e-9 ? clamp((b * f - c * e) / denom, 0, 1) : e < 1e-9 && a > 1e-9 ? clamp(-c / a, 0, 1) : 0, t = e > 1e-9 ? (b * s + f) / e : 0
  if (t < 0) { t = 0; s = a > 1e-9 ? clamp(-c / a, 0, 1) : 0 } else if (t > 1) { t = 1; s = a > 1e-9 ? clamp((b - c) / a, 0, 1) : 0 }
  return [[p1x + d1x * s, p1z + d1z * s], [q1x + d2x * t, q1z + d2z * t]] as const
}
/** Room between a point and the surface of a wall (m). */
export const clearOf = (p: Point, w: Wall) => { const [, q] = closest(p.x, p.z, p.x, p.z, w.x0, w.z0, w.x1, w.z1); return Math.hypot(p.x - q[0], p.z - q[1]) - w.r }

/** A boat: it moves in the plane, with forces, and bobs, pitches and rolls on whatever water is under it. */
export class Hull implements Pose {
  readonly def: HullDef
  x = 0; z = 0; yaw = 0
  vx = 0; vz = 0
  /** Turning to its left (rad/s). */
  spin = 0
  /** What it carries (t). */
  load = 0
  /** -1 (full astern) to 1 (full ahead): the engine takes a moment. */
  engine = 0
  rudder = 0
  /** Height (m), bow up and leaning to its left (rad). */
  y = 0; pitch = 0; roll = 0
  private vy = 0; private vp = 0; private vr = 0
  /** Where it was a step ago. */
  before: Pose & { y: number; pitch: number; roll: number } = { x: 0, z: 0, yaw: 0, y: 0, pitch: 0, roll: 0 }
  knocks: Knocks = { shore: 0, wall: 0, post: 0, felled: [] }
  private fx = 0; private fz = 0; private torque = 0
  constructor(def: HullDef, at: Pose = { x: 0, z: 0, yaw: 0 }) { this.def = def; this.put(at) }

  get mass() { return this.def.mass + this.load }
  get inertia() { return this.mass * (this.def.length ** 2 + this.def.width ** 2) / 12 }
  get speed() { return Math.hypot(this.vx, this.vz) }
  /** Speed ahead, below 0 going astern (m/s). */
  get way() { return this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw) }
  /** Sideways push of a corner (m/s²), positive to its left. */
  get swing() { return -this.way * this.spin }
  /** Its shape in the water, or grown by `more`. */
  wall(more = 0): Wall { const r = this.def.width / 2, f = ahead(this, this.def.length / 2 - r), b = ahead(this, r - this.def.length / 2); return { x0: b.x, z0: b.z, x1: f.x, z1: f.z, r: r + more, vx: this.vx, vz: this.vz } }
  put({ x, z, yaw }: Pose) { this.x = x; this.z = z; this.yaw = yaw; this.vx = this.vz = this.spin = this.engine = this.rudder = this.vy = this.vp = this.vr = this.pitch = this.roll = this.y = 0; this.keep() }
  private keep() { const { x, z, yaw, y, pitch, roll } = this; Object.assign(this.before, { x, z, yaw, y, pitch, roll }) }
  /** Between the last step and this one, for drawing. */
  between(t: number) { const b = this.before, k = (a: number, c: number) => a + (c - a) * t; return { x: k(b.x, this.x), z: k(b.z, this.z), yaw: b.yaw + Math.atan2(Math.sin(this.yaw - b.yaw), Math.cos(this.yaw - b.yaw)) * t, y: k(b.y, this.y), pitch: k(b.pitch, this.pitch), roll: k(b.roll, this.roll) } }
  /** A force (kN) at a point on it, for the next step. */
  push(fx: number, fz: number, at: Point = this) { this.fx += fx; this.fz += fz; this.torque += (at.z - this.z) * fx - (at.x - this.x) * fz }
  /** How fast a point on it is moving. */
  at(p: Point) { return { x: this.vx + this.spin * (p.z - this.z), z: this.vz - this.spin * (p.x - this.x) } }

  /** grip: how well it holds the water, for a boat that has left it. */
  step(dt: number, input: Drive, sea?: Sea, waters?: Waters, own?: Wake, grip = 1) {
    this.keep()
    this.knocks = { shore: 0, wall: 0, post: 0, felled: [] }
    const { def } = this, s = Math.sin(this.yaw), c = Math.cos(this.yaw), share = def.mass / this.mass
    this.engine += clamp(input.throttle - input.brake - this.engine, -3.2 * dt, 3.2 * dt)
    this.rudder += (input.steer - this.rudder) * Math.min(1, dt * 12)
    let u = this.vx * s + this.vz * c, w = this.vx * c - this.vz * s
    u += (this.engine > 0 ? this.engine * def.thrust : this.engine * def.astern) * share * grip * dt
    u -= (def.ease * u + def.drag * u * Math.abs(u)) * Math.sqrt(share) * grip * dt
    w -= (def.side * w + 0.12 * w * Math.abs(w)) * grip * dt
    this.vx = u * s + w * c + this.fx / this.mass * dt; this.vz = u * c - w * s + this.fz / this.mass * dt
    // A rudder needs water going past it: from the boat's own way, or from the propeller.
    const flow = clamp(u / 7, -1, 1) * 0.72 + this.engine * 0.42
    this.spin += (-this.rudder * def.turn * flow * share * share * grip + this.torque / this.inertia) * dt
    this.spin *= Math.exp(-def.settle * (0.35 + 0.65 * grip) * dt)
    this.fx = this.fz = this.torque = 0
    this.x += this.vx * dt; this.z += this.vz * dt; this.yaw += this.spin * dt
    if (sea) this.bob(dt, sea, own)
    if (waters) this.collide(waters)
  }
  /** Rides the water: the bow, the stern and both sides go their own way, and the boat follows. */
  private bob(dt: number, sea: Sea, own?: Wake) {
    const { length, width, bank, squat } = this.def, l = length * 0.42, h = (f: number, left: number) => { const p = ahead(this, f, left); return sea.height(p.x, p.z, own) }
    const bow = h(l, 0), stern = h(-l, 0), left = h(0, width / 2), right = h(0, -width / 2), heavy = Math.sqrt(8 / Math.max(8, length))
    const level = (bow + stern + left + right) / 4 - this.load / this.def.mass * 0.9
    const pitch = Math.atan2(bow - stern, l * 2) + squat * this.engine * clamp(1.4 - this.speed / 12, 0.4, 1), roll = Math.atan2(right - left, width) + bank * this.swing
    this.vy += ((level - this.y) * 40 - this.vy * 7) * heavy * dt; this.y += this.vy * dt
    this.vp += ((pitch - this.pitch) * 34 - this.vp * 6) * heavy * dt; this.pitch += this.vp * dt
    this.vr += ((roll - this.roll) * 38 - this.vr * 4.4) * heavy * dt; this.roll += this.vr * dt
  }
  private collide(waters: Waters) {
    const { length, width } = this.def, r = width / 2, reach = length / 2 - r
    // The shore: round points along the keel, kept off the land.
    const n = Math.max(2, Math.ceil(reach * 2 / width))
    for (let i = 0; i <= n; i++) {
      const p = ahead(this, -reach + reach * 2 * i / n), d = waters.shore(p.x, p.z)
      if (d >= r) continue
      const out = waters.seaward(p.x, p.z)
      this.impact(out.x, out.z, { x: p.x - out.x * r, z: p.z - out.z * r }, (r - d) * 0.6, 'shore', 0.1)
    }
    for (const w of waters.walls) {
      if (Math.abs((w.x0 + w.x1) / 2 - this.x) + Math.abs((w.z0 + w.z1) / 2 - this.z) > length + Math.abs(w.x1 - w.x0) + Math.abs(w.z1 - w.z0) + w.r * 2 + 4) continue
      const was = this.knocks.wall
      this.against(w, 'wall', 0.25, w)
      if (this.knocks.wall > was) this.knocks.hit = w
    }
    for (const p of waters.posts) {
      if (p.down || Math.abs(p.x - this.x) + Math.abs(p.z - this.z) > length + 4) continue
      const a = ahead(this, -reach), b = ahead(this, reach), [on] = closest(a.x, a.z, b.x, b.z, p.x, p.z, p.x, p.z), dx = p.x - on[0], dz = p.z - on[1], d = Math.hypot(dx, dz)
      if (d >= r + p.r) continue
      const v = this.at({ x: on[0], z: on[1] }), into = d > 1e-4 ? (v.x * dx + v.z * dz) / d : this.speed
      if (p.gives !== undefined && into > p.gives) {
        const l = Math.hypot(v.x, v.z) || 1
        p.down = true; p.dx = v.x / l; p.dz = v.z / l; this.knocks.felled.push(p); this.knocks.post = Math.max(this.knocks.post, into)
        const slow = 1 - clamp(p.r * 0.35, 0.04, 0.3) * Math.min(1, 4 / this.mass); this.vx *= slow; this.vz *= slow
        continue
      }
      const was = this.knocks.post
      this.against({ x0: p.x, z0: p.z, x1: p.x, z1: p.z, r: p.r }, 'post', 0.3)
      if (this.knocks.post > was) { p.wobble = this.knocks.post; p.dx = dx / (d || 1); p.dz = dz / (d || 1) }
    }
  }
  private against(w: Wall, kind: 'wall' | 'post', bounce: number, moving?: Wall) {
    const r = this.def.width / 2, reach = this.def.length / 2 - r, a = ahead(this, -reach), b = ahead(this, reach), [p, q] = closest(a.x, a.z, b.x, b.z, w.x0, w.z0, w.x1, w.z1)
    let nx = p[0] - q[0], nz = p[1] - q[1], d = Math.hypot(nx, nz)
    if (d >= r + w.r) return
    if (d > 1e-5) { nx /= d; nz /= d } else { nx = this.x - q[0]; nz = this.z - q[1]; d = Math.hypot(nx, nz) || 1; nx /= d; nz /= d; d = 0 }
    this.impact(nx, nz, { x: p[0] - nx * r, z: p[1] - nz * r }, r + w.r - d, kind, bounce, moving)
  }
  private impact(nx: number, nz: number, at: Point, depth: number, kind: 'shore' | 'wall' | 'post', bounce: number, w?: Wall) {
    this.x += nx * depth; this.z += nz * depth
    const v = this.at(at), rvx = v.x - (w?.vx ?? 0), rvz = v.z - (w?.vz ?? 0), into = rvx * nx + rvz * nz
    if (into >= 0) return
    const rx = at.x - this.x, rz = at.z - this.z, arm = rz * nx - rx * nz, j = -(1 + (into < -1.5 ? bounce : 0)) * into / (1 / this.mass + arm * arm / this.inertia)
    const tx = -nz, tz = nx, slide = rvx * tx + rvz * tz, rub = -Math.sign(slide) * Math.min(Math.abs(slide) * this.mass * 0.3, j * (kind === 'shore' ? 0.3 : 0.12))
    const fx = nx * j + tx * rub, fz = nz * j + tz * rub
    this.vx += fx / this.mass; this.vz += fz / this.mass; this.spin = clamp(this.spin + (rz * fx - rx * fz) / this.inertia * 0.7, -2.4, 2.4)
    this.knocks[kind] = Math.max(this.knocks[kind], -into)
  }
}

/** Two boats that are both free to move. Returns how hard they met (m/s). */
export function meet(a: Hull, b: Hull, bounce = 0.2) {
  const p = a.wall(), q = b.wall(), [m, n] = closest(p.x0, p.z0, p.x1, p.z1, q.x0, q.z0, q.x1, q.z1)
  let nx = m[0] - n[0], nz = m[1] - n[1], d = Math.hypot(nx, nz)
  const depth = p.r + q.r - d
  if (depth <= 0) return 0
  if (d > 1e-5) { nx /= d; nz /= d } else { nx = a.x - b.x; nz = a.z - b.z; d = Math.hypot(nx, nz) || 1; nx /= d; nz /= d }
  const share = b.mass / (a.mass + b.mass)
  a.x += nx * depth * share; a.z += nz * depth * share; b.x -= nx * depth * (1 - share); b.z -= nz * depth * (1 - share)
  const at = { x: n[0] + nx * q.r, z: n[1] + nz * q.r }, va = a.at(at), vb = b.at(at), rvx = va.x - vb.x, rvz = va.z - vb.z, into = rvx * nx + rvz * nz
  if (into >= 0) return 0
  const arm = (h: Hull) => (at.z - h.z) * nx - (at.x - h.x) * nz, j = -(1 + (into < -1.5 ? bounce : 0)) * into / (1 / a.mass + 1 / b.mass + arm(a) ** 2 / a.inertia + arm(b) ** 2 / b.inertia)
  const slide = rvx * -nz + rvz * nx, rub = -Math.sign(slide) * Math.min(Math.abs(slide) * Math.min(a.mass, b.mass) * 0.4, j * 0.25), fx = nx * j - nz * rub, fz = nz * j + nx * rub
  for (const [h, s] of [[a, 1], [b, -1]] as const) { h.vx += fx * s / h.mass; h.vz += fz * s / h.mass; h.spin += ((at.z - h.z) * fx - (at.x - h.x) * fz) * s / h.inertia }
  return -into
}

/** A line between two boats. Slack, it does nothing. Taut, it pulls them together. */
export class Rope {
  length: number
  /** How hard it is pulling (kN). */
  tension = 0
  readonly stiff: number
  constructor(length: number, stiff = 11) { this.length = length; this.stiff = stiff }
  step(a: Hull, from: Point, b: Hull, to: Point) {
    const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d, va = a.at(from), vb = b.at(to)
    const part = (vb.x - va.x) * nx + (vb.z - va.z) * nz, m = Math.min(a.mass, b.mass)
    this.tension = d > this.length ? Math.max(0, (d - this.length) * this.stiff * (part < 0 ? 0.3 : 1) + part * Math.sqrt(this.stiff * m) * 0.9) : 0 // it gives back little of what it takes, so nobody is flung about
    a.push(nx * this.tension, nz * this.tension, from); b.push(-nx * this.tension, -nz * this.tension, to)
  }
}
