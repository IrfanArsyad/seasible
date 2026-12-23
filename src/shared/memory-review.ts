import { translate, type TranslateParams } from './i18n'
import type { AiMemoryNote } from './types'

/**
 * Tinjauan memori asisten: tandai catatan yang mungkin sudah tidak berguna supaya memori tidak
 * menumpuk catatan basi yang memboroskan token dan bisa menyesatkan asisten.
 * - orphan: server-nya sudah tidak ada di inventory.
 * - stale: lama tidak diperbarui.
 * - similar: isinya hampir sama dengan catatan lain untuk server yang sama.
 */

export type MemoryIssue = 'orphan' | 'stale' | 'similar'

export interface MemoryReview {
  id: string
  issues: MemoryIssue[]
  /** Catatan lain yang isinya mirip. */
  similarTo?: string
}

export const STALE_DAYS = 90
const SIMILAR = 0.7

function words(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^\p{L}\p{N}./:_-]+/u)
      .map((w) => w.replace(/^[.:]+|[.:]+$/g, ''))
      .filter((w) => w.length > 2)
  )
}

/** Kemiripan Jaccard antar kumpulan kata. */
export function similarity(a: string, b: string): number {
  const x = words(a)
  const y = words(b)
  if (!x.size || !y.size) return 0
  let shared = 0
  for (const w of x) if (y.has(w)) shared++
  return shared / (x.size + y.size - shared)
}

export function reviewMemory(
  notes: readonly AiMemoryNote[],
  hostNames: readonly string[],
  now = Date.now()
): MemoryReview[] {
  const hosts = new Set(hostNames)
  const staleBefore = now - STALE_DAYS * 24 * 60 * 60 * 1000
  const result: MemoryReview[] = []
  notes.forEach((note, i) => {
    const issues: MemoryIssue[] = []
    let similarTo: string | undefined
    if (note.host && !hosts.has(note.host)) issues.push('orphan')
    if (Date.parse(note.updatedAt) < staleBefore) issues.push('stale')
    // Dibandingkan dengan catatan sebelumnya saja, jadi yang ditandai adalah salinan yang lebih baru.
    for (const other of notes.slice(0, i)) {
      if (other.host === note.host && similarity(other.text, note.text) >= SIMILAR) {
        issues.push('similar')
        similarTo = other.id
        break
      }
    }
    if (issues.length) result.push({ id: note.id, issues, similarTo })
  })
  return result
}

/** Permintaan ke asisten untuk merapikan memori memakai tool remember dan forget. */
/**
 * Pesan "rapikan memori" yang dikirim sebagai pesan pengguna. `t` menerjemahkannya ke bahasa
 * pilihan supaya asisten menjawab dalam bahasa itu; bawaannya bahasa Indonesia.
 */
export function tidyPrompt(
  hosts: readonly string[],
  t: (text: string, params?: TranslateParams) => string = (text, params) =>
    translate('id', text, params)
): string {
  const list = hosts.length ? hosts.join(', ') : t('(tidak ada catatan per server)')
  return [
    t('Rapikan memori asisten. Jangan menghubungi atau mengecek server; cukup olah catatannya.'),
    t(
      '1. Baca blok Memori di prompt, lalu panggil recall untuk tiap server yang punya catatan: {list}.',
      { list }
    ),
    t(
      '2. Gabungkan catatan yang duplikat atau tumpang tindih: simpan versi gabungan dengan remember, lalu hapus yang lama dengan forget.'
    ),
    t('3. Hapus catatan yang jelas sudah tidak berlaku karena dibantah catatan yang lebih baru.'),
    t('4. Bila ragu apakah sebuah catatan masih benar, jangan dihapus; tanyakan saya.'),
    t('Akhiri dengan ringkasan singkat: berapa catatan digabung, dihapus, dan dibiarkan.')
  ].join('\n')
}
