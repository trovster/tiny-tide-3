import { Group, Mesh, Scene, Vector3, WebGLRenderer } from 'three'
import type { MeshBasicMaterial } from 'three'
import { Haptics } from '../Haptics'
import { Overhead } from '../sea/Camera'
import { Line, Puffs, searchlight } from '../sea/Effects'
import { DECK, model, paintMood, pose, raft, solid, speedboat, trawler, yacht } from '../sea/Fleet'
import { Input } from '../sea/Input'
import { Light } from '../sea/Light'
import type { MoodName } from '../sea/Light'
import { Pointers, ring } from '../sea/Pointers'
import { RED, WHITE, YELLOW } from '../sea/Scenery'
import { ahead, clamp, far } from '../sea/Sea'
import { Batch } from '../sea/Shapes'
import { Sound } from '../sea/Sound'
import { billed, store, UI, unlocked } from '../ui/UI'
import { Bot } from './Bot'
import { RING, STATION } from './Harbour'
import { cargo, container, person, RAIL, ship as vessel, tug, turtle } from './Ships'
import { cleat, hook, Shift, SHIFTS, SHIPS, starsFor } from './Shift'
import type { ShiftEvent, ShiftId, ShipKind, TargetKind } from './Shift'
import { KINDS } from './Traffic'
import type { Kind } from './Traffic'
import { World } from './World'

const FRAME = { tilt: 36, low: 72, high: 88, top: 9, narrowest: 48, lead: 0.9 }
const STEP = 1 / 120, FOAM = 0xeaf7fa, GO = 0x7ee07a
const MOOD: Record<ShiftId, MoodName> = { wharf: 'morning', turtle: 'noon', cruise: 'sunset', plank: 'storm', pier: 'night' }
const FEEL = { engine: [16, 50], bump: [60, 30], lost: [160, 50, 90, 40], done: [60, 60, 60, 60, 160, 40] }
const LOOKS: Record<Kind, (c: number) => Batch> = { trawler, speedboat, yacht }
const PLACES: Record<TargetKind, string> = { ship: 'Ship', berth: 'Berth', sea: 'Out to sea', soul: 'Overboard', raft: 'Raft', station: 'Lifeboat station' }
/** Where rescued people stand on the deck. */
const SPOTS = [[-1.3, -2.6], [1.3, -2.6], [-1.3, -4], [1.4, -3.9], [0, -4.4]]

interface Flight { mesh: Mesh; from: Vector3; to: () => Vector3; age: number; length: number; height: number; spin: number; done: () => void }
/** The shape of a ship, drawn on the water where it goes. It's tinted when it's used. */
function outline(kind: ShipKind) {
  const b = new Batch(), { length: l, width: w } = SHIPS[kind], n = Math.round(l / 3.4)
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) b.quad(0xffffff, 0.55, l / n * 0.62, s * w / 2, (i - (n - 1) / 2) * l / n)
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.quad(0xffffff, w / 6.6, 0.55, (i - 1.5) * w / 4, s * l / 2)
  const m = new Mesh(b.geometry(), ring(1, WHITE).material); m.renderOrder = 3; m.position.y = 0.12
  return m
}

