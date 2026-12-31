const MASTER = 0.75
type Wave = OscillatorType
/** idle: the engine's note at rest (Hz). range: how far it rises. rough: how much it clatters. */
export interface Engine { idle: number; range: number; rough: number; level?: number }
const DIESEL: Engine = { idle: 34, range: 38, rough: 0.24 }
export type Jingle = 'pickup' | 'full' | 'drop' | 'done' | 'bump' | 'honk' | 'clang' | 'knock' | 'star' | 'tap' | 'rope' | 'adrift' | 'splash' | 'baa' | 'toot' | 'ready' | 'go' | 'whoosh' | 'lap' | 'lost' | 'help' | 'creak'

/** Everything is synthesised: engines, water, a creaking load, horns, gulls and one-shot effects. Never changes the game. */
export class Sound {
  private ctx: AudioContext
  private master: GainNode
  private drive: GainNode
  private noise: AudioBuffer
  private voices: { osc: OscillatorNode; scale: number }[]
  private rattle: OscillatorNode
  private engineGain: GainNode
  private engineFilter: BiquadFilterNode
  private wash: GainNode; private bow: GainNode; private surf: GainNode
  private creak: GainNode; private creakOsc: OscillatorNode
  private horn: GainNode
  private motor: GainNode; private strokes: OscillatorNode
  private sources: AudioScheduledSourceNode[] = []
  private cry = 0
  private wait: Record<string, number> = {}
  engine = DIESEL

