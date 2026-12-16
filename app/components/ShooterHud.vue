<template>
  <div class="pointer-events-none absolute inset-0 select-none font-mono uppercase text-white">
    <!-- crosshair + hit marker -->
    <div class="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
      <div class="relative size-8">
        <span class="absolute left-1/2 top-0 h-2.5 w-0.5 -translate-x-1/2 bg-white shadow" />
        <span class="absolute bottom-0 left-1/2 h-2.5 w-0.5 -translate-x-1/2 bg-white shadow" />
        <span class="absolute left-0 top-1/2 h-0.5 w-2.5 -translate-y-1/2 bg-white shadow" />
        <span class="absolute right-0 top-1/2 h-0.5 w-2.5 -translate-y-1/2 bg-white shadow" />
        <span
          class="absolute inset-0 text-center text-3xl font-black leading-8 text-red-500 transition-opacity duration-150"
          :class="hitShown ? 'opacity-100' : 'opacity-0'"
          >×</span
        >
      </div>
    </div>

    <!-- combo -->
    <Transition
      enter-from-class="scale-150 opacity-0"
      enter-active-class="transition duration-150"
      leave-to-class="opacity-0"
      leave-active-class="transition duration-500"
      mode="out-in"
    >
      <p
        v-if="hud.combo >= 3"
        :key="hud.combo"
        class="absolute left-1/2 top-24 -translate-x-1/2 text-5xl font-black italic text-yellow-300 drop-shadow-lg"
      >
        ×{{ hud.combo }} {{ t('game.combo') }}
      </p>
    </Transition>

    <!-- kill feed -->
    <TransitionGroup
      tag="ul"
      class="absolute right-6 top-6 flex flex-col items-end gap-1 text-sm"
      enter-from-class="translate-x-8 opacity-0"
      enter-active-class="transition duration-200"
      leave-to-class="opacity-0"
      leave-active-class="transition duration-300"
    >
      <li v-for="item in hud.feed" :key="item.id" class="rounded bg-black/60 px-3 py-1 normal-case">
        <span class="mr-2 font-bold text-red-400">✕</span>“{{ item.text }}”
      </li>
    </TransitionGroup>

    <p class="absolute left-6 top-6 text-xs text-white/70">
      {{ t('game.title') }}<span v-if="hud.muted"> · {{ t('game.muted') }}</span>
    </p>

    <!-- damage -->
    <div class="absolute bottom-6 left-6 w-64 rounded-lg bg-black/55 p-4 backdrop-blur-sm">
      <p class="flex justify-between text-sm">
        <span>{{ t('game.destroyed') }}</span
        ><span class="tabular-nums">{{ hud.destroyed }} / {{ hud.total }}</span>
      </p>
      <p class="mt-1 flex justify-between text-sm">
        <span>{{ t('game.damage') }}</span
        ><span class="tabular-nums">{{ hud.damage }}%</span>
      </p>
      <div class="mt-2 h-2 overflow-hidden rounded-full bg-white/15">
        <div
          class="h-full rounded-full bg-red-600 transition-all duration-300"
          :style="{ width: `${hud.damage}%` }"
        />
      </div>
    </div>

    <!-- weapon slots -->
    <ol class="absolute bottom-6 left-1/2 flex -translate-x-1/2 gap-1.5 text-xs">
      <li
        v-for="(w, i) in WEAPONS"
        :key="w.id"
        class="rounded-md px-2.5 py-1.5 transition-colors"
        :class="i === hud.weapon ? 'bg-red-800 text-white' : 'bg-black/55 text-white/60'"
      >
        <span class="mr-1 font-bold">{{ i + 1 }}</span
        >{{ t(`game.weapons.${w.id}`) }}
      </li>
    </ol>

    <!-- ammo -->
    <div
      class="absolute bottom-6 right-6 rounded-lg bg-black/55 px-5 py-3 text-right backdrop-blur-sm"
    >
      <p class="text-sm text-white/70">{{ t(`game.weapons.${weaponId}`) }}</p>
      <p v-if="hud.reloading" class="text-3xl font-black text-yellow-300">
        {{ t('game.reloading') }}…
      </p>
      <p v-else class="text-4xl font-black tabular-nums">
        {{ hud.ammo }}<span class="text-xl text-white/50"> / {{ hud.mag }}</span>
      </p>
    </div>

    <!-- big messages -->
    <p
      v-if="hud.destroyed > 0 && hud.destroyed === hud.total"
      class="absolute inset-x-0 top-1/3 text-center text-7xl font-black italic text-red-500 drop-shadow-2xl"
    >
      {{ t('game.wrecked') }}
    </p>
    <p
      v-if="hud.message"
      class="absolute inset-x-0 top-1/4 text-center text-3xl font-black text-yellow-300 drop-shadow-lg"
    >
      {{ t(`game.${hud.message}`) }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { WEAPONS } from '~/game/weapons'
import type { HudState } from '~/game/world'

const props = defineProps<{ hud: HudState }>()
const { t } = useI18n()

const weaponId = computed(() => WEAPONS[props.hud.weapon]?.id ?? 'pistol')

const hitShown = ref(false)
let hitTimer: ReturnType<typeof setTimeout> | undefined
watch(
  () => props.hud.hits,
  () => {
    hitShown.value = true
    clearTimeout(hitTimer)
    hitTimer = setTimeout(() => (hitShown.value = false), 110)
  }
)

onBeforeUnmount(() => clearTimeout(hitTimer))
</script>
