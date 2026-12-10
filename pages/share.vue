<script setup lang="ts">
import { useShareStore } from '~/stores/useShareStore'
import { useTaskStore } from '~/stores/useTaskStore'
import { copyTextToClipboard, copyImageToClipboard, downloadMedia } from '~/utils/clipboard'
import { getErrorMessage } from '~/utils/error'
import { useToast } from '~/composables/useToast'
import type { ShareItem } from '~/types/share'

const shareStore = useShareStore()
const taskStore = useTaskStore()
const { showToast } = useToast()
const textInput = ref('')
const isDragging = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const selectedPreviewImage = ref<string | null>(null)
const copiedItemId = ref<string | null>(null)
const isPasting = ref(false)

onMounted(() => {
  shareStore.fetchItems()
  window.addEventListener('paste', handleGlobalPaste)
})

onUnmounted(() => {
  window.removeEventListener('paste', handleGlobalPaste)
})


function handleGlobalPaste(e: ClipboardEvent) {
  const items = e.clipboardData?.items
  if (!items) return

  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    if (item.type.indexOf('image') !== -1) {
      const file = item.getAsFile()
      if (file) {
        e.preventDefault()
        handleImageUpload(file)
        return
      }
    }
  }

  // If active element is not an input/textarea and text is pasted
  const target = e.target as HTMLElement
  if (target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA') {
    const pastedText = e.clipboardData?.getData('text')
    if (pastedText && pastedText.trim()) {
      e.preventDefault()
      textInput.value = pastedText
      submitText()
    }
  }
}

async function handleClipboardPaste() {
  if (isPasting.value || shareStore.isUploading) return
  if (typeof navigator === 'undefined' || !navigator.clipboard) {
    showToast('Browser tidak mendukung baca clipboard otomatis. Gunakan Ctrl+V.', 'error')
    return
  }

  isPasting.value = true
  try {
    // 1. Try reading rich clipboard items (supports images & text on Chrome / Safari iOS)
    if (typeof navigator.clipboard.read === 'function') {
      try {
        const clipboardItems = await navigator.clipboard.read()
        for (const clipItem of clipboardItems) {
          const imageType = clipItem.types.find(t => t.startsWith('image/'))
          if (imageType) {
            const blob = await clipItem.getType(imageType)
            const ext = imageType.split('/')[1] || 'png'
            const file = new File([blob], `clipboard-${Date.now()}.${ext}`, { type: imageType })
            await handleImageUpload(file)
            return
          }
        }
        for (const clipItem of clipboardItems) {
          if (clipItem.types.includes('text/plain')) {
            const blob = await clipItem.getType('text/plain')
            const text = (await blob.text()).trim()
            if (text) {
              await shareStore.addTextItem(text)
              showToast('Text pasted & shared')
              return
            }
          }
        }
      } catch {
        // Fall through to readText() when clipboard.read() is restricted or unsupported.
      }
    }

    // 2. Fallback to plain text clipboard read
    if (typeof navigator.clipboard.readText === 'function') {
      const text = (await navigator.clipboard.readText()).trim()
      if (text) {
        await shareStore.addTextItem(text)
        showToast('Text pasted & shared')
        return
      }
      showToast('Clipboard kosong', 'error')
      return
    }

    showToast('Izinkan akses clipboard di browser atau tekan Ctrl+V', 'error')
  } catch {
    showToast('Izin clipboard ditolak browser. Coba paste manual (Ctrl+V).', 'error')
  } finally {
    isPasting.value = false
  }
}

async function submitText() {
  if (!textInput.value.trim() || shareStore.isUploading) return
  const val = textInput.value
  textInput.value = ''
  try {
    await shareStore.addTextItem(val)
    showToast('Text shared')
  } catch {
    showToast('Could not share the text.', 'error')
    textInput.value = val
  }
}

async function handleImageUpload(file: File) {
  if (shareStore.isUploading) return
  try {
    await shareStore.addImageFile(file)
    showToast('Image compressed and shared')
  } catch (err: unknown) {
    showToast(getErrorMessage(err, 'Could not share the image.'), 'error')
  }
}

function onFileSelected(e: Event) {
  const input = e.target as HTMLInputElement
  if (input.files && input.files[0]) {
    handleImageUpload(input.files[0])
    input.value = ''
  }
}

