import {
  AdditiveBlending,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RingGeometry,
  SphereGeometry,
  Vector3
} from 'three'
import type { Object3D, Scene } from 'three'
import { distanceToBox } from './collision'
import type { Hole } from './debris'
import { castWorld } from './world'
import type { World } from './world'

export type ProjectileKind = 'rocket' | 'grenade' | 'orb'

interface Projectile {
  kind: ProjectileKind
  pos: Vector3
  vel: Vector3
  age: number
  mesh: Object3D
  steps: number
}

interface Singularity {
  hole: Hole
  age: number
  tick: number
  imploding: boolean
  group: Group
}

const ROCKET_SPEED = 430
const GRENADE_GRAVITY = 260
const FUSE = 2.2
const HOLE_LIFE = 4.2
const HOLE_RADIUS = 115

const rocketMesh = () => {
  const m = new Mesh(
    new CylinderGeometry(0.7, 0.7, 5, 10).rotateX(Math.PI / 2),
    new MeshStandardMaterial({ color: 0x4b5320, emissive: 0x331100 })
  )
  return m
}
const grenadeMesh = () =>
  new Mesh(
    new SphereGeometry(1.5, 12, 10),
    new MeshStandardMaterial({ color: 0x4b5320, roughness: 0.6 })
  )
const orbMesh = () =>
  new Mesh(new SphereGeometry(2.6, 20, 14), new MeshBasicMaterial({ color: 0xd8b4fe }))

const holeGroup = () => {
  const core = new Mesh(new SphereGeometry(1, 32, 20), new MeshBasicMaterial({ color: 0x000000 }))
  const disk = new Mesh(
    new RingGeometry(1.3, 3.6, 64),
    new MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.75,
      blending: AdditiveBlending,
      side: DoubleSide,
      depthWrite: false
    })
  )
  const halo = new Mesh(
    new RingGeometry(1.05, 1.35, 64),
    new MeshBasicMaterial({
      color: 0xfff1d6,
      transparent: true,
      blending: AdditiveBlending,
      side: DoubleSide,
      depthWrite: false
    })
  )
  disk.rotation.x = -Math.PI / 2 + 0.35
  return new Group().add(core, disk, halo)
}

