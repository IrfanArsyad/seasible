import { app } from 'electron'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export interface AppPaths {
  /** File JSON data aplikasi. */
  data: string
  /** Folder playbook milik pengguna. */
  playbooks: string
  /** Log setiap run. */
  runLogs: string
  /** Dokumen sementara buatan asisten AI. */
  documents: string
}

/**
 * Folder Downloads atau Documents pengguna. Windows menolak menjawab bila foldernya hilang
 * (mis. dipindah ke drive yang sudah dicabut); saat itu folder home yang dipakai.
 */
export function userFolder(name: 'downloads' | 'documents'): string {
  try {
    const path = app.getPath(name)
    if (existsSync(path)) return path
  } catch {
    // Lanjut ke folder home.
  }
  return homedir()
}

export function resolveAppPaths(): AppPaths {
  const root = app.getPath('userData')
  return {
    data: join(root, 'data'),
    playbooks: join(root, 'workspace', 'playbooks'),
    runLogs: join(root, 'logs', 'runs'),
    documents: join(root, 'documents')
  }
}
