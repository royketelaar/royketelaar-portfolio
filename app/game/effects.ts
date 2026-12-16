import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  RingGeometry,
  Sprite,
  SpriteMaterial,
  Vector3
} from 'three'
import type { ColorRepresentation, Object3D, Scene } from 'three'
import type { Vec3 } from './collision'

/** Visual-only effects. Nothing here feeds back into the game state. */

const softDot = (inner: string, outer: string) => {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d') as CanvasRenderingContext2D
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, inner)
  g.addColorStop(1, outer)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return new CanvasTexture(c)
}

const dot = softDot('rgba(255,255,255,1)', 'rgba(255,255,255,0)')
const scorch = softDot('rgba(10,8,6,0.95)', 'rgba(10,8,6,0)')

interface Particle {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  color: Color
  life: number
  max: number
  gravity: number
}

const createParticles = (scene: Scene, count: number, size: number, additive: boolean) => {
  const pos = new Float32Array(count * 3).fill(-9999)
  const col = new Float32Array(count * 3)
  const parts: Particle[] = Array.from({ length: count }, () => ({
    x: 0,
    y: -9999,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    color: new Color(),
    life: 0,
    max: 1,
    gravity: 0
  }))
  const posAttr = new BufferAttribute(pos, 3)
  const colAttr = new BufferAttribute(col, 3)
  const geo = new BufferGeometry().setAttribute('position', posAttr).setAttribute('color', colAttr)
  const points = new Points(
    geo,
    new PointsMaterial({
      size,
      map: dot,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: additive ? AdditiveBlending : NormalBlending,
      alphaTest: additive ? 0 : 0.3
    })
  )
  points.frustumCulled = false
  scene.add(points)
  let next = 0

  const spawn = (p: Vec3, v: Vec3, color: ColorRepresentation, lifetime: number, gravity = 300) => {
    const q = parts[next] as Particle
    next = (next + 1) % count
    Object.assign(q, {
      x: p.x,
      y: p.y,
      z: p.z,
      vx: v.x,
      vy: v.y,
      vz: v.z,
      life: lifetime,
      max: lifetime,
      gravity
    })
    q.color.set(color)
  }

  const update = (dt: number) => {
    const drag = 1 - 1.5 * dt
    parts.forEach((q, i) => {
      if (q.life <= 0) return
      q.life -= dt
      q.vy -= q.gravity * dt
      q.vx *= drag
      q.vz *= drag
      q.x += q.vx * dt
      q.y += q.vy * dt
      q.z += q.vz * dt
      if (q.y < 0.2) {
        q.y = 0.2
        q.vy *= -0.3
      }
      if (q.life <= 0) q.y = -9999
      const f = additive ? Math.max(q.life / q.max, 0) : 1
      pos.set([q.x, q.y, q.z], i * 3)
      col.set([q.color.r * f, q.color.g * f, q.color.b * f], i * 3)
    })
    posAttr.needsUpdate = true
    colAttr.needsUpdate = true
  }
  return { spawn, update }
}

interface Fading<T> {
  obj: T
  life: number
  max: number
  tick: (obj: T, t: number) => void
}

const createPool = <T extends Object3D>(scene: Scene, size: number, make: () => T) => {
  const items: Fading<T>[] = Array.from({ length: size }, () => {
    const obj = make()
    obj.visible = false
    scene.add(obj)
    return { obj, life: 0, max: 1, tick: () => {} }
  })
  let next = 0
  const use = (life: number, tick: (obj: T, t: number) => void) => {
    const item = items[next] as Fading<T>
    next = (next + 1) % size
    item.life = item.max = life
    item.tick = tick
    item.obj.visible = true
    tick(item.obj, 0)
    return item.obj
  }
  const update = (dt: number) => {
    for (const item of items) {
      if (item.life <= 0) continue
      item.life -= dt
      item.tick(item.obj, 1 - Math.max(item.life, 0) / item.max)
      if (item.life <= 0) item.obj.visible = false
    }
  }
  return { use, update }
}

const v3 = (p: Vec3) => new Vector3(p.x, p.y, p.z)
const rand = (s: number) => (Math.random() - 0.5) * 2 * s

