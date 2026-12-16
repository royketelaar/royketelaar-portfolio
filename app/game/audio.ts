/** Sample-based sound: CC0 files in /public/sfx (see CREDITS.txt), layered and pitched per event. */
export type Sfx =
  | 'pistol'
  | 'smg'
  | 'shotgun'
  | 'rocket'
  | 'throw'
  | 'rail'
  | 'blackhole'
  | 'explosion'
  | 'implode'
  | 'break'
  | 'hit'
  | 'reload'
  | 'empty'
  | 'switch'
  | 'rise'

export interface Audio {
  play: (sfx: Sfx, volume?: number) => void
  toggleMute: () => boolean
  dispose: () => void
}

interface Layer {
  /** One of these files is picked at random, for variety. */
  files: string[]
  rate: number
  gain: number
  /** Random pitch spread, so repeated shots do not sound like a loop. */
  jitter?: number
}

const SOUNDS: Record<Sfx, Layer[]> = {
  pistol: [{ files: ['pistol'], rate: 1.05, gain: 0.7, jitter: 0.06 }],
  smg: [{ files: ['smg'], rate: 1.2, gain: 0.5, jitter: 0.08 }],
  shotgun: [
    { files: ['shotgun'], rate: 0.8, gain: 1 },
    { files: ['explosion-3'], rate: 1.7, gain: 0.35 }
  ],
  rocket: [
    { files: ['rocket'], rate: 0.85, gain: 0.8 },
    { files: ['heavy-shot'], rate: 0.6, gain: 0.6 }
  ],
  throw: [{ files: ['click'], rate: 0.9, gain: 0.6 }],
  rail: [
    { files: ['rail'], rate: 0.75, gain: 0.8 },
    { files: ['heavy-shot'], rate: 0.5, gain: 0.5 }
  ],
  blackhole: [{ files: ['dark-shot'], rate: 0.55, gain: 0.9 }],
  explosion: [
    { files: ['explosion-1', 'explosion-2', 'explosion-3'], rate: 0.8, gain: 1, jitter: 0.12 }
  ],
  implode: [{ files: ['rumble'], rate: 1.5, gain: 1 }],
  break: [{ files: ['crunch', 'glass'], rate: 0.8, gain: 0.45, jitter: 0.15 }],
  hit: [{ files: ['impact-1', 'impact-2'], rate: 1, gain: 0.35, jitter: 0.2 }],
  reload: [{ files: ['reload'], rate: 1, gain: 0.6 }],
  empty: [{ files: ['empty'], rate: 1, gain: 0.5 }],
  switch: [{ files: ['click'], rate: 1.4, gain: 0.4 }],
  rise: [
    { files: ['rumble'], rate: 0.6, gain: 1 },
    { files: ['explosion-3'], rate: 0.5, gain: 0.9 }
  ]
}

const FILES = [
  ...new Set(Object.values(SOUNDS).flatMap((layers) => layers.flatMap((l) => l.files)))
]
const VOLUME = 0.6

/** Loads every sound; a file that fails to load or decode just stays silent. */
export const createAudio = async (): Promise<Audio> => {
  const ctx = new AudioContext()
  const master = ctx.createGain()
  master.gain.value = VOLUME
  master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination)

  const loaded = await Promise.all(
    FILES.map(async (name) => {
      try {
        const res = await fetch(`/sfx/${name}.mp3`)
        return [name, await ctx.decodeAudioData(await res.arrayBuffer())] as const
      } catch {
        return [name, null] as const
      }
    })
  )
  const buffers = new Map(loaded)

  const playLayer = (layer: Layer, volume: number) => {
    const buffer = buffers.get(layer.files[Math.floor(Math.random() * layer.files.length)] ?? '')
    if (!buffer) return
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.playbackRate.value = layer.rate * (1 + (Math.random() - 0.5) * 2 * (layer.jitter ?? 0))
    const gain = ctx.createGain()
    gain.gain.value = layer.gain * volume
    src.connect(gain).connect(master)
    src.start()
  }

  let muted = false
  return {
    play: (sfx, volume = 1) => {
      if (muted || ctx.state === 'closed') return
      for (const layer of SOUNDS[sfx]) playLayer(layer, volume)
    },
    toggleMute: () => {
      muted = !muted
      master.gain.value = muted ? 0 : VOLUME
      return muted
    },
    dispose: () => void ctx.close()
  }
}
