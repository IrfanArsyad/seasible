import { cpSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/** Isi folder data yang dibawa. `Local State` berisi kunci safeStorage untuk rahasia terenkripsi. */
const ENTRIES = ['data', 'logs', 'workspace', 'Local State']

/** Folder `data` dianggap kosong bila belum ada atau tidak berisi file apa pun. */
function hasData(dir: string): boolean {
  try {
    return readdirSync(join(dir, 'data')).length > 0
  } catch {
    return false
  }
}

/**
 * Salin data dari folder lama ke folder baru bila folder baru belum punya data.
 * Sengaja sinkron: dipanggil sebelum Electron siap, agar `Local State` lama tersalin
 * sebelum Chromium membuat yang baru. Tidak menimpa file yang sudah ada dan tidak
 * menghapus folder lama. Mengembalikan daftar entri yang disalin.
 */
export function copyLegacyData(source: string, target: string): string[] {
  if (source.toLowerCase() === target.toLowerCase()) return []
  if (hasData(target) || !hasData(source)) return []

  const copied: string[] = []
  for (const entry of ENTRIES) {
    const from = join(source, entry)
    if (!existsSync(from)) continue
    cpSync(from, join(target, entry), { recursive: true, force: false, errorOnExist: false })
    copied.push(entry)
  }
  return copied
}
