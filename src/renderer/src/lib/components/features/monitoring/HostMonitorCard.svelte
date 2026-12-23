<script lang="ts">
  import type { Host, HostMetrics } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { hostFixes } from '../../../stores/host-fix.svelte'
  import { diskPercent, memoryPercent, type HostHistory } from '../../../stores/monitoring.svelte'
  import { hostFix, needsSudoPassword } from '../../../utils/fixes'
  import { formatKb, formatRate, formatUptime } from '../../../utils/format'
  import { Button, Icon, Meter, Sparkline, Spinner } from '../../ui'
  import HostStatusBadge from './HostStatusBadge.svelte'
  import type { DetailTab } from './detail/tabs'

  interface Props {
    host: Host
    metrics: HostMetrics | undefined
    history: HostHistory | undefined
    /** Buka detail, bisa langsung ke satu tab. */
    onopen: (section?: DetailTab) => void
    onterminal: () => void
  }

  let { host, metrics, history, onopen, onterminal }: Props = $props()

  const online = $derived(metrics?.status === 'online')
  const failing = $derived(Boolean(metrics) && !online)
  const memory = $derived(metrics?.memory)
  const failed = $derived(metrics?.failedServices?.length ?? 0)
  const fix = $derived(failing ? hostFix(host, metrics) : null)
  const sudoMissing = $derived(needsSudoPassword(host, metrics))

  /** Disk utama ("/") selalu tampil; disk lain hanya bila hampir penuh. */
  const disks = $derived.by(() => {
    const all = (metrics?.disks ?? []).map((d) => ({ ...d, percent: diskPercent(d) }))
    const root = all.find((d) => d.mount === '/') ?? all[0] ?? null
    const full = all.filter((d) => d !== root && d.percent >= 80)
    return { root, full }
  })

  const tone = (value: number | null | undefined): string =>
    value == null
      ? 'text-zinc-500'
      : value >= 90
        ? 'text-red-400'
        : value >= 75
          ? 'text-amber-300'
          : 'text-zinc-100'

  const cpu = $derived(metrics?.cpuPercent ?? null)
  const ram = $derived(metrics ? memoryPercent(metrics) : null)
</script>

<article
  class={[
    'group flex min-w-0 flex-col rounded-xl border bg-card shadow-card transition-[border-color,box-shadow] duration-200',
    failing ? 'border-red-500/25' : 'border-border hover:border-white/15 hover:shadow-card-hover'
  ]}
