import { Euler, Quaternion, Vector3 } from 'three'
import type {
  AmbientLight,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  MeshLambertMaterial,
  PerspectiveCamera
} from 'three'
import type { BlockState } from './blocks'
import type { Vec3 } from './collision'
import type { Effects } from './effects'

/**
 * The opening shot: the camera starts exactly where the page is on screen, every element
 * rises out of the page in a shockwave from the click, then the camera dives to eye level.
 */
export const TOP_FOV = 40
const RISE_START = 0.25
const RISE_TIME = 0.95
const WAVE_SPEED = 1400
const DIVE_START = 1.5
const DIVE_TIME = 2.3
export const PLAY_FOV = 75

const easeOutBack = (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

export interface Lighting {
  ambient: AmbientLight
  hemi: HemisphereLight
  sun: DirectionalLight
  fog: FogExp2
  materials: MeshLambertMaterial[]
}

/** Places a camera so the flat page plane fills the viewport pixel for pixel. */
export const topDownCamera = (camera: PerspectiveCamera) => {
  const dist = innerHeight / 2 / Math.tan((TOP_FOV / 2) * (Math.PI / 180))
  camera.fov = TOP_FOV
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  camera.position.set(scrollX + innerWidth / 2, dist, scrollY + innerHeight / 2)
  camera.up.set(0, 0, -1)
  camera.lookAt(scrollX + innerWidth / 2, 0, scrollY + innerHeight / 2)
  camera.up.set(0, 1, 0)
}

export const lightingAt = (l: Lighting, t: number) => {
  const k = easeInOut(clamp01((t - RISE_START) / 1.4))
  l.ambient.intensity = 0.15 * k
  l.hemi.intensity = 0.55 * k
  l.sun.intensity = 1.5 * k
  l.fog.density = 0.0011 * k
  for (const m of l.materials) m.emissiveIntensity = 1 - 0.9 * k
}

export const createIntro = (
  camera: PerspectiveCamera,
  blocks: BlockState[],
  click: Vec3,
  eye: Vec3,
  yaw: number,
  effects: Effects,
  lighting: Lighting
) => {
  topDownCamera(camera)
  const fromPos = camera.position.clone()
  const fromRot = camera.quaternion.clone()
  const toPos = new Vector3(eye.x, eye.y, eye.z)
  const toRot = new Quaternion().setFromEuler(new Euler(-0.1, yaw, 0, 'YXZ'))
  // A bend in the flight path: swing out behind the spawn point before diving in.
  const bend = new Vector3(eye.x + Math.sin(yaw) * 260, 170, eye.z + Math.cos(yaw) * 260)
  const delays = blocks.map(
    (b) =>
      RISE_START + Math.hypot(b.mesh.position.x - click.x, b.mesh.position.z - click.z) / WAVE_SPEED
  )
  const risen = blocks.map(() => false)
  let t = 0

  const setRise = (b: BlockState, s: number) => {
    b.mesh.scale.y = Math.max(s, 0.001)
    b.mesh.position.y = (b.def.height * b.mesh.scale.y) / 2
  }
  blocks.forEach((b) => setRise(b, 0))
  effects.ring(click, 900, 1.6, 0xffffff)

  /** Advances the intro; returns true when it is finished. */
  const update = (dt: number) => {
    t += dt
    lightingAt(lighting, t)
    blocks.forEach((b, i) => {
      const k = clamp01((t - (delays[i] ?? 0)) / RISE_TIME)
      setRise(b, easeOutBack(k))
      if (k > 0 && !risen[i]) {
        risen[i] = true
        effects.burst(
          { x: b.mesh.position.x, y: 1, z: b.mesh.position.z },
          2,
          40,
          b.def.color,
          0.8,
          'dust',
          2
        )
      }
    })
    const d = easeInOut(clamp01((t - DIVE_START) / DIVE_TIME))
    const a = fromPos.clone().lerp(bend, d)
    const b = bend.clone().lerp(toPos, d)
    camera.position.copy(a.lerp(b, d))
    camera.quaternion.slerpQuaternions(fromRot, toRot, d)
    camera.fov = TOP_FOV + (PLAY_FOV - TOP_FOV) * d
    camera.updateProjectionMatrix()
    return t >= DIVE_START + DIVE_TIME
  }

  return { update, shake: () => Math.max(0, 1 - Math.abs(t - 0.9) * 1.4) * 0.6 }
}
