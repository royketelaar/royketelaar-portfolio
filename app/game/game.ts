import {
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Euler,
  FogExp2,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer
} from 'three'
import type { Object3D } from 'three'
import { createArsenal } from './arsenal'
import { createAudio } from './audio'
import { createBlocks, mapUvs } from './blocks'
import type { BlockState } from './blocks'
import { aabb, bodyBox, distanceToBox, overlaps, raycast } from './collision'
import type { Vec3 } from './collision'
import { createDebris } from './debris'
import { createEffects } from './effects'
import { createInput } from './input'
import { createIntro } from './intro'
import type { Lighting } from './intro'
import { paintPage, readLevel } from './level'
import type { Level } from './level'
import { BODY, EYE, stepPlayer } from './player'
import type { Player } from './player'
import { createProjectiles } from './projectiles'
import type { HudState, World } from './world'

export interface GameOptions {
  container: HTMLElement
  root: HTMLElement
  /** The spot that was spam-clicked, in viewport pixels. */
  click: { x: number; y: number }
  hud: HudState
}

export interface Game {
  lock: () => void
  dispose: () => void
}

const SKY = 0x0d0a14
const STEP = 1 / 120

const texture = (canvas: HTMLCanvasElement, renderer: WebGLRenderer) => {
  const t = new CanvasTexture(canvas)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = renderer.capabilities.getMaxAnisotropy()
  return t
}

/** Nearest spot around the click where the player fits between the blocks. */
const findSpawn = (x: number, z: number, blocks: BlockState[]): Vec3 => {
  for (let r = 0; r < 400; r += 3) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
      const p = { x: x + Math.cos(a) * r, y: 0.01, z: z + Math.sin(a) * r }
      if (!blocks.some((b) => overlaps(bodyBox(p, { ...BODY, radius: BODY.radius + 1 }), b.box)))
        return p
      if (r === 0) break
    }
  }
  return { x, y: 0.01, z }
}

/** The direction with the longest free view, so the first look is not into a wall. */
const openYaw = (eye: Vec3, blocks: BlockState[]) => {
  const view = (yaw: number) => {
    const dir = { x: -Math.sin(yaw), y: 0, z: -Math.cos(yaw) }
    const hit = raycast(eye, dir, blocks, (b) => b.box, 700)
    // Something to look at, not too close; empty void scores low. Slight preference for up the page.
    return Math.min(hit?.dist ?? 40, 220) - Math.abs(Math.sin(yaw / 2)) * 30
  }
  return Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2).reduce((best, yaw) =>
    view(yaw) > view(best) ? yaw : best
  )
}

const stars = (level: Level) => {
  const pos = new Float32Array(1800 * 3)
  for (let i = 0; i < 1800; i++) {
    const v = new Vector3().randomDirection().multiplyScalar(4000)
    pos.set([level.width / 2 + v.x, Math.abs(v.y) * 0.8 - 600, level.height / 2 + v.z], i * 3)
  }
  const geo = new BufferGeometry().setAttribute('position', new BufferAttribute(pos, 3))
  return new Points(
    geo,
    new PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false })
  )
}

const lighting = (scene: Scene, level: Level, materials: MeshLambertMaterial[]): Lighting => {
  const ambient = new AmbientLight(0xffffff, 0)
  const hemi = new HemisphereLight(0xe6eeff, 0x40302a, 0)
  const sun = new DirectionalLight(0xfff0dc, 0)
  const cx = level.width / 2
  const cz = level.height / 2
  const span = Math.max(level.width, level.height) * 0.75
  sun.position.set(cx - 500, 900, cz - 350)
  sun.target.position.set(cx, 0, cz)
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  Object.assign(sun.shadow.camera, {
    left: -span,
    right: span,
    top: span,
    bottom: -span,
    near: 10,
    far: 3000
  })
  sun.shadow.bias = -0.0004
  scene.add(ambient, hemi, sun, sun.target)
  const fog = new FogExp2(SKY, 0)
  scene.fog = fog
  return { ambient, hemi, sun, fog, materials }
}

const disposeTree = (obj: Object3D) =>
  obj.traverse((o) => {
    const m = o as Mesh
    m.geometry?.dispose()
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []
    for (const mat of mats) {
      ;(mat as MeshLambertMaterial).map?.dispose()
      mat.dispose()
    }
  })

