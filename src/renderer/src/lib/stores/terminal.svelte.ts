import type { FitAddon } from '@xterm/addon-fit'
import type { Terminal } from '@xterm/xterm'
import { tk } from '@shared/i18n'
import type { TerminalSession, TunnelInfo } from '@shared/types'
import { api } from '../api/client'
import { t } from '../i18n/index.svelte'
import { isMac } from '../utils/platform'
import { toast } from './toast.svelte'

export interface TerminalTab {
  session: TerminalSession
  term: Terminal
  fit: FitAddon
  /** Sesi SSH sudah selesai; tab tetap terbuka supaya isinya masih bisa dibaca. */
  closed: boolean
}

const THEME = {
  background: '#050912',
  foreground: '#e4e4e7',
  cursor: '#00deb7',
  selectionBackground: '#00deb740',
  black: '#18181b',
  brightBlack: '#52525b'
}

const FONT_KEY = 'seasible.terminal.fontSize'
const FONT_DEFAULT = 13
const FONT_MIN = 9
const FONT_MAX = 28

function savedFontSize(): number {
  const value = Number(localStorage.getItem(FONT_KEY))
  return value >= FONT_MIN && value <= FONT_MAX ? value : FONT_DEFAULT
}

/** Pintasan keyboard terminal, ditampilkan sebagai bantuan di halaman Terminal. */
export const TERMINAL_SHORTCUTS: [string, string][] = isMac
  ? [
      ['⌘C', tk('Salin teks yang dipilih')],
      ['⌃C', tk('Hentikan perintah')],
      ['⌘V', tk('Tempel')],
      ['⌘A', tk('Pilih semua')],
      [tk('Klik kanan'), tk('Salin bila ada pilihan, selain itu tempel')],
      [tk('⌘+klik link'), tk('Buka link di browser')],
      [tk('⌥+seret'), tk('Pilih teks saat program memakai mouse (tmux, htop, vim)')],
      ['⌥← / ⌥→', tk('Pindah per kata')],
      ['⌘= / ⌘- / ⌘0', tk('Perbesar, perkecil, reset huruf')],
      ['⇧PageUp / PageDown', tk('Gulir riwayat layar')],
      [tk('Tombol lain'), tk('Diteruskan ke server: Tab, ⌃W/U/K/R/L/D/Z, panah, dll.')]
    ]
  : [
      ['Ctrl+Shift+C / Ctrl+Insert', tk('Salin teks yang dipilih')],
      [tk('Ctrl+C saat ada pilihan'), tk('Salin (tanpa pilihan: hentikan perintah)')],
      ['Ctrl+V / Ctrl+Shift+V / Shift+Insert', tk('Tempel')],
      [tk('Klik kanan'), tk('Salin bila ada pilihan, selain itu tempel')],
      [tk('Ctrl+klik link'), tk('Buka link di browser')],
      ['Ctrl+= / Ctrl+- / Ctrl+0', tk('Perbesar, perkecil, reset huruf (juga Ctrl+scroll)')],
      ['Shift+PageUp / PageDown', tk('Gulir riwayat layar')],
      [tk('Tombol lain'), tk('Diteruskan ke server: Tab, Ctrl+W/U/K/R/L/D/Z, Alt+B/F, panah, dll.')]
    ]

/**
 * Terminal yang terbuka disimpan di sini, bukan di komponen halaman, supaya sesi dan isinya
 * tetap ada saat pindah halaman lalu kembali.
 */
class TerminalStore {
  tabs = $state<TerminalTab[]>([])
  activeId = $state<string | null>(null)
  tunnels = $state<TunnelInfo[]>([])
  connecting = $state(false)
  fontSize = $state(savedFontSize())

  private connected = false
  /** Ketikan yang datang selagi clipboard dibaca; dikirim setelah teks tempelan supaya urutannya benar. */
  private readonly held = new Map<Terminal, string[]>()

  readonly active = $derived(this.tabs.find((t) => t.session.id === this.activeId) ?? null)

