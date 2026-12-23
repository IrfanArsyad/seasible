<script lang="ts">
  import type { Host, HostMetrics } from '@shared/types'
  import { t } from '../../../../i18n/index.svelte'
  import {
    diskPercent,
    memoryPercent,
    sudoLabel,
    type HostHistory
  } from '../../../../stores/monitoring.svelte'
  import { formatKb, formatRate, formatUptime } from '../../../../utils/format'
  import { Button, Icon, Meter, SectionLabel, type IconName } from '../../../ui'
  import FailedServices from './FailedServices.svelte'
  import MetricTile from './MetricTile.svelte'
  import type { DetailTab } from './tabs'

  interface Props {
    host: Host
    metrics: HostMetrics
    history: HostHistory | undefined
    onnavigate: (tab: DetailTab) => void
  }

  let { host, metrics, history, onnavigate }: Props = $props()

  const ram = $derived(memoryPercent(metrics))
  const failed = $derived(metrics.failedServices ?? [])
  const root = $derived(metrics.disks?.find((d) => d.mount === '/') ?? metrics.disks?.[0])
  const swapUsed = $derived(
    metrics.memory ? metrics.memory.swapTotalKb - metrics.memory.swapFreeKb : 0
  )
  /** Batas atas grafik yang skalanya bukan persen: sedikit di atas nilai tertinggi. */
  const ceiling = (...series: { v: number | null }[][]): number =>
    Math.max(...series.flat().map((p) => p.v ?? 0), 0) * 1.2 || 1
  const loadMax = $derived(Math.max(ceiling(history?.load ?? []), metrics.cores ?? 1))
  const netMax = $derived(ceiling(history?.rx ?? [], history?.tx ?? []))

  const loadPercent = $derived(
    metrics.load && metrics.cores ? (metrics.load[0] / metrics.cores) * 100 : null
  )

  interface Notice {
    icon: IconName
    tone: 'danger' | 'warning'
    text: string
    action?: { label: string; tab: DetailTab }
  }

  const notices = $derived.by(() => {
    const list: Notice[] = []
    for (const disk of metrics.disks ?? []) {
      const p = diskPercent(disk)
      if (p >= 85) {
        list.push({
          icon: 'drive',
          tone: p >= 95 ? 'danger' : 'warning',
          text: t('Disk {mount} terisi {percent}% (sisa {free})', {
            mount: disk.mount,
            percent: Math.round(p),
            free: formatKb(disk.totalKb - disk.usedKb)
          }),
          action: { label: t('Cari yang besar'), tab: 'storage' }
        })
      }
    }
    if ((ram ?? 0) >= 90) {
      list.push({
        icon: 'database',
        tone: 'warning',
        text: t('RAM terpakai {percent}%', { percent: Math.round(ram ?? 0) }),
        action: { label: t('Lihat proses'), tab: 'processes' }
      })
    }
    if ((loadPercent ?? 0) >= 100) {
      list.push({
        icon: 'activity',
        tone: 'warning',
        text: t('Load {load} melebihi jumlah core ({cores})', {
          load: metrics.load?.[0].toFixed(2),
          cores: metrics.cores
        }),
        action: { label: t('Lihat proses'), tab: 'processes' }
      })
    }
    if (metrics.memory?.swapTotalKb && swapUsed / metrics.memory.swapTotalKb >= 0.5) {
      list.push({
        icon: 'layers',
        tone: 'warning',
        text: t('Swap terpakai {used}, server kekurangan RAM', { used: formatKb(swapUsed) })
      })
    }
    return list
  })

  const info = $derived([
    ['Hostname', metrics.hostname ?? '–'],
    [t('Sistem'), metrics.os ?? '–'],
    ['Kernel', metrics.kernel ?? '–'],
    ['Uptime', formatUptime(metrics.uptimeSeconds)],
    ['CPU', metrics.cores ? t('{n} core', { n: metrics.cores }) : '–'],
    [t('Akses root'), sudoLabel(host, metrics)],
    ['Login', `${host.user || 'root'}@${host.address}:${host.port}`],
    [t('Respons'), `${metrics.durationMs} ms`]
  ])
</script>

