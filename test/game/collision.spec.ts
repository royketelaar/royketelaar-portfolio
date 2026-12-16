import { describe, expect, it } from 'vitest'
import { aabb, distanceToBox, moveBody, raycast, raycastAll } from '~/game/collision'

const floor = aabb(-100, -10, -100, 100, 0, 100)
const wall = aabb(10, 0, -50, 20, 30, 50)
const curb = aabb(-20, 0, -50, -10, 2, 50)
const body = { radius: 2, height: 10 }

describe('moveBody', () => {
  it('lands on the floor and reports grounded', () => {
    const r = moveBody({ x: 0, y: 5, z: 0 }, { x: 0, y: -10, z: 0 }, body, [floor], 0)
    expect(r.pos.y).toBeCloseTo(0, 2)
    expect(r.grounded).toBe(true)
  })

  it('stops against a wall', () => {
    const r = moveBody({ x: 0, y: 0.01, z: 0 }, { x: 20, y: 0, z: 0 }, body, [floor, wall], 0)
    expect(r.pos.x).toBeCloseTo(8, 2)
    expect(r.hitWall).toBe(true)
  })

  it('steps up onto a low block', () => {
    const r = moveBody({ x: -5, y: 0.01, z: 0 }, { x: -6, y: 0, z: 0 }, body, [floor, curb], 3)
    expect(r.pos.x).toBeCloseTo(-11, 2)
    expect(r.pos.y).toBeCloseTo(2, 1)
  })

  it('does not step up a high wall', () => {
    const r = moveBody({ x: 0, y: 0.01, z: 0 }, { x: 20, y: 0, z: 0 }, body, [floor, wall], 3)
    expect(r.pos.x).toBeLessThan(8.01)
  })
})

describe('raycast', () => {
  const items = [
    { id: 'near', box: aabb(10, 0, -1, 12, 5, 1) },
    { id: 'far', box: aabb(30, 0, -1, 32, 5, 1) }
  ]
  const boxOf = (i: (typeof items)[number]) => i.box

  it('returns the nearest hit with point and normal', () => {
    const hit = raycast({ x: 0, y: 2, z: 0 }, { x: 1, y: 0, z: 0 }, items, boxOf, 100)
    expect(hit?.item.id).toBe('near')
    expect(hit?.dist).toBeCloseTo(10)
    expect(hit?.normal).toEqual({ x: -1, y: 0, z: 0 })
  })

  it('misses beyond the max distance', () => {
    expect(raycast({ x: 0, y: 2, z: 0 }, { x: 1, y: 0, z: 0 }, items, boxOf, 5)).toBeNull()
  })

  it('returns all hits sorted by distance', () => {
    const hits = raycastAll({ x: 50, y: 2, z: 0 }, { x: -1, y: 0, z: 0 }, items, boxOf, 100)
    expect(hits.map((h) => h.item.id)).toEqual(['far', 'near'])
  })
})

describe('distanceToBox', () => {
  it('is zero inside and the gap outside', () => {
    expect(distanceToBox({ x: 11, y: 1, z: 0 }, aabb(10, 0, -1, 12, 5, 1))).toBe(0)
    expect(distanceToBox({ x: 15, y: 1, z: 0 }, aabb(10, 0, -1, 12, 5, 1))).toBeCloseTo(3)
  })
})
