import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Color, DataTexture, DoubleSide, DynamicDrawUsage, Group, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, RedFormat, ShaderMaterial, ShadowMaterial, Vector4 } from 'three'
import { MARGIN } from './Land'
import type { Land } from './Land'
import { LIFE, Wake, WAVES } from './Sea'
import type { Sea } from './Sea'

const OUT = 260 // metres of sea drawn past the edge of the map
const NEAR = 4, SPAN = 36 // the distances to the shore that the shader knows run from -NEAR to SPAN - NEAR
const f = (n: number) => n.toFixed(5)

/** The sea from above: deep, then turquoise by the shore, with the swell from Sea.ts running through it and foam where it breaks. */
export class Water {
  readonly root = new Group()
  private material: ShaderMaterial
  private shade = new ShadowMaterial({ opacity: 0.26, color: 0x06202c })
  constructor(land: Land) {
    const bytes = new Uint8Array(land.cols * land.rows)
    land.field.forEach((d, i) => { bytes[i] = Math.round(Math.min(1, Math.max(0, (d + NEAR) / SPAN)) * 255) })
    const shore = new DataTexture(bytes, land.cols, land.rows, RedFormat)
    shore.minFilter = shore.magFilter = LinearFilter; shore.wrapS = shore.wrapT = ClampToEdgeWrapping; shore.unpackAlignment = 1; shore.needsUpdate = true
    this.material = new ShaderMaterial({
      uniforms: { shore: { value: shore }, area: { value: new Vector4(-MARGIN, -MARGIN, land.cols * land.cell, land.rows * land.cell) }, time: { value: 0 }, chop: { value: 0.25 }, deep: { value: new Color() }, shallow: { value: new Color() }, glint: { value: new Color() }, foam: { value: new Color() } },
      vertexShader: 'varying vec2 p; void main() { vec4 w = modelMatrix * vec4(position, 1.0); p = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform sampler2D shore; uniform vec4 area; uniform float time, chop; uniform vec3 deep, shallow, glint, foam; varying vec2 p;
        float wave(vec2 q, float t) { return sin(q.x + sin(q.y * 0.7 + t) * 1.3) * sin(q.y * 1.1 - t * 0.8 + sin(q.x * 0.6 - t * 0.6) * 1.4); }
        void main() {
          vec2 uv = (p - area.xy + ${f(land.cell / 2)}) / area.zw;
          float d = any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0))) ? ${f(SPAN - NEAR)} : texture2D(shore, uv).r * ${f(SPAN)} - ${f(NEAR)};
          float h = 0.0, slope = 0.0, a;
          ${WAVES.map(w => `a = dot(p, vec2(${f(w.x)}, ${f(w.z)})) - ${f(w.rate)} * time; h += ${f(w.share)} * sin(a); slope += ${f(w.share * (w.x * 0.8 + w.z * 0.6) * 4)} * cos(a);`).join('\n          ')}
          float calm = smoothstep(1.0, 24.0, d), rough = calm * min(1.0, chop * 1.6);
          float swell = wave(p * 0.09 + 3.0, time * 0.22) * 0.5 + wave(p * 0.23, time * 0.4) * 0.35;
          vec2 q = p * vec2(0.62, 1.5) + vec2(swell * 1.6, time * 0.16);
          float line = smoothstep(0.07, 0.0, abs(wave(q, time * 0.75) - wave(q * 1.7 + 9.0, -time * 0.6) * 0.5 - 0.34)) * smoothstep(-0.25, 0.5, wave(p * 0.13 + 20.0, time * 0.3));
          float spark = smoothstep(0.86, 0.98, wave(p * vec2(1.3, 2.7) + swell * 3.0, time * 1.1)) * smoothstep(0.0, 0.6, swell + 0.25);
          float reach = smoothstep(0.0, 17.0, d + swell * 2.5);
          vec3 c = mix(shallow, deep, reach) * (1.0 + swell * 0.07 + (h * 0.2 + slope * 0.4) * rough);
          c = mix(c, shallow * 1.18, (1.0 - smoothstep(0.0, 4.5, d + swell)) * 0.55);
          c += glint * (line * 0.13 + spark * 0.26) * (0.45 + 0.55 * calm);
          float crest = smoothstep(0.55, 0.95, h + wave(p * 0.6, time) * 0.3) * smoothstep(0.35, 0.9, chop) * calm; // white horses, in a real blow
          float lap = 0.75 + 0.55 * sin(time * 0.9 + wave(p * 0.12, 0.0) * 3.0), edge = smoothstep(lap + 0.5, lap, d + wave(p * 0.7, time * 0.5) * 0.35);
          float run = fract(d * 0.16 + time * 0.1 + wave(p * 0.07, 1.0) * 0.4), band = smoothstep(0.1, 0.0, abs(run - 0.5)) * smoothstep(8.5, 2.0, d) * smoothstep(-0.35, 0.25, wave(p * 0.35 + 5.0, time * 0.25));
          c = mix(c, foam, clamp(edge * 0.85 + band * 0.42 + crest * 0.5 * smoothstep(0.1, 0.5, wave(p * 1.1, time * 0.7)), 0.0, 0.92));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    })
    const flat = () => { const g = new PlaneGeometry(land.width + OUT * 2, land.depth + OUT * 2).rotateX(-Math.PI / 2); g.translate(land.width / 2, 0, land.depth / 2); return g }
    const sea = new Mesh(flat(), this.material), shadows = new Mesh(flat(), this.shade)
    shadows.position.y = 0.02; shadows.receiveShadow = true; shadows.renderOrder = 1
    this.root.add(sea, shadows)
  }
  mood(deep: number, shallow: number, glint: number, foam: number, shade: number) { const u = this.material.uniforms; u.deep.value.set(deep); u.shallow.value.set(shallow); u.glint.value.set(glint); u.foam.value.set(foam); this.shade.opacity = shade }
  update({ time, chop }: Sea) { this.material.uniforms.time.value = time; this.material.uniforms.chop.value = chop }
}