>
  <header class="flex items-center gap-2 px-4 pt-3.5 pb-3">
    <button type="button" class="min-w-0 flex-1 text-left outline-none" onclick={() => onopen()}>
      <p class="truncate text-sm font-semibold text-zinc-100">{host.name}</p>
      <p class="truncate text-xs text-zinc-500">
        {#if online && metrics?.os}{metrics.os}{:else}<span class="font-mono">
            {host.address}:{host.port}
          </span>{/if}
      </p>
    </button>
    {#if hostFixes.running(host.id)}
      <button
        type="button"
        class="flex items-center gap-1 text-[11px] text-sky-300 hover:underline"
        title={t('Lihat kemajuannya')}
        onclick={() => onopen('security')}
      >
        <Spinner size={11} />{t('Diperbaiki')}
      </button>
    {/if}
    <HostStatusBadge {metrics} />
    <div class="flex items-center">
      <Button
        size="icon-sm"
        variant="ghost"
        icon="terminal"
        tooltip="Terminal"
        onclick={onterminal}
      />
      <Button
        size="icon-sm"
        variant="ghost"
        icon="chevronRight"
        tooltip={t('Detail')}
        onclick={() => onopen()}
      />
    </div>
  </header>

  {#if failing && metrics}
    <!-- Ringkas: satu-dua baris pesan dan tombol perbaikan di sampingnya. -->
    <div class="mx-4 mb-3 flex items-center gap-2 rounded-md bg-white/[0.03] px-2.5 py-2">
      <Icon
        name={metrics.issue === 'passphrase' ? 'lock' : 'alert'}
        size={14}
        class={['shrink-0', metrics.status === 'offline' ? 'text-red-400' : 'text-amber-400']}
      />
      <p
        class="line-clamp-2 min-w-0 flex-1 text-xs leading-snug text-zinc-400"
        title={metrics.error}
      >
        {metrics.error}
      </p>
      {#if fix}
        <Button size="sm" variant="soft" icon={fix.icon} class="shrink-0" onclick={fix.run}>
          {fix.label}
        </Button>
      {/if}
    </div>
  {:else}
    <button
      type="button"
      onclick={() => onopen()}
      class="grid grid-cols-2 gap-x-4 gap-y-3 px-4 pb-3 text-left outline-none"
      aria-label={t('Detail {name}', { name: host.name })}
    >
      <div class="min-w-0">
        <div class="flex items-baseline justify-between gap-2">
          <span class="text-xs text-zinc-500">
            CPU{metrics?.cores ? ` · ${t('{n} core', { n: metrics.cores })}` : ''}
          </span>
          <span class={['text-sm font-semibold tabular-nums', tone(cpu)]}>
            {cpu == null ? '–' : `${Math.round(cpu)}%`}
          </span>
        </div>
        <Sparkline label={`CPU ${host.name}`} points={history?.cpu ?? []} height={30} hue="sky" />
      </div>
      <div class="min-w-0">
        <div class="flex items-baseline justify-between gap-2">
          <span class="truncate text-xs text-zinc-500">
            RAM{memory ? ` · ${formatKb(memory.totalKb)}` : ''}
          </span>
          <span class={['text-sm font-semibold tabular-nums', tone(ram)]}>
            {ram == null ? '–' : `${Math.round(ram)}%`}
          </span>
        </div>
        <Sparkline
          label={`RAM ${host.name}`}
          points={history?.memory ?? []}
          height={30}
          hue="violet"
        />
      </div>
      <div class="col-span-2 flex flex-col gap-1.5">
        <Meter
          label={disks.root ? `Disk ${disks.root.mount}` : 'Disk'}
          percent={disks.root?.percent ?? null}
          detail={disks.root
            ? `${formatKb(disks.root.usedKb)} / ${formatKb(disks.root.totalKb)}`
            : undefined}
        />
        {#each disks.full as disk (disk.device)}
          <p class="flex items-center gap-1 text-[11px] text-amber-300">
            <Icon name="alert" size={11} />{t('{mount} terisi {percent}%', {
              mount: disk.mount,
              percent: Math.round(disk.percent)
            })}
          </p>
        {/each}
      </div>
    </button>
  {/if}

  <!-- Server offline: alamat sudah ada di judul, jadi kaki kartu tidak perlu ditampilkan. -->
  {#if online}
    <footer
      class="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border px-4 py-2.5 text-[11px] text-zinc-500 tabular-nums"
    >
      <span class="inline-flex items-center gap-1" title={t('Unduh / unggah')}>
        <Icon name="download" size={11} />{formatRate(metrics?.network?.rxRate)}
        <Icon name="download" size={11} class="rotate-180" />{formatRate(metrics?.network?.txRate)}
      </span>
      <span title={t('Load average 1 menit')}>Load {metrics?.load?.[0].toFixed(2) ?? '–'}</span>
      <span title="Uptime">Up {formatUptime(metrics?.uptimeSeconds)}</span>
      {#if failed}
        <button
          type="button"
          class="ml-auto inline-flex items-center gap-1 rounded-full bg-amber-500/12 px-2 py-0.5 font-medium text-amber-300 transition-colors hover:bg-amber-500/20"
          title={t('Lihat dan perbaiki service yang gagal')}
          onclick={() => onopen('services')}
        >
          <Icon name="alert" size={11} />{failed === 1
            ? t('1 service gagal')
            : t('{n} service gagal', { n: failed })}
        </button>
      {:else}
        <span class="ml-auto inline-flex items-center gap-1 text-emerald-400">
          <Icon name="check" size={11} />Service OK
        </span>
      {/if}
      {#if sudoMissing}
        <button
          type="button"
          class="inline-flex items-center gap-1 text-amber-300 hover:underline"
          title={t('Buka detail untuk mengisi password sudo')}
          onclick={() => onopen()}
        >
          <Icon name="shield" size={11} />{t('Sudo butuh password')}
        </button>
      {/if}
    </footer>
  {/if}
</article>
