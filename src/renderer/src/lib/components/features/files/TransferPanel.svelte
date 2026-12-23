<script lang="ts">
  import type { FileTransfer } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { api } from '../../../api/client'
  import { files, transferStatusLabel } from '../../../stores/files.svelte'
  import { attempt } from '../../../utils/action'
  import { formatBytes, formatRate } from '../../../utils/format'
  import { Button, Card, EmptyState, Icon, Tooltip } from '../../ui'

  /** Antrean unggah/unduh: kemajuan, kecepatan, batal, lanjutkan, dan buka hasil unduhan. */
  interface Props {
    onclose?: () => void
  }

  let { onclose }: Props = $props()

  const finished = $derived(
    files.transfers.filter((x) => ['done', 'error', 'cancelled'].includes(x.status))
  )
  const active = (x: FileTransfer): boolean =>
    ['queued', 'preparing', 'running', 'verifying'].includes(x.status)

  function percent(x: FileTransfer): number {
    if (x.status === 'done') return 100
    return x.size ? Math.min(100, Math.floor((x.bytes / x.size) * 100)) : 0
  }

  function remaining(x: FileTransfer): string | null {
    if (x.status !== 'running' || !x.speed || x.speed < 1 || !x.size) return null
    const seconds = Math.round((x.size - x.bytes) / x.speed)
    if (seconds < 60) return t('sisa {s} dtk', { s: Math.max(1, seconds) })
    if (seconds < 3600) return t('sisa {m} mnt', { m: Math.round(seconds / 60) })
    return t('sisa {h} jam {m} mnt', {
      h: Math.floor(seconds / 3600),
      m: Math.round((seconds % 3600) / 60)
    })
  }

  const folderName = (path: string): string => path.split(/[\\/]/).filter(Boolean).pop() ?? path
</script>

