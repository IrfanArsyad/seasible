<script lang="ts">
  import { t } from '../../i18n/index.svelte'
  import { theme } from '../../stores/theme.svelte'
  import Icon from '../ui/Icon.svelte'
  import Tooltip from '../ui/Tooltip.svelte'

  const dark = $derived(theme.resolved === 'dark')
  const label = $derived(dark ? t('Ganti ke mode terang') : t('Ganti ke mode gelap'))
</script>

<!-- Tombol gelap/terang di bilah judul. Matahari kuning, bulan biru. -->
<Tooltip content={label}>
  {#snippet trigger(props)}
    <button
      {...props}
      type="button"
      onclick={() => theme.toggle()}
      aria-label={label}
      class="relative flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-md transition-colors outline-none hover:bg-white/[0.06] focus-visible:ring-[3px] focus-visible:ring-ring"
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
