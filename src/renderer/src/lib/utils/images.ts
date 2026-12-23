import type { AiImage, AiImageType } from '@shared/types'
import { t } from '../i18n/index.svelte'

/** Sisi terpanjang gambar yang dikirim ke AI; lebih besar dari ini hanya menambah biaya. */
const MAX_SIDE = 1600
/** Gambar sekecil ini dikirim apa adanya supaya teks screenshot tetap tajam. */
const KEEP_BYTES = 1_500_000
const TYPES: AiImageType[] = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']

export const MAX_ATTACHMENTS = 6

export const imageUrl = (image: AiImage): string => `data:${image.mediaType};base64,${image.data}`

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

/**
 * Siapkan file gambar untuk dikirim ke AI. Gambar besar diperkecil dan diubah ke JPEG;
 * gambar kecil dengan format yang didukung dikirim tanpa diubah.
 */
export async function readImage(file: Blob): Promise<AiImage> {
  if (!file.type.startsWith('image/')) throw new Error(t('File ini bukan gambar.'))
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(t('Gambar tidak bisa dibaca. Pakai PNG, JPG, WebP, atau GIF.'))
  })
  try {
    const type = file.type as AiImageType
    const longest = Math.max(bitmap.width, bitmap.height)
    if (TYPES.includes(type) && file.size <= KEEP_BYTES && longest <= MAX_SIDE) {
      return { mediaType: type, data: toBase64(await file.arrayBuffer()) }
    }
    const scale = Math.min(1, MAX_SIDE / longest)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error(t('Gambar tidak bisa diproses.'))
    // Latar putih untuk bagian transparan, karena JPEG tidak punya transparansi.
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const url = canvas.toDataURL('image/jpeg', 0.88)
    return { mediaType: 'image/jpeg', data: url.slice(url.indexOf(',') + 1) }
  } finally {
    bitmap.close()
  }
}

/** Ambil file gambar dari clipboard atau drag & drop. */
export function imageFiles(data: DataTransfer | null): File[] {
  if (!data) return []
  const files = [...data.files].filter((f) => f.type.startsWith('image/'))
  if (files.length) return files
  return [...data.items]
    .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
    .map((item) => item.getAsFile())
    .filter((f): f is File => f !== null)
}
