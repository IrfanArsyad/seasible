<script lang="ts">
  import { ai } from '../../../stores/ai.svelte'
  import { router } from '../../../stores/router.svelte'
  import { Button } from '../../ui'

  /** `compact` untuk toolbar padat (Workflow); header halaman memakai ukuran normal. */
  let { compact = false }: { compact?: boolean } = $props()
</script>

<!-- Tombol "Tanya AI" di header setiap halaman. Disembunyikan di halaman Asisten sendiri. -->
{#if router.current !== 'assistant'}
  <Button
    size={compact ? 'sm' : 'md'}
    variant={ai.panelOpen ? 'soft' : 'secondary'}
    icon="bot"
    tooltip="Asisten AI (Ctrl+J)"
    aria-pressed={ai.panelOpen}
    onclick={() => ai.togglePanel()}
  >
    <span class="hidden @2xl:inline">Tanya AI</span>
  </Button>
{/if}
