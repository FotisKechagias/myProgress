/**
 * Forms with "Αποθήκευση" at the top (SaveButton): leaving one after typing in it asks first, as iPhone apps do,
 * so a tap on ✕ or a swipe from the edge does not lose what was written.
 */

/** Marks a form once something is typed in it. Returns the clean-up. */
export function watchTyping() {
  const mark = (e: Event) => {
    const form = e.target instanceof Element ? e.target.closest('form[id]') : null
    if (form instanceof HTMLFormElement) form.dataset.typed = '1'
  }
  document.addEventListener('input', mark, true)
  return () => document.removeEventListener('input', mark, true)
}

/** Set once the question was already asked (the swipe back asks before its page slides away). */
let asked = false

/** Whether the screen can be left: yes, unless its form has unsaved typing and the answer is no. */
export function okToLeave(): boolean {
  if (asked) {
    asked = false
    return true
  }
  const save = document.querySelector('.topbar button[type="submit"][form]')
  const form = save ? document.getElementById(save.getAttribute('form') ?? '') : null
  if (!form?.dataset.typed) return true
  return window.confirm('Να φύγεις χωρίς αποθήκευση;\nΌ,τι έγραψες θα χαθεί.')
}

/** For the swipe back: asks now, and lets the back button that follows go without asking again. */
export function askBeforeLeaving(): boolean {
  const ok = okToLeave()
  asked = ok
  return ok
}
