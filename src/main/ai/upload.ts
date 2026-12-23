import { stat } from 'node:fs/promises'
import { basename } from 'node:path'
import { t } from '../app/locale'
import { NoRootError } from '../clone/remote'
import { planChunks, stageName } from '../files/chunks'
import { probeUpload, sendFile } from '../files/upload'
import { forbiddenRealPath, localPath, macDenied } from './local-files'
import {
  CRITICAL_FILE,
  cleanPath,
  DENIED,
  field,
  findHost,
  formatBytes,
  open,
  OWNER,
  type ServerToolContext,
  type Side,
  SYSTEM_AREA
} from './server-shared'

/**
 * Tool asisten `upload_local_file`: unggah file dari komputer ini ke server lewat mesin unggah
 * ala torrent di `files/upload.ts` (potongan 8 MB, cek SHA-256, sambung ulang otomatis, bisa
 * dilanjutkan). Di sini hanya validasi, kartu izin, dan ringkasan untuk asisten.
 */

export async function uploadLocalFile(
  args: Record<string, unknown>,
  ctx: ServerToolContext
): Promise<string> {
  const local = localPath(args.local_path)
  const forbidden = await forbiddenRealPath(local, ctx.privateDirs ?? [])
  if (forbidden) return `File ${local} tidak diunggah lewat asisten karena ${forbidden}.`
  const info = await stat(local).catch(() => null)
  if (!info)
    return (
      (await macDenied(local)) ??
      `File ${local} tidak ada di komputer ini. Cek dengan list_local_files.`
    )
  if (info.isDirectory())
    return `${local} adalah folder. Kompres dulu jadi satu file (.zip atau .tar.gz), lalu unggah file itu.`
  if (!info.isFile()) return `${local} bukan file biasa.`
  const denied = await macDenied(local)
  if (denied) return denied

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
  const chunks = planChunks(size)
  const stage = stageName(local, size, info.mtimeMs)
  let summary = t('Mengunggah {name} → {target}', { name, target: host.name })
  ctx.progress(t('Memeriksa {target}', { target: `${host.name}:${remote}` }), 'running')

  const side: Side = await open(ctx, host)
  const session = { client: side.client, password: side.password, asRoot: true }
  let sent = false
  try {
    const plan = await probeUpload(session, {
      name,
      remote,
      wantsDir,
      size,
      stage,
      signal: ctx.signal
    })
    const { finalPath, existing, resumedBytes } = plan
    summary = t('Mengunggah {name} → {target}', { name, target: `${host.name}:${finalPath}` })

    if (plan.isDir) {
      ctx.progress(summary, 'error')
      return `${finalPath} di ${host.name} adalah folder. Pakai path file atau folder lain.`
    }
    if (existing !== null && !overwrite) {
      ctx.progress(summary, 'error')
      return `${finalPath} sudah ada di ${host.name} (${formatBytes(existing)}). Tidak ditimpa. Pakai nama lain, atau ulangi dengan overwrite: true bila pengguna memang ingin menggantinya.`
    }
    const needed = size - resumedBytes
    if (plan.freeBytes && needed > plan.freeBytes * 0.95) {
      ctx.progress(t('Disk {host} tidak cukup', { host: host.name }), 'error')
      return `Disk ${host.name} tidak cukup: perlu ${formatBytes(needed)} lagi, tersedia ${formatBytes(plan.freeBytes)}.`
    }

    const reasons: string[] = []
    if (existing !== null)
      reasons.push(t('menimpa file yang sudah ada ({size})', { size: formatBytes(existing) }))
    if (SYSTEM_AREA.test(finalPath) || CRITICAL_FILE.test(finalPath))
      reasons.push(t('menulis ke folder sistem'))
    const allowed = await ctx.approve({
      title: t('Unggah file dari komputer ini ke'),
      command: [
        field(t('dari'), `${local} (${formatBytes(size)})`),
        field(t('ke'), `${host.name}:${finalPath}${existing !== null ? ` ${t('(ditimpa)')}` : ''}`),
        resumedBytes
          ? field(
              t('lanjut'),
              t('{size} ({pct}%) sudah ada dari unggahan sebelumnya', {
                size: formatBytes(resumedBytes),
                pct: Math.floor((resumedBytes / size) * 100)
              })
            )
          : '',
        field(
          t('cara'),
          t(
            '{n} potongan 8 MB, tiap potongan dicek SHA-256, otomatis menyambung ulang bila koneksi putus',
            { n: chunks.length }
          )
        ),
        [mode && `mode ${mode}`, owner && `${t('pemilik')} ${owner}`].filter(Boolean).join(', ')
      ]
        .filter(Boolean)
        .join('\n'),
      target: host.name,
      asRoot: true,
      reason: reasons.join(', ')
    })
    if (!allowed) {
      ctx.progress(summary, 'denied')
      return DENIED
    }

    sent = true
    const result = await sendFile(session, plan, {
      local,
      size,
      mtimeMs: info.mtimeMs,
      hostName: host.name,
      signal: ctx.signal,
      open: async () => {
        const next = await open(ctx, host)
        return { client: next.client, password: next.password, asRoot: true }
      },
      onProgress: ({ bytes, phase, note }) => {
        const pct = size ? Math.floor((bytes / size) * 100) : 100
        const extra = phase === 'verifying' ? t('memeriksa SHA-256 seluruh file') : note
        ctx.progress(
          `${summary} · ${formatBytes(bytes)} / ${formatBytes(size)} (${pct}%)${extra ? ` · ${extra}` : ''}`,
          'running'
        )
      },
      finish: { mode, owner, overwrite }
    })
    ctx.progress(`${summary} · ${formatBytes(size)}`, 'done')
    return JSON.stringify({
      ok: true,
      path: finalPath,
      size: formatBytes(size),
      sha256: result.sha256,
      verified: 'SHA-256 tiap potongan dan seluruh file cocok',
      chunks: chunks.length,
      resumed_from: resumedBytes ? formatBytes(resumedBytes) : undefined,
      reconnects: result.reconnects || undefined,
      resent_chunks: result.resent || undefined,
      replaced: existing !== null,
      speed: `${formatBytes((size - resumedBytes) / result.seconds)}/detik`,
      file: result.listing
    })
  } catch (error) {
    ctx.progress(summary, 'error')
    if (error instanceof NoRootError) throw error
    const message = (error instanceof Error ? error.message : String(error)).replace(/\.+$/, '')
    if (!sent) return `Unggahan gagal: ${message}.`
    return `${/^(Dibatalkan|Cancelled)$/.test(message) ? 'Unggahan dibatalkan' : `Unggahan berhenti: ${message}`}. Potongan yang sudah terkirim tersimpan di server; panggil upload_local_file yang sama lagi untuk melanjutkan dari situ.`
  } finally {
    side.client.end()
  }
}
