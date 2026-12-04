import { describe, expect, it } from 'vitest'
import { EDGE, isEdgeSwipe } from './edgeSwipe'

describe('isEdgeSwipe', () => {
  it('is a swipe to the right that starts at the left edge', () => {
    expect(isEdgeSwipe(4, 120)).toBe(true)
    expect(isEdgeSwipe(EDGE, 61)).toBe(true)
  })

  it('leaves other swipes to the page', () => {
    expect(isEdgeSwipe(4, -120)).toBe(false)
    expect(isEdgeSwipe(EDGE + 1, 120)).toBe(false)
    expect(isEdgeSwipe(200, 120)).toBe(false)
  })
})
