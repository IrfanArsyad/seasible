import { createHash } from 'node:crypto'
import type { AiMessage } from '@shared/types'
import { dataUrl, numberImages } from './images'

/** Bentuk pesan yang dikirim ke model: sidik riwayat, konteks halaman, dan gambar. */

/** Sidik isi pesan (tanpa data gambar) untuk mencocokkan riwayat dengan sesi CLI. */
export function signature(messages: AiMessage[]): string {
  const hash = createHash('sha1')
  for (const m of messages) {
    hash.update(`${m.role}\u0000${m.content ?? ''}\u0000${m.tool_call_id ?? ''}\u0000`)
    for (const c of m.tool_calls ?? [])
      hash.update(`${c.id}:${c.function.name}:${c.function.arguments}`)
    hash.update(`#${m.images?.length ?? 0}\u0001`)
  }
  return hash.digest('hex')
}

/** Salinan pesan dengan konteks halaman ditempel ke pesan pengguna terakhir (tidak disimpan). */
export function withPageContext(messages: AiMessage[], context: string): AiMessage[] {
  if (!context) return messages
  const last = messages.findLastIndex((m) => m.role === 'user')
  return messages.map((m, i) =>
    i === last
      ? {
          ...m,
          content: `${m.content ?? ''}\n\n[Halaman yang sedang dibuka pengguna (prioritas utama)]\n${context}`
        }
      : m
  )
}

/**
 * Format chat completions untuk pesan bergambar: teks dan `image_url` (data URL). Gambar lama
 * di luar batas kiriman diganti catatan supaya model tahu gambar itu pernah ada.
 */
export function withImageParts(messages: AiMessage[]): unknown[] {
  const { byMessage, sent } = numberImages(messages)
  const keep = new Set(sent.map((r) => r.n))
  return messages.map((message, index) => {
    if (!message.images?.length) return message
    const rest: AiMessage = { ...message }
    delete rest.images
    let text = message.content ?? ''
    const images: unknown[] = []
    for (const ref of byMessage[index]) {
      if (keep.has(ref.n))
        images.push({ type: 'image_url', image_url: { url: dataUrl(ref.image) } })
      else text += ` [gambar #${ref.n} tidak dilampirkan lagi]`
    }
    return { ...rest, content: [{ type: 'text', text }, ...images] }
  })
}
