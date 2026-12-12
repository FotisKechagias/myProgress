import { showToast } from './toast'

/** To Messages, Viber, mail…: the share sheet, or copied where sharing is not offered. */
export async function shareText(title: string, text: string): Promise<void> {
  if (navigator.share) {
    try {
      await navigator.share({ title, text })
    } catch {
      // closed without sending
    }
    return
  }
  try {
    await navigator.clipboard.writeText(text)
    showToast('Αντιγράφηκε')
  } catch {
    showToast('Δεν έγινε αντιγραφή', { glyph: 'warning-circle-fill', color: 'var(--warning)' })
  }
}
