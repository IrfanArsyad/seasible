<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { ClassValue } from 'svelte/elements'

  interface Props {
    title?: string
    description?: string
    padded?: boolean
    class?: ClassValue | null
    actions?: Snippet
    children: Snippet
  }

  let { title, description, padded = true, class: className, actions, children }: Props = $props()
</script>

<section
  class={[
    'flex min-h-0 min-w-0 flex-col rounded-xl border border-border bg-card shadow-card',
    className
  ]}
>
  {#if title || actions}
    <header
      class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-3"
    >
      <div class="min-w-0 flex-1">
        {#if title}<h2 class="text-sm font-semibold tracking-tight text-zinc-50">{title}</h2>{/if}
        {#if description}<p class="mt-0.5 text-[13px] text-zinc-500">{description}</p>{/if}
      </div>
      {#if actions}<div class="flex shrink-0 items-center gap-2">{@render actions()}</div>{/if}
    </header>
  {/if}
  <div class={['min-h-0 min-w-0 flex-1', padded && 'p-4']}>
    {@render children()}
  </div>
</section>
