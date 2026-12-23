import { createHash } from 'node:crypto'
import { posix } from 'node:path'
import type { RemoteFile, RemoteFileType } from '@shared/types'
import { runRoot, sq } from '../clone/remote'
import { t } from '../app/locale'
import type { Session } from './chunks'

/**
 * Operasi file di server untuk File Manager, lewat perintah shell (root bila tersedia, kalau
 * tidak sebagai user login). Daftar isi folder memakai `find -printf` GNU dengan pemisah NUL,
 * jadi nama file berisi spasi, tab, atau baris baru tetap terbaca benar.
 */

/** Batas isi folder yang ditampilkan; sisanya dipotong supaya aplikasi tetap ringan. */
export const MAX_ENTRIES = 5000
/** Batas data daftar isi folder yang dikirim server; cukup untuk MAX_ENTRIES nama panjang. */
const MAX_LISTING_BYTES = 4 * 1024 * 1024
const LISTING_END = '@@end'
/** Batas ukuran file teks yang bisa dibuka di editor. */
export const MAX_TEXT = 1024 * 1024

/** Folder sistem yang tidak boleh dihapus atau diganti nama secara utuh. */
const PROTECTED =
  /^\/(bin|boot|dev|etc|home|lib|lib32|lib64|libx32|media|mnt|opt|proc|root|run|sbin|srv|sys|tmp|usr|var|var\/lib|var\/log|usr\/local|usr\/bin|usr\/lib|usr\/sbin|etc\/ssh)?$/

/**
 * Path absolut yang dinormalkan. Sengaja tidak di-trim: `backup ` (spasi di ujung) dan `backup`
 * adalah dua item berbeda, jadi merapikannya bisa menghapus folder yang salah.
 */
export function cleanRemotePath(raw: unknown): string {
  const value = String(raw ?? '')
  // Byte yang bukan UTF-8 sudah berubah jadi � saat dibaca, jadi path aslinya tidak diketahui.
  if (value.includes(BAD_CHAR))
    throw new Error(
      t('Nama ini tidak memakai UTF-8, jadi belum bisa diolah di sini. Pakai Terminal.')
    )
  if (!value.startsWith('/') || value.includes('\0'))
    throw new Error(t('Path harus absolut, misalnya /home/app.'))
  const path = posix.normalize(value)
  return path.length > 1 ? path.replace(/\/+$/, '') : path
}

const BAD_CHAR = '\ufffd'

export const isProtectedPath = (path: string): boolean => PROTECTED.test(path)

/** Nama file/folder baru: satu komponen path, tanpa `/`. */
export function cleanName(raw: unknown): string {
  const name = String(raw ?? '').trim()
  if (!name || name === '.' || name === '..' || /[/\0\n\r]/.test(name))
    throw new Error(t('Nama tidak valid. Jangan pakai / atau baris baru.'))
  if (name.length > 255) throw new Error(t('Nama terlalu panjang (maksimal 255 karakter).'))
  return name
}

const TYPES: Record<string, RemoteFileType> = { f: 'file', d: 'dir', l: 'link' }

export interface ParsedListing {
  status: 'ok' | 'missing' | 'notdir' | 'denied' | 'nofind'
  /** Folder yang dibaca (folder home bila diminta tanpa path). */
  path: string
  user: string
  home: string
  entries: RemoteFile[]
  truncated: boolean
}

/**
 * Baca hasil skrip `listScript`: baris kepala `@@key value`, lalu `@@entries`, lalu entri
 * dipisah NUL: `tipe\ttipe-tujuan\tukuran\twaktu\tmode\tuser\tgroup\tnama\ttujuan-link`.
 * Path dari server hanya dipakai bila `requested` null (folder home).
 */
