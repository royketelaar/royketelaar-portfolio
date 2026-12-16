<template>
  <Teleport to="body">
    <!-- charge ring while spam-clicking -->
    <div
      v-if="!active && charge.count >= SPAM_SHOW"
      class="pointer-events-none fixed z-50 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2"
      :style="{ left: `${charge.x}px`, top: `${charge.y}px` }"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 100 100"
        class="size-28 drop-shadow-lg"
        :class="{ 'animate-pulse': charge.count >= SPAM_CLICKS - 3 }"
      >
        <circle
          cx="50"
          cy="50"
          r="42"
          fill="rgba(0,0,0,0.35)"
          stroke="rgba(255,255,255,0.35)"
          stroke-width="6"
        />
        <circle
          cx="50"
          cy="50"
          r="42"
          fill="none"
          stroke="#dc2626"
          stroke-width="8"
          stroke-linecap="round"
          pathLength="100"
          :stroke-dasharray="`${progress * 100} 100`"
          transform="rotate(-90 50 50)"
          class="transition-all duration-100"
        />
        <text x="50" y="62" text-anchor="middle" class="fill-white font-mono text-4xl font-black">
          {{ SPAM_CLICKS - charge.count }}
        </text>
      </svg>
      <p
        :key="charge.count"
        class="whitespace-nowrap rounded-lg bg-red-700 px-3 py-1 font-mono text-xl font-black uppercase italic text-yellow-300 shadow-xl"
        :style="{ transform: `rotate(${tilt}deg) scale(${1 + progress * 0.5})` }"
      >
        {{ t(`game.taunts.${taunt}`) }}
      </p>
    </div>

    <div
      v-if="active"
      ref="stage"
      role="dialog"
      aria-modal="true"
      :aria-label="t('game.label')"
      class="fixed inset-0 z-50 transition-opacity duration-300"
      :class="hud.phase === 'loading' ? 'opacity-0' : 'opacity-100'"
    >
      <ShooterHud v-if="hud.phase === 'playing' || hud.phase === 'paused'" :hud="hud" />

      <button
        v-if="hud.phase === 'ready'"
        type="button"
        class="absolute inset-0 flex cursor-crosshair flex-col items-center justify-center gap-4 bg-black/20 font-mono text-white"
        @click="game?.lock()"
      >
        <span
          class="text-6xl font-black uppercase italic tracking-tight text-red-500 drop-shadow-2xl"
        >
          {{ t('game.start') }}
        </span>
        <span class="max-w-2xl rounded-lg bg-black/60 px-4 py-2 text-center text-sm">{{
          t('game.controls')
        }}</span>
      </button>

      <div
        v-if="hud.phase === 'paused'"
        class="absolute inset-0 flex flex-col items-center justify-center gap-6 bg-black/60 font-mono text-white backdrop-blur-sm"
      >
        <p class="text-5xl font-black uppercase italic">{{ t('game.paused') }}</p>
        <div class="flex gap-4">
          <button
            ref="resumeButton"
            type="button"
            class="rounded-lg bg-red-800 px-6 py-3 font-bold uppercase hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            @click="game?.lock()"
          >
            {{ t('game.resume') }}
          </button>
          <button
            type="button"
            class="rounded-lg bg-white/15 px-6 py-3 font-bold uppercase hover:bg-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            @click="stop"
          >
            {{ t('game.exit') }}
          </button>
        </div>
        <p class="max-w-2xl text-center text-xs text-white/70">{{ t('game.controls') }}</p>
      </div>
    </div>

    <p
      v-if="restored"
      role="status"
      class="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-stone-900 px-4 py-2 text-sm text-white shadow-lg"
    >
      {{ t('game.restored') }}
    </p>
  </Teleport>
</template>

<script setup lang="ts">
import { SPAM_CLICKS, SPAM_GAP_MS, SPAM_SHOW, trackClick } from '~/game/spam-click'
import type { Click } from '~/game/spam-click'
import type { Game } from '~/game/game'
import type { HudState } from '~/game/world'

