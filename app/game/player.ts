import { moveBody } from './collision'
import type { Aabb, Vec3 } from './collision'

export interface Player {
  pos: Vec3
  vel: Vec3
  yaw: number
  pitch: number
  grounded: boolean
}

export interface MoveInput {
  forward: boolean
  back: boolean
  left: boolean
  right: boolean
  jump: boolean
  sprint: boolean
}

/** A person is ~18 px tall: you look over body text, headings are walls, the photo is a tower. */
export const BODY = { radius: 2.4, height: 18 }
export const EYE = 16
const WALK = 55
const SPRINT = 100
const JUMP = 80
const GRAVITY = 190
const STEP = 3.5

const approach = (v: number, target: number, k: number) => v + (target - v) * Math.min(1, k)

export const stepPlayer = (
  p: Player,
  input: MoveInput,
  dt: number,
  solids: readonly Aabb[]
): Player => {
  const fwd = Number(input.forward) - Number(input.back)
  const side = Number(input.right) - Number(input.left)
  const len = Math.hypot(fwd, side) || 1
  const speed = input.sprint ? SPRINT : WALK
  const sin = Math.sin(p.yaw)
  const cos = Math.cos(p.yaw)
  const wishX = ((-sin * fwd + cos * side) / len) * speed
  const wishZ = ((-cos * fwd - sin * side) / len) * speed
  // Full control on the ground; in the air only a nudge, so rocket jumps keep their momentum.
  const moving = fwd !== 0 || side !== 0
  const k = p.grounded ? 14 * dt : moving ? 2.5 * dt : 0.2 * dt
  const vel = {
    x: approach(p.vel.x, wishX, k),
    y: input.jump && p.grounded ? JUMP : p.vel.y - GRAVITY * dt,
    z: approach(p.vel.z, wishZ, k)
  }
  const r = moveBody(
    p.pos,
    { x: vel.x * dt, y: vel.y * dt, z: vel.z * dt },
    BODY,
    solids,
    p.grounded ? STEP : 0
  )
  return {
    ...p,
    pos: r.pos,
    vel: { ...vel, y: r.grounded || r.hitCeiling ? 0 : vel.y },
    grounded: r.grounded
  }
}
