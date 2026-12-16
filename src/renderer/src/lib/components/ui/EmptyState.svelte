<script lang="ts">
  import type { Snippet } from 'svelte'
  import { fade } from 'svelte/transition'
  import Icon, { type IconName } from './Icon.svelte'

  interface Props {
    icon?: IconName
    title: string
    description?: string
    compact?: boolean
    action?: Snippet
  }

  let { icon = 'info', title, description, compact = false, action }: Props = $props()
</script>

<div
  class={[
    'flex flex-col items-center justify-center gap-3 px-6 text-center',
    compact ? 'py-8' : 'py-14'
  ]}
  in:fade={{ duration: 200 }}
>
  <div
    class="relative flex size-12 items-center justify-center rounded-xl border border-border bg-white/[0.04] text-zinc-400 shadow-sm"
  >
    <Icon name={icon} size={20} />
  </div>
  <div class="max-w-sm">
    <p class="text-sm font-medium text-zinc-100">{title}</p>
    {#if description}
      <p class="mt-1 text-[13px] leading-relaxed text-zinc-500">{description}</p>
    {/if}
  </div>
  {#if action}<div class="mt-1 flex flex-wrap justify-center gap-2">{@render action()}</div>{/if}
</div>
