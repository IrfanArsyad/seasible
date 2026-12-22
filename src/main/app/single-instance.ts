import { app, BrowserWindow } from 'electron'
import { existsSync, unlinkSync } from 'node:fs'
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

/** `true` bila versi `a` lebih baru dari `b` (mis. "0.8.2" > "0.7.1"). */
export function isNewerVersion(a: string, b: string): boolean {
  const parts = (v: string): number[] =>
    v
      .replace(/^v/, '')
      .split(/[.-]/)
      .slice(0, 3)
      .map((n) => Number.parseInt(n, 10) || 0)
  const [x, y] = [parts(a), parts(b)]
  for (let i = 0; i < 3; i++) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0)
  }
  return false
}

/** Identitas instance yang mencoba dibuka, dikirim ke instance yang sudah berjalan. */
interface Caller {
  version?: string
  execPath?: string
  packaged?: boolean
  /** Hanya argumen yang menentukan profil; flag tambahan Chromium tidak diteruskan. */
  args?: string[]
}

const profileArgs = (argv: string[]): string[] =>
  argv.filter((a) => a.startsWith('--user-data-dir='))

const self = (): Caller => ({
  version: app.getVersion(),
  execPath: process.execPath,
  packaged: app.isPackaged,
  args: profileArgs(process.argv.slice(1))
})

/**
 * Instance lain dibuka saat instance ini masih berjalan (sering kali tersembunyi di tray).
 * Bila yang dibuka versi lebih baru, misalnya setelah memasang setup.exe baru sementara
 * versi lama masih di tray, instance lama ini mengalah: keluar lalu membuka versi baru itu.
 * Selain itu cukup munculkan jendela yang sudah ada.
 */
function onSecondInstance(caller: Caller | undefined): void {
  const newer =
    app.isPackaged &&
    caller?.packaged === true &&
    !!caller.version &&
    !!caller.execPath &&
    isNewerVersion(caller.version, app.getVersion()) &&
    existsSync(caller.execPath)
  if (!newer || !caller?.execPath) {
    focusMainWindow()
    return
  }
  console.log(`[seasible] Versi ${caller.version} dibuka; versi ${app.getVersion()} mengalah.`)
  app.relaunch({ execPath: caller.execPath, args: profileArgs(caller.args ?? []) })
  app.quit()
}

/**
 * Pastikan hanya satu Seasible yang berjalan.
 * Mengembalikan `false` bila sudah ada instance lain: instance ini langsung keluar,
 * dan jendela instance pertama dimunculkan ke depan.
 * Panggil paling awal, sebelum menyentuh folder data atau `app.whenReady()`.
 */
export function acquireSingleInstance(): boolean {
  if (!app.requestSingleInstanceLock(self() as Record<string, unknown>)) {
    app.exit(0)
    return false
  }
  app.on('second-instance', (_event, _argv, _cwd, data) => onSecondInstance(data as Caller))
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
        let message = ''
        socket.setEncoding('utf8')
        socket.on('data', (chunk) => (message += chunk))
        socket.on('end', () => {
          let caller: Caller | undefined
          try {
            caller = JSON.parse(message) as Caller
          } catch {
            // Build lama hanya mengirim "focus".
          }
          socket.end()
          onSecondInstance(caller)
        })
      })
      candidate.on('error', (error: NodeJS.ErrnoException) => {
        if (error.code !== 'EADDRINUSE') {
          // Kunci tidak bisa dibuat (jarang terjadi): jangan halangi aplikasi.
          resolve(true)
          return
        }
        const client = createConnection(address)
        client.on('connect', () => {
          client.end(JSON.stringify(self()))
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
