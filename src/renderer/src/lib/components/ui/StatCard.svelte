<script lang="ts">
  import Icon, { type IconName } from './Icon.svelte'

  type Tone = 'neutral' | 'primary' | 'sky' | 'violet' | 'emerald' | 'amber' | 'red'

  interface Props {
    label: string
    value: string | number
    icon: IconName
    hint?: string
    tone?: Tone
    onclick?: () => void
    /** Sedang dipakai sebagai filter. */
    active?: boolean
  }

  let { label, value, icon, hint, tone = 'neutral', onclick, active = false }: Props = $props()

  const tones: Record<Tone, string> = {
    neutral: 'text-zinc-400 bg-white/[0.04] ring-white/[0.06]',
    primary: 'text-primary-300 bg-primary-500/10 ring-primary-500/20',
    sky: 'text-sky-300 bg-sky-500/10 ring-sky-500/20',
    violet: 'text-violet-300 bg-violet-500/10 ring-violet-500/20',
    emerald: 'text-emerald-300 bg-emerald-500/10 ring-emerald-500/20',
    amber: 'text-amber-300 bg-amber-500/10 ring-amber-500/20',
    red: 'text-red-300 bg-red-500/10 ring-red-500/20'
  }
</script>

<button
  type="button"
  disabled={!onclick}
  {onclick}
  aria-pressed={onclick ? active : undefined}
  class:ring-2={active}
  class:ring-primary-500={active}
  class="group relative flex min-w-0 flex-col gap-3 overflow-hidden rounded-xl border border-border bg-card p-4 text-left shadow-card transition-[border-color,box-shadow] duration-200 outline-none enabled:hover:border-white/15 enabled:hover:shadow-card-hover focus-visible:ring-[3px] focus-visible:ring-ring"
>
  <div class="flex items-center justify-between gap-2">
    <p class="truncate text-[13px] font-medium text-zinc-400">{label}</p>
    <span
      class={['flex size-7 shrink-0 items-center justify-center rounded-md ring-1', tones[tone]]}
    >
      <Icon name={icon} size={14} />
    </span>
  </div>
  <div class="min-w-0">
    <p class="text-2xl font-semibold tracking-tight text-zinc-50 tabular-nums">{value}</p>
    {#if hint}<p class="mt-0.5 truncate text-xs text-zinc-500">{hint}</p>{/if}
  </div>
</button>
