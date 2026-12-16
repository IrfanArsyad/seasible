<script lang="ts">
  import { onMount } from 'svelte'
  import AiChatSafe from '../lib/components/features/ai/AiChatSafe.svelte'
  import Page from '../lib/components/layout/Page.svelte'
  import { Button, Card } from '../lib/components/ui'
  import { ai } from '../lib/stores/ai.svelte'
  import { settings } from '../lib/stores/settings.svelte'
  import { attempt } from '../lib/utils/action'

  onMount(() => {
    // Percakapan yang sama sudah tampil penuh di sini, panel samping tidak perlu.
    ai.panelOpen = false
    void attempt(() => settings.load())
  })
</script>

<Page
  title="Asisten AI"
  description="Tanya kondisi server, minta diagnosa, atau minta dibuatkan workflow. Juga bisa dibuka dari halaman mana pun lewat tombol Tanya AI (Ctrl+J)."
  layout="fill"
>
  {#snippet actions()}
    <Button icon="plus" disabled={!ai.entries.length} onclick={() => ai.reset()}>
      Percakapan baru
    </Button>
  {/snippet}

  <Card padded={false} class="min-h-0 flex-1 overflow-hidden">
    <AiChatSafe />
  </Card>
</Page>