type Mode = 'title' | 'playing' | 'paused' | 'results'
export class Game {
  readonly renderer: WebGLRenderer
  readonly input = new Input()
  readonly ui: UI
  shift!: Shift
  mode: Mode = 'title'
  private haptics: Haptics
  private scene = new Scene()
  private view = new Overhead(FRAME)
  private light: Light
  private world?: World
  private tug = model(tug())
  private ships: { group: Group; cargo?: Mesh; lost: number }[] = []
  private floats = { raft: model(raft()), capsized: model(turtle()) }
  private people = new Map<number, { dry: Mesh; wet: Mesh; flying: boolean }>()
  private lamp = searchlight(44)
  private line = new Line()
  private pointers = new Pointers()
  private berths = { coaster: outline('coaster'), cargo: outline('cargo'), cruise: outline('cruise') }
  private offing = ring(17, 0xffffff, 0.8)
  private dock = ring(RING, 0xe5772e)
  private halo = ring(3, WHITE, 0.4)
  private puffs = new Puffs()
  private flights: Flight[] = []
  private movers: Group[] = []
  private sound?: Sound
  private muted = store.muted
  private bot?: Bot
  private index = 0
  /** The ship that the player has been told how to take in tow. */
  private hinted?: object
  /** How far the camera has moved over from the tug to the ship, 0 to 1. */
  private share = 0
  private accumulator = 0
  private last = 0
  private ending = 0
  private spray = 0
  private ratio = Math.min(devicePixelRatio, 2)
  private slow = 0
  private controller = new AbortController()
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, parent: HTMLElement) {
    this.canvas = canvas
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.light = new Light(this.scene, this.renderer)
    this.floats.raft.scale.setScalar(1.2); this.dock.position.set(STATION.x, 0.1, STATION.z)
    this.scene.add(this.tug, this.floats.raft, this.floats.capsized, this.lamp, this.line.mesh, this.pointers.root, ...Object.values(this.berths), this.offing, this.dock, this.halo, this.puffs.mesh)
    this.ui = new UI(parent, this.input, { start: i => this.start(i), resume: () => this.pause(), restart: () => this.start(this.index), menu: () => this.title(), pause: () => this.pause(), mute: () => this.mute(), preview: i => this.mood(i) })
    this.haptics = new Haptics(...this.ui.thumbs)
    this.ui.muted(this.muted)
    const { signal } = this.controller, sizer = new ResizeObserver(() => this.resize())
    sizer.observe(canvas); signal.addEventListener('abort', () => sizer.disconnect())
    addEventListener('blur', () => { if (this.mode === 'playing') this.pause() }, { signal })
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'playing') this.pause() }, { signal })
    // Tapping the sea sounds the horn.
    canvas.addEventListener('pointerdown', e => { if (this.mode === 'playing') this.input.press('horn', 'tap' + e.pointerId) }, { signal })
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) canvas.addEventListener(type, e => this.input.release('horn', 'tap' + e.pointerId), { signal })
    const wake = () => { if (this.mode === 'playing') this.wake() } // sound needs a tap or key press first, which ?shift= skips
    addEventListener('pointerdown', wake, { signal }); addEventListener('keydown', wake, { signal })
    this.title(); this.resize()
    this.renderer.setAnimationLoop(() => this.frame())
  }
  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h) return
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false)
    this.view.resize(w, h); this.look(0, true); this.draw()
  }
  /** Follows the tug, and leans over towards the ship when there's one close by. */
  private look(dt: number, snap = false) {
    const { ship, tug, rope } = this.shift, p = this.tug.position, near = !!ship && (!!rope || far(ship.hull, tug) < ship.hull.def.length / 2 + 24)
    this.share += ((near ? 0.42 : 0) - this.share) * (snap ? 1 : 1 - Math.exp(-1.1 * dt))
    const to = ship?.hull ?? p, room = ship ? this.share / 0.42 * Math.max(0, ship.hull.def.length - 26) * 0.55 : 0 // further up, for a bigger ship
    this.view.framing = { ...FRAME, low: FRAME.low + room, high: FRAME.high + room, narrowest: FRAME.narrowest + room * 0.45 }
    this.view.update({ x: p.x + (to.x - p.x) * this.share, z: p.z + (to.z - p.z) * this.share }, tug, dt, this.mode === 'title' ? this.canvas.clientWidth > this.canvas.clientHeight ? 0.2 : 0.0001 : 0, snap)
  }
  private wake() { try { this.sound ??= new Sound(this.muted, [98, 123, 147]); this.sound.engine = TUNE; this.sound.setActive(true) } catch { /* sound is optional */ } }
  private mood(i: number) { const m = this.light.set(MOOD[SHIFTS[i].id]); this.world?.mood(m); paintMood(m.glow); this.lamp.visible = m.glow > 0.3 }
  private load(shift: Shift) {
    this.shift = shift
    this.world?.dispose(); this.world = new World(shift.land, shift.sea)
    this.movers.forEach(m => m.removeFromParent()); this.movers = shift.traffic.movers.map(m => model(LOOKS[m.kind](m.colour)))
    this.ships.forEach(s => s.group.removeFromParent()); this.ships = shift.ships.map(s => ({ group: vessel(s.kind), lost: -1 }))
    this.people.forEach(p => { p.dry.removeFromParent(); p.wet.removeFromParent() }); this.people.clear()
    this.scene.add(this.world.root, ...this.movers, ...this.ships.map(s => s.group))
    this.flights.forEach(f => f.mesh.removeFromParent()); this.flights = []; this.view.look = undefined; this.hinted = undefined
    this.accumulator = 0; this.ending = 0; this.last = performance.now(); this.input.clear(); this.show()
  }
  title() { this.mode = 'title'; this.sound?.setActive(false); this.haptics.stop(); this.demo(); this.ui.title() }
  /** The bot works the latest shift behind the title, over and over. */
  private demo() {
    const i = Math.max(0, SHIFTS.findLastIndex((_, i) => unlocked(i)))
    this.load(new Shift(SHIFTS[i])); this.bot = new Bot(this.shift)
    for (let t = 0; t < 60 && !(this.shift.rope && this.shift.ship!.hull.speed > 2.5); t += STEP) this.shift.step(STEP, this.bot.input(STEP)) // start with something to do
    this.shift.events = []; this.mood(i); this.show(); this.look(0, true)
  }
  start(i: number) {
    this.mode = 'playing'; this.index = i; this.bot = undefined
    this.wake(); this.sound?.play('tap')
    this.load(new Shift(SHIFTS[i])); this.mood(i); this.ui.play(this.shift); this.look(0, true)
    setTimeout(() => { if (this.mode === 'playing' && this.shift.time < 1) this.brief() }, 500)
  }
  pause() {
    if (this.mode === 'playing') { this.mode = 'paused'; this.ui.pause(); this.sound?.setActive(false); this.haptics.stop() }
    else if (this.mode === 'paused') { this.mode = 'playing'; this.ui.play(this.shift); this.sound?.setActive(true); this.last = performance.now() }
    this.input.clear()
  }
  private mute() { this.muted = store.muted = !this.muted; this.sound?.setMuted(this.muted); this.ui.muted(this.muted) }
  /** Says what the job is. */
  private brief() {
    const { task, ship } = this.shift
    this.ui.toast(task.kind === 'raft' ? 'A raft is breaking up! Get to it, then slow right down' : task.kind === 'capsized' ? 'A boat’s gone over! Fish them out, slowly' : `The ${SHIPS[ship!.kind].name} needs a tow ${ship!.to === 'sea' ? 'out to sea' : 'to her berth'}`)
  }
  private finish() {
    const { def, time, scratches } = this.shift, stars = starsFor(def, time, scratches), { best, record } = store.save(def.id, time, stars)
    this.mode = 'results'; this.haptics.stop()
    this.ui.results(this.index, this.shift, stars, best, record, i => this.sound?.play('star', i)); this.input.clear()
  }

  private spot(i: number) { const [x, z] = SPOTS[i % 5]; return this.tug.localToWorld(new Vector3(x, DECK + 0.25, z)) }
  private fly(mesh: Mesh, from: Vector3, to: () => Vector3, length: number, height: number, done: () => void, spin = 0) { mesh.position.copy(from); this.scene.add(mesh); this.flights.push({ mesh, from, to, age: 0, length, height, spin, done }) }
  private react(e: ShiftEvent) {
    const { x, z } = e.at, s = this.shift, quiet = this.mode === 'title', near = Math.max(0, 1 - far(e.at, s.tug) / 90)
    const say = (text: string, warn = false) => { if (!quiet) this.ui.toast(text, warn) }, sound = (...a: Parameters<Sound['play']>) => { if (!quiet) this.sound?.play(...a) }, shake = (k: number) => { if (!quiet) this.view.shake(k) }, feel = (k: keyof typeof FEEL) => { if (!quiet) this.haptics.play(FEEL[k]) }
    const person = e.soul && this.people.get(e.soul.id)
    switch (e.type) {
      case 'job': this.later(2); break
      case 'rope': sound('rope'); say(s.ship!.to === 'sea' ? 'Line’s on. Ease her off the quay, then out to sea' : 'Line’s on. Ease away, and keep it tight'); break
      case 'cast': sound('drop'); say('Let go'); break
      case 'parted': sound('adrift'); shake(0.8); feel('lost'); say('The rope has parted! Take up the slack gently', true); break
      case 'far': say('Too far. Back up to either end of the ship', true); break
      case 'steady': say('In line! Now slow her down'); break
      case 'home': sound('toot'); this.puffs.burst(x, 6, z, [YELLOW, WHITE, 0x4fb0c9], 26, 0.4, 13); say(s.done || e.ship!.to !== 'sea' ? `The ${SHIPS[e.ship!.kind].name} is home!` : `Off she goes. Bon voyage!`); break
      case 'pickup': {
        const i = s.aboard - 1; if (person) { person.flying = true; this.fly(person.dry, new Vector3(x, 0, z), () => this.spot(i), 0.5, 3, () => { person.flying = false; sound('pickup', i + 1) }) }
        this.puffs.burst(x, 0.4, z, [FOAM, WHITE], 12, 0.24, 5); sound('help'); if (s.target.kind === 'station') say('Everybody’s aboard. Off to the lifeboat station'); break
      }
      case 'ashore': { const i = s.aboard, to = new Vector3(232 - i, 1.2, 172); if (person) { person.flying = true; this.fly(person.dry, this.spot(i), () => to, 0.5, 3, () => { person.dry.visible = false; sound('drop', i) }) } if (!i) say('Safe and sound. Tea all round!'); break }
      case 'swamp': say('Too fast! You’ll swamp them', true); break
      case 'breakup': sound('splash', 0.8, near); this.puffs.burst(x, 0.6, z, [0xb98a57, 0x8a6a48, FOAM], 30, 0.34, 7); say('The raft’s in bits! Fish them out', true); break
      case 'bump': sound('bump', e.power, Math.max(near, 0.2)); if (e.power! > 1.2) sound('creak', 1, near); if (e.power! > 2) { shake(e.power! * 0.08 * near); feel('bump') } if (e.power! > 1.4) this.puffs.burst(x, 0.6, z, [FOAM, WHITE], 7, 0.24, 4); break
      case 'bill': {
        const b = e.bill!, ship = s.ship
        if (b === 'buoy') { sound('clang', 1, Math.max(near, 0.3)); this.puffs.splash(x, z, 0.9) } else { sound('knock'); this.puffs.burst(x, 1.6, z, b === 'buffet' ? [YELLOW, 0x74b98a, RED, WHITE] : [0xc79a62, WHITE, 0x8f949c], 22, 0.3, 8) }
        if (b === 'ducks' && ship) { // a container goes over the side that's further from the land
          const w = ship.hull.def.width / 2 + 6, [p] = [1, -1].map(k => ahead(ship.hull, 6, k * w)).sort((a, b) => s.land.shore(b.x, b.z) - s.land.shore(a.x, a.z)), from = ahead(ship.hull, 6)
          this.fly(solid(container(new Batch(), 0xe5772e, {})), new Vector3(from.x, 9, from.z), () => new Vector3(p.x, -1, p.z), 1, 5, () => { this.puffs.splash(p.x, p.z, 1.3); sound('splash', 1, near); this.world?.spill(p.x, p.z) }, 3)
        }
        shake(0.8); feel('lost'); say(billed(b), true); break
      }
      case 'hoot': sound('honk', 1, near); break
      case 'edge': say('That’s far enough. The tide will bring you back', true); break
      case 'done': sound('done'); feel('done'); this.puffs.burst(s.tug.x, 2, s.tug.z, [YELLOW, WHITE, 0x4fb0c9, RED], 44, 0.3, 11); this.ending = 2.4; break
    }
  }
  /** Gives the last thing that was said time to be read before the next job. */
  private later(seconds: number) { const s = this.shift; setTimeout(() => { if (this.shift === s && this.mode === 'playing' && !s.done) this.brief() }, seconds * 1000) }

  private frame() {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw)
    this.last = now
    if (this.input.consume('mute')) this.mute()
    if (this.input.consume('pause') && (this.mode === 'playing' || this.mode === 'paused')) this.pause()
    if (this.mode === 'paused' || document.hidden) return
    if (this.input.consume('lights') && this.mode === 'playing') { this.lamp.visible = !this.lamp.visible; this.sound?.play('tap') }
    if (this.input.consume('reset') && this.mode === 'playing') { this.shift.recover(); this.show(); this.look(0, true) }
    if (this.input.consume('action') && this.mode === 'playing') this.shift.toggle()
    const s = this.shift
    this.accumulator += dt
    while (this.accumulator >= STEP) { this.input.update(STEP, s.tug.yaw); s.step(STEP, this.bot ? this.bot.input(STEP) : this.mode === 'results' ? IDLE : this.input); this.accumulator -= STEP }
    for (const e of s.events.splice(0)) this.react(e)
    this.show(); this.world!.update(dt, s.sea, s.tug); this.water(dt); this.puffs.update(dt); this.airborne(dt)
    this.look(dt); this.marks(this.mode === 'playing' && !s.done)
    if (this.mode === 'playing') {
      const { tug, reach } = s, pull = s.rope?.line.tension ?? 0
      this.sound?.update({ speed: Math.min(1, tug.speed / 9.5), throttle: this.input.throttle || this.input.brake * 0.8, horn: this.input.isHeld('horn'), bow: this.spray, sway: Math.min(1, pull / 210), shore: Math.max(0, 1 - s.land.shore(tug.x, tug.z) / 25), others: Math.max(0, ...s.traffic.movers.map(m => m.kind === 'yacht' ? 0 : 1 - far(m, tug) / 55)) })
      this.haptics.loop(this.input.throttle && pull > 60 ? FEEL.engine : undefined)
      if (reach && !s.rope && this.hinted !== reach.ship && !(reach.ship.to !== 'sea' && reach.ship.fits)) { this.hinted = reach.ship; this.ui.toast(document.body.classList.contains('touch') ? 'Close enough! Tap Rope to throw a line' : 'Close enough! Press Space to throw a line') }
      if (s.done && (this.ending -= dt) <= 0) this.finish()
    } else this.sound?.update({ speed: 0, throttle: 0 })
    if (this.mode === 'title' && s.done && (this.ending -= dt) <= 0) this.demo()
    this.draw(); this.adapt(raw)
  }
  /** The arrow, the rings and the outline that say where to go. */
  private marks(on: boolean) {
    const s = this.shift, { target, ship, sea, tug } = s, { kind } = target, beat = Math.sin(sea.time * 5), big = kind === 'berth' || kind === 'sea'
    const label = this.pointers.update(this.tug.position, on && !s.busy ? target : undefined, sea.time, big ? s.ship!.fits ? GO : YELLOW : kind === 'soul' || kind === 'raft' ? WHITE : kind === 'station' ? 0xf0935a : YELLOW, { round: 9.5, close: big ? 30 : 15, high: big ? 9 : 4.8 })
    for (const [k, m] of Object.entries(this.berths)) {
      m.visible = on && !!ship && ship.kind === k && ship.to !== 'sea'
      if (m.visible) { m.position.set(ship!.berth.x, 0.12, ship!.berth.z); m.rotation.y = ship!.berth.yaw; (m.material as MeshBasicMaterial).color.set(ship!.fits ? GO : YELLOW); (m.material as MeshBasicMaterial).opacity = 0.85 + beat * 0.15 }
    }
    this.offing.visible = on && ship?.to === 'sea'; if (ship) { this.offing.position.set(ship.berth.x, 0.12, ship.berth.z); this.offing.rotation.y = -sea.time * 0.2; (this.offing.material as MeshBasicMaterial).color.set(ship.fits ? GO : YELLOW) }
    this.dock.visible = on && kind === 'station'; this.dock.rotation.y = -sea.time * 0.4; this.dock.scale.setScalar(1 + beat * 0.03)
    // The end of the ship that a line would reach, or the next person to go to.
    const at = kind === 'soul' || kind === 'raft' ? target : ship && !s.rope ? cleat(ship.hull, s.reach?.end ?? 1) : undefined
    this.halo.visible = on && !!at; if (at) { this.halo.position.set(at.x, kind === 'soul' || kind === 'raft' ? 0.12 : RAIL[ship!.kind] + 1.6, at.z); this.halo.rotation.y = sea.time; this.halo.scale.setScalar((kind === 'raft' ? 1.7 : kind === 'soul' ? 0.7 : s.reach ? 1.1 : 0.8) + beat * 0.05) }
    if (this.mode !== 'playing') return
    const p = label && new Vector3(label.x + (label.x - tug.x) * 0.5, 3.4, label.z + (label.z - tug.z) * 0.4).project(this.view.camera), w = this.canvas.clientWidth, h = this.canvas.clientHeight
    this.ui.update(s, p ? { x: clamp((p.x + 1) / 2 * w, 80, w - 80), y: clamp((1 - p.y) / 2 * h, 60, h - 40), text: `${kind === 'berth' ? 'Berth' : kind === 'ship' ? SHIPS[ship!.kind].name : PLACES[kind]} ${Math.max(10, Math.round(far(target, big ? ship!.hull : tug) / 10) * 10)} m` } : null)
  }
  /** Puts everything that floats where it is. */
  private show() {
    const s = this.shift, t = this.accumulator / STEP, { tug, sea, float } = s
    pose(this.tug, tug, t)
    this.lamp.position.set(this.tug.position.x, 0, this.tug.position.z); this.lamp.rotation.y = this.tug.rotation.y
    s.traffic.movers.forEach((m, i) => { const g = this.movers[i], l = KINDS[m.kind].length * 0.4, f = { x: Math.sin(m.yaw) * l, z: Math.cos(m.yaw) * l }, a = sea.height(m.x + f.x, m.z + f.z, m.wake), b = sea.height(m.x - f.x, m.z - f.z, m.wake); g.position.set(m.x, (a + b) / 2, m.z); g.rotation.set(-Math.atan2(a - b, l * 2) - (m.kind === 'speedboat' ? 0.07 : 0), m.yaw, Math.sin(sea.time * 1.2 + i) * 0.05) })
    s.ships.forEach((o, i) => {
      const v = this.ships[i]
      pose(v.group, o.hull, t); v.group.visible = o.state !== 'gone'
      if (v.lost !== o.lost) { v.lost = o.lost; v.cargo?.removeFromParent(); v.cargo?.geometry.dispose(); if (o.kind !== 'cruise') v.group.add(v.cargo = cargo(o.kind, o.lost)) }
    })
    for (const [k, g] of Object.entries(this.floats)) { g.visible = float?.kind === k; if (g.visible) { pose(g, float!.hull, t); if (k === 'raft') g.rotation.z += Math.sin(sea.time * 3) * 0.12 * (1 - s.health) } }
    // Everybody, wherever they are.
    for (const [id, p] of this.people) if (!s.souls.some(o => o.id === id)) { if (!p.flying) p.dry.removeFromParent(); p.wet.removeFromParent(); this.people.delete(id) }
    let deck = 0
    for (const o of s.souls) {
      let p = this.people.get(o.id)
      if (!p) { this.people.set(o.id, p = { dry: solid(person(o.look)), wet: solid(person(o.look, true)), flying: false }); p.dry.scale.setScalar(1.3); p.wet.scale.setScalar(1.45); this.scene.add(p.dry, p.wet) }
      const wave = Math.sin(sea.time * 6 + o.look * 2) * 0.14, { dry, wet } = p, h = o.state === 'water' ? sea.height(o.x, o.z) : 0
      wet.visible = o.state === 'water'; wet.position.set(o.x, h - 0.55 + wave, o.z); wet.rotation.set(0, Math.atan2(tug.x - o.x, tug.z - o.z), wave)
      if (p.flying) continue
      dry.visible = o.state === 'raft' || o.state === 'aboard'
      if (o.state === 'raft') { dry.position.set(o.x, this.floats.raft.position.y + 0.7, o.z); dry.rotation.set(0, Math.atan2(tug.x - o.x, tug.z - o.z), wave) } else if (o.state === 'aboard') { dry.position.copy(this.spot(deck)); dry.rotation.set(0, this.tug.rotation.y + deck * 1.3, 0) }
      if (o.state === 'aboard') deck++
    }
    this.line.mesh.visible = !!s.rope
    if (s.rope) { const { ship, end, line } = s.rope, a = hook(tug), b = cleat(ship.hull, end); this.line.update(new Vector3(a.x, this.tug.position.y + 1.9, a.z), new Vector3(b.x, RAIL[ship.kind], b.z), Math.max(0, line.length - far(a, b)) * 0.35) }
  }
  /** Spray off the bow, froth at the stern and smoke from the funnel. */
  private water(dt: number) {
    const s = this.shift, { tug, sea } = s, sn = Math.sin(tug.yaw), cs = Math.cos(tug.yaw), rand = () => Math.random() - 0.5, v = tug.speed / 9.5
    const lift = sea.height(tug.x + sn * 6, tug.z + cs * 6, s.wake) - tug.y, hit = Math.max(0, lift * 2) * v
    this.spray += (Math.min(1, hit) - this.spray) * Math.min(1, dt * 7)
    if (Math.random() < dt * (v * 26 + this.spray * 70)) for (const side of [-1, 1]) { const f = 4.2 + Math.random() * 1.2, w = side * (2.1 - (f - 4.2)); this.puffs.add(tug.x + sn * f + cs * w, 0.35, tug.z + cs * f - sn * w, FOAM, 0.2 + Math.random() * 0.26 + this.spray * 0.3, 0.45 + this.spray * 0.3, tug.vx * 0.45 + cs * side * (2 + v * 3), 1.6 + this.spray * 4, tug.vz * 0.45 - sn * side * (2 + v * 3), 9) }
    const drive = Math.abs(tug.engine), hard = s.rope ? 1.7 : 1 // it churns when it's pulling
    if (Math.random() < dt * drive * 34 * hard) this.puffs.add(tug.x - sn * 5.8 + rand() * 2.6, 0.1, tug.z - cs * 5.8 + rand() * 2.6, FOAM, (0.35 + Math.random() * 0.45) * hard ** 0.5, 0.9, -sn * tug.engine * 4, 0.3, -cs * tug.engine * 4)
    if (Math.random() < dt * (2.5 + drive * 11 * hard)) { const p = this.tug.localToWorld(new Vector3(0, DECK + 3.8, -0.5)); this.puffs.add(p.x, p.y, p.z, hard > 1 && drive > 0.6 ? 0x5a5a60 : 0xa9a7a4, 0.34 + Math.random() * 0.26, 1.1, 0.6, 1.8, 0) }
    for (const o of s.souls) if (o.state === 'water' && Math.random() < dt * 5) this.puffs.add(o.x + rand(), 0.15, o.z + rand(), FOAM, 0.2, 0.5, rand() * 2, 1.4, rand() * 2, 7)
    for (const m of s.traffic.movers) if (m.kind !== 'yacht' && Math.random() < dt * m.speed * 1.6) { const l = KINDS[m.kind].length / 2; this.puffs.add(m.x - Math.sin(m.yaw) * l + rand(), 0.2, m.z - Math.cos(m.yaw) * l + rand(), FOAM, 0.3 + Math.random() * 0.3, 0.6, rand() * 2, 1, rand() * 2, 4) }
  }
  private airborne(dt: number) {
    const landed: Flight[] = []
    this.flights = this.flights.filter(f => {
      f.age += dt
      const t = Math.min(1, f.age / f.length)
      f.mesh.position.lerpVectors(f.from, f.to(), t); f.mesh.position.y += Math.sin(Math.PI * t) * f.height; f.mesh.rotation.set(f.spin * t * 0.7, f.spin * t, 0)
      if (t < 1) return true
      if (f.spin) f.mesh.removeFromParent()
      landed.push(f); return false
    })
    for (const f of landed) f.done()
  }
  private draw() { this.light.follow(this.view.focus, this.view.reach); this.renderer.render(this.scene, this.view.camera) }
  /** Lowers the resolution, a step at a time, if the device can't keep up. */
  private adapt(raw: number) {
    this.slow = raw > 0.2 ? this.slow : this.slow * 0.98 + raw * 0.02
    if (this.slow > 1 / 45 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.25); this.slow = 1 / 60; this.renderer.setPixelRatio(this.ratio); this.draw() }
  }
  dispose() { this.controller.abort(); this.renderer.setAnimationLoop(null); this.input.dispose(); this.sound?.dispose(); this.world?.dispose(); this.renderer.dispose(); this.ui.root.remove() }
}
const IDLE = { steer: 0, throttle: 0, brake: 0 }
/** Lower and slower than the delivery boat, with more behind it. */
const TUNE = { idle: 24, range: 34, rough: 0.5, level: 1.25 }
