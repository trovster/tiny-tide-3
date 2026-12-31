import type { Drive } from '../sea/Hull'
import { Pilot } from '../sea/Pilot'
import { ahead, angle, clamp, far } from '../sea/Sea'
import type { Point } from '../sea/Sea'
import type { Berth, Shift } from './Shift'

/** The way to bring a ship in, for the tug at the front of it. The last leg runs along the quay. */
const WAYS: Record<Berth, Point[]> = {
  boxes: [{ x: 346, z: 172 }, { x: 304, z: 148 }, { x: 260, z: 94 }, { x: 232, z: 64 }], cruises: [{ x: 372, z: 200 }, { x: 322, z: 178 }, { x: 258, z: 256 }, { x: 232, z: 277 }], sea: [{ x: 214, z: 64 }, { x: 262, z: 96 }, { x: 300, z: 150 }, { x: 340, z: 172 }, { x: 500, z: 172 }],
}
/** Works a shift: see Pilot.ts. */
export class Bot {
  private pilot: Pilot
  private shift: Shift
  private leg = 0
  private job = -1
  constructor(shift: Shift) { this.shift = shift; this.pilot = new Pilot(shift.land) }
  input(dt: number): Drive {
    const s = this.shift, { target, tug, ship, traffic } = s, others = traffic.movers
    if (s.job !== this.job) { this.job = s.job; this.leg = 0 }
    if (target.kind === 'raft') { // stop beside it: it's easily shoved out of the way
      const d = far(tug, target) || 1
      if (d < 9.5) return { steer: 0, throttle: tug.way < -0.4 ? 0.5 : 0, brake: tug.way > 0.4 ? 1 : 0 }
      return this.pilot.steer(tug, { x: target.x + (tug.x - target.x) / d * 7, z: target.z + (tug.z - target.z) / d * 7 }, dt, { room: 5.4, cruise: d < 26 ? 3.5 : 8.4, stop: true, others })
    }
    if (!ship) return this.pilot.steer(tug, target, dt, { room: 5.4, cruise: target.kind === 'soul' ? far(tug, target) < 22 ? 2.6 : 8.4 : 8.4, stop: target.kind !== 'soul', others })
    if (!s.rope) {
      const { hull } = ship, front = ship.to === 'sea' ? ahead(hull, hull.def.length / 2 + 9, -7) : ahead(hull, hull.def.length / 2 + 11)
      if (far(tug, front) < 7 && tug.speed < 2 && s.reach) s.toggle()
      return this.pilot.steer(tug, front, dt, { room: 5.4, cruise: 7.6, stop: true, others })
    }
    const way = WAYS[ship.to], { hull, berth } = ship
    while (this.leg < way.length && far(tug, way[this.leg]) < 13) this.leg++
    // Nothing stops quickly, so the pull eases off well before the end, and there's never any going astern with a ship close behind.
    const last = this.leg === way.length, to = last ? { x: tug.x - 40, z: berth.z + (ship.to === 'boxes' ? 3 : -4) } : way[this.leg]
    const want = last && ship.to !== 'sea' ? clamp(0.5 + (far(hull, berth) - 6) * 0.075, 0, 5) : 5, drive = this.pilot.steer(tug, to, dt, { room: 4, cruise: 6 })
    if (hull.speed < 0.5 && Math.abs(angle(Math.atan2(to.x - tug.x, to.z - tug.z) - tug.yaw)) > 0.8) return { ...drive, throttle: Math.min(drive.throttle, 0.6) } // turn round first
    const most = s.rope.line.tension > 20 ? 1 : 0.6 // the slack is taken up gently, or the rope parts
    return { steer: drive.steer, throttle: hull.speed < want ? clamp((want - hull.speed) * 0.8, 0.25, most) : 0, brake: 0 }
  }
}
