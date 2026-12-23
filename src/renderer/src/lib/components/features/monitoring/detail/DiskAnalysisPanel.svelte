<script lang="ts">
  import { untrack } from 'svelte'
  import type { DiskAnalysis, DiskBrowse, DiskCleanup, DiskHog } from '@shared/types'
  import { toMessage } from '@shared/errors'
  import { tk } from '@shared/i18n'
  import { t } from '../../../../i18n/index.svelte'
  import { api } from '../../../../api/client'
  import { confirmDialog } from '../../../../stores/confirm.svelte'
  import { toast } from '../../../../stores/toast.svelte'
  import { formatDateTime, formatKb } from '../../../../utils/format'
  import { Alert, Button, Icon, SectionLabel, Skeleton, Tooltip } from '../../../ui'

  /**
   * Analisa satu filesystem: kenapa disk penuh. Menggabungkan isi folder (du), file terbesar,
   * file terhapus yang masih dibuka proses, dan tempat yang sering memakan disk, plus
   * pembersihan aman sekali klik.
   */
  interface Props {
    hostId: string
    mount: string
  }

  let { hostId, mount }: Props = $props()

  let analysis = $state<DiskAnalysis | null>(null)
  let analyzing = $state(false)
  let analyzeError = $state<string | null>(null)

  let browse = $state<DiskBrowse | null>(null)
  let browsePath = $state('')
  let browsing = $state(false)
  let browseError = $state<string | null>(null)
  /** Total folder di titik mount, untuk dibandingkan dengan "terpakai" versi df. */
  let mountTotalKb = $state<number | null>(null)

  let cleaning = $state<DiskCleanup | null>(null)
  let restarting = $state<string | null>(null)

  $effect(() => {
    const target = mount
    untrack(() => {
      analysis = null
      mountTotalKb = null
      void analyze(target)
      void open(target)
    })
  })

  async function analyze(target = mount): Promise<void> {
    analyzing = true
    analyzeError = null
    try {
      analysis = await api.monitoring.diskAnalyze(hostId, target)
    } catch (error) {
      analyzeError = toMessage(error)
    } finally {
      analyzing = false
    }
  }

  async function open(path: string): Promise<void> {
    browsePath = path
    browsing = true
    browseError = null
    try {
      const result = await api.monitoring.diskBrowse(hostId, path)
      if (browsePath !== path) return
      browse = result
      if (path === mount) mountTotalKb = result.totalKb
    } catch (error) {
      browseError = toMessage(error)
      browse = null
    } finally {
      if (browsePath === path) browsing = false
    }
  }

  async function refresh(): Promise<void> {
    await Promise.all([analyze(), open(browsePath || mount)])
  }

  const crumbs = $derived.by(() => {
    const parts = browsePath.split('/').filter(Boolean)
    return [
      { label: '/', path: '/' },
      ...parts.map((p, i) => ({ label: p, path: `/${parts.slice(0, i + 1).join('/')}` }))
    ]
  })
  const largestEntry = $derived(Math.max(1, ...(browse?.entries.map((e) => e.sizeKb) ?? [])))
  const largestHog = $derived(Math.max(1, ...(analysis?.hogs.map((h) => h.sizeKb) ?? [])))
  const base = (p: string): string => p.split('/').pop() || p
  const parent = (p: string): string => p.slice(0, p.lastIndexOf('/')) || '/'

  const deletedKb = $derived(analysis?.deleted.reduce((sum, f) => sum + f.sizeKb, 0) ?? 0)
  const gapKb = $derived(
    analysis && mountTotalKb !== null ? Math.max(0, analysis.usedKb - mountTotalKb) : null
  )
  /** Selisih dianggap janggal bila lebih dari 1 GB dan 5% dari yang terpakai. */
  const gapNotable = $derived(
    gapKb !== null && analysis !== null && gapKb > 1024 * 1024 && gapKb > analysis.usedKb * 0.05
  )
  const oldKernels = $derived(
    analysis?.kernels && analysis.kernels.installed > 2 ? analysis.kernels.installed : 0
  )
  const fullyRead = $derived((analysis?.root ?? true) && (browse?.root ?? true))

  /** Ditampilkan dengan `t()`. */
  const CLEANUP_TEXT: Record<DiskCleanup, string> = {
    journal: tk('Log journal lama dihapus sampai ukurannya 200 MB. Log terbaru tetap ada.'),
    'rotated-logs': tk(
      'File log hasil rotasi (.gz, .1, .old) di /var/log dihapus. Log yang sedang ditulis tidak disentuh.'
    ),
    apt: tk('File .deb di cache apt dihapus. Paket yang terpasang tidak terpengaruh.'),
    docker: tk(
      'Image Docker tanpa tag dan cache build dihapus. Container, image yang dipakai, dan volume tidak disentuh.'
    ),
    snap: tk('Revisi lama snap yang sudah nonaktif dihapus. Versi yang aktif tetap.'),
    crash: tk('Laporan crash dan core dump dihapus.'),
    autoremove: tk(
      'apt autoremove: kernel lama dan paket yang tidak lagi dibutuhkan dihapus. Kernel yang sedang berjalan aman.'
    )
  }

  async function cleanup(action: DiskCleanup, label: string): Promise<void> {
    const ok = await confirmDialog.ask({
      title: `${label}?`,
      message: t(CLEANUP_TEXT[action]),
      confirmLabel: t('Bersihkan')
    })
    if (!ok) return
    cleaning = action
    try {
      const result = await api.monitoring.diskCleanup(hostId, mount, action)
      if (result.ok) toast.success(result.message)
      else toast.error(result.message, result.output.slice(-400) || undefined)
      await refresh()
    } catch (error) {
      toast.error(toMessage(error))
    } finally {
      cleaning = null
    }
  }

  async function restartUnit(unit: string): Promise<void> {
    const ok = await confirmDialog.ask({
      title: t('Restart {unit}?', { unit }),
      message: t(
        'Service ini masih memegang file yang sudah dihapus. Restart menutup file itu sehingga ruangnya kembali. Layanan akan berhenti sebentar.'
      ),
      confirmLabel: t('Restart')
    })
    if (!ok) return
    restarting = unit
    try {
      const result = await api.monitoring.serviceAction(hostId, unit, 'restart')
      if (result.ok) toast.success(result.message)
      else toast.error(result.message, result.output.slice(-400) || undefined)
      await analyze()
    } catch (error) {
      toast.error(toMessage(error))
    } finally {
      restarting = null
    }
  }

  function hogCleanupLabel(hog: DiskHog): string {
    switch (hog.cleanup) {
      case 'journal':
        return t('Pangkas ke 200 MB')
      case 'rotated-logs':
        return t('Hapus log lama')
      case 'docker':
        return t('Bersihkan image lama')
      case 'snap':
        return t('Hapus revisi lama')
      default:
        return t('Bersihkan')
    }
  }
