<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { ai } from '../../../stores/ai.svelte'
  import { router } from '../../../stores/router.svelte'
  import { keys } from '../../../utils/platform'
  import Icon from '../../ui/Icon.svelte'
  import Tooltip from '../../ui/Tooltip.svelte'
</script>

<!-- Tombol panel Asisten AI di bilah judul. Disembunyikan di halaman Asisten sendiri. -->
{#if router.current !== 'assistant'}
  <Tooltip content={t('Asisten AI ({keys})', { keys: keys('Ctrl+J') })}>
    {#snippet trigger(props)}
      <button
        {...props}
        type="button"
        aria-pressed={ai.panelOpen}
        onclick={() => ai.togglePanel()}
        class={[
          'flex h-7 items-center gap-1.5 rounded-md px-2 text-[12.5px] font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
          ai.panelOpen
            ? 'bg-white/[0.08] text-zinc-50'
            : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100'
        ]}
      >
        <Icon name="bot" size={15} class="text-violet-400" />
        {t('Tanya AI')}
      </button>
    {/snippet}
  </Tooltip>
{/if}
