import { afterEach, describe, expect, it, vi } from 'vitest'
import { haptic, hapticSwitches } from './haptics'

/** Just enough of a page for lib/haptics (the tests run without a browser). */
class FakeElement {
  children: FakeElement[] = []
  attributes = new Map<string, string>()
  style: Record<string, string> = {}
  parent: FakeElement | null = null
  ariaHidden = ''
  type = ''
  clicks = 0
  constructor(readonly tagName: string) {}
  append(...els: FakeElement[]) {
    for (const el of els) {
      el.parent = this
      this.children.push(el)
    }
  }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this)
    this.parent = null
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value)
  }
  click() {
    this.clicks++
  }
}

function fakePage() {
  const head = new FakeElement('head')
  const listeners: ((e: { target: unknown }) => void)[] = []
  vi.stubGlobal('document', {
    head,
    createElement: (tag: string) => new FakeElement(tag),
    addEventListener: (_: string, fn: (e: { target: unknown }) => void) => listeners.push(fn),
  })
  return { head, listeners }
}

describe('haptic', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('vibrates where the phone can (Android)', () => {
    const vibrate = vi.fn(() => true)
    vi.stubGlobal('navigator', { vibrate })
    haptic()
    expect(vibrate).toHaveBeenCalledWith(10)
  })

  it('on the iPhone toggles a hidden native switch through its label, and leaves nothing behind', () => {
    vi.stubGlobal('navigator', {})
    const { head } = fakePage()
    let clicked: FakeElement | undefined
    const click = vi.spyOn(FakeElement.prototype, 'click').mockImplementation(function (this: FakeElement) {
      clicked = this
      expect(head.children).toContain(this)
    })
    haptic()
    expect(click).toHaveBeenCalledTimes(1)
    expect(clicked?.tagName).toBe('label')
    expect(clicked?.style.display).toBe('none')
    const input = clicked!.children[0]
    expect(input.type).toBe('checkbox')
    expect(input.attributes.has('switch')).toBe(true)
    expect(head.children).toEqual([])
    click.mockRestore()
  })

  it('ticks for the app’s switches only', () => {
    const vibrate = vi.fn(() => true)
    vi.stubGlobal('navigator', { vibrate })
    class Input {
      constructor(readonly classList: { contains: (c: string) => boolean }) {}
    }
    vi.stubGlobal('HTMLInputElement', Input)
    const { listeners } = fakePage()
    hapticSwitches()
    listeners[0]({ target: new Input({ contains: () => false }) })
    expect(vibrate).not.toHaveBeenCalled()
    listeners[0]({ target: new Input({ contains: (c) => c === 'switch' }) })
    expect(vibrate).toHaveBeenCalledTimes(1)
  })
})
