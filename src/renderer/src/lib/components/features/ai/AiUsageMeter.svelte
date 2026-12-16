<script lang="ts" module>
  /** 1234 → "1,2k", 2_500_000 → "2,5 jt". */
  export function formatTokens(value: number): string {
    if (value < 1000) return String(Math.round(value))
    if (value < 1_000_000)
      return `${(value / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}k`
    return `${(value / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`
  }

  export function formatUsd(value: number): string {
    return `$${value.toLocaleString('en-US', { maximumFractionDigits: value < 1 ? 4 : 2 })}`
  }
</script>

<script lang="ts">
  import { Popover } from 'bits-ui'
  import type { ConversationUsage } from '../../../stores/ai.svelte'
  import { AI_PROVIDER_LABEL } from '../../../utils/ai-providers'
  import { popoverClass } from '../../ui/styles'

  /** Pemakaian token percakapan: angka singkat, detail saat diklik. */
  /** `answered`: sudah ada jawaban; bila tetap tanpa data, provider tidak melaporkan token. */
  let { usage, answered = false }: { usage: ConversationUsage | null; answered?: boolean } =
    $props()

  const percent = $derived(
    usage?.contextWindow ? Math.min(100, (usage.contextTokens / usage.contextWindow) * 100) : null
  )
  const total = $derived(usage ? usage.inputTokens + usage.outputTokens : 0)
  const R = 6
  const CIRCLE = 2 * Math.PI * R

  const rows = $derived.by(() => {
    if (!usage) return []
    const list: [string, string][] = [
      ['Provider', `${AI_PROVIDER_LABEL[usage.provider]}${usage.model ? ` · ${usage.model}` : ''}`],
      ['Token masuk', formatTokens(usage.inputTokens)],
      ['Token keluar', formatTokens(usage.outputTokens)]
    ]
    if (usage.cachedTokens) list.push(['Dari cache', formatTokens(usage.cachedTokens)])
    list.push([
      'Konteks terakhir',
      usage.contextWindow
        ? `${formatTokens(usage.contextTokens)} / ${formatTokens(usage.contextWindow)}`
        : formatTokens(usage.contextTokens)
    ])
    list.push(['Panggilan model', String(usage.calls)])
    return list
  })
</script>

<Popover.Root>
  <Popover.Trigger
    disabled={!usage}
    class="flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-zinc-400 tabular-nums transition-colors outline-none hover:bg-white/[0.06] hover:text-zinc-100 focus-visible:ring-[3px] focus-visible:ring-ring disabled:cursor-default disabled:hover:bg-transparent disabled:hover:text-zinc-400"
    aria-label="Pemakaian token"
    title={!usage && answered ? 'Server AI ini tidak melaporkan pemakaian token' : undefined}
  >
    <svg width="14" height="14" viewBox="0 0 16 16" class="shrink-0 -rotate-90" aria-hidden="true">
      <circle
        cx="8"
        cy="8"
        r={R}
        fill="none"
        stroke="currentColor"
        stroke-opacity="0.2"
        stroke-width="2.5"
      />
      {#if usage}
        <circle
          cx="8"
          cy="8"
          r={R}
          fill="none"
          stroke-width="2.5"
          stroke-linecap="round"
          class={percent !== null && percent > 80 ? 'stroke-amber-400' : 'stroke-primary-400'}
          stroke-dasharray={CIRCLE}
          stroke-dashoffset={CIRCLE * (1 - Math.max(0.04, (percent ?? 100) / 100))}
        />
      {/if}
    </svg>
    {usage ? `${formatTokens(total)} token` : answered ? '– token' : '0 token'}
  </Popover.Trigger>
  <Popover.Portal>
    <Popover.Content
      side="top"
      align="end"
      sideOffset={6}
      collisionPadding={8}
      class={[popoverClass, 'w-64 p-3 origin-(--bits-floating-transform-origin)']}
    >
      <p class="mb-2 text-xs font-semibold text-zinc-100">Pemakaian percakapan ini</p>
      <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs">
        {#each rows as [label, value] (label)}
          <dt class="text-zinc-500">{label}</dt>
          <dd class="truncate text-right text-zinc-200 tabular-nums">{value}</dd>
        {/each}
      </dl>
      {#if percent !== null}
        <div class="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
          <div
            class={['h-full rounded-full', percent > 80 ? 'bg-amber-400' : 'bg-primary-400']}
            style:width={`${Math.max(2, percent)}%`}
          ></div>
        </div>
        <p class="mt-1 text-[11px] text-zinc-500">
          {percent.toLocaleString('id-ID', { maximumFractionDigits: 1 })}% jendela konteks terpakai
        </p>
      {/if}
      {#if usage?.costUsd}
        <p class="mt-2.5 border-t border-border pt-2 text-[11px] leading-relaxed text-zinc-500">
          Setara {formatUsd(usage.costUsd)} bila lewat API.
          {#if usage.provider === 'claude'}Anda memakai langganan Claude, jadi tidak ditagih per
            token; angka ini memotong kuota langganan.{/if}
        </p>
      {:else if usage?.provider === 'codex'}
        <p class="mt-2.5 border-t border-border pt-2 text-[11px] leading-relaxed text-zinc-500">
          Memakai kuota akun ChatGPT, tidak ditagih per token.
        </p>
      {/if}
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>