function onDropFile(e: DragEvent) {
  isDragging.value = false
  if (e.dataTransfer?.files && e.dataTransfer.files[0]) {
    handleImageUpload(e.dataTransfer.files[0])
  }
}

async function copyTextHandler(item: ShareItem) {
  const success = await copyTextToClipboard(item.content)
  if (success) {
    copiedItemId.value = item.id
    showToast('Text copied to clipboard')
    setTimeout(() => {
      if (copiedItemId.value === item.id) copiedItemId.value = null
    }, 2000)
  } else {
    showToast('Could not copy the text.', 'error')
  }
}

async function copyImageHandler(item: ShareItem) {
  const result = await copyImageToClipboard(item.content)
  if (result.success) {
    copiedItemId.value = item.id
    showToast('Gambar berhasil di-copy — tinggal paste!')
    setTimeout(() => {
      if (copiedItemId.value === item.id) copiedItemId.value = null
    }, 2000)
  } else {
    showToast('Browser memblokir copy gambar. Tekan & tahan gambar lalu pilih Copy.', 'error')
  }
}

function extractUrl(text: string): string | null {
  const match = text.trim().match(/https?:\/\/[^\s<>()]+/i)
  if (!match) return null
  try {
    const parsed = new URL(match[0])
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString()
    }
  } catch {
    // Ignore invalid URL strings.
  }
  return null
}

async function convertShareToTask(item: ShareItem) {
  const title = item.content.trim().replace(/\s+/g, ' ').slice(0, 200)
  if (!title) return
  await taskStore.addTask(title, 'inbox')
  showToast('Ditambahkan ke Raw Inbox')
}

async function downloadImageHandler(item: ShareItem) {
  const result = await downloadMedia(item.content, item.fileName || `shared-image-${Date.now()}.jpg`)
  if (result === 'downloaded') {
    showToast('Tersimpan ke folder Downloads')
  } else if (result === 'failed') {
    showToast('Gagal menyimpan gambar', 'error')
  }
}

function formatTimeAgo(isoString: string): string {
  const date = new Date(isoString)
  const now = new Date()
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000)

  if (seconds < 30) return 'Baru saja'
  if (seconds < 60) return `${seconds} dtk yang lalu`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} mnt yang lalu`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} jam yang lalu`
  return date.toLocaleDateString('id-ID', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}
</script>

