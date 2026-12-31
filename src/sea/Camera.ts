import { PerspectiveCamera, Vector3 } from 'three'
import type { Point } from './Sea'

const FOV = 40, VIEW = 2 * Math.tan(FOV / 2 * Math.PI / 180) // metres seen from top to bottom, per metre of height
export interface Framing { /** How far it leans back from straight down (degrees). */ tilt: number; /** Height when still and at full speed (m). */ low: number; high: number; /** Full speed (m/s). */ top: number; /** Always show at least this many metres across, so portrait pulls back. */ narrowest: number; /** Seconds that it looks ahead. */ lead: number }

const ease = (t: number) => t * t * (3 - 2 * t)
/** Looks down on the boat, north up. Rises with speed and looks ahead. */
export class Overhead {
  readonly camera = new PerspectiveCamera(FOV, 1, 8, 420)
  readonly focus = new Vector3()
  /** How far away the edge of the picture is (m), for fitting shadows. */
  reach = 30
  framing: Framing
  private height = 0
  private lead = new Vector3()
  private jolt = 0
  private aspect = 1
  constructor(framing: Framing) { this.framing = framing; this.height = framing.low }
  resize(width: number, height: number) { this.aspect = width / height; this.camera.aspect = this.aspect; this.camera.updateProjectionMatrix() }
  shake(amount: number) { this.jolt = Math.min(1.1, Math.max(this.jolt, amount)) }
  /** Something to turn to look at. */
  look?: Point
  private seen: Point = { x: 0, z: 0 }
  private turned = 0
  /** aside: share of the picture's width to shift the boat to the right, for the title screen. */
  update(at: Point, v: { vx: number; vz: number }, dt: number, aside = 0, snap = false) {
    const { tilt, low, high, top, narrowest, lead } = this.framing, lean = tilt * Math.PI / 180, k = snap ? 1 : 1 - Math.exp(-1.6 * dt), speed = Math.min(1, Math.hypot(v.vx, v.vz) / top)
    this.height += (Math.max(low + (high - low) * speed, narrowest / (VIEW * this.aspect)) - this.height) * k
    this.lead.lerp(new Vector3(v.vx, 0, v.vz).multiplyScalar(lead), k)
    const deep = this.height * VIEW, wide = deep * this.aspect
    this.reach = Math.hypot(deep / Math.cos(lean), wide) / 2 + 8
    // On a narrow screen don't look so far to the side that the boat leaves the picture.
    const lx = Math.max(-wide * 0.3, Math.min(wide * 0.3, this.lead.x)), lz = Math.max(-deep * 0.28, Math.min(deep * 0.28, this.lead.z))
    this.focus.set(at.x + (aside ? lx * 0.3 : lx) - wide * aside, 0, at.z + (aside ? 0 : lz))
    this.turned = snap ? 0 : this.turned + ((this.look ? 1 : 0) - this.turned) * (1 - Math.exp((this.look ? -1.1 : -2.5) * dt))
    if (this.look) this.seen = { x: this.look.x, z: this.look.z }
    this.focus.lerp(new Vector3(this.seen.x, 0, this.seen.z), ease(this.turned))
    this.jolt *= Math.exp(-5 * dt)
    const t = performance.now() / 1000, sx = Math.sin(t * 61) * this.jolt * 0.5, sz = Math.cos(t * 47) * this.jolt * 0.5
    this.camera.position.set(this.focus.x + sx, Math.cos(lean) * this.height, this.focus.z + Math.sin(lean) * this.height + sz)
    this.camera.lookAt(this.focus.x + sx, 0, this.focus.z + sz)
  }
}
