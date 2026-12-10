/**
 * Clipboard & Media Helpers
 * Centralized utility for cross-browser clipboard operations and media downloads.
 *
 * Safari iOS note: `navigator.clipboard.write()` MUST be called synchronously
 * within the user tap gesture, passing a `Promise<Blob>` inside `ClipboardItem`
 * so the gesture token does not expire while converting JPEG/WebP to PNG.
 */

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }

    // Fallback for non-secure contexts or unsupported Clipboard API
    if (typeof document !== 'undefined') {
      const textArea = document.createElement('textarea')
      textArea.value = text
      textArea.style.position = 'fixed'
      textArea.style.left = '-999999px'
      textArea.style.top = '-999999px'
      textArea.setAttribute('readonly', '')
      document.body.appendChild(textArea)
      textArea.focus()
      textArea.select()
      const successful = document.execCommand('copy')
      textArea.remove()
      return successful
    }
    return false
  } catch (err) {
    console.warn('[Clipboard] Failed to copy text:', err)
    return false
  }
}

export interface CopyImageResult {
  success: boolean
  mode: 'blob' | 'none'
  error?: unknown
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',')
  const mimeMatch = header?.match(/data:([^;]+)/)
  const mime = mimeMatch ? mimeMatch[1] : 'image/png'
  const binary = atob(base64 || '')
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new Blob([bytes], { type: mime })
}

async function resolveImageBlob(contentUrl: string): Promise<Blob> {
  if (contentUrl.startsWith('data:')) {
    return dataUrlToBlob(contentUrl)
  }
  const res = await fetch(contentUrl)
  return await res.blob()
}

async function toPngBlob(contentUrl: string): Promise<Blob> {
  const blob = await resolveImageBlob(contentUrl)
  if (blob.type === 'image/png') return blob

  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = contentUrl
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('Failed to decode image for PNG conversion'))
  })

  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth || img.width
  canvas.height = img.naturalHeight || img.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return blob
  ctx.drawImage(img, 0, 0)

  return await new Promise<Blob>((resolve) => {
    canvas.toBlob((converted) => resolve(converted || blob), 'image/png')
  })
}

/**
 * Copies the actual image binary (PNG) to the system clipboard.
 * Never falls back to copying a raw Base64 text string.
 */
export async function copyImageToClipboard(contentUrl: string): Promise<CopyImageResult> {
  if (
    typeof navigator === 'undefined'
    || !navigator.clipboard
    || typeof navigator.clipboard.write !== 'function'
    || typeof ClipboardItem === 'undefined'
  ) {
    return { success: false, mode: 'none' }
  }

  try {
    // Pass Promise<Blob> directly to ClipboardItem synchronously inside the tap gesture
    // so Safari iOS / WebKit preserves user activation during async PNG conversion.
    const pngPromise = toPngBlob(contentUrl)
    await navigator.clipboard.write([
      new ClipboardItem({
        'image/png': pngPromise
      })
    ])
    return { success: true, mode: 'blob' }
  } catch (err) {
    console.warn('[Clipboard] Failed to copy image blob:', err)
    return { success: false, mode: 'none', error: err }
  }
}

export type DownloadMediaResult = 'shared' | 'downloaded' | 'cancelled' | 'failed'

/**
 * Saves an image cleanly across platforms:
 * - On iOS / mobile supporting Web Share with files: opens the native Share Sheet
 *   so the user can tap "Save Image" (straight to Photos) or "Save to Files".
 * - On desktop browsers: triggers a real Blob download into the Downloads folder.
 */
export async function downloadMedia(url: string, filename: string): Promise<DownloadMediaResult> {
  if (typeof document === 'undefined') return 'failed'
  const safeName = filename || `neuralflow-image-${Date.now()}.jpg`

  try {
    const blob = await resolveImageBlob(url)
    const ext = blob.type === 'image/png' ? 'png' : 'jpg'
    const finalName = /\.[a-z0-9]+$/i.test(safeName) ? safeName : `${safeName}.${ext}`

    // Prefer native file Share Sheet on iOS / mobile touch devices so user chooses Photos / Files
    const isMobileTouch = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0)
    if (isMobileTouch && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      const file = new File([blob], finalName, { type: blob.type || 'image/jpeg' })
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: finalName })
          return 'shared'
        } catch (err: unknown) {
          if (err instanceof Error && err.name === 'AbortError') {
            return 'cancelled'
          }
          // Fall through to standard anchor download if share failed.
        }
      }
    }

    const blobUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = blobUrl
    link.download = finalName
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000)
    return 'downloaded'
  } catch (err) {
    console.warn('[Clipboard] Failed to download media:', err)
    return 'failed'
  }
}
