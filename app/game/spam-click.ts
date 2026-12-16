export interface Click {
  x: number
  y: number
  t: number
}

/** After 10 fast clicks on one spot the counter shows; at 25 the game starts. */
export const SPAM_SHOW = 10
export const SPAM_CLICKS = 25
/** The chain breaks when two clicks are further apart than this. */
export const SPAM_GAP_MS = 500
export const SPAM_RADIUS = 160

/** Returns the clicks that still count towards the spam, newest last. */
export const trackClick = (history: readonly Click[], click: Click): Click[] => {
  const last = history.at(-1)
  const chain = last && click.t - last.t <= SPAM_GAP_MS ? history : []
  return [
    ...chain.filter((c) => Math.hypot(click.x - c.x, click.y - c.y) <= SPAM_RADIUS),
    click
  ]
}
