import { BoxGeometry, CircleGeometry, CylinderGeometry, Mesh } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { BufferGeometry, Material } from 'three'
import { aabb } from './collision'
import type { Aabb } from './collision'
import type { BlockDef, Level, Rect } from './level'

export interface BlockState {
  def: BlockDef
  box: Aabb
  hp: number
  alive: boolean
  mesh: Mesh
  /** Seconds of hit-wobble left. */
  wobble: number
}

/**
 * Points every face at the block's own spot in the page atlas: the top shows the page
 * as seen from above, the long sides show the text upright and readable from both sides.
 */
export const mapUvs = (
  geo: BufferGeometry,
  rect: Rect,
  height: number,
  level: Pick<Level, 'width' | 'height'>,
  wrapSides = false
) => {
  const pos = geo.getAttribute('position')
  const nor = geo.getAttribute('normal')
  const uv = geo.getAttribute('uv')
  for (let i = 0; i < pos.count; i++) {
    const fx = pos.getX(i) / rect.w + 0.5
    const fz = pos.getZ(i) / rect.h + 0.5
    const fy = 0.5 - pos.getY(i) / height
    const [nx, ny, nz] = [nor.getX(i), nor.getY(i), nor.getZ(i)]
    if (wrapSides && Math.abs(ny) <= 0.5) {
      // Round towers: each half of the side shows the whole picture once.
      uv.setXY(
        i,
        (rect.x + uv.getX(i) * rect.w) / level.width,
        1 - (rect.y + (1 - uv.getY(i)) * rect.h) / level.height
      )
      continue
    }
    const side = Math.abs(nz) >= Math.abs(nx)
    const px = Math.abs(ny) > 0.5 ? fx : side ? (nz > 0 ? fx : 1 - fx) : nx > 0 ? 0.98 : 0.02
    const py = Math.abs(ny) > 0.5 ? fz : fy
    uv.setXY(i, (rect.x + px * rect.w) / level.width, 1 - (rect.y + py * rect.h) / level.height)
  }
  uv.needsUpdate = true
  return geo
}

/** Two open half-cylinders plus a lid, so the picture fits each half without smearing. */
const tower = (r: number, height: number) =>
  mergeGeometries([
    new CylinderGeometry(r, r, height, 32, 1, true, 0, Math.PI),
    new CylinderGeometry(r, r, height, 32, 1, true, Math.PI, Math.PI),
    new CircleGeometry(r, 64).rotateX(-Math.PI / 2).translate(0, height / 2, 0)
  ])

export const blockGeometry = (rect: Rect, height: number, round: boolean, level: Level) =>
  mapUvs(
    round ? tower(rect.w / 2, height) : new BoxGeometry(rect.w, height, rect.h),
    rect,
    height,
    level,
    round
  )

export const createBlocks = (level: Level, material: Material): BlockState[] =>
  level.blocks.map((def) => {
    const { x, y, w, h } = def.rect
    const mesh = new Mesh(blockGeometry(def.rect, def.height, def.round, level), material)
    mesh.position.set(x + w / 2, def.height / 2, y + h / 2)
    mesh.castShadow = true
    mesh.receiveShadow = true
    return {
      def,
      box: aabb(x, 0, y, x + w, def.height, y + h),
      hp: def.hp,
      alive: true,
      mesh,
      wobble: 0
    }
  })

/** Splits a block into a grid of pieces, each with its own slice of the page texture. */
export const shardsOf = (def: BlockDef) => {
  const nx = Math.min(6, Math.max(1, Math.round(def.rect.w / 14)))
  const nz = Math.min(4, Math.max(1, Math.round(def.rect.h / 12)))
  const ny = Math.min(4, Math.max(1, Math.round(def.height / 14)))
  const w = def.rect.w / nx
  const d = def.rect.h / nz
  const h = def.height / ny
  return Array.from({ length: nx * nz * ny }, (_, i) => {
    const ix = i % nx
    const iz = Math.floor(i / nx) % nz
    const iy = Math.floor(i / (nx * nz))
    const rect = { x: def.rect.x + ix * w, y: def.rect.y + iz * d, w, h: d }
    return { rect, height: h, center: { x: rect.x + w / 2, y: iy * h + h / 2, z: rect.y + d / 2 } }
  })
}
