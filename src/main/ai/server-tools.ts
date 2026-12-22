import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { basename, posix } from 'node:path'
import { Transform } from 'node:stream'
import type { Client } from 'ssh2'
import type { Host } from '@shared/types'
import { pipeRoot, pushRoot, runRoot, sq } from '../clone/remote'
import { forbiddenLocalPath, localPath } from './local-files'
import type { InventoryService } from '../services/inventory.service'
import type { HostConnector } from '../ssh/host-connector'
import { forbiddenPath, redactSecrets } from './diagnostics'
import { lineDiff } from './line-diff'

/**
 * Tools asisten yang bekerja lewat SSH langsung dari komputer ini (bukan lewat Ansible):
 * menyalin file/folder antar server, mengunggah file dari komputer ini, dan menulis file
 * dengan backup otomatis.
 */
export const SERVER_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'copy_files',
      description:
        'Salin file atau folder dari satu server ke server lain (atau ke lokasi lain di server yang sama) lewat komputer ini; kedua server tidak perlu saling terhubung. Isi folder sumber masuk ke folder tujuan, pemilik dan izin file dipertahankan. Butuh persetujuan pengguna. Untuk memindahkan project/aplikasi antar server.',
      parameters: {
        type: 'object',
        properties: {
          source_host: { type: 'string', description: 'Nama host sumber di inventory.' },
          source_path: { type: 'string', description: 'Path absolut file atau folder sumber.' },
          target_host: { type: 'string', description: 'Nama host tujuan di inventory.' },
          target_path: {
            type: 'string',
            description:
              'Folder tujuan (path absolut). Isi folder sumber disalin ke dalamnya; file sumber diletakkan di dalamnya. Dibuat bila belum ada.'
          },
          exclude: {
            type: 'array',
            items: { type: 'string' },
            description:
              'Pola yang dilewati, misalnya ["node_modules", ".git", "vendor", "*.log"]. Kosongkan untuk menyalin semua.'
          },
          owner: {
            type: 'string',
            description:
              'Opsional: user:group pemilik hasil salinan di server tujuan (chown -R), misalnya "www-data:www-data".'
          }
        },
        required: ['source_host', 'source_path', 'target_host', 'target_path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'upload_local_file',
      description:
        'Unggah satu file dari komputer pengguna (Windows, misalnya D:\\backup\\db.sql.gz) ke server, berapa pun ukurannya. Dikirim langsung lewat SSH sebagai root, dicek ukuran dan SHA-256-nya; file setengah jadi tidak pernah tertinggal. Butuh persetujuan pengguna. Cari dulu path-nya dengan list_local_files bila belum pasti. Untuk folder, minta pengguna mengompresnya jadi .zip/.tar.gz dulu.',
      parameters: {
        type: 'object',
        properties: {
          local_path: {
            type: 'string',
            description:
              'Path lengkap file di komputer ini, misalnya D:\\lokasi-backup\\db_new.sql.gz.'
          },
          host: { type: 'string', description: 'Nama host tujuan di inventory.' },
          remote_path: {
            type: 'string',
            description:
              'Path absolut tujuan di server. Bila berupa folder (atau diakhiri /), file disimpan di dalamnya dengan nama yang sama. Folder dibuat bila belum ada.'
          },
          overwrite: {
            type: 'boolean',
            description:
              'Timpa file yang sudah ada di tujuan. Bawaan false (berhenti bila sudah ada).'
          },
          owner: { type: 'string', description: 'Opsional user:group pemilik file di server.' },
          mode: { type: 'string', description: 'Opsional, misalnya "0640". Bawaan 0644.' }
        },
        required: ['local_path', 'host', 'remote_path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description:
        'Tulis atau ganti isi satu file teks di server sebagai root, dengan backup otomatis (file.bak.TANGGAL) dan diff di kartu izin. Lebih aman daripada heredoc di run_command untuk config, .env, unit systemd, compose, atau site nginx. Symlink diikuti ke file aslinya. Butuh persetujuan pengguna. Setelahnya validasi config (nginx -t, dll).',
      parameters: {
        type: 'object',
        properties: {
          host: { type: 'string', description: 'Nama host di inventory.' },
          path: { type: 'string', description: 'Path absolut file.' },
          content: { type: 'string', description: 'Isi lengkap file yang baru.' },
          mode: {
            type: 'string',
            description: 'Opsional, misalnya "0644" atau "0600". Bawaan: izin file lama, atau 0644.'
          },
          owner: {
            type: 'string',
            description: 'Opsional user:group. Bawaan: pemilik file lama, atau root.'
          }
        },
        required: ['host', 'path', 'content']
      }
    }
  }
] as const

export interface ServerToolContext {
  inventory: InventoryService
  connector: HostConnector
  signal: AbortSignal
  /** Kartu izin; true bila disetujui. `reason` kosong = boleh otomatis di mode Otomatis. */
  approve(request: {
    title: string
    command: string
    target: string
    asRoot: boolean
    reason: string
  }): Promise<boolean>
  progress(summary: string, status: 'running' | 'done' | 'error' | 'denied'): void
  /** Folder di komputer ini yang tidak boleh diunggah (data rahasia Seasible). */
  privateDirs?: string[]
}

const DENIED = 'Pengguna MENOLAK aksi ini. Jangan ulangi; tanyakan atau tawarkan alternatif.'
const GZIP = '(command -v pigz >/dev/null 2>&1 && pigz -1 || gzip -1)'
const GUNZIP = '(command -v pigz >/dev/null 2>&1 && pigz -dc || gzip -dc)'
const MAX_WRITE = 512 * 1024
const OWNER = /^[a-z_][\w.-]*(:[a-z_][\w.-]*)?$/i
/** Folder sistem yang tidak boleh jadi tujuan salinan secara utuh. */
const SYSTEM_ROOTS =
  /^\/(bin|sbin|lib|lib32|lib64|libx32|usr|boot|proc|sys|dev|run|etc|var|opt|home|root|srv|tmp)?$/
const SYSTEM_AREA = /^\/(etc|usr|boot|bin|sbin|lib\w*|var\/lib)\//
const CRITICAL_FILE =
  /^\/etc\/(ssh\/|sudoers|fstab$|crypttab$|network\/|netplan\/|hosts$|resolv\.conf$|pam\.d\/|security\/|default\/grub$)|^\/boot\/|authorized_keys$/

export const formatBytes = (bytes: number): string => {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value.toFixed(value < 10 && unit ? 1 : 0)} ${units[unit]}`
}

function cleanPath(raw: unknown): string {
  const value = String(raw ?? '').trim()
  if (!value.startsWith('/') || /[\0\n\r]/.test(value))
    throw new Error(`Path harus absolut, misalnya /home/app. Diterima: "${value}".`)
  const path = posix.normalize(value)
  return path.length > 1 ? path.replace(/\/+$/, '') : path
}

interface Side {
  host: Host
  client: Client
  password: string | null
}

async function findHost(inventory: InventoryService, raw: unknown): Promise<Host> {
  const name = String(raw ?? '').trim()
  const hosts = await inventory.listHosts()
  const host = hosts.find((h) => h.name === name)
  if (!host)
    throw new Error(
      `Host "${name}" tidak ada di inventory. Yang ada: ${hosts.map((h) => h.name).join(', ') || '(kosong)'}`
    )
  if (host.disabled) throw new Error(`Host ${host.name} sedang nonaktif di Inventory.`)
  if (host.becomeMethod === 'su' && host.user !== 'root')
    throw new Error(
      `${host.name} memakai su untuk root; tool ini butuh login root atau sudo. Pakai run_command.`
    )
  return host
}

async function open(ctx: ServerToolContext, host: Host): Promise<Side> {
  const [client, password] = await Promise.all([
    ctx.connector.connect(host),
    ctx.inventory.sudoPasswordFor(host.id)
  ])
  return { host, client, password }
}

function sh(
  side: Side,
  command: string,
  ctx: ServerToolContext,
  options: { input?: string; full?: boolean } = {}
): ReturnType<typeof runRoot> {
  return runRoot(side.client, command, side.password, {
    timeoutMs: 180_000,
    signal: ctx.signal,
    input: options.input,
    fullStdout: options.full
  })
}

export async function runServerTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ServerToolContext
): Promise<string> {
  if (name === 'copy_files') return copyFiles(args, ctx)
  if (name === 'write_file') return writeFile(args, ctx)
  if (name === 'upload_local_file') return uploadLocalFile(args, ctx)
  return `Tool "${name}" tidak dikenal.`
}

/* ---------- copy_files ---------- */

async function copyFiles(args: Record<string, unknown>, ctx: ServerToolContext): Promise<string> {
  const source = await findHost(ctx.inventory, args.source_host)
  const target = await findHost(ctx.inventory, args.target_host)
  const from = cleanPath(args.source_path)
  const to = cleanPath(args.target_path)
  if (SYSTEM_ROOTS.test(to))
    return `Folder tujuan ${to} terlalu luas. Pilih folder yang lebih spesifik, misalnya /home/app atau /opt/app.`
  if (/^\/(proc|sys|dev|run)(\/|$)/.test(from)) return `Sumber ${from} bukan file biasa.`
  if (source.id === target.id && (to === from || to.startsWith(`${from}/`)))
    return 'Folder tujuan tidak boleh sama dengan sumber atau berada di dalamnya.'
  const excludes = (Array.isArray(args.exclude) ? args.exclude : [])
    .map((e) => String(e).trim())
    .filter((e) => e && !/[\0\n\r]/.test(e))
    .slice(0, 40)
  const owner = String(args.owner ?? '').trim()
  if (owner && !OWNER.test(owner)) return `Owner "${owner}" tidak valid. Contoh: www-data:www-data.`

  const label = `${source.name}:${from} → ${target.name}:${to}`
  ctx.progress(`Memeriksa ${label}`, 'running')
  const sides: Side[] = []
  try {
    const src = await open(ctx, source)
    sides.push(src)
    const dst = target.id === source.id ? src : await open(ctx, target)
    if (dst !== src) sides.push(dst)

    const ex = excludes.map((e) => `--exclude=${sq(e)}`).join(' ')
    const [srcInfo, dstInfo] = await Promise.all([
      sh(
        src,
        [
          `S=${sq(from)}`,
          'if [ ! -e "$S" ]; then echo missing; exit 0; fi',
          '[ -d "$S" ] && echo dir || echo file',
          `du -sb ${ex} "$S" 2>/dev/null | cut -f1`
        ].join('\n'),
        ctx
      ),
      sh(
        dst,
        [
          `T=${sq(to)}`,
          'if [ -d "$T" ]; then echo "dir $(ls -A "$T" | wc -l)"; elif [ -e "$T" ]; then echo file; else echo none; fi',
          'p="$T"; while [ ! -e "$p" ]; do p=$(dirname "$p"); done',
          `df -Pk "$p" | awk 'NR==2{print $4}'`
        ].join('\n'),
        ctx
      )
    ])
    const [kind, sizeRaw] = srcInfo.stdout.trim().split('\n')
    if (kind === 'missing') {
      ctx.progress(`Sumber tidak ada: ${source.name}:${from}`, 'error')
      return `Sumber ${from} tidak ada di ${source.name}. Cek path dengan read_file atau run_command (ls).`
    }
    const [state, freeRaw] = dstInfo.stdout.trim().split('\n')
    if (state === 'file') {
      ctx.progress(`Tujuan berupa file: ${target.name}:${to}`, 'error')
      return `Tujuan ${to} di ${target.name} adalah file, bukan folder. Pilih folder tujuan.`
    }
    const size = Number(sizeRaw) || 0
    const freeBytes = (Number(freeRaw) || 0) * 1024
    if (freeBytes && size > freeBytes * 0.95) {
      ctx.progress(`Disk ${target.name} tidak cukup`, 'error')
      return `Disk ${target.name} tidak cukup: perlu sekitar ${formatBytes(size)}, tersedia ${formatBytes(freeBytes)}.`
    }
    const existing = Number(state.split(' ')[1] ?? 0)
    const reasons: string[] = []
    if (existing > 0)
      reasons.push(`menimpa file bernama sama di ${to} yang sudah berisi ${existing} item`)
    if (SYSTEM_AREA.test(`${to}/`)) reasons.push('menulis ke folder sistem')

    const allowed = await ctx.approve({
      title: 'Salin file antar server',
      command: [
        `dari    ${source.name}:${from} (${kind === 'dir' ? 'folder' : 'file'}, ${formatBytes(size)})`,
        `ke      ${target.name}:${to}${state === 'none' ? ' (folder baru)' : ''}`,
        excludes.length ? `kecuali ${excludes.join(', ')}` : '',
        owner ? `pemilik ${owner} (chown -R)` : 'pemilik dan izin file mengikuti sumber'
      ]
        .filter(Boolean)
        .join('\n'),
      target: source.id === target.id ? source.name : `${source.name} → ${target.name}`,
      asRoot: true,
      reason: reasons.join(' dan ')
    })
    if (!allowed) {
      ctx.progress(`Salin ${label}`, 'denied')
      return DENIED
    }

    const sourceCmd = [
      `S=${sq(from)}`,
      'if [ -d "$S" ]; then cd "$S" || exit 1; set -- .; else cd "$(dirname "$S")" || exit 1; set -- "$(basename "$S")"; fi',
      `( tar -cpf - --ignore-failed-read --warning=no-file-changed --warning=no-file-removed ${ex} "$@"; echo "@@tar $?" >&2 ) | ${GZIP}`
    ].join('\n')
    const chownPath = kind === 'dir' ? to : posix.join(to, posix.basename(from))
    const targetCmd = [
      `mkdir -p ${sq(to)} && cd ${sq(to)} || exit 1`,
      `${GUNZIP} | tar -xpf - --keep-directory-symlink${state === 'none' ? '' : ' --no-overwrite-dir'}`,
      'echo "@@untar $?" >&2',
      owner ? `chown -R ${sq(owner)} ${sq(chownPath)} && echo "@@chown ok" >&2` : ''
    ]
      .filter(Boolean)
      .join('\n')

    ctx.progress(`Menyalin ${label}`, 'running')
    const result = await pipeRoot(
      { client: src.client, command: sourceCmd, password: src.password },
      { client: dst.client, command: targetCmd, password: dst.password },
      {
        signal: ctx.signal,
        onBytes: (bytes) => ctx.progress(`Menyalin ${label} · ${formatBytes(bytes)}`, 'running')
      }
    )
    const tarCode = Number(/@@tar (\d+)/.exec(result.source.stderr)?.[1] ?? -1)
    const untarCode = Number(/@@untar (\d+)/.exec(result.target.stderr)?.[1] ?? -1)
    const ok = tarCode <= 1 && tarCode >= 0 && untarCode === 0
    const check = await sh(
      dst,
      `du -sh ${sq(chownPath)} 2>/dev/null; ls -la ${sq(chownPath)} 2>/dev/null | head -n 25`,
      ctx
    ).catch(() => null)
    ctx.progress(`Salin ${label} · ${formatBytes(result.bytes)}`, ok ? 'done' : 'error')
    const noise = (text: string): string =>
      redactSecrets(
        text
          .split('\n')
          .filter((l) => l && !l.startsWith('@@'))
          .slice(-15)
          .join('\n')
      )
    return JSON.stringify({
      ok,
      copied_compressed: formatBytes(result.bytes),
      source_size: formatBytes(size),
      warning:
        tarCode === 1
          ? 'Beberapa file berubah saat dibaca (wajar di server yang berjalan).'
          : undefined,
      source_errors: noise(result.source.stderr) || undefined,
      target_errors: noise(result.target.stderr) || undefined,
      owner_changed: owner ? result.target.stderr.includes('@@chown ok') : undefined,
      target_listing: check ? redactSecrets(check.stdout.slice(-3000)) : undefined
    })
  } catch (error) {
    ctx.progress(`Salin ${label}`, 'error')
    throw error
  } finally {
    for (const side of sides) side.client.end()
  }
}

/* ---------- upload_local_file ---------- */

async function uploadLocalFile(
  args: Record<string, unknown>,
  ctx: ServerToolContext
): Promise<string> {
  const local = localPath(args.local_path)
  const forbidden = forbiddenLocalPath(local, ctx.privateDirs ?? [])
  if (forbidden) return `File ${local} tidak diunggah lewat asisten karena ${forbidden}.`
  const info = await stat(local).catch(() => null)
  if (!info) return `File ${local} tidak ada di komputer ini. Cek dengan list_local_files.`
  if (info.isDirectory())
    return `${local} adalah folder. Kompres dulu jadi satu file (.zip atau .tar.gz), lalu unggah file itu.`
  if (!info.isFile()) return `${local} bukan file biasa.`

  const host = await findHost(ctx.inventory, args.host)
  const rawRemote = String(args.remote_path ?? '').trim()
  const wantsDir = /\/$/.test(rawRemote)
  const remote = cleanPath(rawRemote)
  if (/^\/(proc|sys|dev|run)(\/|$)/.test(remote)) return `Tujuan ${remote} bukan lokasi file biasa.`
  const overwrite = args.overwrite === true
  const mode = String(args.mode ?? '').trim()
  if (mode && !/^[0-7]{3,4}$/.test(mode)) return `Mode "${mode}" tidak valid. Contoh: 0640.`
  const owner = String(args.owner ?? '').trim()
  if (owner && !OWNER.test(owner)) return `Owner "${owner}" tidak valid. Contoh: www-data:www-data.`

  const name = basename(local)
  const size = info.size
  let summary = `Unggah ${name} → ${host.name}`
  ctx.progress(`Memeriksa ${host.name}:${remote}`, 'running')
  const side = await open(ctx, host)
  try {
    // Tentukan path akhir, cek file lama dan ruang disk sebelum meminta izin.
    const probe = await sh(
      side,
      [
        `T=${sq(remote)}`,
        wantsDir ? 'D=1' : '[ -d "$T" ] && D=1 || D=0',
        `if [ "$D" = 1 ]; then F="$T/"${sq(name)}; else F="$T"; fi`,
        'echo "$F"',
        'if [ -d "$F" ]; then echo dir; elif [ -e "$F" ]; then echo "file $(stat -c %s "$F")"; else echo none; fi',
        'p=$(dirname "$F"); while [ ! -e "$p" ]; do p=$(dirname "$p"); done',
        `df -Pk "$p" | awk 'NR==2{print $4}'`
      ].join('\n'),
      ctx
    )
    const [finalPath = remote, state = 'none', freeRaw = '0'] = probe.stdout.trim().split('\n')
    summary = `Unggah ${name} → ${host.name}:${finalPath}`
    if (state === 'dir') {
      ctx.progress(summary, 'error')
      return `${finalPath} di ${host.name} adalah folder. Pakai path file atau folder lain.`
    }
    const existing = state.startsWith('file') ? Number(state.split(' ')[1] ?? 0) : null
    if (existing !== null && !overwrite) {
      ctx.progress(summary, 'error')
      return `${finalPath} sudah ada di ${host.name} (${formatBytes(existing)}). Tidak ditimpa. Pakai nama lain, atau ulangi dengan overwrite: true bila pengguna memang ingin menggantinya.`
    }
    const freeBytes = (Number(freeRaw) || 0) * 1024
    if (freeBytes && size > freeBytes * 0.95) {
      ctx.progress(`Disk ${host.name} tidak cukup`, 'error')
      return `Disk ${host.name} tidak cukup: file ${formatBytes(size)}, tersedia ${formatBytes(freeBytes)}.`
    }

    const reasons: string[] = []
    if (existing !== null) reasons.push(`menimpa file yang sudah ada (${formatBytes(existing)})`)
    if (SYSTEM_AREA.test(finalPath) || CRITICAL_FILE.test(finalPath))
      reasons.push('menulis ke folder sistem')
    const allowed = await ctx.approve({
      title: 'Unggah file dari komputer ini ke',
      command: [
        `dari    ${local} (${formatBytes(size)})`,
        `ke      ${host.name}:${finalPath}${existing !== null ? ' (ditimpa)' : ''}`,
        [mode && `mode ${mode}`, owner && `pemilik ${owner}`].filter(Boolean).join(', ')
      ]
        .filter(Boolean)
        .join('\n'),
      target: host.name,
      asRoot: true,
      reason: reasons.join(' dan ')
    })
    if (!allowed) {
      ctx.progress(summary, 'denied')
      return DENIED
    }

    // Tulis ke file sementara; pindahkan ke tujuan hanya bila ukurannya pas (tidak terputus).
    const script = [
      `f=${sq(finalPath)}`,
      'd=$(dirname "$f"); mkdir -p "$d" || exit 1',
      'tmp=$(mktemp "$d/.seasible-upload.XXXXXX") || exit 1',
      'cat > "$tmp" || { rm -f "$tmp"; exit 1; }',
      `if [ "$(stat -c %s "$tmp")" != ${size} ]; then rm -f "$tmp"; echo "@@short" >&2; exit 1; fi`,
      `chmod ${mode || '0644'} "$tmp"`,
      owner ? `chown ${sq(owner)} "$tmp" || { rm -f "$tmp"; exit 1; }` : '',
      'mv -f "$tmp" "$f" || { rm -f "$tmp"; exit 1; }',
      'echo "@@sha $(sha256sum "$f" 2>/dev/null | cut -d" " -f1)"',
      'ls -la "$f"'
    ]
      .filter(Boolean)
      .join('\n')

    const hash = createHash('sha256')
    const hasher = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        hash.update(chunk)
        callback(null, chunk)
      }
    })
    const input = createReadStream(local).on('error', (error) => hasher.destroy(error))
    input.pipe(hasher)
    const started = Date.now()
    const percent = (bytes: number): string =>
      size
        ? ` · ${formatBytes(bytes)} / ${formatBytes(size)} (${Math.floor((bytes / size) * 100)}%)`
        : ''
    ctx.progress(`${summary}${percent(0)}`, 'running')
    const result = await pushRoot(
      { client: side.client, command: script, password: side.password },
      hasher,
      {
        signal: ctx.signal,
        onBytes: (bytes) => ctx.progress(`${summary}${percent(bytes)}`, 'running')
      }
    )
    const localSha = hash.digest('hex')
    const remoteSha = /@@sha ([0-9a-f]{64})/.exec(result.target.stdout)?.[1]
    const ok = result.target.code === 0 && result.bytes === size
    const verified = ok && (!remoteSha || remoteSha === localSha)
    ctx.progress(`${summary} · ${formatBytes(size)}`, verified ? 'done' : 'error')
    if (!ok) {
      const why = result.target.stderr.includes('@@short')
        ? 'unggahan terputus sebelum selesai; file sementara sudah dihapus'
        : redactSecrets(result.target.stderr.slice(-1500)) || `kode keluar ${result.target.code}`
      return `Gagal mengunggah ${name}: ${why}.`
    }
    if (!verified)
      return `File terunggah tetapi SHA-256 berbeda (lokal ${localSha}, server ${remoteSha}). Jangan pakai file ini; unggah ulang.`
    const seconds = Math.max(1, (Date.now() - started) / 1000)
    return JSON.stringify({
      ok: true,
      path: finalPath,
      size: formatBytes(size),
      sha256: localSha,
      sha256_checked: Boolean(remoteSha),
      replaced: existing !== null,
      speed: `${formatBytes(size / seconds)}/detik`,
      file: result.target.stdout.split('\n').find((l) => l.startsWith('-'))
    })
  } catch (error) {
    ctx.progress(summary, 'error')
    throw error
  } finally {
    side.client.end()
  }
}

/* ---------- write_file ---------- */

async function writeFile(args: Record<string, unknown>, ctx: ServerToolContext): Promise<string> {
  const host = await findHost(ctx.inventory, args.host)
  const path = cleanPath(args.path)
  const forbidden = forbiddenPath(path)
  if (forbidden) return `File ini tidak ditulis lewat asisten karena ${forbidden}.`
  let content = String(args.content ?? '')
  if (Buffer.byteLength(content) > MAX_WRITE)
    return 'Isi terlalu besar (maksimal 512 KB). Untuk file besar, salin dengan copy_files.'
  // Nilai yang disensor (***) dari read_file tidak boleh ikut tertulis: rahasia asli akan hilang.
  if (/[=:]\s*["']?\*{3}/.test(content) || content.includes('*** (disensor)'))
    return 'Isi berisi *** (nilai rahasia yang disensor saat dibaca). Menulis ulang file ini akan menghapus rahasia aslinya. Ubah baris tertentu saja dengan sed lewat run_command, atau minta pengguna mengisi nilainya sendiri.'
  if (content && !content.endsWith('\n')) content += '\n'
  const mode = String(args.mode ?? '').trim()
  if (mode && !/^[0-7]{3,4}$/.test(mode)) return `Mode "${mode}" tidak valid. Contoh: 0644.`
  const owner = String(args.owner ?? '').trim()
  if (owner && !OWNER.test(owner)) return `Owner "${owner}" tidak valid. Contoh: www-data:www-data.`

  const summary = `Menulis ${path} · ${host.name}`
  ctx.progress(summary, 'running')
  const side = await open(ctx, host)
  try {
    const current = await sh(
      side,
      [
        `f=${sq(path)}`,
        '[ -e "$f" ] && f=$(readlink -f -- "$f")',
        'if [ -d "$f" ]; then echo "@@dir"; exit 0; fi',
        'if [ ! -e "$f" ]; then echo "@@new $f"; exit 0; fi',
        `if [ "$(stat -c %s "$f")" -gt ${MAX_WRITE} ]; then echo "@@big $f"; exit 0; fi`,
        'if [ -s "$f" ] && ! grep -Iq . "$f"; then echo "@@binary"; exit 0; fi',
        'echo "@@file $f $(stat -c \'%a %U:%G\' "$f")"',
        'cat "$f"'
      ].join('\n'),
      ctx,
      { full: true }
    )
    const out = current.stdout
    const head = out.split('\n', 1)[0]
    if (head === '@@dir') {
      ctx.progress(summary, 'error')
      return `${path} adalah folder, bukan file.`
    }
    if (head === '@@binary') {
      ctx.progress(summary, 'error')
      return `${path} adalah file biner; tidak ditulis ulang.`
    }
    const real = head.split(' ')[1] ?? path
    const isNew = head.startsWith('@@new')
    let shown: string
    if (isNew) {
      const lines = content.split('\n')
      shown = `(file baru, ${lines.length - 1} baris)\n${lines.slice(0, 80).join('\n')}${lines.length > 81 ? '\n...' : ''}`
    } else if (head.startsWith('@@big')) {
      shown = '(file lama besar, diganti seluruhnya)'
    } else {
      const old = out.slice(head.length + 1)
      shown = lineDiff(redactSecrets(old), content)
      if (old === content) {
        ctx.progress(summary, 'done')
        return `Isi ${path} sudah sama persis; tidak ada yang diubah.`
      }
    }

    const allowed = await ctx.approve({
      title: isNew ? 'Buat file' : 'Ubah file',
      command: [
        `${real}${real !== path ? ` (dari ${path})` : ''}`,
        [mode && `mode ${mode}`, owner && `pemilik ${owner}`].filter(Boolean).join(', '),
        shown
      ]
        .filter(Boolean)
        .join('\n'),
      target: host.name,
      asRoot: true,
      reason: CRITICAL_FILE.test(real)
        ? 'mengubah file sistem penting (SSH, sudo, jaringan, atau boot)'
        : ''
    })
    if (!allowed) {
      ctx.progress(summary, 'denied')
      return DENIED
    }

    const script = [
      `f=${sq(real)}`,
      'd=$(dirname "$f"); mkdir -p "$d" || exit 1',
      'b=""',
      'if [ -f "$f" ]; then b="$f.bak.$(date +%F-%H%M%S)"; cp -a "$f" "$b" || exit 1; fi',
      'tmp=$(mktemp "$d/.seasible.XXXXXX") || exit 1',
      'cat > "$tmp" || { rm -f "$tmp"; exit 1; }',
      'if [ -f "$f" ]; then chmod --reference="$f" "$tmp"; chown --reference="$f" "$tmp"; else chmod 0644 "$tmp"; fi',
      mode ? `chmod ${mode} "$tmp"` : '',
      owner ? `chown ${sq(owner)} "$tmp" || { rm -f "$tmp"; exit 1; }` : '',
      'mv -f "$tmp" "$f" || { rm -f "$tmp"; exit 1; }',
      'echo "@@ok $b"',
      'ls -la "$f"'
    ]
      .filter(Boolean)
      .join('\n')
    const result = await sh(side, script, ctx, { input: content })
    const done = /@@ok ?(\S*)/.exec(result.stdout)
    ctx.progress(summary, done ? 'done' : 'error')
    if (!done)
      return `Gagal menulis ${real}: ${redactSecrets((result.stderr || result.stdout).slice(-1500))}`
    return JSON.stringify({
      ok: true,
      path: real,
      created: isNew,
      backup: done[1] || undefined,
      file: result.stdout.split('\n').find((l) => l.startsWith('-')),
      next: 'Validasi config sebelum reload (nginx -t, systemctl daemon-reload, docker compose config, dll).'
    })
  } catch (error) {
    ctx.progress(summary, 'error')
    throw error
  } finally {
    side.client.end()
  }
}
