import type { AiImage, AiImageType, AiMessage } from '@shared/types'

/** Lampiran gambar untuk provider AI: validasi dan pemilihan gambar yang dikirim. */

const TYPES: readonly AiImageType[] = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
const MAX_BYTES = 5 * 1024 * 1024
const MAX_PER_MESSAGE = 6
/** Hanya gambar terbaru yang dikirim ulang tiap giliran, supaya prompt tidak membengkak. */
const MAX_SENT = 8
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/

export const EXTENSION: Record<AiImageType, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif'
}

function cleanImage(value: unknown): AiImage | null {
  if (!value || typeof value !== 'object') return null
  const { mediaType, data } = value as Partial<AiImage>
  if (!mediaType || !TYPES.includes(mediaType) || typeof data !== 'string') return null
  if (!BASE64.test(data) || (data.length * 3) / 4 > MAX_BYTES) return null
  return { mediaType, data }
}

/** Buang lampiran yang bukan gambar valid; pesan selain pengguna tidak boleh membawa gambar. */
export function cleanMessages(messages: AiMessage[]): AiMessage[] {
  return messages.map((message) => {
    if (!('images' in message)) return message
    const rest: AiMessage = { ...message }
    delete rest.images
    if (message.role !== 'user' || !Array.isArray(message.images)) return rest
    const images = message.images
      .map(cleanImage)
      .filter((i): i is AiImage => i !== null)
      .slice(0, MAX_PER_MESSAGE)
    return images.length ? { ...rest, images } : rest
  })
}

export interface ImageRef {
  /** Nomor gambar dalam percakapan, mulai dari 1. */
  n: number
  image: AiImage
}

/** Nomor tiap gambar per pesan, dan daftar gambar terbaru yang benar-benar dikirim. */
export function numberImages(messages: AiMessage[]): { byMessage: ImageRef[][]; sent: ImageRef[] } {
  let n = 0
  const byMessage = messages.map((m) => (m.images ?? []).map((image) => ({ n: ++n, image })))
  return { byMessage, sent: byMessage.flat().slice(-MAX_SENT) }
}

export const dataUrl = (image: AiImage): string => `data:${image.mediaType};base64,${image.data}`
