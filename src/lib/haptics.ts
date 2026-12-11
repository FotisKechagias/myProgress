/**
 * A light tap of the phone's vibration motor, as native apps give when something is done
 * (a box ticked, a glass of water, a switch, a row deleted). Call it inside the tap's handler.
 *
 * Android: the Vibration API. iPhone: Safari has none, but its native switch control
 * (<input type="checkbox" switch>, iOS 18) ticks the Taptic Engine when toggled; a hidden one is
 * toggled here through its label. Elsewhere nothing happens.
 */
export function haptic(): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(10)
    return
  }
  if (typeof document === 'undefined') return
  const label = document.createElement('label')
  label.ariaHidden = 'true'
  label.style.display = 'none'
  const input = document.createElement('input')
  input.type = 'checkbox'
  input.setAttribute('switch', '')
  label.append(input)
  // In <head>, outside the app: its click and change reach no handler of the app's.
  document.head.append(label)
  label.click()
  label.remove()
}

/** Every switch in the app (input.switch) ticks when it is turned on or off. */
export function hapticSwitches(): void {
  document.addEventListener('change', (e) => {
    if (e.target instanceof HTMLInputElement && e.target.classList.contains('switch')) haptic()
  })
}
