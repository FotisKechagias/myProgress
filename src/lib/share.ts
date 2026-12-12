import { showToast } from './toast'

/**
 * To Messages, Viber, mail…: the share sheet, with files when the phone can share them;
 * the text is copied where sharing is not offered.
 */
export async function shareText(title: string, text: string, files: File[] = []): Promise<void> {
  if (navigator.share) {
    const withFiles = files.length > 0 && navigator.canShare?.({ files })
    try {
      await navigator.share(withFiles ? { title, text, files } : { title, text })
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
