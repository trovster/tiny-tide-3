import { Color, DirectionalLight, HemisphereLight, PCFShadowMap, Vector3 } from 'three'
import type { Scene, WebGLRenderer } from 'three'

/** `from` is where the sun is; `haze` tints the edges of the picture (style.css); deep, shallow, glint and foam are the water; glow: 0 by day to 1 at night. */
export interface Mood { sun: number; power: number; from: [number, number, number]; sky: number; earth: number; fill: number; leaves: number; glow: number; haze: string; deep: number; shallow: number; glint: number; foam: number; shade: number }
/** Times of day that all three games share. */
export const MOODS = {
  morning: { sun: 0xffe9c8, power: 3.1, from: [-0.72, 0.95, -0.36], sky: 0xc4dcf0, earth: 0x8f8a86, fill: 1.55, leaves: 0x86a94a, glow: 0, haze: '#f0c987', deep: 0x1f7f9c, shallow: 0x66c9c4, glint: 0xfff0cc, foam: 0xf6fbf4, shade: 0.24 },
  noon: { sun: 0xfff8ea, power: 3.1, from: [0.5, 1.2, -0.34], sky: 0xc2e0f4, earth: 0x84908c, fill: 1.6, leaves: 0x74a84e, glow: 0, haze: '#3f9fc4', deep: 0x147a9e, shallow: 0x4fcfcf, glint: 0xffffff, foam: 0xffffff, shade: 0.24 },
  sunset: { sun: 0xffa468, power: 3.1, from: [-0.95, 0.56, -0.28], sky: 0xb9a6d6, earth: 0x7a6480, fill: 1.55, leaves: 0xae9048, glow: 0.12, haze: '#b0587f', deep: 0x3d4f84, shallow: 0xc58a8c, glint: 0xffc08a, foam: 0xffe2cc, shade: 0.28 },
  night: { sun: 0x7f9fe0, power: 1.15, from: [-0.5, 1.1, -0.42], sky: 0x5a72a8, earth: 0x2f3458, fill: 1.35, leaves: 0x5f7f6a, glow: 1, haze: '#0a1330', deep: 0x0b2038, shallow: 0x1f4a66, glint: 0x6b8fb8, foam: 0x8fb0cc, shade: 0.4 },
  snow: { sun: 0xffe4cc, power: 2, from: [0.66, 0.95, -0.36], sky: 0x9fb2ea, earth: 0x5a5f8c, fill: 1.6, leaves: 0x4f7a58, glow: 0.6, haze: '#3a4f8c', deep: 0x23466b, shallow: 0x568aa8, glint: 0xb4c6e0, foam: 0xdfe9ff, shade: 0.3 },
  storm: { sun: 0xd4dce6, power: 1.9, from: [-0.4, 1.1, -0.34], sky: 0x9aa9ba, earth: 0x55606a, fill: 1.7, leaves: 0x62895a, glow: 0.35, haze: '#38485a', deep: 0x2c5468, shallow: 0x5c97a0, glint: 0xcfdde2, foam: 0xeef4f4, shade: 0.24 },
} satisfies Record<string, Mood>
export type MoodName = keyof typeof MOODS

export class Light {
  private sun = new DirectionalLight()
  private sky = new HemisphereLight()
  private from = new Vector3()
  private scene: Scene
  current: Mood = MOODS.morning
  constructor(scene: Scene, renderer: WebGLRenderer) {
    this.scene = scene
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(2048)
    this.sun.shadow.normalBias = 0.06; this.sun.shadow.bias = -0.0005; this.sun.shadow.radius = 1
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 260
    scene.add(this.sun, this.sun.target, this.sky)
  }
  set(name: MoodName) {
    const m: Mood = this.current = MOODS[name]
    this.sun.color.set(m.sun); this.sun.intensity = m.power; this.from.set(...m.from).normalize()
    this.sky.color.set(m.sky); this.sky.groundColor.set(m.earth); this.sky.intensity = m.fill
    this.scene.background = new Color(m.deep)
    document.documentElement.style.setProperty('--haze', m.haze); document.body.dataset.mood = name
    return m
  }
  /** Keeps the shadows sharp by covering only what can be seen. Moves in whole texels so edges don't crawl. */
  follow(focus: Vector3, reach: number) {
    const c = this.sun.shadow.camera, size = Math.ceil(reach / 6) * 6, texel = size * 2 / 2048
    if (c.right !== size) { c.right = c.top = size; c.left = c.bottom = -size; c.updateProjectionMatrix() }
    this.sun.target.position.set(Math.round(focus.x / texel) * texel, 0, Math.round(focus.z / texel) * texel)
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.from, 130)
  }
}