</script>

<section class="flex flex-col gap-4">
  <div class="flex flex-wrap items-center gap-2">
    <SectionLabel>{t('Analisa disk {mount}', { mount })}</SectionLabel>
    {#if analyzing || browsing}
      <span class="text-[11px] text-zinc-500">
        {t('Menghitung… disk besar bisa butuh sampai 1 menit.')}
      </span>
    {/if}
    <Button
      size="icon-sm"
      variant="ghost"
      icon="refresh"
      tooltip={t('Analisa ulang')}
      class="ml-auto"
      loading={analyzing}
      onclick={refresh}
    />
  </div>

  <!-- Ringkasan: terpakai menurut df dibanding yang terlihat di folder. -->
  <div class="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
    <div class="rounded-lg border border-border px-3 py-2.5">
      <p class="text-[11px] text-zinc-500">{t('Terpakai (df)')}</p>
      <p class="mt-0.5 text-[15px] font-semibold text-zinc-50 tabular-nums">
        {analysis ? formatKb(analysis.usedKb) : '…'}
      </p>
      {#if analysis}
        <p class="text-[11px] text-zinc-500">
          {t('dari {total}', { total: formatKb(analysis.sizeKb) })}
        </p>
      {/if}
    </div>
    <div class="rounded-lg border border-border px-3 py-2.5">
      <p class="text-[11px] text-zinc-500">{t('Terlihat di folder (du)')}</p>
      <p class="mt-0.5 text-[15px] font-semibold text-zinc-50 tabular-nums">
        {mountTotalKb !== null ? formatKb(mountTotalKb) : '…'}
      </p>
      <p class="text-[11px] text-zinc-500">{t('jumlah semua folder dan file')}</p>
    </div>
    <div
      class={[
        'rounded-lg border px-3 py-2.5',
        gapNotable ? 'border-amber-500/40 bg-amber-500/[0.06]' : 'border-border'
      ]}
    >
      <p class="text-[11px] text-zinc-500">{t('Selisih tak terlihat')}</p>
      <p
        class={[
          'mt-0.5 text-[15px] font-semibold tabular-nums',
          gapNotable ? 'text-amber-400' : 'text-zinc-50'
        ]}
      >
        {gapKb !== null ? formatKb(gapKb) : '…'}
      </p>
      <p class="text-[11px] text-zinc-500">{t('terpakai tapi tidak ada di folder')}</p>
    </div>
    <div
      class={[
        'rounded-lg border px-3 py-2.5',
        deletedKb > 100 * 1024 ? 'border-red-500/40 bg-red-500/[0.06]' : 'border-border'
      ]}
    >
      <p class="text-[11px] text-zinc-500">{t('File terhapus masih dipakai')}</p>
      <p
        class={[
          'mt-0.5 text-[15px] font-semibold tabular-nums',
          deletedKb > 100 * 1024 ? 'text-red-400' : 'text-zinc-50'
        ]}
      >
        {analysis ? formatKb(deletedKb) : '…'}
      </p>
      <p class="text-[11px] text-zinc-500">{t('{n} file', { n: analysis?.deleted.length ?? 0 })}</p>
    </div>
  </div>

  {#if analyzeError}
    <Alert tone="danger" title={t('Analisa gagal')}>{analyzeError}</Alert>
  {/if}
  {#if !fullyRead}
    <Alert tone="warning" icon="lock">
      {t(
        'Dipindai tanpa root, jadi folder milik user lain (misalnya /var/lib/docker, /root, database) tidak terhitung dan angka di atas bisa lebih kecil dari kenyataan. Simpan password sudo host ini di Inventory untuk hasil lengkap.'
      )}
    </Alert>
  {/if}
  {#if gapNotable && analysis}
    <Alert
      tone="warning"
      title={t('{size} terpakai tetapi tidak terlihat di folder', { size: formatKb(gapKb ?? 0) })}
    >
      {#if deletedKb > 0}
        {t(
          '{size} di antaranya adalah file yang sudah dihapus tetapi masih dibuka proses (lihat daftar di bawah); restart prosesnya supaya ruang kembali.',
          { size: formatKb(deletedKb) }
        )}
      {/if}
      {t(
        '{lead}: {extra}file yang tertutup oleh titik mount lain (data ditulis ke folder sebelum disk lain di-mount ke sana), atau metadata filesystem.',
        {
          lead: deletedKb > 0 ? t('Penyebab lain yang umum') : t('Penyebab yang umum'),
          extra: fullyRead ? '' : t('folder yang tidak bisa dibaca tanpa root, ')
        }
      )}
    </Alert>
  {/if}

  {#if analysis?.deleted.length}
    <div class="flex flex-col gap-2">
      <SectionLabel>{t('File terhapus yang masih dipakai proses')}</SectionLabel>
      <ul class="divide-y divide-border rounded-lg border border-red-500/30">
        {#each analysis.deleted as file (file.pid + file.path)}
          <li class="flex items-center gap-3 px-3 py-2 text-[13px]">
            <Icon name="file" size={13} class="shrink-0 text-red-400" />
            <div class="min-w-0 flex-1">
              <p class="truncate font-mono text-xs text-zinc-200" title={file.path}>{file.path}</p>
              <p class="text-[11px] text-zinc-500">
                {t('dibuka {process} (PID {pid})', {
                  process: file.process,
                  pid: file.pid
                })}{file.unit ? ` · ${file.unit}` : ''}
              </p>
            </div>
            <span class="w-20 text-right text-zinc-300 tabular-nums">{formatKb(file.sizeKb)}</span>
            {#if file.unit}
              <Button
                size="sm"
                variant="soft"
                icon="refresh"
                loading={restarting === file.unit}
                onclick={() => restartUnit(file.unit!)}
              >
                {t('Restart')}
              </Button>
            {:else}
              <Tooltip
                content={t(
                  'Bukan service systemd. Hentikan atau mulai ulang proses ini dari tab Proses.'
                )}
              >
                {#snippet trigger(props)}
                  <span {...props} class="text-[11px] text-zinc-500">{t('tab Proses')}</span>
                {/snippet}
              </Tooltip>
            {/if}
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  <div class="flex flex-col gap-2">
    <SectionLabel>{t('Pemakan disk umum')}</SectionLabel>
    {#if analyzing && !analysis}
      {#each [0, 1, 2] as i (i)}<Skeleton class="h-11 w-full" />{/each}
    {:else if analysis && (analysis.hogs.length || oldKernels)}
      <ul class="divide-y divide-border rounded-lg border border-border">
        {#each analysis.hogs as hog (hog.id)}
          <li class="flex items-center gap-3 px-3 py-2 text-[13px]">
            <div class="min-w-0 flex-1">
              <p class="flex items-center gap-2 text-zinc-200">
                {hog.label}
                <span class="truncate font-mono text-[11px] text-zinc-500">{hog.path}</span>
              </p>
              <p class="text-[11px] text-zinc-500">{hog.hint}</p>
            </div>
            <span class="hidden h-1.5 w-32 overflow-hidden rounded-full bg-white/[0.05] md:block">
              <span
                class="block h-full rounded-full bg-sky-400/70"
                style:width={`${(hog.sizeKb / largestHog) * 100}%`}
              ></span>
            </span>
            <span class="w-20 text-right text-zinc-300 tabular-nums">{formatKb(hog.sizeKb)}</span>
            <div class="flex w-40 justify-end">
              {#if hog.cleanup}
                <Button
                  size="sm"
                  variant="soft"
                  icon="wand"
                  loading={cleaning === hog.cleanup}
                  disabled={cleaning !== null}
                  onclick={() => cleanup(hog.cleanup!, hog.label)}
                >
                  {hogCleanupLabel(hog)}
                </Button>
              {/if}
            </div>
          </li>
        {/each}
        {#if oldKernels}
          <li class="flex items-center gap-3 px-3 py-2 text-[13px]">
            <div class="min-w-0 flex-1">
              <p class="text-zinc-200">{t('Kernel lama')}</p>
              <p class="text-[11px] text-zinc-500">
                {t(
                  '{n} kernel terpasang, yang berjalan {running}. Kernel lama dan paket yang tidak dipakai bisa dihapus dengan apt autoremove.',
                  { n: oldKernels, running: analysis.kernels?.running }
                )}
              </p>
            </div>
            <div class="flex w-40 justify-end">
              <Button
                size="sm"
                variant="soft"
                icon="wand"
                loading={cleaning === 'autoremove'}
                disabled={cleaning !== null}
                onclick={() => cleanup('autoremove', t('Hapus kernel lama'))}
              >
                Autoremove
              </Button>
            </div>
          </li>
        {/if}
      </ul>
    {:else if analysis}
      <p class="text-xs text-zinc-500">
        {t('Tidak ada tempat umum yang memakan lebih dari 50 MB.')}
      </p>
    {/if}
  </div>

  <div class="grid gap-4 2xl:grid-cols-2">
    <div class="flex min-w-0 flex-col gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <SectionLabel>{t('Folder & file')}</SectionLabel>
        <nav class="flex flex-wrap items-center gap-0.5 font-mono text-xs" aria-label={t('Lokasi')}>
          {#each crumbs as crumb, i (crumb.path)}
            {#if i > 1}<span class="text-zinc-600">/</span>{/if}
            <button
              type="button"
              class="rounded px-1 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
              onclick={() => open(crumb.path)}
            >
              {crumb.label}
            </button>
          {/each}
        </nav>
        {#if browse && !browsing}
          <span class="ml-auto text-[11px] text-zinc-500">
            {t('total {size}', { size: formatKb(browse.totalKb) })}
          </span>
        {/if}
      </div>
      {#if browsing}
        <div class="flex flex-col gap-1.5">
          {#each [0, 1, 2, 3, 4] as i (i)}<Skeleton class="h-8 w-full" />{/each}
        </div>
      {:else if browseError}
        <p class="text-xs text-red-400">{browseError}</p>
      {:else if browse && !browse.entries.length}
        <p class="text-xs text-zinc-500">
          {t('Folder kosong atau tidak bisa dibaca tanpa root.')}
        </p>
      {:else if browse}
        <ul class="divide-y divide-border rounded-lg border border-border">
          {#each browse.entries as entry (entry.path)}
            <li>
              {#if entry.kind === 'dir'}
                <button
                  type="button"
                  class="group flex h-9 w-full items-center gap-3 px-3 text-left text-[13px] hover:bg-white/[0.02]"
                  onclick={() => open(entry.path)}
                >
                  <Icon name="folder" size={13} class="shrink-0 text-amber-400" />
                  <span class="w-48 truncate font-mono text-xs text-zinc-200" title={entry.path}>
                    {base(entry.path)}
                  </span>
                  <span class="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.05]">
                    <span
                      class="block h-full rounded-full bg-amber-400/70"
                      style:width={`${(entry.sizeKb / largestEntry) * 100}%`}
                    ></span>
                  </span>
                  <span class="w-20 text-right text-zinc-300 tabular-nums">
                    {formatKb(entry.sizeKb)}
                  </span>
                  <Icon
                    name="chevronRight"
                    size={13}
                    class="text-zinc-600 group-hover:text-zinc-300"
                  />
                </button>
              {:else}
                <div class="flex h-9 items-center gap-3 px-3 text-[13px]">
                  <Icon name="file" size={13} class="shrink-0 text-sky-400" />
                  <span class="w-48 truncate font-mono text-xs text-zinc-300" title={entry.path}>
                    {base(entry.path)}
                  </span>
                  <span class="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.05]">
                    <span
                      class="block h-full rounded-full bg-sky-400/60"
                      style:width={`${(entry.sizeKb / largestEntry) * 100}%`}
                    ></span>
                  </span>
                  <span class="w-20 text-right text-zinc-300 tabular-nums">
                    {formatKb(entry.sizeKb)}
                  </span>
                  <span class="w-[13px]"></span>
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </div>

    <div class="flex min-w-0 flex-col gap-2">
      <SectionLabel>{t('File terbesar di {mount}', { mount })}</SectionLabel>
      {#if analyzing && !analysis}
        {#each [0, 1, 2, 3, 4] as i (i)}<Skeleton class="h-8 w-full" />{/each}
      {:else if analysis && !analysis.largeFiles.length}
        <p class="text-xs text-zinc-500">{t('Tidak ada file di atas 20 MB.')}</p>
      {:else if analysis}
        <ul class="divide-y divide-border rounded-lg border border-border">
          {#each analysis.largeFiles as file (file.path)}
            <li>
              <button
                type="button"
                class="group flex min-h-9 w-full items-center gap-3 px-3 py-1.5 text-left text-[13px] hover:bg-white/[0.02]"
                title={t('Buka foldernya')}
                onclick={() => open(parent(file.path))}
              >
                <Icon name="file" size={13} class="shrink-0 text-sky-400" />
                <span class="min-w-0 flex-1">
                  <span class="block truncate font-mono text-xs text-zinc-200">
                    {base(file.path)}
                  </span>
                  <span class="block truncate font-mono text-[11px] text-zinc-500">
                    {parent(file.path)}
                  </span>
                </span>
                <span class="hidden text-[11px] text-zinc-500 lg:block">
                  {formatDateTime(file.modified)}
                </span>
                <span class="w-20 text-right text-zinc-300 tabular-nums">
                  {formatKb(file.sizeKb)}
                </span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  </div>
</section>