export const createProjectiles = (world: World, scene: Scene) => {
  const flying: Projectile[] = []
  const holes: Singularity[] = []
  const { effects, audio } = world

  const launch = (kind: ProjectileKind, pos: Vector3, vel: Vector3) => {
    const mesh = kind === 'rocket' ? rocketMesh() : kind === 'grenade' ? grenadeMesh() : orbMesh()
    mesh.castShadow = true
    mesh.position.copy(pos)
    scene.add(mesh)
    flying.push({ kind, pos: pos.clone(), vel, age: 0, mesh, steps: 0 })
  }

  const openHole = (p: Vector3) => {
    const group = holeGroup()
    const hole = {
      pos: { x: p.x, y: Math.max(p.y, 14), z: p.z },
      radius: HOLE_RADIUS,
      strength: 260
    }
    group.position.set(hole.pos.x, hole.pos.y, hole.pos.z)
    scene.add(group)
    holes.push({ hole, age: 0, tick: 0, imploding: false, group })
    world.holes.push(hole)
    effects.ring(hole.pos, 60, 0.6, 0xa855f7)
    world.shake(0.4)
  }

  const flyRocket = (p: Projectile, dt: number) => {
    const dir = p.vel.clone().normalize()
    const hit = castWorld(world, p.pos, dir, p.vel.length() * dt)
    if (hit || p.age > 6) {
      const at = hit
        ? new Vector3(hit.point.x, hit.point.y, hit.point.z).addScaledVector(dir, -1)
        : p.pos
      world.explode(at, 40, 230, 270)
      return false
    }
    p.pos.addScaledVector(p.vel, dt)
    p.mesh.lookAt(p.pos.clone().add(dir))
    if (p.steps % 3 === 0) effects.smoke(p.pos, 5, 0.9, 0x777777, 6)
    effects.glow(p.pos, 7, 0.06, 0xffa040)
    return true
  }

  const flyGrenade = (p: Projectile, dt: number) => {
    if (p.age > FUSE) {
      world.explode(p.pos, 50, 250, 300)
      return false
    }
    p.vel.y -= GRENADE_GRAVITY * dt
    const speed = p.vel.length()
    const dir = p.vel.clone().divideScalar(speed || 1)
    const hit = castWorld(world, p.pos, dir, speed * dt + 1.5)
    if (hit) {
      const n = new Vector3(hit.normal.x, hit.normal.y, hit.normal.z)
      p.vel.reflect(n).multiplyScalar(0.45)
      p.pos.set(hit.point.x, hit.point.y, hit.point.z).addScaledVector(n, 1.6)
      if (speed > 40) audio.play('hit', 0.5)
    } else {
      p.pos.addScaledVector(p.vel, dt)
    }
    p.mesh.rotation.x += speed * dt * 0.2
    if (Math.floor(p.age * 6) % 2 === 0 && p.steps % 6 === 0) effects.glow(p.pos, 4, 0.08, 0xff2020)
    return true
  }

  const flyOrb = (p: Projectile, dt: number) => {
    const dir = p.vel.clone().normalize()
    const hit = castWorld(world, p.pos, dir, p.vel.length() * dt + 3)
    if (hit || p.age > 1.3) {
      openHole(
        hit ? new Vector3(hit.point.x, hit.point.y, hit.point.z).addScaledVector(dir, -6) : p.pos
      )
      return false
    }
    p.pos.addScaledVector(p.vel, dt)
    effects.glow(p.pos, 10, 0.1, 0xa855f7)
    return true
  }

  const fly = { rocket: flyRocket, grenade: flyGrenade, orb: flyOrb }

  const feedHole = (s: Singularity, dt: number) => {
    const { hole } = s
    const c = new Vector3(hole.pos.x, hole.pos.y, hole.pos.z)
    s.age += dt
    s.tick += dt
    const grow =
      Math.min(s.age * 2, 1) * (s.imploding ? Math.max(0, 1 - (s.age - HOLE_LIFE + 0.6) / 0.6) : 1)
    s.group.scale.setScalar(6 * grow + 0.01)
    s.group.children[1]?.rotateZ(dt * 4)
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 25 + Math.random() * 40
      const p = {
        x: c.x + Math.cos(a) * r,
        y: c.y + (Math.random() - 0.5) * 10,
        z: c.z + Math.sin(a) * r
      }
      const tangent = {
        x: -Math.sin(a) * 80 - Math.cos(a) * 40,
        y: 0,
        z: Math.cos(a) * 80 - Math.sin(a) * 40
      }
      effects.sparks.spawn(p, tangent, Math.random() > 0.5 ? 0xc084fc : 0xffb070, 0.6, 0)
    }
    const me = world.playerPos()
    const toMe = new Vector3(c.x - me.x, c.y - me.y, c.z - me.z)
    if (toMe.length() < hole.radius) world.pushPlayer(toMe.normalize().multiplyScalar(90 * dt))
    if (s.tick > 0.2) {
      s.tick = 0
      for (const b of world.blocks) {
        const d = b.alive ? distanceToBox(hole.pos, b.box) : Infinity
        if (d > hole.radius) continue
        const dir = { x: c.x - b.mesh.position.x, y: 0, z: c.z - b.mesh.position.z }
        world.damageBlock(b, 12 + 40 * (1 - d / hole.radius), hole.pos, dir, -120)
      }
    }
    if (!s.imploding && s.age > HOLE_LIFE - 0.6) {
      s.imploding = true
      audio.play('implode')
    }
    if (s.age < HOLE_LIFE) return true
    scene.remove(s.group)
    world.holes.splice(world.holes.indexOf(hole), 1)
    world.explode(hole.pos, 85, 320, 420, 0xa855f7)
    return false
  }

  const update = (dt: number) => {
    const done = flying.filter((p) => {
      p.age += dt
      p.steps++
      const alive = fly[p.kind](p, dt)
      p.mesh.position.copy(p.pos)
      return !alive
    })
    done.forEach((p) => scene.remove(p.mesh))
    if (done.length) flying.splice(0, flying.length, ...flying.filter((p) => !done.includes(p)))
    const closed = holes.filter((s) => !feedHole(s, dt))
    if (closed.length) holes.splice(0, holes.length, ...holes.filter((s) => !closed.includes(s)))
  }

  return { launch, update, speed: ROCKET_SPEED }
}

export type Projectiles = ReturnType<typeof createProjectiles>
