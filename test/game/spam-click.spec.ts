import { describe, expect, it } from 'vitest'
import { SPAM_CLICKS, SPAM_GAP_MS, trackClick } from '~/game/spam-click'
import type { Click } from '~/game/spam-click'

const spam = (n: number, step = 100, dx = 0): Click[] =>
  Array.from({ length: n }).reduce<Click[]>(
    (h, _, i) => trackClick(h, { x: 100 + i * dx, y: 100, t: i * step }),
    []
  )

describe('trackClick', () => {
  it('keeps counting while the clicks stay fast, however long the chain', () => {
    expect(spam(SPAM_CLICKS, SPAM_GAP_MS - 50)).toHaveLength(SPAM_CLICKS)
  })

  it('starts over after a pause between two clicks', () => {
    expect(spam(SPAM_CLICKS, SPAM_GAP_MS + 50)).toHaveLength(1)
  })

  it('forgets clicks far from the newest click', () => {
    expect(spam(SPAM_CLICKS, 100, 400)).toHaveLength(1)
  })

  it('does not change the old history', () => {
    const history: Click[] = [{ x: 0, y: 0, t: 0 }]
    trackClick(history, { x: 0, y: 0, t: 10 })
    expect(history).toHaveLength(1)
  })
})
