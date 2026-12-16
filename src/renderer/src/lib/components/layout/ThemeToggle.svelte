<script lang="ts">
  import { theme } from '../../stores/theme.svelte'
  import Icon from '../ui/Icon.svelte'
  import Tooltip from '../ui/Tooltip.svelte'

  /** `compact` untuk toolbar padat (Workflow); header halaman memakai ukuran normal. */
  let { compact = false }: { compact?: boolean } = $props()

  const dark = $derived(theme.resolved === 'dark')
  const label = $derived(dark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap')
</script>

<!-- Tombol gelap/terang di header setiap halaman. Matahari kuning, bulan biru. -->
<Tooltip content={label}>
  {#snippet trigger(props)}
    <button
      {...props}
      type="button"
      onclick={() => theme.toggle()}
      aria-label={label}
      class={[
        compact ? 'size-7 rounded-md' : 'size-8 rounded-md',
        'relative flex shrink-0 items-center justify-center overflow-hidden border border-input bg-field transition-colors outline-none hover:border-white/20 hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring'
      ]}
    >
      <span
        class={[
          'absolute text-amber-400 transition-all duration-300 ease-[cubic-bezier(.2,.9,.3,1)]',
          dark ? 'scale-100 rotate-0 opacity-100' : 'scale-50 -rotate-90 opacity-0'
        ]}
      >
        <Icon name="sun" size={15} />
      </span>
      <span
        class={[
          'absolute text-indigo-400 transition-all duration-300 ease-[cubic-bezier(.2,.9,.3,1)]',
          dark ? 'scale-50 rotate-90 opacity-0' : 'scale-100 rotate-0 opacity-100'
        ]}
      >
        <Icon name="moon" size={15} />
      </span>
    </button>
  {/snippet}
</Tooltip>
