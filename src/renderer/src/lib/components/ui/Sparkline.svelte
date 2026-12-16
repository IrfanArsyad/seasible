<script lang="ts" module>
  /** Satu titik riwayat: waktu (ms) dan nilai. */
  export interface SparkPoint {
    t: number
    v: number | null
  }
</script>

<script lang="ts">
  interface Props {
    points: SparkPoint[]
    /** Nilai maksimum sumbu Y. Default 100 untuk persen. */
    max?: number
    height?: number
    label: string
    format?: (value: number) => string
  }

  let {
    points,
    max = 100,
    height = 36,
    label,
    format = (v) => `${Math.round(v)}%`
  }: Props = $props()

  let width = $state(0)
  let hover = $state<number | null>(null)

  const PAD = 3
  const valid = $derived(points.filter((p): p is { t: number; v: number } => p.v != null))
  const span = $derived.by(() => {
    if (valid.length < 2) return null
    return { from: valid[0].t, to: valid[valid.length - 1].t }
  })

  const x = (t: number): number =>
    span && span.to > span.from ? ((t - span.from) / (span.to - span.from)) * width : width
  const y = (v: number): number =>
    PAD + (1 - Math.min(max, Math.max(0, v)) / max) * (height - PAD * 2)

  const line = $derived(
    span
      ? valid.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('')
      : ''
  )
  const area = $derived(line ? `${line}L${width},${height}L0,${height}Z` : '')
  const active = $derived(hover == null ? null : valid[hover])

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

  const time = (t: number): string =>
    new Date(t).toLocaleTimeString('id-ID', {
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
      aria-label={`${label}: ${valid.length} titik, terakhir ${format(valid[valid.length - 1].v)}`}
      class="block overflow-visible"
      onpointermove={move}
      onpointerleave={() => (hover = null)}
    >
      <path d={area} class="fill-primary-500/10" />
      <path
        d={line}
        fill="none"
        class="stroke-primary-400"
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
          class="fill-primary-400 stroke-card"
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
        <span class="font-semibold tabular-nums">{format(active.v)}</span>
        <span class="text-zinc-500">· {time(active.t)}</span>
      </div>
    {/if}
  {:else}
    <div class="flex h-full items-center text-[11px] text-zinc-600">Mengumpulkan data…</div>
  {/if}
</div>