export function parseListing(stdout: string, requested: string | null): ParsedListing {
  const marker = stdout.indexOf('@@entries\n')
  const head = marker === -1 ? stdout : stdout.slice(0, marker)
  const body = marker === -1 ? '' : stdout.slice(marker + '@@entries\n'.length)
  const info = new Map<string, string>()
  for (const line of head.split('\n')) {
    const match = /^@@(\w+) ?(.*)$/.exec(line)
    if (match) info.set(match[1], match[2])
  }
  const status =
    (['missing', 'notdir', 'denied', 'nofind'] as const).find((s) => info.has(s)) ?? 'ok'
  const dir = requested ?? (info.get('path') || '/')
  const records = body.split('\0').filter((r) => r.length > 0 && r !== LISTING_END)
  const entries: RemoteFile[] = []
  for (const [index, record] of records.slice(0, MAX_ENTRIES).entries()) {
    const parts = record.split('\t')
    if (parts.length < 9) continue
    const [y, Y, size, time, mode, owner, group, ...rest] = parts
    // Nama bisa berisi tab: ambil semuanya kecuali kolom terakhir (tujuan link).
    const linkTo = rest.pop() ?? ''
    const name = rest.join('\t')
    if (!name || name === '.' || name === '..') continue
    const type = TYPES[y] ?? 'other'
    const path = dir === '/' ? `/${name}` : `${dir}/${name}`
    const unsupported = path.includes(BAD_CHAR)
    const modified = Math.round((Number(time) || 0) * 1000)
    const entry: RemoteFile = {
      name,
      // Dua nama bukan UTF-8 bisa tampil sama: NUL + nomor membuatnya unik dan pasti ditolak
      // `cleanRemotePath`.
      path: unsupported ? `${path}\0${index}` : path,
      type,
      size: Number(size) || 0,
      // Waktu di luar jangkauan Date (disk rusak) tidak boleh menggagalkan tampilan.
      modified: Math.abs(modified) <= 8.64e15 ? modified : 0,
      mode: mode.padStart(3, '0'),
      owner,
      group
    }
    if (unsupported) entry.unsupported = true
    if (type === 'link') {
      entry.linkTo = linkTo
      entry.target = Y === 'N' || Y === 'L' ? 'broken' : (TYPES[Y] ?? 'other')
    }
    entries.push(entry)
  }
  return {
    status,
    path: dir,
    user: info.get('user') ?? '',
    home: info.get('home') ?? '',
    entries,
    truncated: records.length > MAX_ENTRIES
  }
}

/** `dir` null: folder home user login (atau `/` bila tidak ada). */
export function listScript(dir: string | null): string {
  return [
    'U="${SUDO_USER:-$(id -un)}"',
    'H="$(getent passwd "$U" | cut -d: -f6)"',
    // printf, bukan echo: echo milik dash mengartikan \n dan \c di dalam nama.
    'printf \'@@user %s\\n@@home %s\\n\' "$U" "$H"',
    dir === null ? 'D="${H:-/}"; [ -d "$D" ] || D=/' : `D=${sq(dir)}`,
    'printf \'@@path %s\\n\' "$D"',
    // Folder di dalam induk yang tidak boleh dimasuki terlihat seperti tidak ada.
    'if [ ! -e "$D" ]; then p=$D; while [ ! -e "$p" ]; do p=$(dirname "$p"); done; if [ -x "$p" ]; then echo "@@missing"; else echo "@@denied"; fi; exit 0; fi',
    'if [ ! -d "$D" ]; then echo "@@notdir"; exit 0; fi',
    'if ! cd "$D" 2>/dev/null || ! [ -r . ]; then echo "@@denied"; exit 0; fi',
    `if ! find . -maxdepth 0 -printf '' 2>/dev/null; then echo "@@nofind"; exit 0; fi`,
    'echo "@@entries"',
    `find . -mindepth 1 -maxdepth 1 -printf '%y\\t%Y\\t%s\\t%T@\\t%m\\t%u\\t%g\\t%f\\t%l\\0' 2>/dev/null | head -c ${MAX_LISTING_BYTES}`,
    // Penanda akhir: tanpa ini daftar terpotong karena koneksi putus.
    `printf '\\0${LISTING_END}'`
  ].join('\n')
}

const run = (
  session: Session,
  command: string,
  options: { input?: string; full?: boolean; timeoutMs?: number } = {}
): ReturnType<typeof runRoot> =>
  runRoot(session.client, command, session.password, {
    timeoutMs: options.timeoutMs ?? 60_000,
    asRoot: session.asRoot,
    input: options.input,
    fullStdout: options.full
  })

/** Perintah sampai di server tetapi gagal; pesannya dari server, jadi bukan tanda koneksi putus. */
export class RemoteCommandError extends Error {}

/** Pesan galat dari stderr perintah yang gagal, tanpa baris kosong. */
const failure = (stderr: string, fallback: string): Error =>
  new RemoteCommandError(stderr.trim().split('\n').filter(Boolean).slice(-3).join(' ') || fallback)

/**
 * Pasang pemilik dan mode `$from` ke `$to`. Memakai stat, bukan `--reference`: chown dan chmod
 * BusyBox (Alpine) tidak punya opsi itu. chown lebih dulu karena bisa menghapus bit setuid.
 */