<Card padded={false} class="min-h-0 overflow-hidden">
  <div class="flex items-center gap-2 border-b border-border px-4 py-3">
    <Icon name="download" size={15} class="text-sky-400" />
    <h2 class="flex-1 text-sm font-semibold tracking-tight text-zinc-50">
      {t('Transfer')}
      {#if files.activeTransfers.length}
        <span class="ml-1 text-xs font-normal text-zinc-500 tabular-nums">
          {t('{n} berjalan', { n: files.activeTransfers.length })}
        </span>
      {/if}
    </h2>
    {#if finished.length}
      <Button
        size="sm"
        variant="ghost"
        tooltip={t('Hapus dari daftar, termasuk sisa transfer yang belum tuntas')}
        onclick={() => attempt(() => files.clearFinished())}
      >
        {t('Bersihkan')}
      </Button>
    {/if}
    {#if onclose}
      <Button size="icon-sm" variant="ghost" icon="x" tooltip={t('Tutup')} onclick={onclose} />
    {/if}
  </div>

  <div class="flex items-center gap-2 border-b border-border px-4 py-2 text-xs text-zinc-500">
    <Icon name="download" size={13} />
    <span class="min-w-0 flex-1 truncate" title={files.downloadDir}>
      {t('Unduhan disimpan ke {folder}', { folder: folderName(files.downloadDir) })}
    </span>
    <button
      type="button"
      class="shrink-0 text-primary-400 hover:underline"
      onclick={() => attempt(() => files.chooseDownloadDir())}
    >
      {t('Ubah')}
    </button>
  </div>

  <div class="min-h-0 flex-1 overflow-y-auto">
    {#if !files.transfers.length}
      <EmptyState
        compact
        icon="download"
        title={t('Belum ada transfer')}
        description={t(
          'Seret file ke daftar untuk mengunggah. Transfer dipotong per 8 MB dan dicek SHA-256, jadi tetap utuh walau koneksi putus.'
        )}
      />
    {:else}
      <ul class="divide-y divide-border">
        {#each files.transfers as x (x.id)}
          {@const pct = percent(x)}
          {@const left = remaining(x)}
          <li class="px-4 py-3">
            <div class="flex items-start gap-2.5">
              <Icon
                name={x.direction === 'upload' ? 'arrowUp' : 'download'}
                size={15}
                class={[
                  'mt-0.5',
                  x.status === 'error'
                    ? 'text-rose-400'
                    : x.direction === 'upload'
                      ? 'text-violet-400'
                      : 'text-emerald-400'
                ]}
              />
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                  {#if x.kind === 'folder'}<Icon
                      name="folder"
                      size={13}
                      class="text-sky-400"
                    />{/if}
                  <span class="truncate text-[13px] font-medium text-zinc-100" title={x.name}>
                    {x.name}
                  </span>
                </div>
                <div class="truncate text-[11px] text-zinc-500" title={x.remotePath}>
                  {x.direction === 'upload'
                    ? t('ke {host}:{path}', { host: x.hostName, path: x.remotePath })
                    : t('dari {host}', { host: x.hostName })}
                </div>
              </div>
              <div class="flex shrink-0 items-center gap-0.5">
                {#if active(x)}
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    icon="x"
                    tooltip={t('Batalkan transfer')}
                    onclick={() => attempt(() => files.cancel(x.id))}
                  />
                {:else if x.conflict}
                  <Button
                    size="sm"
                    variant="soft"
                    onclick={() => attempt(() => files.retry(x.id, true))}
                  >
                    {x.kind === 'folder' ? t('Gabungkan') : t('Timpa')}
                  </Button>
                {:else if x.status === 'error' || x.status === 'cancelled'}
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    icon="refresh"
                    tooltip={t('Lanjutkan dari potongan terakhir')}
                    onclick={() => attempt(() => files.retry(x.id))}
                  />
                {:else if x.status === 'done' && x.direction === 'download'}
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    icon="folder"
                    tooltip={t('Tampilkan di folder')}
                    onclick={() => attempt(() => api.files.reveal(x.localPath))}
                  />
                  {#if x.kind === 'file'}
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      icon="external"
                      tooltip={t('Buka file')}
                      onclick={() => attempt(() => api.files.openLocal(x.localPath))}
                    />
                  {/if}
                {/if}
              </div>
            </div>

            {#if x.status !== 'done' && x.status !== 'cancelled' && x.status !== 'error'}
              <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  class={[
                    'h-full rounded-full transition-[width] duration-300',
                    x.status === 'verifying' ? 'animate-pulse bg-emerald-400' : 'bg-primary-400',
                    (x.status === 'queued' || x.status === 'preparing') && 'opacity-40'
                  ]}
                  style:width="{x.status === 'preparing' || x.status === 'queued'
                    ? Math.max(pct, 4)
                    : pct}%"
                ></div>
              </div>
            {/if}

            <div
              class="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-zinc-500 tabular-nums"
            >
              <span
                class={[
                  x.status === 'done' && 'text-emerald-400',
                  x.status === 'error' && 'text-rose-400'
                ]}
              >
                {transferStatusLabel(x)}
              </span>
              {#if x.size && x.status !== 'error'}
                <span>
                  · {x.status === 'done'
                    ? formatBytes(x.size)
                    : `${formatBytes(x.bytes)} / ${formatBytes(x.size)} (${pct}%)`}
                </span>
              {/if}
              {#if x.status === 'running' && x.speed}<span>· {formatRate(x.speed)}</span>{/if}
              {#if left}<span>· {left}</span>{/if}
              {#if x.resumed && x.status !== 'done'}
                <Tooltip
                  content={t('Potongan yang sudah ada dari transfer sebelumnya dipakai lagi.')}
                >
                  {#snippet trigger(props)}
                    <span {...props}>· {t('dilanjutkan')}</span>
                  {/snippet}
                </Tooltip>
              {/if}
            </div>
            {#if x.note}
              <p class="mt-1 text-[11px] [overflow-wrap:anywhere] text-amber-300/90">{x.note}</p>
            {/if}
            {#if x.error}
              <p class="mt-1 text-[11px] leading-relaxed [overflow-wrap:anywhere] text-rose-300">
                {x.error}
              </p>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</Card>
