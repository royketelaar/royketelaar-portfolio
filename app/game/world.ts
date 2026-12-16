import type { Mesh } from 'three'
import type { Audio } from './audio'
import type { BlockState } from './blocks'
import { raycast } from './collision'
import type { Aabb, Vec3 } from './collision'
import type { Debris, Hole } from './debris'
import type { Effects } from './effects'
import type { Level } from './level'

export type Phase = 'loading' | 'intro' | 'ready' | 'playing' | 'paused'

/** What the Vue HUD shows. The game writes a field only when its value changes. */
export interface HudState {
  phase: Phase
  weapon: number
  ammo: number
  mag: number
  reloading: boolean
  destroyed: number
  total: number
  damage: number
  feed: { id: number; text: string }[]
  hits: number
  combo: number
  message: string
  muted: boolean
}

/** The shared game context that weapons and projectiles act on. */
export interface World {
  level: Level
  blocks: BlockState[]
  floor: Mesh
  floorBox: Aabb
  effects: Effects
  debris: Debris
  audio: Audio
  hud: HudState
  holes: Hole[]
  damageBlock: (b: BlockState, damage: number, point: Vec3, dir: Vec3, force: number) => void
  explode: (p: Vec3, radius: number, damage: number, force: number, color?: number) => void
  shake: (amount: number) => void
  pushPlayer: (v: Vec3) => void
  playerPos: () => Vec3
  solids: () => Aabb[]
}

export interface WorldHit {
  dist: number
  point: Vec3
  normal: Vec3
  block: BlockState | null
}

/** Nearest thing a ray hits: a living block or the page floor. */
export const castWorld = (w: World, o: Vec3, dir: Vec3, max: number): WorldHit | null => {
  const hit = raycast(
    o,
    dir,
    w.blocks.filter((b) => b.alive),
    (b) => b.box,
    max
  )
  const floor = raycast(o, dir, [w.floorBox], (b) => b, max)
  if (hit && (!floor || hit.dist <= floor.dist)) return { ...hit, block: hit.item }
  return floor ? { ...floor, block: null } : null
}