export const copyOwner = (from: string, to: string): string =>
  `O=$(stat -c %u:%g -- ${from}) && { chown "$O" ${to} 2>/dev/null || chgrp "\${O#*:}" ${to} 2>/dev/null || true; }`
export const copyMode = (from: string, to: string): string =>
  `M=$(stat -c %a -- ${from}) && { chmod "$M" ${to} 2>/dev/null || true; }`

/** Koneksi putus di tengah operasi; aman diulang dengan koneksi baru. */
export class ConnectionLostError extends Error {}

export async function listDir(session: Session, dir: string | null): Promise<ParsedListing> {
  const result = await run(session, listScript(dir), { full: true, timeoutMs: 90_000 })
  const listing = parseListing(result.stdout, dir)
  if (listing.status === 'ok' && !result.stdout.endsWith(`\0${LISTING_END}`))
    throw new ConnectionLostError(t('Koneksi terputus saat membaca folder. Coba lagi.'))
  if (listing.status === 'nofind')
    throw new Error(
      t('Server ini tidak punya GNU find, jadi isinya tidak bisa ditampilkan. Pasang findutils.')
    )
  return listing
}

/**
 * Tolak folder sistem, juga yang dicapai lewat symlink (misalnya `/srv/host/etc` dengan
 * `/srv/host` → `/`): folder induk dibaca lokasi aslinya di server.
 */
async function refuseProtected(
  session: Session,
  paths: string[],
  refuse: (path: string) => Error
): Promise<void> {
  const blocked = paths.find(isProtectedPath)
  if (blocked) throw refuse(blocked)
  const parents = [...new Set(paths.map((p) => posix.dirname(p)))]
  const result = await run(
    session,
    [...parents.map((p) => `printf '%s\\0' "$(readlink -f -- ${sq(p)})"`), "printf '@@end'"].join(
      '\n'
    ),
    { full: true }
  )
  const real = result.stdout.split('\0')
  if (real.pop() !== '@@end')
    throw new ConnectionLostError(t('Koneksi terputus saat membaca folder. Coba lagi.'))
  const resolved = new Map(parents.map((p, i) => [p, real[i]]))
  for (const path of paths) {
    const parent = resolved.get(posix.dirname(path))
    if (!parent) throw new RemoteCommandError(t('{path} tidak ditemukan di server.', { path }))
    if (isProtectedPath(posix.join(parent, posix.basename(path)))) throw refuse(path)
  }
}

export async function makeDir(session: Session, path: string): Promise<void> {
  const result = await run(
    session,
    [
      `P=${sq(path)}`,
      'if [ -e "$P" ]; then echo "@@exists"; exit 0; fi',
      'mkdir -- "$P" || exit 1',
      // Sebagai root, folder baru ikut pemilik folder induknya (bukan root).
      session.asRoot ? copyOwner(sq(posix.dirname(path)), '"$P"') : ':',
      'echo "@@ok"'
    ].join('\n')
  )
  if (result.stdout.includes('@@exists'))
    throw new Error(t('{name} sudah ada.', { name: posix.basename(path) }))
  if (!result.stdout.includes('@@ok')) throw failure(result.stderr, t('Folder tidak bisa dibuat.'))
}

export async function renamePath(session: Session, from: string, to: string): Promise<void> {
  await refuseProtected(
    session,
    [from],
    (path) => new Error(t('{path} adalah folder sistem dan tidak boleh diganti nama.', { path }))
  )
  const result = await run(
    session,
    [
      `A=${sq(from)}; B=${sq(to)}`,
      'if [ -e "$B" ] || [ -L "$B" ]; then echo "@@exists"; exit 0; fi',
      'mv -- "$A" "$B" || exit 1',
      'echo "@@ok"'
    ].join('\n')
  )
  if (result.stdout.includes('@@exists'))
    throw new Error(t('{name} sudah ada.', { name: posix.basename(to) }))
  if (!result.stdout.includes('@@ok')) throw failure(result.stderr, t('Gagal mengganti nama.'))
}

/** Hapus daftar path (base64, dipisah NUL) dari stdin, hanya bila panjangnya persis `length`. */
export const removeScript = (length: number): string =>
  [
    'command -v base64 >/dev/null || { echo "base64: not found" >&2; exit 1; }',
    'L=$(cat)',
    `[ "\${#L}" = ${length} ] || { echo "@@short"; exit 1; }`,
    'printf %s "$L" | base64 -d | xargs -0 rm -rf -- && echo "@@ok"'
  ].join('\n')

