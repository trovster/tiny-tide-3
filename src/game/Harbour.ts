import type { Post, Wall } from '../sea/Hull'
import { Land } from '../sea/Land'
import type { Flat, Isle } from '../sea/Land'
import { ahead } from '../sea/Sea'
import type { Point, Pose } from '../sea/Sea'

export const WIDTH = 520, DEPTH = 340
export const E = Math.PI / 2, W = -Math.PI / 2, N = Math.PI, S = 0

/** The two quays, as [west, north, east, south]. */
export const BOXES = [40, -60, 262, 46] as const, CRUISES = [40, 292, 236, 400] as const
const quay = (name: string, [w, n, e, s]: readonly [number, number, number, number]): Isle => ({ name, kind: 'quay', shape: [[w, n], [e, n], [e, s], [w, s]] })
export const ISLES: Isle[] = [
  { name: 'Port Haul', hills: 9, shape: [[-50, -50], [50, -50], [62, 20], [58, 64], [68, 104], [58, 146], [66, 186], [58, 226], [66, 270], [60, 390], [-50, 390]] },
  quay('Box Quay', BOXES), quay('Cruise terminal', CRUISES),
  { name: 'North Arm', kind: 'rock', hills: 1, shape: [[294, -50], [326, -50], [330, 30], [330, 92], [320, 118], [306, 98], [304, 30]] },
  { name: 'South Arm', kind: 'rock', hills: 1, shape: [[304, 400], [328, 400], [332, 316], [328, 272], [317, 246], [304, 270], [304, 320]] },
  { name: 'Little Haul', hills: 3, shape: [[164, 160], [184, 146], [210, 148], [227, 163], [223, 182], [200, 192], [174, 184]] },
  { name: 'Gull Rock', kind: 'rock', hills: 3, shape: [[462, 142], [476, 134], [490, 142], [490, 158], [476, 166], [462, 158]] },
  { name: 'The Snag', hills: 0, shape: [[452, 288], [470, 280], [492, 286], [496, 298], [474, 304], [454, 300]] },
]
/** The lifeboat station's jetty, where everybody who has been fished out is taken. */
export const JETTY: Pose & { length: number } = { x: 224, z: 172, yaw: E, length: 15 }
export const RING = 6 // radius of the ring to stop in (m)
export const STATION: Point = ahead(JETTY, JETTY.length + 6.6)
export const START: Pose = { x: 262, z: 188, yaw: E }
export const LAMP: Point = { x: 476, z: 150 }

const buoy = (x: number, z: number): Post => ({ x, z, r: 1.05, kind: 'buoy', gives: 1.8, down: false, dx: 0, dz: 0, wobble: 0 })
const rock = (x: number, z: number, r: number): Post => ({ x, z, r, kind: 'rock', down: false, dx: 0, dz: 0, wobble: 0 })
const things = (): Post[] => [
  ...([[336, 130], [338, 256], [236, 146], [158, 146], [158, 196], [236, 200], [262, 300], [280, 48], [440, 40], [474, 226], [498, 112], [440, 282]] as const).map(([x, z]) => buoy(x, z)),
  ...([[470, 78, 3], [477, 83, 2], [388, 316, 3], [394, 309, 2], [352, 46, 2.6], [92, 214, 2], [448, 162, 1.8]] as const).map(([x, z, r]) => rock(x, z, r)),
]
/** Boats on moorings: what they are, their colour, and where. */
export const MOORED: readonly (Pose & { look: number; colour: number })[] = ([
  [2, 0xc4552e, 276, 8, 0.1], [2, 0x3f7fc1, 288, 4, 0], [1, 0x74b98a, 276, 22, 0.1], [2, 0x2b3f63, 288, 18, -0.1], [0, 0xd8b048, 282, 32, 0.4], [0, 0xe5772e, 84, 118, 0.6], [1, 0x3f7fc1, 82, 134, 0.3], [0, 0x3f8f86, 80, 152, 1.9], [2, 0x74b98a, 88, 176, 0.2], [0, 0xc4552e, 82, 196, 0.8], [1, 0xe98a7a, 84, 246, 0.5],
] as const).map(([look, colour, x, z, yaw]) => ({ look, colour, x, z, yaw }))
const HALF = [2, 2.9, 3.7]
/** Somewhere flat for a building to stand. */
export const FLATS: Flat[] = [{ x: 30, z: 110, r: 26, y: 2 }, { x: 34, z: 160, r: 24, y: 2.2 }, { x: 30, z: 215, r: 26, y: 2 }, { x: 200, z: 168, r: 17, y: 1.7 }, { x: 476, z: 150, r: 8, y: 2.6 }]

/** The harbour, ready to sail round. */
export function harbour() {
  const deck = (p: Pose, length: number, r: number, kind: string): Wall => { const b = ahead(p, length - r); return { x0: p.x, z0: p.z, x1: b.x, z1: b.z, r, kind } }
  return new Land(ISLES, WIDTH, DEPTH, [
    deck(JETTY, JETTY.length, 1.9, 'quay'),
    ...MOORED.map(({ look, x, z, yaw }): Wall => { const p = { x, z, yaw }, a = ahead(p, -HALF[look] + 0.9), b = ahead(p, HALF[look] - 0.9); return { x0: a.x, z0: a.z, x1: b.x, z1: b.z, r: 1, kind: 'boat' } }),
  ], things())
}