  /** Dengarkan event dari main process. Dipanggil sekali saat aplikasi dibuka. */
  connect(): () => void {
    if (this.connected) return () => undefined
    this.connected = true
    const offData = api.terminal.onData(({ id, data }) => this.find(id)?.term.write(data))
    const offExit = api.terminal.onExit(({ id, message }) => {
      const tab = this.find(id)
      if (!tab) return
      tab.closed = true
      tab.term.write(`\r\n\x1b[33m[seasible] ${message}\x1b[0m\r\n`)
    })
    const offTunnel = api.terminal.onTunnelClosed((id) => {
      this.tunnels = this.tunnels.filter((t) => t.id !== id)
    })
    void api.terminal.listTunnels().then((list) => (this.tunnels = list))
    return () => {
      offData()
      offExit()
      offTunnel()
      this.connected = false
    }
  }

  /** xterm dimuat saat terminal pertama dibuka, bukan saat aplikasi start. */
  private loadXterm(): Promise<
    [
      typeof import('@xterm/xterm'),
      typeof import('@xterm/addon-fit'),
      typeof import('@xterm/addon-unicode11'),
      typeof import('@xterm/addon-web-links')
    ]
  > {
    return Promise.all([
      import('@xterm/xterm'),
      import('@xterm/addon-fit'),
      import('@xterm/addon-unicode11'),
      import('@xterm/addon-web-links')
    ])
  }