const { t } = useI18n()

const freshHud = (): HudState => ({
  phase: 'loading',
  weapon: 0,
  ammo: 0,
  mag: 0,
  reloading: false,
  destroyed: 0,
  total: 0,
  damage: 0,
  feed: [],
  hits: 0,
  combo: 0,
  message: '',
  muted: false
})

const hud = reactive<HudState>(freshHud())
const active = ref(false)
const restored = ref(false)
const stage = ref<HTMLElement>()
const resumeButton = ref<HTMLButtonElement>()
const charge = reactive({ count: 0, x: 0, y: 0 })
let history: Click[] = []
const TAUNTS = 5
const progress = computed(() => (charge.count - SPAM_SHOW) / (SPAM_CLICKS - SPAM_SHOW))
const taunt = computed(() => Math.min(TAUNTS - 1, Math.floor(progress.value * TAUNTS)))
// A new random tilt per click makes the taunt jump around.
const tilt = computed(() => (charge.count % 2 ? 1 : -1) * (3 + (charge.count % 5) * 2))
let game: Game | undefined
let resetTimer: ReturnType<typeof setTimeout> | undefined

const shakePage = (strength: number) => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const px = strength * 7
  document.querySelector('main')?.animate(
    [0, 1, 2, 3]
      .map((i) => ({
        transform: `translate(${(i % 2 ? 1 : -1) * px}px, ${(Math.random() - 0.5) * px}px)`
      }))
      .concat({ transform: 'none' }),
    { duration: 160 }
  )
}

const start = async (click: Click) => {
  active.value = true
  Object.assign(hud, freshHud())
  await nextTick()
  const root = document.querySelector('main')
  if (!stage.value || !root) return
  try {
    const { startGame } = await import('~/game/game')
    game = await startGame({ container: stage.value, root, click, hud })
    document.documentElement.style.overflow = 'hidden'
  } catch {
    // No WebGL (or the chunk failed to load): quietly give the visitor the page back.
    stop()
  }
}

const stop = () => {
  game?.dispose()
  game = undefined
  active.value = false
  history = []
  charge.count = 0
  document.documentElement.style.overflow = ''
  document.body.style.userSelect = ''
  restored.value = true
  setTimeout(() => (restored.value = false), 3000)
}

const onClick = (e: MouseEvent) => {
  // Keyboard "clicks" (detail 0) never count: the egg is for mouse spammers only.
  if (active.value || e.detail === 0) return
  history = trackClick(history, { x: e.clientX, y: e.clientY, t: performance.now() })
  Object.assign(charge, { count: history.length, x: e.clientX, y: e.clientY })
  clearTimeout(resetTimer)
  resetTimer = setTimeout(() => {
    history = []
    charge.count = 0
    document.body.style.userSelect = ''
  }, SPAM_GAP_MS)
  if (history.length >= 3) {
    // Mid-spam, a click on a link must not open 25 mail windows.
    e.preventDefault()
    document.body.style.userSelect = 'none'
    getSelection()?.removeAllRanges()
  }
  if (history.length >= SPAM_SHOW) shakePage(progress.value + 0.3)
  if (history.length >= SPAM_CLICKS) {
    clearTimeout(resetTimer)
    void start({ x: e.clientX, y: e.clientY, t: 0 })
  }
}

const onKey = (e: KeyboardEvent) => {
  if (active.value && hud.phase === 'paused' && e.key === 'Escape') stop()
}

watch(
  () => hud.phase,
  async (phase) => {
    if (phase !== 'paused') return
    await nextTick()
    resumeButton.value?.focus()
  }
)

onMounted(() => {
  // Desktop only: the game needs a mouse and pointer lock.
  if (!matchMedia('(pointer: fine)').matches) return
  document.addEventListener('click', onClick, true)
  addEventListener('keydown', onKey)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onClick, true)
  removeEventListener('keydown', onKey)
  clearTimeout(resetTimer)
  if (game) stop()
})
</script>