export const startGame = async ({ container, root, click, hud }: GameOptions): Promise<Game> => {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(innerWidth, innerHeight)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.autoClear = false
  container.appendChild(renderer.domElement)

  const level = readLevel(root)
  const [paint, audio] = await Promise.all([
    paintPage(root, level, renderer.capabilities.maxTextureSize),
    createAudio()
  ])
  const atlas = texture(paint.atlas, renderer)
  const floorTex = texture(paint.floor, renderer)
  const blockMat = new MeshLambertMaterial({ map: atlas, emissiveMap: atlas, emissive: 0xffffff })
  const floorMat = new MeshLambertMaterial({
    map: floorTex,
    emissiveMap: floorTex,
    emissive: 0xffffff
  })

  const scene = new Scene()
  scene.background = new Color(SKY)
  const light = lighting(scene, level, [blockMat, floorMat])
  scene.add(stars(level))
  const floorRect = { x: 0, y: 0, w: level.width, h: level.height }
  const floor = new Mesh(
    mapUvs(new BoxGeometry(level.width, 40, level.height), floorRect, 40, level),
    floorMat
  )
  floor.position.set(level.width / 2, -20, level.height / 2)
  floor.receiveShadow = true
  scene.add(floor)
  const blocks = createBlocks(level, blockMat)
  blocks.forEach((b) => scene.add(b.mesh))

  const camera = new PerspectiveCamera(75, innerWidth / innerHeight, 1.5, 12000)
  const effects = createEffects(scene)
  const debris = createDebris(scene, blockMat, level)
  const totalArea = blocks.reduce((s, b) => s + b.def.rect.w * b.def.rect.h, 0)
  const clickDoc = { x: click.x + scrollX, y: 1, z: click.y + scrollY }
  const spawn = findSpawn(clickDoc.x, clickDoc.z, blocks)
  const eye = { x: spawn.x, y: spawn.y + EYE, z: spawn.z }
  const spawnYaw = openYaw(eye, blocks)
  let player: Player = {
    pos: spawn,
    vel: { x: 0, y: 0, z: 0 },
    yaw: spawnYaw,
    pitch: -0.1,
    grounded: false
  }
  let shake = 0
  let lastKill = 0
  let lastHitSound = 0
  let feedId = 0
  let clock = 0
  let messageUntil = 0

  const destroy = (b: BlockState, point: Vec3, force: number) => {
    b.alive = false
    scene.remove(b.mesh)
    b.mesh.geometry.dispose()
    debris.spawn(b.def, point, force)
    debris.wake(b.box)
    effects.burst(b.mesh.position, 14, 70, b.def.color, 1, 'dust', 1.5)
    if (clock - lastHitSound > 0.04) audio.play('break', 0.8)
    const destroyed = blocks.filter((x) => !x.alive)
    hud.destroyed = destroyed.length
    hud.damage = Math.round(
      (destroyed.reduce((s, x) => s + x.def.rect.w * x.def.rect.h, 0) / totalArea) * 100
    )
    hud.combo = clock - lastKill < 1.2 ? hud.combo + 1 : 1
    lastKill = clock
    hud.feed = [{ id: feedId++, text: b.def.label.slice(0, 32) }, ...hud.feed].slice(0, 5)
  }

  const world: World = {
    level,
    blocks,
    floor,
    floorBox: aabb(0, -40, 0, level.width, 0, level.height),
    effects,
    debris,
    audio,
    hud,
    holes: [],
    damageBlock: (b, damage, point, dir, force) => {
      if (!b.alive) return
      b.hp -= damage
      b.wobble = 0.12
      hud.hits++
      effects.burst(point, 3, 45, b.def.color, 0.6, 'dust', 1.2)
      if (clock - lastHitSound > 0.03) {
        lastHitSound = clock
        audio.play('hit')
      }
      if (b.hp <= 0)
        destroy(
          b,
          { x: point.x - dir.x * 4, y: point.y, z: point.z - dir.z * 4 },
          Math.abs(force) < 1 ? 60 : force
        )
    },
    explode: (p, radius, damage, force, color = 0xff7a2a) => {
      for (const b of blocks) {
        const d = b.alive ? distanceToBox(p, b.box) : Infinity
        if (d > radius) continue
        const k = 1 - d / radius
        const dir = new Vector3(b.mesh.position.x - p.x, 0, b.mesh.position.z - p.z).normalize()
        world.damageBlock(b, damage * k ** 0.6, p, dir, force * k + 40)
      }
      debris.impulse(p, radius * 1.8, force)
      const me = new Vector3(player.pos.x, player.pos.y + BODY.height / 2, player.pos.z)
      const toMe = me.clone().sub(p as Vector3)
      const reach = radius * 1.4
      if (toMe.length() < reach) {
        const push = toMe
          .normalize()
          .multiplyScalar(force * 0.9 * (1 - me.distanceTo(p as Vector3) / reach))
        world.pushPlayer({ x: push.x, y: Math.max(push.y, 0) + force * 0.25, z: push.z })
      }
      effects.glow(p, radius * 1.7, 0.35, color)
      effects.glow(p, radius * 0.9, 0.18, 0xffffff)
      effects.ring(p, radius * 2.2, 0.5, color)
      effects.light(p, 40000, 0.5, color)
      effects.burst(p, 70, 160, color, 0.9, 'spark', 1.2)
      for (let i = 0; i < 9; i++)
        effects.smoke(
          {
            x: p.x + (Math.random() - 0.5) * radius,
            y: p.y + Math.random() * radius * 0.5,
            z: p.z + (Math.random() - 0.5) * radius
          },
          radius * 0.7,
          1.4 + Math.random(),
          0x2a2420,
          14
        )
      if (p.y < 12)
        effects.decal(floor, { x: p.x, y: 0, z: p.z }, { x: 0, y: 1, z: 0 }, radius * 0.9)
      const dist = me.distanceTo(p as Vector3)
      audio.play('explosion', Math.max(0.25, 1 - dist / 900))
      world.shake(Math.min(1.6, (radius * 18) / (dist + 30)))
    },
    shake: (a) => {
      shake = Math.min(2, shake + a)
    },
    pushPlayer: (v) => {
      player = {
        ...player,
        vel: { x: player.vel.x + v.x, y: player.vel.y + v.y, z: player.vel.z + v.z },
        grounded: false
      }
    },
    playerPos: () => player.pos,
    solids: () => [world.floorBox, ...blocks.filter((b) => b.alive).map((b) => b.box)]
  }

  const projectiles = createProjectiles(world, scene)
  const arsenal = createArsenal(world, camera, projectiles, effects.flashMap)
  const intro = createIntro(camera, blocks, clickDoc, eye, spawnYaw, effects, light)
  hud.total = blocks.length
  hud.phase = 'intro'
  audio.play('rise')

  const input = createInput(renderer.domElement, {
    onLook: (dx, dy) => {
      const k = input.zoom ? 0.0011 : 0.0022
      player = {
        ...player,
        yaw: player.yaw - dx * k,
        pitch: Math.max(-1.5, Math.min(1.5, player.pitch - dy * k))
      }
      arsenal.look(dx, dy)
    },
    onWeapon: (i) => arsenal.select(i),
    onCycle: (d) => arsenal.cycle(d),
    onReload: () => arsenal.reload(),
    onMute: () => {
      hud.muted = audio.toggleMute()
    },
    onLockChange: (locked) => {
      if (hud.phase === 'intro' || hud.phase === 'loading') return
      hud.phase = locked ? 'playing' : 'paused'
    }
  })

  const simulate = (dt: number) => {
    const before = player
    player = stepPlayer(player, input.state, dt, world.solids())
    if (player.grounded && !before.grounded && before.vel.y < -120) world.shake(0.15)
    arsenal.update(
      dt,
      input.firing,
      player.grounded && input.moving() ? (input.state.sprint ? 1.6 : 1) : 0
    )
    projectiles.update(dt)
    if (player.pos.y < -260) {
      player = { ...player, pos: spawn, vel: { x: 0, y: 0, z: 0 }, yaw: spawnYaw }
      hud.message = 'fell'
      messageUntil = clock + 2.5
    }
  }

  const placeCamera = (dt: number) => {
    const s = shake * 0.6
    camera.position.set(
      player.pos.x + (Math.random() - 0.5) * s,
      player.pos.y + EYE + (Math.random() - 0.5) * s,
      player.pos.z + (Math.random() - 0.5) * s
    )
    camera.quaternion.setFromEuler(
      new Euler(player.pitch + (Math.random() - 0.5) * s * 0.02, player.yaw, 0, 'YXZ')
    )
    const fov = input.zoom ? 38 : 75 + Math.hypot(player.vel.x, player.vel.z) * 0.06
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 10)
    camera.updateProjectionMatrix()
  }

  const animateBlocks = (dt: number) => {
    for (const b of blocks) {
      if (!b.alive) continue
      const cx = (b.box.min.x + b.box.max.x) / 2
      const cz = (b.box.min.z + b.box.max.z) / 2
      b.wobble = Math.max(0, b.wobble - dt)
      const w = b.wobble * 6
      b.mesh.position.x = cx + (Math.random() - 0.5) * w
      b.mesh.position.z = cz + (Math.random() - 0.5) * w
      // Damaged blocks lean a little, each to its own side.
      b.mesh.rotation.z = (1 - Math.max(b.hp, 0) / b.def.hp) * 0.09 * (b.def.id % 2 ? 1 : -1)
    }
  }

  let acc = 0
  let last = performance.now()
  let raf = 0
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    clock += dt
    if (hud.phase === 'intro') {
      if (intro.update(dt)) hud.phase = 'ready'
      shake = Math.max(shake, intro.shake())
      camera.position.x += (Math.random() - 0.5) * shake * 2
    } else {
      if (hud.phase === 'playing') {
        acc += dt
        for (let i = 0; acc >= STEP && i < 12; i++, acc -= STEP) simulate(STEP)
      }
      placeCamera(dt)
    }
    if (hud.phase !== 'paused') {
      debris.update(dt, world.solids(), world.holes)
      effects.update(dt)
      animateBlocks(dt)
    }
    if (hud.message && clock > messageUntil) hud.message = ''
    shake *= Math.exp(-dt * 7)
    renderer.clear()
    renderer.render(scene, camera)
    if (hud.phase === 'playing' || hud.phase === 'ready' || hud.phase === 'paused')
      arsenal.render(renderer, camera.aspect, clock)
  }
  raf = requestAnimationFrame(frame)

  const onResize = () => {
    renderer.setSize(innerWidth, innerHeight)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  addEventListener('resize', onResize)

  return {
    lock: () => input.lock(),
    dispose: () => {
      cancelAnimationFrame(raf)
      removeEventListener('resize', onResize)
      input.dispose()
      audio.dispose()
      debris.dispose()
      disposeTree(scene)
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    }
  }
}
