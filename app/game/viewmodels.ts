import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3
} from 'three'
import type { BufferGeometry, Material } from 'three'
import type { WeaponId } from './weapons'

/** First-person gun models, built from primitives (no model files). */
export interface Viewmodel {
  group: Group
  /** Muzzle position in the viewmodel group's space. */
  muzzle: Vector3
  /** Glowing part that pulses (railgun core, black-hole orb), if any. */
  glow?: Mesh
}

const metal = new MeshStandardMaterial({ color: 0x1d1d24, metalness: 0.75, roughness: 0.32 })
const brand = new MeshStandardMaterial({ color: 0x7f1d1d, metalness: 0.4, roughness: 0.4 })
const wood = new MeshStandardMaterial({ color: 0x6b3a1c, roughness: 0.7 })
const olive = new MeshStandardMaterial({ color: 0x4b5320, roughness: 0.6, metalness: 0.2 })
const cyan = new MeshStandardMaterial({
  color: 0x0b3b44,
  emissive: 0x22e6ff,
  emissiveIntensity: 2.5
})
const purple = new MeshStandardMaterial({
  color: 0x1a0b2e,
  emissive: 0xa855f7,
  emissiveIntensity: 3
})

const part = (geo: BufferGeometry, mat: Material, x: number, y: number, z: number, rx = 0) => {
  const m = new Mesh(geo, mat)
  m.position.set(x, y, z)
  m.rotation.x = rx
  return m
}

const box = (w: number, h: number, d: number) => new BoxGeometry(w, h, d)
/** Cylinder lying along z. */
const tube = (r: number, len: number, r2 = r) =>
  new CylinderGeometry(r, r2, len, 20).rotateX(Math.PI / 2)

const builders: Record<WeaponId, () => Viewmodel> = {
  pistol: () => ({
    group: new Group().add(
      part(box(0.06, 0.07, 0.28), metal, 0, 0, 0),
      part(box(0.062, 0.012, 0.2), brand, 0, 0.036, 0.01),
      part(box(0.055, 0.16, 0.07), metal, 0, -0.1, 0.09, -0.25),
      part(tube(0.016, 0.05), metal, 0, 0.005, -0.16)
    ),
    muzzle: new Vector3(0, 0.005, -0.19)
  }),
  smg: () => ({
    group: new Group().add(
      part(box(0.07, 0.09, 0.36), metal, 0, 0, 0),
      part(box(0.072, 0.02, 0.3), brand, 0, 0.05, 0),
      part(box(0.04, 0.2, 0.06), metal, 0, -0.14, -0.06, 0.15),
      part(box(0.05, 0.13, 0.06), metal, 0, -0.1, 0.12, -0.2),
      part(box(0.04, 0.05, 0.2), metal, 0, -0.01, 0.27),
      part(tube(0.026, 0.22), metal, 0, 0.01, -0.29)
    ),
    muzzle: new Vector3(0, 0.01, -0.41)
  }),
  shotgun: () => ({
    group: new Group().add(
      part(tube(0.022, 0.7), metal, -0.023, 0.02, -0.2),
      part(tube(0.022, 0.7), metal, 0.023, 0.02, -0.2),
      part(box(0.075, 0.06, 0.2), wood, 0, -0.035, -0.25),
      part(box(0.085, 0.1, 0.22), metal, 0, 0, 0.18),
      part(box(0.065, 0.11, 0.3), wood, 0, -0.05, 0.42, 0.12)
    ),
    muzzle: new Vector3(0, 0.02, -0.56)
  }),
  rocket: () => ({
    group: new Group().add(
      part(tube(0.085, 0.95), olive, 0, 0.04, -0.05),
      part(tube(0.1, 0.1, 0.085), metal, 0, 0.04, -0.55),
      part(tube(0.085, 0.12, 0.11), metal, 0, 0.04, 0.45),
      part(box(0.012, 0.03, 0.9), brand, 0, 0.13, -0.05),
      part(box(0.05, 0.14, 0.06), metal, 0, -0.1, 0.05, -0.2),
      part(box(0.03, 0.06, 0.08), metal, -0.09, 0.1, -0.1)
    ),
    muzzle: new Vector3(0, 0.04, -0.62)
  }),
  grenade: () => {
    const body = part(new SphereGeometry(0.065, 20, 14), olive, 0, 0, 0)
    body.scale.y = 1.25
    return {
      group: new Group().add(
        body,
        part(box(0.03, 0.03, 0.03), metal, 0, 0.09, 0),
        part(box(0.02, 0.12, 0.015), metal, 0.03, 0.04, 0, 0.1),
        part(new TorusGeometry(0.022, 0.005, 8, 20), brand, -0.03, 0.1, 0)
      ),
      muzzle: new Vector3(0, 0, -0.1)
    }
  },
  railgun: () => {
    const core = part(tube(0.02, 0.5), cyan, 0, 0.0, -0.1)
    const rings = [-0.3, -0.18, -0.06].map((z) =>
      part(new TorusGeometry(0.06, 0.012, 10, 24), cyan, 0, 0, z)
    )
    return {
      group: new Group().add(
        part(box(0.09, 0.11, 0.45), metal, 0, -0.02, 0.12),
        part(box(0.016, 0.03, 0.62), metal, -0.04, 0.06, -0.12),
        part(box(0.016, 0.03, 0.62), metal, 0.04, 0.06, -0.12),
        part(box(0.016, 0.03, 0.62), metal, 0, -0.06, -0.12),
        part(box(0.05, 0.14, 0.06), metal, 0, -0.13, 0.16, -0.2),
        core,
        ...rings
      ),
      muzzle: new Vector3(0, 0, -0.44),
      glow: core
    }
  },
  blackhole: () => {
    const orb = part(new SphereGeometry(0.055, 24, 16), purple, 0, 0.01, -0.25)
    return {
      group: new Group().add(
        part(box(0.12, 0.12, 0.32), metal, 0, -0.01, 0.06),
        part(box(0.124, 0.02, 0.3), purple, 0, 0.05, 0.06),
        part(new TorusGeometry(0.085, 0.014, 10, 28), metal, 0, 0.01, -0.12),
        part(new TorusGeometry(0.07, 0.01, 10, 28), purple, 0, 0.01, -0.2),
        part(box(0.06, 0.15, 0.07), metal, 0, -0.14, 0.12, -0.2),
        orb
      ),
      muzzle: new Vector3(0, 0.01, -0.3),
      glow: orb
    }
  }
}

// Big guns are shrunk so they do not fill the screen.
const SCALE: Partial<Record<WeaponId, number>> = { rocket: 0.7, shotgun: 0.85, railgun: 0.85 }

export const buildViewmodel = (id: WeaponId): Viewmodel => {
  const vm = builders[id]()
  vm.group.scale.setScalar(SCALE[id] ?? 1)
  return vm
}
