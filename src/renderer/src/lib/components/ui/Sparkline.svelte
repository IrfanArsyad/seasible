<script lang="ts" module>
  /** Satu titik riwayat: waktu (ms) dan nilai. */
  export interface SparkPoint {
    t: number
    v: number | null
  }

  /** Warna grafik per jenis metrik, supaya CPU, RAM, dan lainnya mudah dibedakan. */
  export type SparkHue = 'sky' | 'violet' | 'amber' | 'emerald' | 'cyan' | 'pink' | 'rose'

  const HUES: Record<SparkHue, { line: string; area: string; dot: string }> = {
    sky: { line: 'stroke-sky-400', area: 'fill-sky-400/12', dot: 'fill-sky-400' },
    violet: { line: 'stroke-violet-400', area: 'fill-violet-400/12', dot: 'fill-violet-400' },
    amber: { line: 'stroke-amber-400', area: 'fill-amber-400/12', dot: 'fill-amber-400' },
    emerald: { line: 'stroke-emerald-400', area: 'fill-emerald-400/12', dot: 'fill-emerald-400' },
    cyan: { line: 'stroke-cyan-400', area: 'fill-cyan-400/12', dot: 'fill-cyan-400' },
    pink: { line: 'stroke-pink-400', area: 'fill-pink-400/12', dot: 'fill-pink-400' },
    rose: { line: 'stroke-rose-400', area: 'fill-rose-400/12', dot: 'fill-rose-400' }
  }
</script>

