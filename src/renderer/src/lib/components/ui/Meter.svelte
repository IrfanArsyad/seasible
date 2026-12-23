<script lang="ts">
  import { t } from '../../i18n/index.svelte'
  import Icon from './Icon.svelte'

  /**
   * Satu rasio terhadap batasnya (CPU, RAM, disk). Warna isi menunjukkan tingkat:
   * normal, peringatan (>= 75%), kritis (>= 90%). Track memakai warna yang sama tapi pudar.
   * Angka tetap memakai warna teks, dan tingkat kritis diberi ikon supaya tidak bergantung warna.
   */
  interface Props {
    label: string
    /** 0 sampai 100. Null berarti belum ada data. */
    percent: number | null | undefined
    /** Keterangan di kanan, misalnya `3,2 / 8 GB`. */
    detail?: string
    warnAt?: number
    criticalAt?: number
  }

  let { label, percent, detail, warnAt = 75, criticalAt = 90 }: Props = $props()

  const value = $derived(percent == null ? null : Math.min(100, Math.max(0, percent)))
  const level = $derived(
    value == null ? 'none' : value >= criticalAt ? 'critical' : value >= warnAt ? 'warn' : 'ok'
  )
  const tones = {
    none: { track: 'bg-white/[0.06]', fill: 'bg-zinc-600' },
    ok: { track: 'bg-emerald-500/15', fill: 'bg-emerald-500' },
    warn: { track: 'bg-amber-500/15', fill: 'bg-amber-400' },
    critical: { track: 'bg-red-500/15', fill: 'bg-red-500' }
  }
</script>

<div class="flex min-w-0 flex-col gap-1.5">
  <div class="flex items-baseline justify-between gap-3 text-xs">
    <span class="flex items-center gap-1 font-medium text-zinc-400">
      {label}
      {#if level === 'critical'}
        <span class="text-red-400" title={t('Kritis')}><Icon name="alert" size={11} /></span>
      {/if}
    </span>
    <span class="flex min-w-0 items-baseline gap-1.5 tabular-nums">
      {#if detail}<span class="truncate text-zinc-500">{detail}</span>{/if}
      <span class="font-semibold text-zinc-100">
        {value == null ? '–' : `${Math.round(value)}%`}
      </span>
    </span>
  </div>
  <div
    class={['h-1.5 overflow-hidden rounded-full', tones[level].track]}
    role="meter"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={value ?? undefined}
  >
    <div
      class={[
        'h-full rounded-full transition-[width,background-color] duration-500 ease-out',
        tones[level].fill
      ]}
      style:width={`${value ?? 0}%`}
    ></div>
  </div>
</div>
