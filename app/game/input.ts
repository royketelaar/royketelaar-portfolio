import type { MoveInput } from './player'

export interface InputHandlers {
  onLook: (dx: number, dy: number) => void
  onWeapon: (index: number) => void
  onCycle: (dir: number) => void
  onReload: () => void
  onMute: () => void
  onLockChange: (locked: boolean) => void
}

const MOVE_KEYS: Record<string, keyof MoveInput> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'jump',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint'
}

/** Mouse (pointer lock) and keyboard. Keys only count while the mouse is captured. */
export const createInput = (canvas: HTMLCanvasElement, h: InputHandlers) => {
  const state: MoveInput = {
    forward: false,
    back: false,
    left: false,
    right: false,
    jump: false,
    sprint: false
  }
  let firing = false
  let zoom = false
  const locked = () => document.pointerLockElement === canvas

  const release = () => {
    for (const k of Object.keys(state) as (keyof MoveInput)[]) state[k] = false
    firing = false
    zoom = false
  }

  const onKey = (down: boolean) => (e: KeyboardEvent) => {
    if (!locked()) return
    const move = MOVE_KEYS[e.code]
    if (move) state[move] = down
    if (down && /^Digit[1-7]$/.test(e.code)) h.onWeapon(Number(e.code.slice(5)) - 1)
    if (down && e.code === 'KeyR') h.onReload()
    if (down && e.code === 'KeyM') h.onMute()
    if (down && e.code === 'KeyQ') h.onCycle(-1)
    if (down && e.code === 'KeyE') h.onCycle(1)
    if (move || e.code.startsWith('Digit')) e.preventDefault()
  }
  const keydown = onKey(true)
  const keyup = onKey(false)
  const mousemove = (e: MouseEvent) => locked() && h.onLook(e.movementX, e.movementY)
  const mousedown = (e: MouseEvent) => {
    if (!locked()) return
    if (e.button === 0) firing = true
    if (e.button === 2) zoom = true
  }
  const mouseup = (e: MouseEvent) => {
    if (e.button === 0) firing = false
    if (e.button === 2) zoom = false
  }
  const wheel = (e: WheelEvent) => {
    if (!locked()) return
    e.preventDefault()
    h.onCycle(Math.sign(e.deltaY))
  }
  const contextmenu = (e: Event) => e.preventDefault()
  const lockchange = () => {
    if (!locked()) release()
    h.onLockChange(locked())
  }

  addEventListener('keydown', keydown)
  addEventListener('keyup', keyup)
  addEventListener('mousemove', mousemove)
  addEventListener('mousedown', mousedown)
  addEventListener('mouseup', mouseup)
  addEventListener('wheel', wheel, { passive: false })
  canvas.addEventListener('contextmenu', contextmenu)
  document.addEventListener('pointerlockchange', lockchange)

  return {
    state,
    get firing() {
      return firing
    },
    get zoom() {
      return zoom
    },
    moving: () => state.forward || state.back || state.left || state.right,
    lock: () => {
      // Lock can be refused (no focus, too soon after leaving); the player just clicks again.
      if (!locked()) Promise.resolve(canvas.requestPointerLock()).catch(() => {})
    },
    dispose: () => {
      removeEventListener('keydown', keydown)
      removeEventListener('keyup', keyup)
      removeEventListener('mousemove', mousemove)
      removeEventListener('mousedown', mousedown)
      removeEventListener('mouseup', mouseup)
      removeEventListener('wheel', wheel)
      canvas.removeEventListener('contextmenu', contextmenu)
      document.removeEventListener('pointerlockchange', lockchange)
      if (locked()) document.exitPointerLock()
    }
  }
}
