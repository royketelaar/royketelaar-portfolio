import {
  AdditiveBlending,
  AmbientLight,
  DirectionalLight,
  Group,
  PerspectiveCamera,
  Scene,
  Sprite,
  SpriteMaterial,
  Vector3
} from 'three'
import type { Camera, Texture } from 'three'
import { raycastAll } from './collision'
import type { Projectiles } from './projectiles'
import { buildViewmodel } from './viewmodels'
import { WEAPONS } from './weapons'
import type { WeaponDef } from './weapons'
import { castWorld } from './world'
import type { World } from './world'

const RANGE = 2200
const BASE = new Vector3(0.24, -0.23, -0.5)

/** Weapon state, firing and the first-person gun model (drawn in its own scene on top). */
export const createArsenal = (
  world: World,
  camera: Camera,
  projectiles: Projectiles,
  flashMap: Texture
) => {
  const { effects, audio, hud } = world
  const vmScene = new Scene()
  const vmCamera = new PerspectiveCamera(62, 1, 0.01, 10)
  const sun = new DirectionalLight(0xffffff, 2.2)
  sun.position.set(1, 2, 1)
  vmScene.add(new AmbientLight(0xffffff, 0.9), sun)
  const root = new Group()
  vmScene.add(root)
  const models = WEAPONS.map((w) => buildViewmodel(w.id))
  models.forEach((m, i) => {
    m.group.visible = i === 0
    root.add(m.group)
  })
  const flash = new Sprite(
    new SpriteMaterial({
      map: flashMap,
      color: 0xffd27a,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false
    })
  )
  flash.visible = false

  const ammo = WEAPONS.map((w) => w.mag)
  let current = 0
  let cooldown = 0
  let reloadLeft = 0
  let switchT = 1
  let recoil = 0
  let flashT = 0
  let bob = 0
  const sway = { x: 0, y: 0 }

  const weapon = (): WeaponDef => WEAPONS[current] as WeaponDef

  const syncHud = () => {
    hud.weapon = current
    hud.ammo = ammo[current] ?? 0
    hud.mag = weapon().mag
    hud.reloading = reloadLeft > 0
  }

  const select = (i: number) => {
    if (i === current || i < 0 || i >= WEAPONS.length) return
    const prev = models[current]
    if (prev) prev.group.visible = false
    current = i
    const m = models[current]
    if (m) {
      m.group.visible = true
      m.group.add(flash)
      flash.position.copy(m.muzzle)
    }
    reloadLeft = 0
    switchT = 0
    cooldown = Math.max(cooldown, 0.2)
    audio.play('switch')
    syncHud()
  }

  const cycle = (dir: number) => select((current + dir + WEAPONS.length) % WEAPONS.length)

  const reload = () => {
    const w = weapon()
    if (reloadLeft > 0 || ammo[current] === w.mag) return
    reloadLeft = w.reload
    audio.play('reload')
    syncHud()
  }

  const eye = () => camera.position.clone()
  const aim = (spread: number) =>
    new Vector3((Math.random() - 0.5) * spread * 2, (Math.random() - 0.5) * spread * 2, -1)
      .normalize()
      .transformDirection(camera.matrixWorld)
  const muzzleWorld = () => new Vector3(1.3, -1.2, -4).applyMatrix4(camera.matrixWorld)

  const hitscan = (w: WeaponDef) => {
    for (let i = 0; i < w.pellets; i++) {
      const dir = aim(w.spread)
      const hit = castWorld(world, eye(), dir, RANGE)
      const end = hit?.point ?? eye().addScaledVector(dir, RANGE)
      effects.tracer(muzzleWorld(), end)
      if (!hit) continue
      if (hit.block) {
        effects.decal(hit.block.mesh, hit.point, hit.normal, 2.2)
        world.damageBlock(hit.block, w.damage, hit.point, dir, w.force)
      } else {
        effects.decal(world.floor, hit.point, hit.normal, 2.6)
        effects.burst(hit.point, 6, 40, 0xbbbbbb, 0.5, 'dust', 1.5)
      }
      effects.burst(hit.point, 5, 60, 0xffd27a, 0.25, 'spark', 1)
    }
  }

  const rail = (w: WeaponDef) => {
    const dir = aim(0)
    const o = eye()
    const floor = castWorld({ ...world, blocks: [] }, o, dir, RANGE)
    const max = floor?.dist ?? RANGE
    for (const h of raycastAll(
      o,
      dir,
      world.blocks.filter((b) => b.alive),
      (b) => b.box,
      max
    )) {
      world.damageBlock(h.item, w.damage, h.point, dir, w.force)
    }
    const end = o.clone().addScaledVector(dir, max)
    const from = muzzleWorld()
    effects.beam(from, end, 0x22e6ff, 1.4, 0.6)
    effects.beam(from, end, 0xffffff, 0.4, 0.3)
    for (let t = 0; t < max; t += 6) {
      const p = from.clone().lerp(end, t / max)
      const a = t * 0.35
      effects.sparks.spawn(
        { x: p.x + Math.cos(a) * 2, y: p.y + Math.sin(a) * 2, z: p.z },
        { x: Math.cos(a) * 8, y: Math.sin(a) * 8, z: 0 },
        0x22e6ff,
        0.8,
        0
      )
    }
    if (floor) world.explode(floor.point, 14, 40, 80, 0x22e6ff)
  }

  const fire = () => {
    const w = weapon()
    if (cooldown > 0 || reloadLeft > 0 || switchT < 1) return
    if ((ammo[current] ?? 0) <= 0) {
      audio.play('empty')
      cooldown = 0.25
      reload()
      return
    }
    ammo[current] = (ammo[current] ?? 1) - 1
    cooldown = w.delay
    recoil = Math.min(recoil + w.kick * 6, 1.2)
    flashT = w.fire === 'grenade' ? 0 : 0.05
    world.shake(w.shake)
    audio.play(w.sfx)
    const dir = aim(0)
    if (w.fire === 'hitscan') hitscan(w)
    if (w.fire === 'rail') rail(w)
    if (w.fire === 'rocket')
      projectiles.launch('rocket', muzzleWorld(), dir.clone().multiplyScalar(projectiles.speed))
    if (w.fire === 'grenade')
      projectiles.launch(
        'grenade',
        muzzleWorld(),
        dir
          .clone()
          .multiplyScalar(175)
          .add(new Vector3(0, 55, 0))
      )
    if (w.fire === 'blackhole')
      projectiles.launch('orb', muzzleWorld(), dir.clone().multiplyScalar(160))
    if (w.fire !== 'grenade')
      effects.light(
        muzzleWorld(),
        w.fire === 'rail' ? 4000 : 1500,
        0.06,
        w.fire === 'rail' ? 0x22e6ff : 0xffb050
      )
    if ((ammo[current] ?? 0) === 0) reload()
    syncHud()
  }

  const look = (dx: number, dy: number) => {
    sway.x = Math.max(-0.06, Math.min(0.06, sway.x - dx * 0.0004))
    sway.y = Math.max(-0.06, Math.min(0.06, sway.y + dy * 0.0004))
  }

  const update = (dt: number, firing: boolean, walking: number) => {
    cooldown = Math.max(0, cooldown - dt)
    switchT = Math.min(1, switchT + dt * 4)
    if (reloadLeft > 0) {
      reloadLeft -= dt
      if (reloadLeft <= 0) {
        ammo[current] = weapon().mag
        syncHud()
      }
    }
    if (firing) fire()
    recoil *= Math.exp(-dt * 12)
    flashT -= dt
    sway.x *= Math.exp(-dt * 8)
    sway.y *= Math.exp(-dt * 8)
    bob += dt * walking * 11
  }

  /** Per rendered frame: place and draw the gun model on top of the world. */
  const render = (
    renderer: { render: (s: Scene, c: Camera) => void; clearDepth: () => void },
    aspect: number,
    time: number
  ) => {
    const reloading = reloadLeft > 0 ? Math.sin((1 - reloadLeft / weapon().reload) * Math.PI) : 0
    const drop = (1 - switchT) * 0.35
    root.position.set(
      BASE.x + sway.x + Math.cos(bob) * 0.012,
      BASE.y + sway.y - Math.abs(Math.sin(bob)) * 0.014 - drop - reloading * 0.12,
      BASE.z + recoil * 0.09
    )
    root.rotation.set(recoil * 0.35 - reloading * 0.9, sway.x * 2, reloading * 0.4)
    flash.visible = flashT > 0
    flash.material.rotation = Math.random() * Math.PI
    flash.scale.setScalar(0.22 + Math.random() * 0.12)
    const glow = models[current]?.glow
    if (glow) glow.scale.setScalar(1 + Math.sin(time * 8) * 0.12)
    vmCamera.aspect = aspect
    vmCamera.updateProjectionMatrix()
    renderer.clearDepth()
    renderer.render(vmScene, vmCamera)
  }

  models[0]?.group.add(flash)
  flash.position.copy(models[0]?.muzzle ?? BASE)
  syncHud()

  return { select, cycle, reload, look, update, render, isAuto: () => weapon().auto }
}

export type Arsenal = ReturnType<typeof createArsenal>
