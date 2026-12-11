/** The most the home page grows: one step above the default Text Size (19 pt for 17). */
const HOME_MAX = 1.12

/**
 * Follows the iPhone's "Text Size" setting: Safari exposes it through the `-apple-system-body` font
 * (17 px at the default size). Every font size in index.css is multiplied by --ts.
 * Never below 1, so inputs stay at 16 px or more and iOS does not zoom in when typing.
 */
export function applyTextSize(): void {
  let scale = 1
  if (CSS.supports('font', '-apple-system-body')) {
    const probe = document.createElement('span')
    probe.style.cssText = 'font: -apple-system-body; position: absolute; visibility: hidden;'
    probe.textContent = 'A'
    document.body.append(probe)
    const size = parseFloat(getComputedStyle(probe).fontSize)
    probe.remove()
    if (Number.isFinite(size)) scale = Math.min(1.35, Math.max(1, size / 17))
  }
  document.documentElement.style.setProperty('--ts', String(scale))
  // The home page is one screen of widgets: like the iPhone's own widgets, it grows less with the text.
  document.documentElement.style.setProperty('--ts-home', String(Math.min(scale, HOME_MAX)))
}