export async function removePaths(session: Session, paths: string[]): Promise<void> {
  if (!paths.length) return
  await refuseProtected(
    session,
    paths,
    (path) => new Error(t('{path} adalah folder sistem dan tidak boleh dihapus.', { path }))
  )
  // Lewat stdin, bukan argumen: ribuan path melebihi batas panjang satu argumen shell (128 KB).
  // Panjangnya dicek dulu: bila koneksi putus di tengah daftar, path terakhir yang terpotong bisa
  // berupa folder induk, jadi daftar yang tidak utuh tidak boleh dijalankan sama sekali.
  const list = Buffer.from(paths.map((p) => `${p}\0`).join('')).toString('base64')
  const result = await run(session, removeScript(list.length), {
    input: list,
    timeoutMs: 30 * 60_000
  })
  if (result.stdout.includes('@@ok')) return
  if (result.stdout.includes('@@short'))
    throw new ConnectionLostError(t('Koneksi terputus sebelum penghapusan dimulai. Coba lagi.'))
  // Sengaja bukan ConnectionLostError: rm bisa masih berjalan, jadi tidak diulang otomatis.
  if (result.code === -1 && !result.stderr.trim())
    throw new RemoteCommandError(
      t(
        'Koneksi terputus saat menghapus. Penghapusan mungkin masih berjalan di server; muat ulang folder ini sebentar lagi.'
      )
    )
  throw failure(result.stderr, t('Gagal menghapus.'))
}

export interface TextFile {
  content: string
  size: number
  /** Waktu ubah (detik epoch), untuk mendeteksi file diubah orang lain saat disunting. */
  mtime: number
}

export async function readText(session: Session, path: string): Promise<TextFile> {
  const result = await run(
    session,
    [
      `F=${sq(path)}`,
      'if [ ! -f "$F" ]; then echo "@@notfile"; exit 0; fi',
      'if [ ! -r "$F" ]; then echo "@@denied"; exit 0; fi',
      `S=$(stat -c '%s %Y' -- "$F")`,
      'echo "@@stat $S"',
      `if [ "\${S%% *}" -gt ${MAX_TEXT} ]; then echo "@@big"; exit 0; fi`,
      'echo "@@content"',
      // Dibatasi ukuran tadi, supaya log yang sedang ditulis tidak terbaca setengah baris.
      // Ukuran 0: file kosong atau file semu seperti di /proc.
      `N="\${S%% *}"; [ "$N" -gt 0 ] || N=${MAX_TEXT}`,
      'head -c "$N" -- "$F"',
      // Penanda akhir membuktikan isinya utuh; checksum untuk mengenali byte yang bukan UTF-8.
      `printf '\\0@@end %s' "$(head -c "$N" -- "$F" | sha256sum | cut -d' ' -f1)"`
    ].join('\n'),
    { full: true }
  )
  const out = result.stdout
  // Penanda hanya dicari di kepala: isi file sendiri boleh memuat teks yang sama.
  const marker = out.indexOf('@@content\n')
  const head = marker === -1 ? out : out.slice(0, marker)
  if (head.startsWith('@@notfile')) throw new Error(t('{path} bukan file biasa.', { path }))
  if (head.startsWith('@@denied')) throw new Error(t('Tidak punya izin membaca {path}.', { path }))
  const stat = /^@@stat (\d+) (\d+)/m.exec(head)
  if (!stat) throw failure(result.stderr, t('Gagal membaca file.'))
  if (head.includes('@@big'))
    throw new Error(
      t('File terlalu besar untuk disunting di sini (maksimal 1 MB). Unduh untuk membukanya.')
    )
  const end = /\0@@end (\S*)$/.exec(out)
  if (marker === -1 || !end) throw new ConnectionLostError(t('Gagal membaca file.'))
  const content = out.slice(marker + '@@content\n'.length, end.index)
  if (content.includes('\0'))
    throw new Error(t('Ini file biner, bukan teks. Unduh untuk membukanya.'))
  // Byte yang bukan UTF-8 berubah jadi � saat dibaca, jadi menyimpannya akan merusak file.
  if (content.includes(BAD_CHAR) && createHash('sha256').update(content).digest('hex') !== end[1])
    throw new Error(
      t('File ini tidak memakai UTF-8, jadi menyuntingnya di sini bisa merusaknya. Unduh saja.')
    )
  // Ukuran sebenarnya: file semu di /sys mengaku 4096 byte padahal isinya beberapa huruf.
  return { content, size: Buffer.byteLength(content), mtime: Number(stat[2]) }
}

