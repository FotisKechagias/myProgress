/**
 * Turns a photo into a compact JPEG data URL that can live inside a note:
 * at most `maxSide` pixels on its longest side (an iPhone photo goes from ~4 MB to ~300 KB).
 */
export async function imageToDataUrl(file: Blob, maxSide = 1600, quality = 0.82): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', quality)
}
