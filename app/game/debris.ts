import { Mesh, Vector3 } from 'three'
import type { Material, Scene } from 'three'
import { blockGeometry, shardsOf } from './blocks'
import type { Aabb, Vec3 } from './collision'
import type { BlockDef, Level } from './level'

/** Flying pieces of destroyed blocks. Visual only: they never block the player. */
interface Chunk {
  mesh: Mesh
  vel: Vector3
  spin: Vector3
  life: number
  half: number
  asleep: boolean
}

export interface Hole {
  pos: Vec3
  radius: number
  strength: number
}

const MAX_CHUNKS = 700
const GRAVITY = 420

const rand = (s: number) => (Math.random() - 0.5) * 2 * s

export const createDebris = (scene: Scene, material: Material, level: Level) => {
  const chunks: Chunk[] = []

  const remove = (c: Chunk) => {
    scene.remove(c.mesh)
    c.mesh.geometry.dispose()
  }

  const spawn = (def: BlockDef, impact: Vec3, force: number) => {
    for (const s of shardsOf(def)) {
      const mesh = new Mesh(blockGeometry(s.rect, s.height, false, level), material)
      mesh.position.set(s.center.x, s.center.y, s.center.z)
      mesh.castShadow = true
      const away = new Vector3(
        s.center.x - impact.x,
        s.center.y - impact.y + 4,
        s.center.z - impact.z
      ).normalize()
      const speed = force * (0.4 + Math.random() * 0.8)
      chunks.push({
        mesh,
        vel: away
          .multiplyScalar(speed)
          .add(new Vector3(rand(20), 30 + Math.random() * force * 0.4, rand(20))),
        spin: new Vector3(rand(12), rand(12), rand(12)),
        life: 9 + Math.random() * 5,
        half: Math.min(s.rect.w, s.rect.h, s.height) / 2,
        asleep: false
      })
      scene.add(mesh)
    }
    while (chunks.length > MAX_CHUNKS) remove(chunks.shift() as Chunk)
  }

  const impulse = (center: Vec3, radius: number, force: number) => {
    for (const c of chunks) {
      const d = c.mesh.position.distanceTo(center as Vector3)
      if (d > radius) continue
      const k = force * (1 - d / radius)
      c.vel
        .add(
          new Vector3()
            .subVectors(c.mesh.position, center as Vector3)
            .normalize()
            .multiplyScalar(k)
        )
        .add(new Vector3(0, k * 0.5, 0))
      c.spin.set(rand(15), rand(15), rand(15))
      c.asleep = false
    }
  }

  const wake = (box: Aabb) => {
    for (const c of chunks) {
      const p = c.mesh.position
      if (p.x > box.min.x && p.x < box.max.x && p.z > box.min.z && p.z < box.max.z) c.asleep = false
    }
  }

  const collide = (c: Chunk, solids: readonly Aabb[]) => {
    const p = c.mesh.position
    const onPage = p.x > 0 && p.x < level.width && p.z > 0 && p.z < level.height
    if (onPage && p.y - c.half < 0 && p.y > -6) {
      p.y = c.half
      c.vel.y *= -0.35
      c.vel.x *= 0.7
      c.vel.z *= 0.7
      c.spin.multiplyScalar(0.6)
    }
    for (const s of solids) {
      if (
        p.x < s.min.x ||
        p.x > s.max.x ||
        p.z < s.min.z ||
        p.z > s.max.z ||
        p.y - c.half > s.max.y ||
        p.y < s.min.y
      )
        continue
      if (p.y > s.max.y - 3) {
        p.y = s.max.y + c.half
        c.vel.y = Math.abs(c.vel.y) * 0.3
        c.vel.x *= 0.7
        c.vel.z *= 0.7
      } else {
        const dx = Math.min(p.x - s.min.x, s.max.x - p.x)
        const dz = Math.min(p.z - s.min.z, s.max.z - p.z)
        if (dx < dz) {
          p.x = p.x - s.min.x < s.max.x - p.x ? s.min.x - 0.1 : s.max.x + 0.1
          c.vel.x *= -0.4
        } else {
          p.z = p.z - s.min.z < s.max.z - p.z ? s.min.z - 0.1 : s.max.z + 0.1
          c.vel.z *= -0.4
        }
      }
    }
    if (c.vel.lengthSq() < 16 && Math.abs(c.vel.y) < 4 && onPage) c.asleep = true
  }

  /** Returns true when the chunk is inside a black hole's reach. */
  const pull = (c: Chunk, holes: readonly Hole[], dt: number) => {
    let caught = false
    for (const h of holes) {
      const to = new Vector3(h.pos.x, h.pos.y, h.pos.z).sub(c.mesh.position)
      const d = to.length()
      if (d > h.radius) continue
      caught = true
      if (d < 3) c.life = Math.min(c.life, 0.15)
      // Pull plus a sideways swirl, so debris spirals into the hole.
      const swirl = new Vector3(-to.z, 0, to.x).normalize().multiplyScalar(h.strength * 0.6)
      c.vel
        .addScaledVector(to.normalize(), h.strength * dt * (1.2 - d / h.radius) * 3)
        .addScaledVector(swirl, dt)
      c.vel.multiplyScalar(1 - dt * 1.5)
      c.asleep = false
    }
    return caught
  }

  const update = (dt: number, solids: readonly Aabb[], holes: readonly Hole[]) => {
    for (const c of chunks) {
      c.life -= dt
      if (c.life < 1) c.mesh.scale.setScalar(Math.max(c.life, 0.01))
      const caught = pull(c, holes, dt)
      if (c.asleep) continue
      if (!caught) c.vel.y -= GRAVITY * dt
      c.mesh.position.addScaledVector(c.vel, dt)
      c.mesh.rotation.x += c.spin.x * dt
      c.mesh.rotation.y += c.spin.y * dt
      c.mesh.rotation.z += c.spin.z * dt
      collide(c, solids)
      if (c.asleep) c.spin.set(0, 0, 0)
    }
    const dead = chunks.filter((c) => c.life <= 0 || c.mesh.position.y < -600)
    dead.forEach(remove)
    if (dead.length) chunks.splice(0, chunks.length, ...chunks.filter((c) => !dead.includes(c)))
  }

  const dispose = () => {
    chunks.forEach(remove)
    chunks.length = 0
  }

  return { spawn, impulse, wake, update, dispose, count: () => chunks.length }
}

export type Debris = ReturnType<typeof createDebris>
