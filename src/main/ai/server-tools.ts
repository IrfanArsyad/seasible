import { posix } from 'node:path'
import { t } from '../app/locale'
import { pipeRoot, sq } from '../clone/remote'
import { LOCAL_PC } from './local-pc'
import {
  CRITICAL_FILE,
  cleanPath,
  DENIED,
  findHost,
  field,
  formatBytes,
  GUNZIP,
  GZIP,
  MAX_WRITE,
  open,
  OWNER,
  type ServerToolContext,
  type Side,
  sh,
  SYSTEM_AREA,
  SYSTEM_ROOTS
} from './server-shared'
import { runSqlTool } from './sql-tool'
import { uploadLocalFile } from './upload'

export { formatBytes, type ServerToolContext } from './server-shared'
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
      description: `Unggah satu file dari komputer pengguna (${LOCAL_PC.os}, misalnya ${LOCAL_PC.file}) ke server, berapa pun ukurannya. Dikirim ala torrent lewat SSH sebagai root: potongan 8 MB dikirim paralel dan dicek SHA-256-nya satu per satu, koneksi putus disambung ulang otomatis, dan bila tetap berhenti, panggil lagi dengan argumen yang sama untuk melanjutkan (potongan yang sudah ada tidak dikirim ulang). File tujuan baru muncul setelah SHA-256 seluruh file cocok. Butuh persetujuan pengguna. Cari dulu path-nya dengan list_local_files bila belum pasti. Untuk folder, minta pengguna mengompresnya jadi .zip/.tar.gz dulu.`,
      parameters: {
        type: 'object',
        properties: {
          local_path: {
            type: 'string',
            description: `Path lengkap file di komputer ini, misalnya ${LOCAL_PC.dump}.`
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

export async function runServerTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ServerToolContext
): Promise<string> {
  if (name === 'copy_files') return copyFiles(args, ctx)
  if (name === 'write_file') return writeFile(args, ctx)
  if (name === 'upload_local_file') return uploadLocalFile(args, ctx)
  if (name === 'sql_query') return runSqlTool(args, ctx)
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
  ctx.progress(t('Memeriksa {target}', { target: label }), 'running')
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
      ctx.progress(t('Sumber tidak ada: {path}', { path: `${source.name}:${from}` }), 'error')
      return `Sumber ${from} tidak ada di ${source.name}. Cek path dengan read_file atau run_command (ls).`
    }
    const [state, freeRaw] = dstInfo.stdout.trim().split('\n')
    if (state === 'file') {
      ctx.progress(t('Tujuan berupa file: {path}', { path: `${target.name}:${to}` }), 'error')
      return `Tujuan ${to} di ${target.name} adalah file, bukan folder. Pilih folder tujuan.`
    }
    const size = Number(sizeRaw) || 0
    const freeBytes = (Number(freeRaw) || 0) * 1024
    if (freeBytes && size > freeBytes * 0.95) {
      ctx.progress(t('Disk {host} tidak cukup', { host: target.name }), 'error')
      return `Disk ${target.name} tidak cukup: perlu sekitar ${formatBytes(size)}, tersedia ${formatBytes(freeBytes)}.`
    }
    const existing = Number(state.split(' ')[1] ?? 0)
    const reasons: string[] = []
    if (existing > 0)
      reasons.push(
        t('menimpa file bernama sama di {path} yang sudah berisi {n} item', {
          path: to,
          n: existing
        })
      )
    if (SYSTEM_AREA.test(`${to}/`)) reasons.push(t('menulis ke folder sistem'))

    const allowed = await ctx.approve({
      title: t('Salin file antar server'),
      command: [
        field(
          t('dari'),
          `${source.name}:${from} (${kind === 'dir' ? 'folder' : 'file'}, ${formatBytes(size)})`
        ),
        field(t('ke'), `${target.name}:${to}${state === 'none' ? ` ${t('(folder baru)')}` : ''}`),
        excludes.length ? field(t('kecuali'), excludes.join(', ')) : '',
        owner
          ? field(t('pemilik'), `${owner} (chown -R)`)
          : t('pemilik dan izin file mengikuti sumber')
      ]
        .filter(Boolean)
        .join('\n'),
      target: source.id === target.id ? source.name : `${source.name} → ${target.name}`,
      asRoot: true,
      reason: reasons.join(', ')
    })
    if (!allowed) {
      ctx.progress(t('Menyalin {target}', { target: label }), 'denied')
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

    ctx.progress(t('Menyalin {target}', { target: label }), 'running')
    const result = await pipeRoot(
      { client: src.client, command: sourceCmd, password: src.password },
      { client: dst.client, command: targetCmd, password: dst.password },
      {
        signal: ctx.signal,
        onBytes: (bytes) =>
          ctx.progress(
            t('Menyalin {target}', { target: `${label} · ${formatBytes(bytes)}` }),
            'running'
          )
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
    ctx.progress(
      t('Menyalin {target}', { target: `${label} · ${formatBytes(result.bytes)}` }),
      ok ? 'done' : 'error'
    )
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
    ctx.progress(t('Menyalin {target}', { target: label }), 'error')
    throw error
  } finally {
    for (const side of sides) side.client.end()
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

  const summary = t('Menulis {path} · {host}', { path, host: host.name })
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
      shown = `${t('(file baru, {n} baris)', { n: lines.length - 1 })}\n${lines.slice(0, 80).join('\n')}${lines.length > 81 ? '\n...' : ''}`
    } else if (head.startsWith('@@big')) {
      shown = t('(file lama besar, diganti seluruhnya)')
    } else {
      const old = out.slice(head.length + 1)
      shown = lineDiff(redactSecrets(old), content)
      if (old === content) {
        ctx.progress(summary, 'done')
        return `Isi ${path} sudah sama persis; tidak ada yang diubah.`
      }
    }

    const allowed = await ctx.approve({
      title: isNew ? t('Buat file di') : t('Ubah file di'),
      command: [
        `${real}${real !== path ? ` ${t('(dari {path})', { path })}` : ''}`,
        [mode && `mode ${mode}`, owner && `${t('pemilik')} ${owner}`].filter(Boolean).join(', '),
        shown
      ]
        .filter(Boolean)
        .join('\n'),
      target: host.name,
      asRoot: true,
      reason: CRITICAL_FILE.test(real)
        ? t('mengubah file sistem penting (SSH, sudo, jaringan, atau boot)')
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
