/** All collision questions live here, on plain data, so a physics engine can replace it later. */
export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface Aabb {
  min: Vec3
  max: Vec3
}

export interface Body {
  radius: number
  height: number
}

export interface MoveResult {
  pos: Vec3
  grounded: boolean
  hitWall: boolean
  hitCeiling: boolean
}

export interface RayHit<T> {
  item: T
  dist: number
  point: Vec3
  normal: Vec3
}

type Axis = 'x' | 'y' | 'z'

const EPS = 1e-3

export const aabb = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => ({
  min: { x: x0, y: y0, z: z0 },
  max: { x: x1, y: y1, z: z1 }
})

export const overlaps = (a: Aabb, b: Aabb) =>
  a.min.x < b.max.x &&
  a.max.x > b.min.x &&
  a.min.y < b.max.y &&
  a.max.y > b.min.y &&
  a.min.z < b.max.z &&
  a.max.z > b.min.z

export const bodyBox = (p: Vec3, { radius, height }: Body): Aabb =>
  aabb(p.x - radius, p.y, p.z - radius, p.x + radius, p.y + height, p.z + radius)

const moveAxis = (pos: Vec3, axis: Axis, d: number, body: Body, solids: readonly Aabb[]) => {
  if (d === 0) return { pos, hit: false }
  const moved = { ...pos, [axis]: pos[axis] + d }
  const hits = solids.filter((s) => overlaps(bodyBox(moved, body), s))
  if (!hits.length) return { pos: moved, hit: false }
  const ext = axis === 'y' ? body.height : body.radius
  const value =
    d > 0
      ? Math.min(...hits.map((s) => s.min[axis])) - ext - EPS
      : Math.max(...hits.map((s) => s.max[axis])) + (axis === 'y' ? 0 : body.radius) + EPS
  return { pos: { ...pos, [axis]: value }, hit: true }
}

/** Tries to climb a low obstacle: lift, move, then settle back down. */
const stepAxis = (
  pos: Vec3,
  axis: Axis,
  d: number,
  body: Body,
  solids: readonly Aabb[],
  step: number
) => {
  const lifted = moveAxis(pos, 'y', step, body, solids)
  if (lifted.hit) return null
  const across = moveAxis(lifted.pos, axis, d, body, solids)
  if (across.hit) return null
  return moveAxis(across.pos, 'y', -step, body, solids).pos
}

const horizontal = (
  pos: Vec3,
  axis: Axis,
  d: number,
  body: Body,
  solids: readonly Aabb[],
  step: number
) => {
  const r = moveAxis(pos, axis, d, body, solids)
  if (!r.hit || step <= 0) return r
  const stepped = stepAxis(pos, axis, d, body, solids, step)
  return stepped ? { pos: stepped, hit: false } : r
}

/** Moves an upright box body per axis; `step` is how high it may climb (0 in the air). */
export const moveBody = (
  pos: Vec3,
  delta: Vec3,
  body: Body,
  solids: readonly Aabb[],
  step: number
): MoveResult => {
  const x = horizontal(pos, 'x', delta.x, body, solids, step)
  const z = horizontal(x.pos, 'z', delta.z, body, solids, step)
  const y = moveAxis(z.pos, 'y', delta.y, body, solids)
  return {
    pos: y.pos,
    grounded: y.hit && delta.y < 0,
    hitWall: x.hit || z.hit,
    hitCeiling: y.hit && delta.y > 0
  }
}

const AXES: Axis[] = ['x', 'y', 'z']

/** Slab test; `dir` must be normalised. Returns entry distance and entry axis, or null. */
const rayBox = (o: Vec3, dir: Vec3, box: Aabb, maxDist: number) => {
  let near = 0
  let far = maxDist
  let axis: Axis = 'x'
  for (const a of AXES) {
    if (Math.abs(dir[a]) < 1e-9) {
      if (o[a] < box.min[a] || o[a] > box.max[a]) return null
      continue
    }
    const t1 = (box.min[a] - o[a]) / dir[a]
    const t2 = (box.max[a] - o[a]) / dir[a]
    const enter = Math.min(t1, t2)
    if (enter > near) {
      near = enter
      axis = a
    }
    far = Math.min(far, Math.max(t1, t2))
    if (near > far) return null
  }
  return { dist: near, axis }
}

const toHit = <T>(item: T, o: Vec3, dir: Vec3, dist: number, axis: Axis): RayHit<T> => ({
  item,
  dist,
  point: { x: o.x + dir.x * dist, y: o.y + dir.y * dist, z: o.z + dir.z * dist },
  normal: { x: 0, y: 0, z: 0, [axis]: dir[axis] > 0 ? -1 : 1 }
})

export const raycastAll = <T>(
  o: Vec3,
  dir: Vec3,
  items: readonly T[],
  boxOf: (item: T) => Aabb,
  maxDist: number
): RayHit<T>[] =>
  items
    .flatMap((item) => {
      const r = rayBox(o, dir, boxOf(item), maxDist)
      return r ? [toHit(item, o, dir, r.dist, r.axis)] : []
    })
    .sort((a, b) => a.dist - b.dist)

export const raycast = <T>(
  o: Vec3,
  dir: Vec3,
  items: readonly T[],
  boxOf: (item: T) => Aabb,
  maxDist: number
): RayHit<T> | null => raycastAll(o, dir, items, boxOf, maxDist)[0] ?? null

export const distanceToBox = (p: Vec3, box: Aabb) =>
  Math.hypot(...AXES.map((a) => Math.max(box.min[a] - p[a], 0, p[a] - box.max[a])))

export const boxCenter = (box: Aabb): Vec3 => ({
  x: (box.min.x + box.max.x) / 2,
  y: (box.min.y + box.max.y) / 2,
  z: (box.min.z + box.max.z) / 2
})
