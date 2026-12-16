import { describe, expect, it } from 'vitest'
import { aabb } from '~/game/collision'
import { stepPlayer } from '~/game/player'
import type { MoveInput, Player } from '~/game/player'

const floor = [aabb(-500, -10, -500, 500, 0, 500)]
const idle: MoveInput = {
  forward: false,
  back: false,
  left: false,
  right: false,
  jump: false,
  sprint: false
}
const start: Player = {
  pos: { x: 0, y: 0.01, z: 0 },
  vel: { x: 0, y: 0, z: 0 },
  yaw: 0,
  pitch: 0,
  grounded: true
}

const run = (p: Player, input: MoveInput, frames: number) =>
  Array.from({ length: frames }).reduce<Player>((acc) => stepPlayer(acc, input, 1 / 120, floor), p)

describe('stepPlayer', () => {
  it('walks forward along -z when yaw is 0', () => {
    const p = run(start, { ...idle, forward: true }, 120)
    expect(p.pos.z).toBeLessThan(-30)
    expect(Math.abs(p.pos.x)).toBeLessThan(0.01)
  })

  it('jumps, leaves the ground and lands again', () => {
    const up = run(start, { ...idle, jump: true }, 10)
    expect(up.grounded).toBe(false)
    expect(up.pos.y).toBeGreaterThan(3)
    const down = run(up, idle, 240)
    expect(down.grounded).toBe(true)
    expect(down.pos.y).toBeCloseTo(0, 1)
  })

  it('falls when there is no floor', () => {
    const p = [...Array(60)].reduce<Player>((acc) => stepPlayer(acc, idle, 1 / 60, []), start)
    expect(p.pos.y).toBeLessThan(-50)
  })
})