export const createEffects = (scene: Scene) => {
  const sparks = createParticles(scene, 2500, 1.1, true)
  const dust = createParticles(scene, 2500, 1.5, false)

  const sprites = createPool(
    scene,
    120,
    () => new Sprite(new SpriteMaterial({ map: dot, transparent: true, depthWrite: false }))
  )
  const glows = createPool(
    scene,
    40,
    () =>
      new Sprite(
        new SpriteMaterial({
          map: dot,
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending
        })
      )
  )
  const rings = createPool(scene, 8, () => {
    const m = new Mesh(
      new RingGeometry(0.8, 1, 48),
      new MeshBasicMaterial({
        transparent: true,
        blending: AdditiveBlending,
        side: DoubleSide,
        depthWrite: false
      })
    )
    m.rotation.x = -Math.PI / 2
    return m
  })
  const lines = createPool(scene, 60, () => {
    const geo = new BufferGeometry().setAttribute(
      'position',
      new BufferAttribute(new Float32Array(6), 3)
    )
    const l = new Line(
      geo,
      new LineBasicMaterial({ transparent: true, blending: AdditiveBlending })
    )
    l.frustumCulled = false
    return l
  })
  const beams = createPool(
    scene,
    6,
    () =>
      new Mesh(
        new CylinderGeometry(1, 1, 1, 12, 1, true).rotateX(Math.PI / 2),
        new MeshBasicMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false })
      )
  )
  const lights = createPool(scene, 3, () => new PointLight(0xffaa55, 0, 160, 1.4))

  const decalGeo = new PlaneGeometry(1, 1)
  const decalMat = new MeshBasicMaterial({
    map: scorch,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4
  })
  const decals: Mesh[] = []

  const smoke = (
    p: Vec3,
    size: number,
    life: number,
    color: ColorRepresentation = 0x555555,
    rise = 12
  ) => {
    const drift = new Vector3(rand(4), rise, rand(4))
    const start = v3(p)
    sprites.use(life, (s, t) => {
      s.position.copy(start).addScaledVector(drift, t * life)
      s.scale.setScalar(size * (0.5 + t * 1.5))
      s.material.color.set(color)
      s.material.opacity = 0.55 * (1 - t)
    })
  }

  const glow = (p: Vec3, size: number, life: number, color: ColorRepresentation) => {
    const at = v3(p)
    glows.use(life, (s, t) => {
      s.position.copy(at)
      s.scale.setScalar(size * (0.6 + t))
      s.material.color.set(color)
      s.material.opacity = 1 - t
    })
  }

  const light = (
    p: Vec3,
    intensity: number,
    life: number,
    color: ColorRepresentation = 0xffaa55
  ) => {
    const at = v3(p)
    lights.use(life, (l, t) => {
      l.position.copy(at)
      l.color.set(color)
      l.intensity = intensity * (1 - t) ** 2
    })
  }

  const ring = (p: Vec3, radius: number, life: number, color: ColorRepresentation) => {
    rings.use(life, (m, t) => {
      m.position.set(p.x, 0.4, p.z)
      m.scale.setScalar(radius * (0.2 + t))
      m.material.color.set(color)
      m.material.opacity = 1 - t
    })
  }

  const tracer = (a: Vec3, b: Vec3, color: ColorRepresentation = 0xffe08a, life = 0.07) => {
    lines.use(life, (l, t) => {
      const attr = l.geometry.getAttribute('position') as BufferAttribute
      attr.set([a.x, a.y, a.z, b.x, b.y, b.z])
      attr.needsUpdate = true
      l.material.color.set(color)
      l.material.opacity = 1 - t
    })
  }

  const beam = (a: Vec3, b: Vec3, color: ColorRepresentation, width: number, life: number) => {
    const from = v3(a)
    const to = v3(b)
    const len = from.distanceTo(to)
    beams.use(life, (m, t) => {
      m.position.copy(from).lerp(to, 0.5)
      m.lookAt(to)
      m.scale.set(width * (1 - t * 0.7), width * (1 - t * 0.7), len)
      m.material.color.set(color)
      m.material.opacity = 1 - t
    })
  }

  const decal = (parent: Object3D, worldPoint: Vec3, normal: Vec3, size: number) => {
    const m = decals.length >= 250 ? (decals.shift() as Mesh) : new Mesh(decalGeo, decalMat)
    decals.push(m)
    parent.add(m)
    const n = v3(normal)
    m.position.copy(parent.worldToLocal(v3(worldPoint).addScaledVector(n, 0.05)))
    m.lookAt(parent.localToWorld(m.position.clone()).add(n))
    m.scale.setScalar(size)
  }

  const burst = (
    p: Vec3,
    n: number,
    speed: number,
    color: ColorRepresentation,
    life: number,
    kind: 'spark' | 'dust',
    up = 0.5
  ) => {
    const target = kind === 'spark' ? sparks : dust
    for (let i = 0; i < n; i++) {
      target.spawn(
        p,
        { x: rand(speed), y: Math.random() * speed * up + rand(speed * 0.3), z: rand(speed) },
        color,
        life * (0.5 + Math.random()),
        kind === 'spark' ? 120 : 260
      )
    }
  }

  const update = (dt: number) => {
    sparks.update(dt)
    dust.update(dt)
    sprites.update(dt)
    glows.update(dt)
    rings.update(dt)
    lines.update(dt)
    beams.update(dt)
    lights.update(dt)
  }

  return {
    sparks,
    dust,
    smoke,
    glow,
    light,
    ring,
    tracer,
    beam,
    decal,
    burst,
    update,
    flashMap: dot
  }
}

export type Effects = ReturnType<typeof createEffects>