<template>
  <div class="max-w-4xl mx-auto space-y-6">
    <!-- Header Title Banner -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-surface-variant pb-4">
      <div>
        <div class="flex items-center gap-2 text-primary font-bold text-xl sm:text-2xl">
          <Icon name="material-symbols:content-paste-go" class="text-[28px] text-primary" aria-hidden="true" />
          <h1 class="text-xl sm:text-2xl font-bold">Cross-device clipboard &amp; media share</h1>
        </div>
        <p class="text-sm sm:text-base text-on-surface-variant mt-1">
          Move text and screenshots between phone and laptop in real time. Images are compressed automatically to under 1 MB.
        </p>
      </div>

      <div class="flex items-center gap-2 shrink-0 flex-wrap">
        <button
          v-if="shareStore.items.length > 0"
          @click="shareStore.clearAll()"
          class="flex items-center gap-1.5 min-h-10 px-3 py-1.5 rounded-lg text-sm font-semibold text-error hover:bg-error/10 transition-colors border border-error/20"
        >
          <Icon name="material-symbols:delete-sweep-outline" class="text-[18px]" aria-hidden="true" />
          <span>Clear all</span>
        </button>
        <button
          @click="shareStore.fetchItems()"
          :disabled="shareStore.isLoading"
          class="flex items-center gap-1.5 min-h-10 px-3 py-1.5 rounded-lg text-sm font-semibold bg-surface-container-high hover:bg-surface-container-highest text-on-surface transition-colors border border-outline-variant"
        >
          <Icon
            name="material-symbols:refresh"
            class="text-[18px]"
            :class="{ 'animate-spin': shareStore.isLoading }"
            aria-hidden="true"
          />
          <span>Sync</span>
        </button>
        <button
          type="button"
          @click="handleClipboardPaste"
          :disabled="isPasting || shareStore.isUploading"
          class="flex items-center gap-1.5 min-h-10 px-3.5 py-1.5 rounded-lg text-sm font-semibold bg-primary text-on-primary hover:bg-primary-container disabled:opacity-60 transition-colors shadow-xs"
          title="Paste teks atau gambar langsung dari clipboard"
        >
          <Icon name="material-symbols:content-paste" class="text-[18px]" aria-hidden="true" />
          <span>{{ isPasting ? 'Pasting...' : 'Paste' }}</span>
        </button>
      </div>
    </div>

    <!-- Upload & Input Controls -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <!-- Text Share Input Card -->
      <div class="bg-surface-container-low border border-outline-variant rounded-2xl p-4 flex flex-col justify-between shadow-sm">
        <div>
          <div class="flex items-center justify-between mb-2">
            <label class="text-sm font-semibold text-on-surface flex items-center gap-1.5">
              <Icon name="material-symbols:short-text" class="text-primary text-[20px]" />
              <span>Share text / link</span>
            </label>
          </div>
          <textarea
            v-model="textInput"
            rows="4"
            placeholder="Type or paste text, a phone number, a link or a note…"
            class="w-full bg-surface border border-outline-variant rounded-xl p-3 text-base text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all resize-none"
            @keydown.enter.ctrl.exact.prevent="submitText"
            @keydown.enter.meta.exact.prevent="submitText"
          ></textarea>
        </div>
        <div class="flex justify-between items-center mt-3 pt-2 border-t border-outline-variant/50">
          <span class="text-xs text-on-surface-variant">Press Ctrl+Enter to send</span>
          <button
            @click="submitText"
            :disabled="!textInput.trim() || shareStore.isUploading"
            class="px-4 py-2 bg-primary text-on-primary rounded-xl text-sm font-semibold hover:bg-primary-container disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-1.5 shadow-sm"
          >
            <Icon name="material-symbols:send" class="text-[16px]" />
            <span>Send text</span>
          </button>
        </div>
      </div>

      <!-- Drag & Drop Image Upload Card -->
      <div
        @dragover.prevent="isDragging = true"
        @dragleave.prevent="isDragging = false"
        @drop.prevent="onDropFile"
        class="border-2 border-dashed rounded-2xl p-4 flex flex-col items-center justify-center text-center transition-all min-h-[190px] relative overflow-hidden"
        :class="
          isDragging
            ? 'border-primary bg-primary/10 scale-[0.99]'
            : 'border-outline-variant bg-surface-container-low hover:border-primary/50'
        "
      >
        <input
          ref="fileInput"
          type="file"
          accept="image/*"
          class="hidden"
          @change="onFileSelected"
        />

        <div class="w-12 h-12 rounded-full bg-primary-container/40 text-primary flex items-center justify-center mb-2 shadow-inner">
          <Icon name="material-symbols:add-photo-alternate" class="text-[28px]" />
        </div>

        <p class="text-sm font-semibold text-on-surface">
          Upload screenshot / image
        </p>
        <p class="text-sm text-on-surface-variant mt-1 max-w-[240px]">
          Drag & drop an image here, or paste directly (<kbd class="px-1.5 py-0.5 bg-surface border border-outline-variant rounded text-xs">Ctrl+V</kbd>)
        </p>

        <button
          @click="fileInput?.click()"
          :disabled="shareStore.isUploading"
          class="mt-3 min-h-11 px-4 py-2 bg-surface-container-high hover:bg-surface-container-highest text-on-surface border border-outline-variant rounded-xl text-sm font-semibold transition-all flex items-center gap-1.5 shadow-xs"
        >
          <Icon name="material-symbols:upload-file" class="text-[16px]" aria-hidden="true" />
          <span>Choose image</span>
        </button>

        <div class="mt-2 text-xs text-primary/80 font-medium flex items-center gap-1">
          <Icon name="material-symbols:bolt" class="text-[14px]" aria-hidden="true" />
          <span>Compressed automatically to under 1 MB</span>
        </div>
      </div>
    </div>

    <!-- Upload Status Progress Bar -->
    <div
      v-if="shareStore.isUploading"
      class="bg-primary-container/20 border border-primary/30 rounded-xl p-3 flex items-center gap-3 animate-pulse"
    >
      <Icon name="material-symbols:sync" class="animate-spin text-primary text-[24px]" />
      <span class="text-sm font-semibold text-primary">
        {{ shareStore.uploadStatus || 'Memproses & mengunggah media...' }}
      </span>
    </div>

    <!-- Share Feed Section -->
    <div class="space-y-3">
      <div class="flex items-center justify-between">
        <h2 class="text-sm font-bold text-on-surface flex items-center gap-2">
          <Icon name="material-symbols:history" class="text-primary text-[20px]" />
          <span>Shared history ({{ shareStore.items.length }})</span>
        </h2>
        <span class="text-xs text-on-surface-variant">Synced in real time</span>
      </div>

      <!-- Initial Loading Skeleton -->
      <div
        v-if="shareStore.isLoading && shareStore.items.length === 0"
        class="space-y-3"
        aria-busy="true"
        aria-label="Loading shared history"
      >
        <div
          v-for="n in 3"
          :key="n"
          class="bg-surface-container-low border border-outline-variant rounded-2xl p-4 space-y-3 animate-pulse"
        >
          <div class="flex items-center gap-2">
            <div class="h-5 w-14 rounded-md bg-surface-container-high" />
            <div class="h-4 w-24 rounded bg-surface-container-high" />
          </div>
          <div class="h-14 w-full rounded-xl bg-surface-container" />
        </div>
      </div>

      <!-- Empty State -->
      <div
        v-else-if="!shareStore.isLoading && shareStore.items.length === 0"
        class="bg-surface-container-low border border-outline-variant rounded-2xl p-8 text-center"
      >
        <div class="w-12 h-12 mx-auto rounded-full bg-surface-container-high text-on-surface-variant flex items-center justify-center mb-3">
          <Icon name="material-symbols:share-off" class="text-[28px]" />
        </div>
        <p class="text-sm font-semibold text-on-surface">Nothing shared yet</p>
        <p class="text-sm text-on-surface-variant mt-1">
          Paste text or upload an image from any device to get started.
        </p>
      </div>

      <!-- Items Grid / List -->
      <div class="space-y-3">
        <div
          v-for="item in shareStore.items"
          :key="item.id"
          class="bg-surface-container-low border border-outline-variant rounded-2xl p-4 transition-all hover:border-primary/40 shadow-xs relative group"
        >
          <!-- Item Card Header -->
          <div class="flex items-center justify-between mb-3 border-b border-outline-variant/40 pb-2">
            <div class="flex items-center gap-2">
              <span
                class="px-2 py-0.5 rounded-md text-xs font-bold tracking-wide flex items-center gap-1"
                :class="
                  item.type === 'image'
                    ? 'bg-secondary-container text-on-secondary-container'
                    : 'bg-primary-container text-on-primary-container'
                "
              >
                <Icon
                  :name="item.type === 'image' ? 'material-symbols:image' : 'material-symbols:notes'"
                  class="text-[14px]"
                />
                {{ item.type === 'image' ? 'Image' : 'Text' }}
              </span>

              <span v-if="item.fileSizeFormatted" class="text-xs font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                {{ item.fileSizeFormatted }}
              </span>

              <span class="text-xs text-on-surface-variant">
                {{ formatTimeAgo(item.createdAt) }}
              </span>
            </div>

            <button
              @click="shareStore.deleteItem(item.id)"
              class="text-on-surface-variant hover:text-error p-2 -m-1 rounded-lg hover:bg-error/10 transition-colors min-h-11 min-w-11 md:min-h-0 md:min-w-0 flex items-center justify-center"
              :aria-label="`Delete shared item`"
            >
              <Icon name="material-symbols:delete" class="text-[18px]" aria-hidden="true" />
            </button>
          </div>

          <!-- Text Content -->
          <div v-if="item.type === 'text'" class="space-y-3">
            <div class="bg-surface border border-outline-variant/60 rounded-xl p-3.5 text-sm font-mono text-on-surface whitespace-pre-wrap break-words max-h-60 overflow-y-auto select-text">
              {{ item.content }}
            </div>
            <div class="flex items-center justify-end gap-2 flex-wrap">
              <a
                v-if="extractUrl(item.content)"
                :href="extractUrl(item.content) || undefined"
                target="_blank"
                rel="noopener noreferrer"
                class="min-h-10 px-3 py-1.5 rounded-xl text-sm font-semibold bg-surface-container-high hover:bg-surface-container-highest text-on-surface border border-outline-variant transition-all flex items-center gap-1.5 shadow-2xs"
              >
                <Icon name="material-symbols:open-in-new" class="text-[16px]" aria-hidden="true" />
                <span>Open</span>
              </a>
              <button
                type="button"
                @click="convertShareToTask(item)"
                class="min-h-10 px-3 py-1.5 rounded-xl text-sm font-semibold bg-secondary/15 text-secondary hover:bg-secondary/25 transition-all flex items-center gap-1.5"
                title="Jadikan task di Raw Inbox"
              >
                <Icon name="material-symbols:add-task" class="text-[16px]" aria-hidden="true" />
                <span>→ Task</span>
              </button>
              <button
                type="button"
                @click="copyTextHandler(item)"
                class="min-h-10 px-3 py-1.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-1.5 shadow-xs"
                :class="
                  copiedItemId === item.id
                    ? 'bg-status-online text-white'
                    : 'bg-primary text-on-primary hover:bg-primary-container'
                "
              >
                <Icon
                  :name="copiedItemId === item.id ? 'material-symbols:check' : 'material-symbols:content-copy'"
                  class="text-[16px]"
                  aria-hidden="true"
                />
                <span>{{ copiedItemId === item.id ? 'Copied!' : 'Copy text' }}</span>
              </button>
            </div>
          </div>

          <!-- Image Content -->
          <div v-else-if="item.type === 'image'" class="space-y-3">
            <button
              type="button"
              class="relative rounded-xl overflow-hidden bg-black/40 border border-outline-variant max-h-80 w-full flex items-center justify-center group/img"
              :aria-label="`Open full size preview of ${item.fileName || 'shared image'}`"
              @click="selectedPreviewImage = item.content"
            >
              <img
                :src="item.content"
                :alt="item.fileName || 'Shared Image'"
                class="max-h-80 w-auto object-contain transition-transform duration-300 group-hover/img:scale-105"
              />
              <div class="absolute inset-0 bg-black/30 opacity-0 group-hover/img:opacity-100 group-focus-visible/img:opacity-100 transition-opacity flex items-center justify-center">
                <span class="bg-surface/90 backdrop-blur-md text-on-surface px-3 py-1.5 rounded-full text-sm font-semibold flex items-center gap-1.5">
                  <Icon name="material-symbols:zoom-in" class="text-[16px]" aria-hidden="true" />
                  View full size
                </span>
              </div>
            </button>

            <!-- Image Actions -->
            <div class="flex items-center justify-between flex-wrap gap-2 pt-1">
              <span class="text-xs text-on-surface-variant truncate max-w-[200px]">
                {{ item.fileName || 'screenshot.jpg' }}
              </span>

              <div class="flex items-center gap-2">
                <button
                  @click="downloadImageHandler(item)"
                  class="min-h-10 px-3 py-1.5 bg-surface-container-high hover:bg-surface-container-highest text-on-surface border border-outline-variant rounded-xl text-sm font-semibold transition-all flex items-center gap-1"
                  :aria-label="`Download ${item.fileName || 'image'}`"
                >
                  <Icon name="material-symbols:download" class="text-[16px]" aria-hidden="true" />
                  <span>Download</span>
                </button>

                <button
                  @click="copyImageHandler(item)"
                  class="min-h-10 px-3.5 py-1.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-1.5 shadow-sm"
                  :class="
                    copiedItemId === item.id
                      ? 'bg-status-online text-white'
                      : 'bg-primary text-on-primary hover:bg-primary-container'
                  "
                  aria-label="Copy image to clipboard"
                >
                  <Icon
                    :name="copiedItemId === item.id ? 'material-symbols:check' : 'material-symbols:content-paste'"
                    class="text-[16px]"
                    aria-hidden="true"
                  />
                  <span>{{ copiedItemId === item.id ? 'Copied!' : 'Copy image' }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Image Lightbox Modal -->
    <div
      v-if="selectedPreviewImage"
      class="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      @click.self="selectedPreviewImage = null"
    >
      <div class="relative max-w-4xl max-h-[90vh] flex flex-col items-center">
        <button
          @click="selectedPreviewImage = null"
          class="absolute -top-10 right-0 text-white hover:text-error bg-surface/30 p-1.5 rounded-full backdrop-blur-sm transition-colors"
        >
          <Icon name="material-symbols:close" class="text-[24px]" />
        </button>
        <img
          :src="selectedPreviewImage"
          alt="Enlarged Preview"
          class="max-w-full max-h-[85vh] object-contain rounded-xl shadow-2xl border border-white/10"
        />
      </div>
    </div>

    <!-- Toast Floating Alert -->
  </div>
</template>