const MOST = 150 // marks drawn for each wake
/** The foam behind every boat: a churned middle, and two arms that part. */
export class Foam {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>
  private at: Float32Array; private tint: Float32Array
  private colour = new Color(0xffffff)
  private wakes: Wake[]
  constructor(wakes: Wake[]) {
    this.wakes = wakes
    const quads = wakes.length * 3 * MOST, index: number[] = []
    this.at = new Float32Array(quads * 12); this.tint = new Float32Array(quads * 16)
    for (let i = 0; i < quads; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
    const g = new BufferGeometry()
    g.setIndex(index); g.setAttribute('position', new BufferAttribute(this.at, 3).setUsage(DynamicDrawUsage)); g.setAttribute('color', new BufferAttribute(this.tint, 4).setUsage(DynamicDrawUsage))
    this.mesh = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2
  }
  mood(foam: number) { this.colour.set(foam) }
  update(time: number) {
    const { r, g, b } = this.colour, { at, tint } = this
    let n = 0
    const quad = (y: number, a: [number, number, number, number], c: [number, number, number, number], u: number, v: number) => { // two edges, each [left x, z, right x, z], and how strong they are
      at.set([a[0], y, a[1], a[2], y, a[3], c[2], y, c[3], c[0], y, c[1]], n * 12)
      for (let i = 0; i < 4; i++) tint.set([r, g, b, i < 2 ? u : v], n * 16 + i * 4)
      n++
    }
    for (const w of this.wakes) {
      const list = w.marks.length > MOST ? w.marks.slice(-MOST) : w.marks
      for (let i = 1; i < list.length; i++) {
        const p = list[i - 1], m = list[i]
        if (!p.power || !m.power) continue
        const edge = (o: typeof m, side: number, wide: number, from: number): [number, number, number, number] => { const c = side * from; return [o.x + o.nx * (c - wide), o.z + o.nz * (c - wide), o.x + o.nx * (c + wide), o.z + o.nz * (c + wide)] }
        const a = time - p.born, c = time - m.born, k = (o: typeof m, age: number) => Math.min(1, o.power / w.size) * Math.max(0, 1 - age / LIFE)
        const churn = (age: number) => w.beam * (0.75 + age * 0.16)
        quad(0.05, edge(p, 0, churn(a), 0), edge(m, 0, churn(c), 0), k(p, a) ** 2.6 * 0.62, k(m, c) ** 2.6 * 0.62)
        for (const s of [-1, 1]) quad(0.06, edge(p, s, 0.2 + a * 0.09, Wake.arm(w.beam, a)), edge(m, s, 0.2 + c * 0.09, Wake.arm(w.beam, c)), k(p, a) ** 1.3 * 0.8, k(m, c) ** 1.3 * 0.8)
      }
    }
    this.mesh.geometry.setDrawRange(0, n * 6)
    this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.color.needsUpdate = true
  }
}
