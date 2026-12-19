import { app, BrowserWindow } from 'electron'
import { unlinkSync } from 'node:fs'
import { createConnection, createServer, type Server } from 'node:net'
import { tmpdir, userInfo } from 'node:os'
import { join } from 'node:path'

export function focusMainWindow(): void {
  const window = BrowserWindow.getAllWindows()[0]
  if (!window) return
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
}

/**
 * Pastikan hanya satu Seasible yang berjalan.
 * Mengembalikan `false` bila sudah ada instance lain: instance ini langsung keluar,
 * dan jendela instance pertama dimunculkan ke depan.
 * Panggil paling awal, sebelum menyentuh folder data atau `app.whenReady()`.
 */
export function acquireSingleInstance(): boolean {
  if (!app.requestSingleInstanceLock()) {
    app.exit(0)
    return false
  }
  app.on('second-instance', focusMainWindow)
  return true
}

/** Nama kunci per user komputer, tidak bergantung pada folder data. */
function lockAddress(): string {
  let user = 'user'
  try {
    user = userInfo().username.replace(/[^\w.-]/g, '_') || user
  } catch {
    // Pakai nama umum bila info user tidak tersedia.
  }
  return process.platform === 'win32'
    ? `\\\\.\\pipe\\seasible-single-${user}`
    : join(tmpdir(), `seasible-single-${user}.sock`)
}

let server: Server | null = null

/**
 * Kunci kedua di luar folder data. Kunci Electron hanya berlaku per folder data, sehingga
 * build lama, versi portable, atau aplikasi yang diluncurkan dengan `--user-data-dir` lain
 * masih bisa terbuka bersamaan. Kunci ini memakai named pipe per user Windows.
 * Instance kedua mengirim pesan ke instance pertama supaya jendelanya muncul, lalu keluar.
 * `SEASIBLE_ALLOW_MULTI=1` hanya untuk pengujian otomatis.
 */
export function acquireGlobalLock(): Promise<boolean> {
  if (process.env.SEASIBLE_ALLOW_MULTI === '1') return Promise.resolve(true)
  const address = lockAddress()

  const listen = (retry: boolean): Promise<boolean> =>
    new Promise((resolve) => {
      const candidate = createServer((socket) => {
        socket.on('error', () => undefined)
        focusMainWindow()
        socket.end()
      })
      candidate.on('error', (error: NodeJS.ErrnoException) => {
        if (error.code !== 'EADDRINUSE') {
          // Kunci tidak bisa dibuat (jarang terjadi): jangan halangi aplikasi.
          resolve(true)
          return
        }
        const client = createConnection(address)
        client.on('connect', () => {
          client.end('focus')
          resolve(false)
        })
        client.on('error', () => {
          // Socket sisa crash (selain Windows): hapus lalu coba sekali lagi.
          if (retry && process.platform !== 'win32') {
            try {
              unlinkSync(address)
            } catch {
              // Abaikan; percobaan berikutnya akan memutuskan.
            }
            void listen(false).then(resolve)
          } else resolve(true)
        })
      })
      candidate.listen(address, () => {
        server = candidate
        server.unref()
        resolve(true)
      })
    })

  return listen(true)
}

export function releaseGlobalLock(): void {
  server?.close()
  server = null
}
