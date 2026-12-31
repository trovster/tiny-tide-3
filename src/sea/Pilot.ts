import type { Drive, Hull } from './Hull'
import type { Land } from './Land'
import { ahead, angle, clamp, far } from './Sea'
import type { Point, Pose } from './Sea'

export interface Orders { /** Metres to keep clear. */ room: number; /** The fastest it goes (m/s). */ cruise: number; /** Stop there, or go straight past. */ stop?: boolean; /** Whatever else is about. */ others?: (Pose & { speed: number })[]; /** Slows down this much sooner than a boat on its own, with something behind. */ heavy?: number }

/** Sails a boat carefully from wherever it is. It proves that every job can be finished, sets the times to beat, and plays behind the title. */
export class Pilot {
  private way: Point[] = []
  private goal: Point = { x: NaN, z: NaN }
  private slow = 0
  /** The nearest that it has been. */
  private best = Infinity
  private back = 0
  private turning = false
  private astern = false
  /** Seconds since it last changed between ahead and astern. */
  private gear = 0
  private side = 1
  private dodge = 0
  private look = 0
  /** Seconds until it looks at the chart again. */
  private plan = 0
  /** Seconds left of not dodging, after dodging got it stuck. */
  private numb = 0
  private land: Land
  constructor(land: Land) { this.land = land }
  /** How far to turn off the course to miss whatever is just ahead, like a buoy (rad). */
  private feel(hull: Hull, course: number, reach: number) {
    const wide = hull.def.width / 2 + 0.8
    let best = 0, least = Infinity
    for (const off of [0, 0.3, -0.3, 0.6, -0.6, 1, -1]) {
      let cost = Math.abs(off) + Math.abs(off - this.dodge) * 0.3
      for (let r = 5; r <= reach; r += 2.5) { const room = this.land.clear(ahead({ x: hull.x, z: hull.z, yaw: course + off }, r)); if (room < wide) cost += (wide - room) * (1 + 6 / r) }
      if (cost < least) { least = cost; best = off }
    }
    return best
  }
  steer(hull: Hull, to: Point, dt: number, { room, cruise, stop = false, others = [], heavy = 1 }: Orders): Drive {
    if (far(to, this.goal) > 2) { this.goal = { x: to.x, z: to.z }; this.best = Infinity; this.way = [] }
    if ((this.plan -= dt) < 0 || !this.way.length) { this.plan = 1.6; this.way = (this.land.route(hull, to, room) ?? this.land.route(hull, to, room * 0.55) ?? [hull, to]).slice(1) }
    while (this.way.length > 1 && far(hull, this.way[0]) < 6 + hull.speed * 0.5 && this.land.straight(hull, this.way[1], hull.def.width / 2 + 0.6)) this.way.shift()
    const next = this.way[0], left = this.way.reduce((sum, p, i) => sum + far(p, i ? this.way[i - 1] : hull), 0)
    // Aim off, to cancel whatever way it still has in the wrong direction.
    const d = far(hull, next) || 1, wx = (next.x - hull.x) / d, wz = (next.z - hull.z) / d, drift = hull.vx * -wz + hull.vz * wx, k = clamp(drift * 0.16, -0.7, 0.7)
    const course = Math.atan2(wx + wz * k, wz - wx * k)
    if ((this.look -= dt) < 0) { this.look = 0.06; this.dodge = this.numb > 0 ? 0 : this.feel(hull, course, Math.min(d, 5 + hull.speed * 1.7)) }
    const error = angle(course + this.dodge - hull.yaw)
    const easing = 1.15 / heavy
    let want = cruise * (1 - 0.72 * Math.min(1, Math.abs(error) / 1.1))
    for (let i = 0, run = 0; i < this.way.length - 1; i++) { // corners
      run += far(this.way[i], i ? this.way[i - 1] : hull)
      const a = i ? this.way[i - 1] : hull, b = this.way[i], c = this.way[i + 1], bend = Math.abs(angle(Math.atan2(c.x - b.x, c.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z)))
      want = Math.min(want, Math.sqrt((cruise / (1 + bend * 1.5)) ** 2 + 2 * easing * Math.max(0, run - 8)))
    }
    if (stop) want = Math.min(want, left < 2.2 ? 0 : Math.sqrt(2 * easing * Math.max(0.2, left - 1.8)))
    for (const o of others) { // someone coming: let them go by
      const dx = o.x - hull.x, dz = o.z - hull.z, vx = Math.sin(o.yaw) * o.speed - hull.vx, vz = Math.cos(o.yaw) * o.speed - hull.vz, vv = vx * vx + vz * vz || 1, t = clamp(-(dx * vx + dz * vz) / vv, 0, 5)
      if (t > 0 && Math.hypot(dx + vx * t, dz + vz * t) < 9 && Math.abs(angle(Math.atan2(dx, dz) - hull.yaw)) < 1.9) want = Math.min(want, 1.5)
    }
    if (left < this.best - 0.6 || want < 1) { this.best = left; this.slow = 0 } else this.slow += dt // no nearer: stuck
    if (this.slow > 9) { this.slow = 0; this.best = Infinity; this.back = 2.2; this.side = -this.side; this.way = []; this.numb = 9 }
    this.numb -= dt; this.back -= dt; this.gear += dt
    const { way } = hull, flow = clamp(way / 7, -1, 1) * 0.72 + hull.engine * 0.42, helm = (left: number) => clamp(left * (flow < 0 ? 1 : -1), -1, 1) // astern, the rudder works the other way
    if (this.back > 0) return { steer: this.side * 0.8, throttle: 0, brake: 1 }
    if (stop && left < 7 && Math.abs(error) > 1.9) return { steer: helm(angle(error + Math.PI) * 2.4), throttle: way < -1.6 ? 0.6 : 0, brake: way > -1.2 ? 0.8 : 0 } // just past it: back up
    if (Math.abs(error) > (this.turning ? 0.7 : 1.15) && way < 5) { // turn round where it is, ahead and astern by turns
      if (!this.turning) { this.turning = true; this.gear = 0; this.astern = way > 2.6 }
      if (this.gear > 0.7 && (this.gear > 2.4 || (this.astern ? way < -1.5 : way > 2.8))) { this.gear = 0; this.astern = !this.astern }
      return { steer: helm(Math.sign(error)), throttle: this.astern ? 0 : 1, brake: this.astern ? 1 : 0 }
    }
    this.turning = false
    return { steer: helm(error * 2.4 - hull.spin * 0.5), throttle: way < want ? clamp((want - way) * 1.2, 0.25, 1) : 0, brake: way > want + 0.7 || !want && way > 0.25 ? 1 : 0 }
  }
}