<script lang="ts">
  import { i18n, t } from '../../i18n/index.svelte'

  interface Props {
    points: SparkPoint[]
    /** Nilai maksimum sumbu Y. Default 100 untuk persen. */
    max?: number
    height?: number
    label: string
    format?: (value: number) => string
    hue?: SparkHue
    /** Tampilkan ringkasan min, rata-rata, dan maks di bawah grafik. */
    stats?: boolean
    /** Garis bantu horizontal tipis (25/50/75% dari maks). */
    grid?: boolean
    /** Seri kedua tanpa area, mis. unggah di samping unduh. Memakai `secondaryHue`. */
    secondary?: SparkPoint[]
    secondaryHue?: SparkHue
    /** Nama kedua seri untuk tooltip, mis. ['unduh', 'unggah']. */
    names?: [string, string]
  }

  let {
    points,
    max = 100,
    height = 36,
    label,
    format = (v) => `${Math.round(v)}%`,
    hue = 'sky',
    stats = false,
    grid = true,
    secondary = [],
    secondaryHue = 'amber',
    names
  }: Props = $props()

  const colors = $derived(HUES[hue])
  const colors2 = $derived(HUES[secondaryHue])
  const valid2 = $derived(secondary.filter((p): p is { t: number; v: number } => p.v != null))

  let width = $state(0)
  let hover = $state<number | null>(null)

  const PAD = 3
  const valid = $derived(points.filter((p): p is { t: number; v: number } => p.v != null))
  const span = $derived.by(() => {
    if (valid.length < 2) return null
    return { from: valid[0].t, to: valid[valid.length - 1].t }
  })

  const x = (ms: number): number =>
    span && span.to > span.from ? ((ms - span.from) / (span.to - span.from)) * width : width
  const y = (v: number): number =>
    PAD + (1 - Math.min(max, Math.max(0, v)) / max) * (height - PAD * 2)

  const line = $derived(
    span
      ? valid.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('')
      : ''
  )
  const area = $derived(line ? `${line}L${width},${height}L0,${height}Z` : '')
  const line2 = $derived(
    span && valid2.length > 1
      ? valid2
          .filter((p) => p.t >= span.from)
          .map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`)
          .join('')
      : ''
  )
  const active = $derived(hover == null ? null : valid[hover])
  /** Nilai seri kedua pada waktu yang sama dengan titik yang disorot. */
  const active2 = $derived(active ? valid2.find((p) => p.t === active.t) : undefined)
  const summary = $derived.by(() => {
    if (!valid.length) return null
    const values = valid.map((p) => p.v)
    return {
      min: Math.min(...values),
      max: Math.max(...values),
      avg: values.reduce((a, b) => a + b, 0) / values.length,
      minutes: span ? Math.max(1, Math.round((span.to - span.from) / 60_000)) : 0
    }
  })

  function move(event: PointerEvent): void {
    if (!span || !valid.length) return
    const rect = (event.currentTarget as SVGElement).getBoundingClientRect()
    const px = event.clientX - rect.left
    let best = 0
    for (let i = 1; i < valid.length; i++) {
      if (Math.abs(x(valid[i].t) - px) < Math.abs(x(valid[best].t) - px)) best = i
    }
    hover = best
  }

  const time = (ms: number): string =>
    new Date(ms).toLocaleTimeString(i18n.tag, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })
</script>

<div class="relative" bind:clientWidth={width} style:height={`${height}px`}>
  {#if width && span}
    <svg
      {width}
      {height}
      role="img"
      aria-label={t('{label}: {n} titik, terakhir {value}', {
        label,
        n: valid.length,
        value: format(valid[valid.length - 1].v)
      })}
      class="block overflow-visible"
      onpointermove={move}
      onpointerleave={() => (hover = null)}
    >
      {#if grid}
        {#each [0.25, 0.5, 0.75] as level (level)}
          <line
            x1="0"
            x2={width}
            y1={y(max * level)}
            y2={y(max * level)}
            class="stroke-white/[0.06]"
            stroke-width="1"
            stroke-dasharray="2 3"
          />
        {/each}
      {/if}
      <path d={area} class={colors.area} />
      {#if line2}
        <path
          d={line2}
          fill="none"
          class={colors2.line}
          stroke-width="1.5"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
      {/if}
      <path
        d={line}
        fill="none"
        class={colors.line}
        stroke-width="2"
        stroke-linejoin="round"
        stroke-linecap="round"
      />
      {#if active}
        <line
          x1={x(active.t)}
          x2={x(active.t)}
          y1="0"
          y2={height}
          class="stroke-zinc-500"
          stroke-width="1"
          stroke-dasharray="2 2"
        />
        <circle
          cx={x(active.t)}
          cy={y(active.v)}
          r="4"
          class={[colors.dot, 'stroke-card']}
          stroke-width="2"
        />
      {/if}
      <!-- Area sentuh selebar grafik, lebih besar dari garisnya. -->
      <rect {width} {height} fill="transparent" />
    </svg>
    {#if active}
      <div
        class="pointer-events-none absolute -top-8 z-10 rounded-md border border-border bg-popover px-2 py-1 text-[11px] whitespace-nowrap text-zinc-200 shadow-popover"
        style:left={`${Math.min(Math.max(x(active.t), 40), width - 40)}px`}
        style:transform="translateX(-50%)"
      >
        {#if names}<span class="text-zinc-500">{names[0]}</span>{/if}
        <span class="font-semibold tabular-nums">{format(active.v)}</span>
        {#if active2}
          <span class="text-zinc-500">· {names?.[1] ?? ''}</span>
          <span class="font-semibold tabular-nums">{format(active2.v)}</span>
        {/if}
        <span class="text-zinc-500">· {time(active.t)}</span>
      </div>
    {/if}
  {:else}
    <div class="flex h-full items-center text-[11px] text-zinc-600">
      {t('Mengumpulkan data…')}
    </div>
  {/if}
</div>
{#if stats && summary && span}
  <p class="mt-1 flex flex-wrap gap-x-2.5 text-[10.5px] text-zinc-500 tabular-nums">
    <span>min <b class="font-medium text-zinc-300">{format(summary.min)}</b></span>
    <span>{t('rata²')} <b class="font-medium text-zinc-300">{format(summary.avg)}</b></span>
    <span>{t('maks')} <b class="font-medium text-zinc-300">{format(summary.max)}</b></span>
    <span class="ml-auto">{t('{n} menit terakhir', { n: summary.minutes })}</span>
  </p>
{/if}
