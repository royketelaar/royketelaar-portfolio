import type { Sfx } from './audio'

export type WeaponId = 'pistol' | 'smg' | 'shotgun' | 'rocket' | 'grenade' | 'railgun' | 'blackhole'
export type FireKind = 'hitscan' | 'rocket' | 'grenade' | 'rail' | 'blackhole'

/** Plain weapon data; distances in page pixels (a player is ~13 px tall). */
export interface WeaponDef {
  id: WeaponId
  fire: FireKind
  sfx: Sfx
  delay: number
  mag: number
  reload: number
  auto: boolean
  damage: number
  pellets: number
  spread: number
  kick: number
  shake: number
  force: number
}

export const WEAPONS: readonly WeaponDef[] = [
  {
    id: 'pistol',
    fire: 'hitscan',
    sfx: 'pistol',
    delay: 0.22,
    mag: 12,
    reload: 0.9,
    auto: false,
    damage: 40,
    pellets: 1,
    spread: 0.004,
    kick: 0.035,
    shake: 0.15,
    force: 60
  },
  {
    id: 'smg',
    fire: 'hitscan',
    sfx: 'smg',
    delay: 0.065,
    mag: 45,
    reload: 1.3,
    auto: true,
    damage: 16,
    pellets: 1,
    spread: 0.028,
    kick: 0.012,
    shake: 0.08,
    force: 40
  },
  {
    id: 'shotgun',
    fire: 'hitscan',
    sfx: 'shotgun',
    delay: 0.75,
    mag: 6,
    reload: 1.5,
    auto: false,
    damage: 18,
    pellets: 10,
    spread: 0.085,
    kick: 0.09,
    shake: 0.5,
    force: 90
  },
  {
    id: 'rocket',
    fire: 'rocket',
    sfx: 'rocket',
    delay: 0.85,
    mag: 4,
    reload: 1.8,
    auto: false,
    damage: 220,
    pellets: 1,
    spread: 0,
    kick: 0.07,
    shake: 0.4,
    force: 260
  },
  {
    id: 'grenade',
    fire: 'grenade',
    sfx: 'throw',
    delay: 0.6,
    mag: 5,
    reload: 1.2,
    auto: false,
    damage: 240,
    pellets: 1,
    spread: 0,
    kick: 0.02,
    shake: 0.1,
    force: 280
  },
  {
    id: 'railgun',
    fire: 'rail',
    sfx: 'rail',
    delay: 1.1,
    mag: 3,
    reload: 1.6,
    auto: false,
    damage: 160,
    pellets: 1,
    spread: 0,
    kick: 0.12,
    shake: 0.7,
    force: 180
  },
  {
    id: 'blackhole',
    fire: 'blackhole',
    sfx: 'blackhole',
    delay: 2.5,
    mag: 1,
    reload: 2.5,
    auto: false,
    damage: 60,
    pellets: 1,
    spread: 0,
    kick: 0.05,
    shake: 0.3,
    force: 0
  }
]