/** File diubah orang lain di server sejak dibuka di editor. */
export class FileChangedError extends Error {}

/**
 * Simpan teks ke file. Ditulis ke file sementara lalu dipindah, jadi file tidak pernah setengah
 * tertulis; mode, pemilik, dan ACL file lama dipertahankan, dan symlink diikuti (yang ditulis
 * file aslinya). Bila pemiliknya tidak bisa dipertahankan (login tanpa root), isinya ditulis
 * langsung ke file lama supaya aplikasi lain tidak kehilangan akses. Bila `expectedMtime` diisi dan file sudah diubah orang lain sejak dibuka,
 * penyimpanan ditolak.
 */
export async function writeText(
  session: Session,
  path: string,
  content: string,
  expectedMtime?: number
): Promise<TextFile> {
  // `$(dirname …)` dan `$(readlink …)` membuang baris baru di ujung nama.
  if (/[\n\r]/.test(path))
    throw new Error(t('Nama berisi baris baru; ganti namanya dulu sebelum menyunting.'))
  const result = await run(
    session,
    [
      `F=${sq(path)}`,
      // Symlink (mis. sites-enabled/site.conf): tulis ke file aslinya, linknya tetap ada.
      'if [ -L "$F" ]; then R=$(readlink -f -- "$F") && [ -n "$R" ] && F=$R; fi',
      expectedMtime !== undefined
        ? `if [ -e "$F" ] && [ "$(stat -c %Y -- "$F")" != ${Math.trunc(expectedMtime)} ]; then echo "@@changed"; exit 0; fi`
        : ':',
      // Nama acak dan mode 0600: isinya tidak terbaca user lain, dan tidak bisa dijebak symlink.
      'if T=$(mktemp "$(dirname "$F")/.seasible-XXXXXXXX" 2>/dev/null); then DIRECT=0',
      // Folder tidak bisa ditulisi, tetapi filenya bisa: tulis langsung ke file itu.
      'elif [ -w "$F" ] && T=$(mktemp); then DIRECT=1',
      'else echo "$(dirname "$F"): Permission denied" >&2; exit 1; fi',
      `cat > "$T" && [ "$(stat -c %s -- "$T")" = ${Buffer.byteLength(content)} ] || { rm -f "$T"; echo "@@short"; exit 1; }`,
      'if [ "$DIRECT" = 0 ] && [ -e "$F" ]; then',
      `  ${copyOwner('"$F"', '"$T"')}`,
      `  ${copyMode('"$F"', '"$T"')}`,
      '  A=$(ls -ld -- "$F" | cut -c11)',
      `  if [ -w "$F" ] && { [ "$A" = + ] || [ "$(stat -c '%u:%g %a' -- "$T")" != "$O $M" ]; }; then DIRECT=1; fi`,
      'elif [ "$DIRECT" = 0 ]; then',
      '  chmod 0644 "$T"',
      session.asRoot ? `  ${copyOwner('"$(dirname "$F")"', '"$T"')}` : '  :',
      'fi',
      'if [ "$DIRECT" = 1 ]; then',
      // Gagal di tengah (mis. disk penuh): salinan utuhnya disisakan, jangan sampai hilang.
      '  cat "$T" > "$F" || { echo "$F: write failed, a full copy is kept in $T" >&2; exit 1; }',
      '  rm -f "$T"',
      '  echo "@@ok $(stat -c \'%s %Y\' -- "$F")"; exit 0',
      'fi',
      'mv -f "$T" "$F" || { rm -f "$T"; exit 1; }',
      `echo "@@ok $(stat -c '%s %Y' -- "$F")"`
    ].join('\n'),
    { input: content }
  )
  if (result.stdout.includes('@@changed'))
    throw new FileChangedError(
      t(
        'File ini sudah diubah di server sejak dibuka. Muat ulang dulu supaya perubahan itu tidak tertimpa.'
      )
    )
  const ok = /@@ok (\d+) (\d+)/.exec(result.stdout)
  if (!ok) throw failure(result.stderr, t('Gagal menyimpan file.'))
  return { content, size: Number(ok[1]), mtime: Number(ok[2]) }
}
