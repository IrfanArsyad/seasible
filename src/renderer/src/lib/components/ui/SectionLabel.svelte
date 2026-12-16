<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { ClassValue } from 'svelte/elements'

  /** Judul kecil berhuruf kapital untuk memisahkan kelompok isi, misalnya "Sistem" atau "Disk". */
  interface Props {
    /** Elemen heading sesuai posisinya di halaman. */
    as?: 'h2' | 'h3' | 'p'
    children: Snippet
    class?: ClassValue | null
  }

  let { as = 'h3', children, class: className }: Props = $props()
</script>

<svelte:element
  this={as}
  class={[
    'flex items-center gap-2 text-[11px] font-semibold tracking-[0.08em] text-zinc-400 uppercase',
    className
  ]}
>
  {@render children()}
</svelte:element>
