import { app, BrowserWindow, clipboard, shell } from 'electron'
import { execFile, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { t } from '../app/locale'
import type { DocumentPlatform } from '../services/document.service'

/** Cetak HTML ke PDF di jendela tersembunyi tanpa JavaScript dan tanpa akses ke luar. */
async function renderPdf(html: string, scratch: string): Promise<Buffer> {
  await writeFile(scratch, html, 'utf8')
  const window = new BrowserWindow({
    show: false,
    webPreferences: { javascript: false, sandbox: true, contextIsolation: true }
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  try {
    await window.loadFile(scratch)
    return await window.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      preferCSSPageSize: true
    })
  } finally {
    window.destroy()
  }
}

/**
 * Salin file sebagai file, sama seperti Ctrl+C di File Explorer atau Finder, supaya tempel di
 * WhatsApp atau Telegram melampirkannya. Path dikirim terpisah (variabel lingkungan atau
 * argumen), bukan disisipkan ke perintah, jadi nama file apa pun aman.
 */
function copyFileToClipboard(path: string): Promise<void> {
  const command =
    process.platform === 'win32'
      ? {
          file: 'powershell.exe',
          args: [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            'Set-Clipboard -LiteralPath $env:SEASIBLE_FILE'
          ]
        }
      : process.platform === 'darwin'
        ? {
            file: '/usr/bin/osascript',
            args: [
              ...[
                'on run argv',
                'set the clipboard to POSIX file (item 1 of argv)',
                'end run'
              ].flatMap((line) => ['-e', line]),
              path
            ]
          }
        : null
  if (!command) {
    clipboard.writeText(path)
    return Promise.resolve()
  }
  return new Promise((resolve, reject) => {
    execFile(
      command.file,
      command.args,
      { env: { ...process.env, SEASIBLE_FILE: path }, windowsHide: true, timeout: 15_000 },
      (error) => (error ? reject(new Error(t('Gagal menyalin file ke clipboard.'))) : resolve())
    )
  })
}

async function hasProtocol(scheme: string): Promise<boolean> {
  return app.getApplicationNameForProtocol(`${scheme}://`) !== ''
}

/**
 * Telegram Desktop menerima `-sendpath <file>` untuk membuka pemilih chat dengan file
 * terlampir. Versi Microsoft Store tidak bisa dijalankan dengan argumen, jadi hanya versi
 * installer (atau portable yang terdaftar untuk tg://) yang dipakai.
 */
async function telegramPath(): Promise<string | null> {
  const candidates: string[] = []
  try {
    const info = await app.getApplicationInfoForProtocol('tg://')
    if (info.path) candidates.push(info.path)
  } catch {
    // Tidak ada aplikasi untuk tg://.
  }
  if (process.platform === 'win32' && process.env.APPDATA)
    candidates.push(join(process.env.APPDATA, 'Telegram Desktop', 'Telegram.exe'))
  return (
    candidates.find(
      (path) =>
        /^telegram(\.exe)?$/i.test(basename(path)) &&
        !/\\WindowsApps\\/i.test(path) &&
        existsSync(path)
    ) ?? null
  )
}

function launch(path: string, args: string[]): void {
  const child = spawn(path, args, { detached: true, stdio: 'ignore', windowsHide: false })
  child.on('error', () => undefined)
  child.unref()
}

export const electronDocumentPlatform: DocumentPlatform = {
  renderPdf,
  copyFileToClipboard,
  hasProtocol,
  openUrl: (url) => shell.openExternal(url),
  telegramPath,
  launch
}
