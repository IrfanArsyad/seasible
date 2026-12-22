import { app } from 'electron'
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

export function resolveAppPaths(): AppPaths {
  const root = app.getPath('userData')
  return {
    data: join(root, 'data'),
    playbooks: join(root, 'workspace', 'playbooks'),
    runLogs: join(root, 'logs', 'runs'),
    documents: join(root, 'documents')
  }
}
