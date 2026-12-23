<script lang="ts">
  import { t } from '../../../../i18n/index.svelte'
  import { Icon, Sparkline, type IconName, type SparkHue, type SparkPoint } from '../../../ui'

  /**
   * Satu angka utama dengan keterangan, bar tipis, dan grafik riwayat (opsional).
   * Warna angka berubah pada ambang peringatan dan kritis.
   */
  interface Props {
    label: string
    icon: IconName
    /** Warna ikon, kelas teks Tailwind. */
    tint: string
    value: string
    detail?: string
    percent?: number | null
    points?: SparkPoint[]
    format?: (value: number) => string
    /** Warna grafik riwayat; sama dengan warna ikon. */
    hue?: SparkHue
    /** Batas atas grafik; default 100 (persen). */
    max?: number
    /** Seri kedua, mis. unggah di samping unduh. */
    secondary?: SparkPoint[]
    secondaryHue?: SparkHue
    names?: [string, string]
  }

  let {
    label,
    icon,
    tint,
    value,
    detail,
    percent,
    points,
    format,
    hue,
    max,
    secondary,
    secondaryHue,
    names
  }: Props = $props()

  const level = $derived(
    percent == null ? 'none' : percent >= 90 ? 'critical' : percent >= 75 ? 'warn' : 'ok'
  )
</script>

<div class="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-white/[0.015] p-3">
  <div class="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
    <Icon name={icon} size={13} class={tint} />
    {label}
  </div>
  <div class="flex items-baseline gap-2">
    <span
      class={[
        'text-xl font-semibold tracking-tight tabular-nums',
        level === 'critical' ? 'text-red-400' : level === 'warn' ? 'text-amber-300' : 'text-zinc-50'
      ]}
    >
      {value}
    </span>
    {#if detail}<span class="truncate text-[11px] text-zinc-500 tabular-nums">{detail}</span>{/if}
  </div>
  {#if percent != null}
    <div class="h-1 overflow-hidden rounded-full bg-white/[0.06]">
      <div
        class={[
          'h-full rounded-full transition-[width] duration-500',
          level === 'critical' ? 'bg-red-500' : level === 'warn' ? 'bg-amber-400' : 'bg-emerald-500'
        ]}
        style:width={`${Math.min(100, Math.max(0, percent))}%`}
      ></div>
    </div>
  {/if}
  {#if points}
    <Sparkline
      label={t('Riwayat {label}', { label })}
      {points}
      height={44}
      {format}
      {hue}
      {max}
      {secondary}
      {secondaryHue}
      {names}
      stats
    />
  {/if}
</div>
