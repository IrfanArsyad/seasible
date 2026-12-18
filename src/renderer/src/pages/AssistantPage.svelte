<script lang="ts">
  import { onMount } from 'svelte'
  import AiChatSafe from '../lib/components/features/ai/AiChatSafe.svelte'
  import AiHistory from '../lib/components/features/ai/AiHistory.svelte'
  import AiSkillsModal from '../lib/components/features/ai/AiSkillsModal.svelte'
  import Page from '../lib/components/layout/Page.svelte'
  import { Button, Card } from '../lib/components/ui'
  import { ai } from '../lib/stores/ai.svelte'
  import { settings } from '../lib/stores/settings.svelte'
  import { skills } from '../lib/stores/skills.svelte'
  import { attempt } from '../lib/utils/action'

  let showSkills = $state(false)

  onMount(() => {
    // Percakapan yang sama sudah tampil penuh di sini, panel samping tidak perlu.
    ai.panelOpen = false
    void attempt(() => settings.load())
    void attempt(() => ai.loadHistory())
    void attempt(() => skills.load())
  })
</script>

<Page
  title="Asisten AI"
  description="Agen sysadmin dan DevOps: diagnosa masalah server dan aplikasi, pasang dan konfigurasi layanan, lalu verifikasi hasilnya. Juga bisa dibuka dari halaman mana pun lewat tombol Tanya AI (Ctrl+J)."
  layout="fill"
>
  {#snippet actions()}
    <Button icon="book" onclick={() => (showSkills = true)}>
      Skill{#if skills.loaded}<span class="ml-1 text-zinc-500 tabular-nums">
          {skills.list.length}
        </span>{/if}
    </Button>
  {/snippet}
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

<AiSkillsModal bind:open={showSkills} />
