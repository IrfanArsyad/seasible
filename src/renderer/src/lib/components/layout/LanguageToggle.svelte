<script lang="ts">
  import { i18n, t } from '../../i18n/index.svelte'
  import Tooltip from '../ui/Tooltip.svelte'

  /** Tombol bahasa di bilah judul: tukar Indonesia dan Inggris. Pilihan lengkap ada di Settings. */
  const next = $derived(i18n.locale === 'id' ? 'en' : 'id')
  const label = $derived(next === 'en' ? 'Switch to English' : t('Ganti ke Bahasa Indonesia'))
</script>

<Tooltip content={label}>
  {#snippet trigger(props)}
    <button
      {...props}
      type="button"
      onclick={() => i18n.set(next)}
      aria-label={label}
      class="flex h-7 shrink-0 items-center justify-center rounded-md px-1.5 text-[11px] font-semibold tracking-wide text-zinc-400 transition-colors outline-none hover:bg-white/[0.06] hover:text-zinc-100 focus-visible:ring-[3px] focus-visible:ring-ring"
    >
      {i18n.locale === 'id' ? 'ID' : 'EN'}
    </button>
  {/snippet}
</Tooltip>
