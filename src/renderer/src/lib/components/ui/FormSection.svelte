<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { ClassValue } from 'svelte/elements'
  import Icon, { type IconName } from './Icon.svelte'

  /** Kelompok field di dalam form panjang, dengan judul kecil dan ikon. */
  interface Props {
    title: string
    description?: string
    icon?: IconName
    class?: ClassValue | null
    children: Snippet
  }

  let { title, description, icon, class: className, children }: Props = $props()
</script>

<section class={['flex flex-col gap-4', className]}>
  <header class="flex items-center gap-2.5">
    {#if icon}
      <span
        class="flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-white/[0.03] text-zinc-400"
      >
        <Icon name={icon} size={13} />
      </span>
    {/if}
    <div class="min-w-0">
      <h3 class="text-[11px] font-semibold tracking-[0.08em] text-zinc-400 uppercase">{title}</h3>
      {#if description}
        <p class="mt-0.5 text-xs text-zinc-500">{description}</p>
      {/if}
    </div>
  </header>
  {@render children()}
</section>
