<script lang="ts">
  import { onMount } from 'svelte'
  import AiChatSafe from '../lib/components/features/ai/AiChatSafe.svelte'
  import AiHistory from '../lib/components/features/ai/AiHistory.svelte'
  import Page from '../lib/components/layout/Page.svelte'
  import { Card } from '../lib/components/ui'
  import { ai } from '../lib/stores/ai.svelte'
  import { settings } from '../lib/stores/settings.svelte'
  import { attempt } from '../lib/utils/action'

  onMount(() => {
    // Percakapan yang sama sudah tampil penuh di sini, panel samping tidak perlu.
    ai.panelOpen = false
    void attempt(() => settings.load())
    void attempt(() => ai.loadHistory())
  })
</script>

<Page
  title="Asisten AI"
  description="Tanya kondisi server, minta diagnosa, atau minta dibuatkan workflow. Juga bisa dibuka dari halaman mana pun lewat tombol Tanya AI (Ctrl+J)."
  layout="fill"
>
  <Card padded={false} class="min-h-0 flex-1 overflow-hidden">
    <div class="grid h-full min-h-0 grid-cols-[240px_1fr]">
      <aside class="min-h-0 border-r border-border" aria-label="Riwayat percakapan">
        <AiHistory />
      </aside>
      <div class="min-h-0">
        <AiChatSafe />
      </div>
    </div>
  </Card>
</Page>