<div class="flex flex-col gap-5">
  <section class="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
    <MetricTile
      label="CPU"
      icon="zap"
      tint="text-sky-400"
      hue="sky"
      value={metrics.cpuPercent == null ? '–' : `${Math.round(metrics.cpuPercent)}%`}
      detail={metrics.cores ? t('{n} core', { n: metrics.cores }) : undefined}
      percent={metrics.cpuPercent}
      points={history?.cpu ?? []}
    />
    <MetricTile
      label="RAM"
      icon="database"
      tint="text-violet-400"
      hue="violet"
      value={ram == null ? '–' : `${Math.round(ram)}%`}
      detail={metrics.memory
        ? `${formatKb(metrics.memory.totalKb - metrics.memory.availableKb)} / ${formatKb(metrics.memory.totalKb)}`
        : undefined}
      percent={ram}
      points={history?.memory ?? []}
    />
    <MetricTile
      label={`Disk ${root?.mount ?? ''}`}
      icon="drive"
      tint="text-amber-400"
      hue="amber"
      value={root ? `${Math.round(diskPercent(root))}%` : '–'}
      detail={root ? `${formatKb(root.usedKb)} / ${formatKb(root.totalKb)}` : undefined}
      percent={root ? diskPercent(root) : null}
    />
    <MetricTile
      label="Load"
      icon="activity"
      tint="text-emerald-400"
      hue="emerald"
      value={metrics.load ? metrics.load[0].toFixed(2) : '–'}
      detail={metrics.load
        ? `5m ${metrics.load[1].toFixed(2)} · 15m ${metrics.load[2].toFixed(2)}`
        : undefined}
      percent={loadPercent}
      points={history?.load ?? []}
      max={loadMax}
      format={(v) => v.toFixed(2)}
    />
    <MetricTile
      label={t('Jaringan')}
      icon="network"
      tint="text-cyan-400"
      hue="cyan"
      value={`↓ ${formatRate(metrics.network?.rxRate)}`}
      detail={`↑ ${formatRate(metrics.network?.txRate)}`}
      points={history?.rx ?? []}
      secondary={history?.tx ?? []}
      secondaryHue="amber"
      names={['↓', '↑']}
      max={netMax}
      format={(v) => formatRate(v)}
    />
    <MetricTile
      label="Swap"
      icon="layers"
      tint="text-pink-400"
      hue="pink"
      value={metrics.memory?.swapTotalKb ? formatKb(swapUsed) : t('Tidak ada')}
      detail={metrics.memory?.swapTotalKb
        ? t('dari {total}', { total: formatKb(metrics.memory.swapTotalKb) })
        : undefined}
      percent={metrics.memory?.swapTotalKb ? (swapUsed / metrics.memory.swapTotalKb) * 100 : null}
      points={metrics.memory?.swapTotalKb ? (history?.swap ?? []) : undefined}
    />
  </section>

  <section class="flex flex-col gap-2">
    <SectionLabel>{t('Perlu diperhatikan')}</SectionLabel>
    {#if failed.length}
      <FailedServices {host} units={failed} {onnavigate} />
    {/if}
    {#each notices as notice (notice.text)}
      <div
        class={[
          'flex items-center gap-2.5 rounded-lg border py-1.5 pr-1.5 pl-3 text-[13px]',
          notice.tone === 'danger'
            ? 'border-red-500/25 bg-red-500/[0.05] text-red-200'
            : 'border-amber-500/25 bg-amber-500/[0.05] text-amber-200'
        ]}
      >
        <Icon
          name={notice.icon}
          size={13}
          class={notice.tone === 'danger' ? 'text-red-400' : 'text-amber-400'}
        />
        <span class="min-w-0 flex-1 truncate">{notice.text}</span>
        {#if notice.action}
          {@const action = notice.action}
          <Button size="sm" variant="ghost" onclick={() => onnavigate(action.tab)}>
            {action.label}
          </Button>
        {/if}
      </div>
    {:else}
      {#if !failed.length}
        <p class="flex h-8 items-center gap-1.5 text-[13px] text-emerald-400">
          <Icon name="check" size={13} />
          {t('Semua normal. Tidak ada service gagal atau disk yang hampir penuh.')}
        </p>
      {/if}
    {/each}
  </section>

  <div class="grid gap-5 lg:grid-cols-2">
    <section class="flex flex-col gap-2">
      <SectionLabel>{t('Sistem')}</SectionLabel>
      <dl
        class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-1.5 rounded-lg border border-border p-3 text-[13px]"
      >
        {#each info as [label, value] (label)}
          <dt class="text-zinc-500">{label}</dt>
          <dd class="truncate text-zinc-200 tabular-nums" title={value}>{value}</dd>
        {/each}
      </dl>
    </section>

    <section class="flex flex-col gap-2">
      <div class="flex items-center justify-between">
        <SectionLabel>Disk</SectionLabel>
        <Button size="sm" variant="ghost" onclick={() => onnavigate('storage')}>
          {t('Detail')}
        </Button>
      </div>
      <div class="flex flex-col gap-3 rounded-lg border border-border p-3">
        {#each metrics.disks ?? [] as disk (disk.device + disk.mount)}
          <Meter
            label={disk.mount}
            percent={diskPercent(disk)}
            detail={`${formatKb(disk.usedKb)} / ${formatKb(disk.totalKb)}`}
          />
        {:else}
          <p class="text-xs text-zinc-500">{t('Tidak ada data disk.')}</p>
        {/each}
      </div>
    </section>
  </div>

  {#if metrics.processes?.length}
    <section class="flex flex-col gap-2">
      <div class="flex items-center justify-between">
        <SectionLabel>{t('Proses teratas')}</SectionLabel>
        <Button size="sm" variant="ghost" onclick={() => onnavigate('processes')}>
          {t('Semua proses')}
        </Button>
      </div>
      <ul class="divide-y divide-border rounded-lg border border-border">
        {#each metrics.processes.slice(0, 5) as p (p.pid)}
          <li class="flex h-9 items-center gap-3 px-3 text-[13px] tabular-nums">
            <span class="min-w-0 flex-1 truncate font-mono text-zinc-200">{p.command}</span>
            <span class="w-16 text-[11px] text-zinc-500">{p.user}</span>
            <span class="w-14 text-right text-zinc-300">{p.cpu.toFixed(1)}%</span>
            <span class="w-14 text-right text-zinc-400">{p.memory.toFixed(1)}%</span>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
</div>
