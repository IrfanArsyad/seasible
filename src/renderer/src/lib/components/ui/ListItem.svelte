<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { ClassValue } from 'svelte/elements'
  import Icon, { type IconName } from './Icon.svelte'

  /** Baris daftar yang bisa dipilih, seperti riwayat run atau daftar file. */
  interface Props {
    selected?: boolean
    /** Ikon kecil di kiri. */
    icon?: IconName
    /**
     * `inset`: membulat dengan jarak, untuk daftar ber-padding.
     * `divided`: selebar daftar dengan garis pemisah, untuk daftar rapat di dalam Card.
     */
    variant?: 'inset' | 'divided'
    onclick?: () => void
    children: Snippet
    class?: ClassValue | null
  }

  let {
    selected = false,
    icon,
    variant = 'inset',
    onclick,
    children,
    class: className
  }: Props = $props()
</script>

<button
  type="button"
  aria-current={selected ? 'true' : undefined}
  class={[
    'flex w-full items-start gap-3 text-left transition-colors outline-none',
    'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
    variant === 'inset' ? 'rounded-md px-3 py-2' : 'border-b border-border px-4 py-3',
    selected ? 'bg-white/[0.06] text-zinc-100' : 'text-zinc-300 hover:bg-white/[0.04]',
    className
  ]}
  {onclick}
>
  {#if icon}<Icon name={icon} class="mt-0.5 text-zinc-500" />{/if}
  <span class="flex min-w-0 flex-1 flex-col gap-1">{@render children()}</span>
</button>