  /** Construct inside a tap or key press, which iOS needs before it will play sound. */
  constructor(muted: boolean, horn = [185, 233, 277]) {
    const ctx = this.ctx = new AudioContext()
    this.master = ctx.createGain(); this.master.gain.value = muted ? 0 : MASTER; this.master.connect(ctx.destination)
    this.drive = this.gain(0, this.master)
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    // A low, harmonic-rich note, clipped, with a fast clatter on its volume.
    this.engineGain = this.gain(0.1, this.drive); this.engineFilter = this.filter('lowpass', 300, 0.8, this.engineGain)
    const clip = ctx.createWaveShaper(), curve = new Float32Array(512)
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 255.5 - 1) * 2.6)
    clip.curve = curve
    const clatter = this.gain(0.75, clip); clip.connect(this.engineFilter)
    const voice = (scale: number, level: number, type: Wave) => ({ osc: this.oscillator(type, 34 * scale, this.gain(level, clatter)), scale })
    this.voices = [voice(1, 0.5, 'sawtooth'), voice(2.01, 0.35, 'sawtooth'), voice(0.5, 0.5, 'triangle')]
    this.rattle = this.oscillator('square', 17, this.gain(0.22, clatter.gain))
    // Water: under the hull, off the bow, and on the beach, which comes and goes.
    this.wash = this.hiss('lowpass', 620, 0.7); this.bow = this.hiss('bandpass', 2100, 0.6); this.surf = this.hiss('lowpass', 480, 0.5)
    this.oscillator('sine', 0.13, this.gain(0.012, this.surf.gain))
    this.creak = this.gain(0, this.drive); this.creakOsc = this.oscillator('sawtooth', 60, this.filter('bandpass', 720, 6, this.creak))
    this.horn = this.gain(0, this.drive)
    const brass = this.filter('lowpass', 1300, 0.7, this.horn)
    for (const f of horn) this.oscillator('sawtooth', f, brass)
    this.motor = this.gain(0, this.drive); this.strokes = this.oscillator('sawtooth', 58, this.filter('lowpass', 700, 2, this.motor))
    void ctx.resume()
  }
  private gain(value: number, to: AudioNode | AudioParam) { const g = this.ctx.createGain(); g.gain.value = value; g.connect(to as AudioNode); return g }
  private filter(type: BiquadFilterType, frequency: number, q: number, to: AudioNode) { const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = q; f.connect(to); return f }
  private oscillator(type: Wave, frequency: number, to: AudioNode) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = frequency; o.connect(to); o.start(); this.sources.push(o); return o }
  private hiss(type: BiquadFilterType, frequency: number, q: number) {
    const g = this.gain(0, this.drive), s = this.ctx.createBufferSource()
    s.buffer = this.noise; s.loop = true; s.connect(this.filter(type, frequency, q, g)); s.start(); this.sources.push(s)
    return g
  }
  setMuted(muted: boolean) { this.master.gain.setTargetAtTime(muted ? 0 : MASTER, this.ctx.currentTime, 0.03) }
  setActive(active: boolean) { this.drive.gain.setTargetAtTime(active ? 1 : 0, this.ctx.currentTime, 0.12); if (active) void this.ctx.resume() }
  /** speed, throttle, bow (spray), sway (how the load is leaning), shore (how close) and others (engines near by) all go from 0 to 1. */
  update({ speed, throttle, horn = false, bow = 0, sway = 0, shore = 0, others = 0 }: { speed: number; throttle: number; horn?: boolean; bow?: number; sway?: number; shore?: number; others?: number }) {
    const t = this.ctx.currentTime, set = (p: AudioParam, value: number, ease = 0.08) => p.setTargetAtTime(value, t, ease), { idle, range, rough, level = 1 } = this.engine
    const note = idle + range * (speed * 0.62 + throttle * 0.38)
    for (const o of this.voices) set(o.osc.frequency, note * o.scale, 0.14)
    set(this.rattle.frequency, note / 2); this.rattle.type = rough > 0.3 ? 'sawtooth' : 'square'
    set(this.engineFilter.frequency, 240 + note * 4 + throttle * 420, 0.1); set(this.engineGain.gain, (0.085 + throttle * 0.07 + speed * 0.03) * level, 0.1)
    set(this.wash.gain, speed * 0.13); set(this.bow.gain, speed * 0.02 + bow * 0.09, 0.05); set(this.surf.gain, 0.012 + shore * 0.05, 0.4)
    set(this.creak.gain, Math.min(0.15, Math.max(0, sway - 0.3) * 0.22), 0.05); set(this.creakOsc.frequency, 42 + sway * 70)
    set(this.horn.gain, horn ? 0.12 : 0, 0.02); set(this.motor.gain, others * 0.1, 0.2); set(this.strokes.frequency, 50 + others * 50, 0.4)
    if (t > this.cry) { if (this.cry) this.gull(0.01 + Math.random() * 0.018); this.cry = t + 5 + Math.random() * 9 }
  }
  private gull(level: number) { const f = 950 + Math.random() * 350; for (let i = 0; i < 2 + Math.random() * 3; i++) this.tone('sawtooth', f * 1.35, f * 0.85, 0.2, level, i * 0.27) }
  private tone(type: Wave, from: number, to: number, length: number, level: number, delay = 0) {
    if (level <= 0) return // out of earshot: a ramp to nothing throws, which would drop the frame
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain()
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + length)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.008); g.gain.setValueAtTime(level, t + Math.max(0.01, length * 0.35)); g.gain.exponentialRampToValueAtTime(0.0005, t + length)
    o.connect(g).connect(this.master); o.start(t); o.stop(t + length + 0.02)
  }
  private crunch(frequency: number, length: number, level: number, delay = 0, type: BiquadFilterType = 'lowpass') {
    if (level <= 0) return
    const t = this.ctx.currentTime + delay, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain()
    s.buffer = this.noise; f.type = type; f.frequency.value = frequency
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0005, t + length)
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + length)
  }
  /** near: 0 (far away) to 1. */
  play(name: Jingle, power = 1, near = 1) {
    const t = this.ctx.currentTime
    if (t < (this.wait[name] ?? 0)) return
    this.wait[name] = t + (name === 'bump' || name === 'creak' ? 0.18 : 0.04)
    switch (name) {
      case 'pickup': this.crunch(500, 0.14, 0.4); this.tone('sine', 120, 60, 0.18, 0.4); this.tone('triangle', 440 * 2 ** (power / 6), 660 * 2 ** (power / 6), 0.16, 0.16, 0.05); break
      case 'full': [523, 659, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, 0.2, 0.17, 0.12 + i * 0.09)); break
      case 'drop': this.crunch(420, 0.12, 0.35); this.tone('sine', 150, 70, 0.14, 0.35); this.tone('triangle', 700 - power * 60, 700 - power * 60, 0.09, 0.1, 0.03); break
      case 'done': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => { this.tone('triangle', f, f, i === 5 ? 0.6 : 0.17, 0.17, i * 0.12); this.tone('square', f / 2, f / 2, 0.14, 0.035, i * 0.12) }); break
      case 'bump': { const l = Math.min(0.5, power * 0.08) * near; this.crunch(300, 0.2, l); this.tone('sine', 105, 42, 0.24, l); break }
      case 'knock': this.crunch(900, 0.25, 0.3); this.tone('triangle', 520, 130, 0.4, 0.15, 0.03); break
      case 'clang': for (const [f, l] of [[392, 0.1], [987, 0.07], [1567, 0.05], [2349, 0.03]]) this.tone('sine', f, f * 0.985, 1.3, l * near); this.crunch(1400, 0.12, 0.35 * near); this.crunch(700, 0.7, 0.3 * near, 0.2); break // a bell buoy, then the sea
      case 'honk': for (const f of [196, 247]) { this.tone('sawtooth', f, f, 0.34, 0.06 * near); this.tone('sawtooth', f, f, 0.6, 0.06 * near, 0.42) } break
      case 'toot': for (const f of [165, 208, 247]) this.tone('sawtooth', f, f * 0.99, 1.1, 0.07 * near); break
      case 'star': this.tone('triangle', 784 * 2 ** (power / 5), 1175 * 2 ** (power / 5), 0.3, 0.18); break
      case 'adrift': this.tone('sawtooth', 700, 90, 0.16, 0.16); this.crunch(2600, 0.1, 0.4); [392, 330, 262].forEach((f, i) => this.tone('triangle', f, f * 0.96, 0.22, 0.13, 0.2 + i * 0.16)); break
      case 'splash': this.crunch(1500, 0.9, 0.5 * power * near); this.crunch(420, 0.6, 0.55 * power * near); this.tone('sine', 140, 42, 0.4, 0.4 * power * near); for (let i = 0; i < 6; i++) this.tone('sine', 260 + i * 60, 420 + i * 90, 0.09, 0.07 * power * near, 0.6 + i * 0.13); break
      case 'rope': this.tone('square', 210, 150, 0.06, 0.07); this.crunch(1800, 0.06, 0.25); this.tone('triangle', 330, 440, 0.16, 0.14, 0.12); break
      case 'creak': this.tone('sawtooth', 95 + power * 30, 70, 0.34, 0.05 * near); break
      case 'baa': for (let i = 0; i < 7; i++) this.tone('sawtooth', 430 - i * 9 + (i % 2) * 46, 410 - i * 9, 0.085, 0.085 * near, i * 0.075); break
      case 'help': [784, 988, 784].forEach((f, i) => this.tone('triangle', f, f * 1.06, 0.16, 0.09 * near, i * 0.17)); break
      case 'ready': this.tone('square', 392, 392, 0.22, 0.09); break
      case 'go': this.tone('square', 784, 784, 0.6, 0.1); this.tone('triangle', 1175, 1175, 0.5, 0.1); break
      case 'whoosh': this.crunch(900, 0.6, 0.35 * power, 0, 'bandpass'); this.tone('sawtooth', 120, 420, 0.4, 0.05 * power); break
      case 'lap': [659, 784, 988].forEach((f, i) => this.tone('triangle', f, f, 0.16, 0.16, i * 0.08)); break
      case 'lost': [440, 392, 330].forEach((f, i) => this.tone('triangle', f, f * 0.97, 0.26, 0.14, i * 0.2)); break
      case 'tap': this.tone('triangle', 520, 640, 0.07, 0.09); break
    }
  }
  dispose() { for (const s of this.sources) s.stop(); void this.ctx.close() }
}