  async open(hostId: string): Promise<void> {
    this.connecting = true
    let xterm: Awaited<ReturnType<TerminalStore['loadXterm']>>
    try {
      xterm = await this.loadXterm()
    } catch (error) {
      this.connecting = false
      throw error
    }
    const [{ Terminal }, { FitAddon }, { Unicode11Addon }, { WebLinksAddon }] = xterm
    const term = new Terminal({
      fontFamily: "'JetBrains Mono Variable', 'Cascadia Code', Consolas, monospace",
      fontSize: this.fontSize,
      lineHeight: 1.15,
      cursorBlink: true,
      scrollback: 5000,
      theme: THEME,
      // Dibutuhkan addon unicode11 supaya emoji dan simbol lebar tidak menggeser kolom.
      allowProposedApi: true,
      // Di banyak keyboard Mac, Option dipakai mengetik @ [ ] { } |.
      macOptionIsMeta: false,
      macOptionClickForcesSelection: true,
      rightClickSelectsWord: false
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.loadAddon(new Unicode11Addon())
    term.unicode.activeVersion = '11'
    // Ctrl+klik membuka link; klik biasa tetap untuk memilih teks. Di macOS Ctrl+klik adalah
    // klik kanan (tempel), jadi hanya ⌘.
    term.loadAddon(
      new WebLinksAddon((event, uri) => {
        if (event.metaKey || (event.ctrlKey && !isMac)) window.open(uri, '_blank')
      })
    )
    term.attachCustomKeyEventHandler((event) => this.handleKey(term, event))

    try {
      const session = await api.terminal.open(hostId, { cols: 120, rows: 32 })
      const tab: TerminalTab = { session, term, fit, closed: false }
      term.onData((data) => {
        const held = this.held.get(term)
        if (held) held.push(data)
        else if (!this.find(session.id)?.closed) void api.terminal.write(session.id, data)
      })
      term.onResize(({ cols, rows }) => {
        if (!this.find(session.id)?.closed) void api.terminal.resize(session.id, { cols, rows })
      })
      this.tabs.push(tab)
      this.activeId = session.id
    } catch (error) {
      term.dispose()
      throw error
    } finally {
      this.connecting = false
    }
  }

  /** Tutup sesi SSH dan buang tabnya. */
  async close(id: string): Promise<void> {
    const tab = this.find(id)
    if (!tab) return
    if (!tab.closed) await api.terminal.close(id).catch(() => undefined)
    tab.term.dispose()
    this.tabs = this.tabs.filter((t) => t.session.id !== id)
    if (this.activeId === id) this.activeId = this.tabs.at(-1)?.session.id ?? null
  }

  async becomeRoot(id: string): Promise<void> {
    const result = await api.terminal.becomeRoot(id)
    if (result === 'already-root') toast.info(t('Terminal ini sudah login sebagai root.'))
    this.find(id)?.term.focus()
  }

  async openTunnel(hostId: string, port: number): Promise<TunnelInfo> {
    const tunnel = await api.terminal.openTunnel(hostId, port)
    if (!this.tunnels.some((t) => t.id === tunnel.id)) this.tunnels.push(tunnel)
    return tunnel
  }

  async closeTunnel(id: string): Promise<void> {
    await api.terminal.closeTunnel(id)
    this.tunnels = this.tunnels.filter((t) => t.id !== id)
  }

  /** Salin teks yang dipilih. Mengembalikan false bila tidak ada pilihan. */
  copySelection(term: Terminal): boolean {
    // Seperti Windows Terminal: spasi di ujung baris dan baris kosong di akhir tidak ikut.
    const text = term
      .getSelection()
      .replace(/[ \t]+$/gm, '')
      .replace(/\s+$/, '')
    if (!text) {
      term.clearSelection()
      return false
    }
    void api.terminal.writeClipboard(text)
    term.clearSelection()
    return true
  }

  /** Tempel lewat xterm supaya bracketed paste (vim, Claude Code, dll.) tetap benar. */
  async paste(term: Terminal): Promise<void> {
    if (this.held.has(term)) return
    this.held.set(term, [])
    const text = await api.terminal.readClipboard().catch(() => '')
    const typed = this.held.get(term) ?? []
    this.held.delete(term)
    if (text) term.paste(text)
    for (const data of typed) term.input(data)
    term.focus()
  }

  /** Klik kanan seperti PuTTY dan Windows Terminal: salin bila ada pilihan, selain itu tempel. */
  contextAction(term: Terminal): void {
    if (!this.copySelection(term)) void this.paste(term)
  }

  zoom(step: number): void {
    const size = step === 0 ? FONT_DEFAULT : this.fontSize + step
    this.fontSize = Math.max(FONT_MIN, Math.min(FONT_MAX, size))
    localStorage.setItem(FONT_KEY, String(this.fontSize))
    for (const tab of this.tabs) {
      tab.term.options.fontSize = this.fontSize
      try {
        tab.fit.fit()
      } catch {
        // Terminal belum terlihat; diukur ulang saat ditampilkan.
      }
    }
  }

  /**
   * Hanya pintasan salin, tempel, dan ukuran huruf yang ditangani di sini (mengikuti Windows
   * Terminal). Tombol lain diteruskan apa adanya ke server, sama seperti klien SSH biasa.
   */
  private handleKey(term: Terminal, event: KeyboardEvent): boolean {
    if (event.type !== 'keydown') return true
    const mod = isMac ? event.metaKey : event.ctrlKey && !event.altKey
    const key = event.key.toLowerCase()
    const take = (action: () => void): false => {
      event.preventDefault()
      action()
      return false
    }

    if (mod && event.shiftKey && key === 'c') return take(() => this.copySelection(term))
    if (mod && !event.shiftKey && key === 'c' && term.hasSelection()) {
      return take(() => this.copySelection(term))
    }
    if (mod && key === 'insert') return take(() => this.copySelection(term))
    if ((mod && key === 'v') || (event.shiftKey && !event.ctrlKey && key === 'insert')) {
      return take(() => void this.paste(term))
    }
    if (mod && event.shiftKey && key === 'a') return take(() => term.selectAll())
    if (mod && (key === '=' || key === '+')) return take(() => this.zoom(1))
    if (mod && !event.shiftKey && key === '-') return take(() => this.zoom(-1))
    if (mod && !event.shiftKey && key === '0') return take(() => this.zoom(0))
    if (isMac && event.altKey && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
      // Seperti Terminal bawaan macOS; kode panah dari xterm tidak dikenali semua shell.
      if (key === 'arrowleft') return take(() => term.input('\x1bb'))
      if (key === 'arrowright') return take(() => term.input('\x1bf'))
    }
    return true
  }

  private find(id: string): TerminalTab | undefined {
    return this.tabs.find((t) => t.session.id === id)
  }
}

export const terminals = new TerminalStore()
