<script lang="ts">
  import { fly } from 'svelte/transition'
  import { ai } from '../../../stores/ai.svelte'
  import { pageLabel } from '../../../stores/page-context.svelte'
  import { router } from '../../../stores/router.svelte'
  import { settings } from '../../../stores/settings.svelte'
  import { AI_PROVIDER_LABEL } from '../../../utils/ai-providers'
  import { Button, Icon, Kbd } from '../../ui'
  import AiChatSafe from './AiChatSafe.svelte'
</script>

<!-- Panel asisten di sisi kanan: halaman tetap terlihat dan bisa dipakai di sebelahnya. -->
<aside
  class="flex w-[400px] max-w-[45vw] shrink-0 flex-col border-l border-border bg-card"
  transition:fly={{ x: 24, duration: 200 }}
  aria-label="Asisten AI"
>
  <header class="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3">
    <span
      class="flex size-7 items-center justify-center rounded-md bg-primary-500/15 text-primary-300"
    >
      <Icon name="bot" size={15} />
    </span>
    <div class="min-w-0 flex-1">
      <p class="text-sm font-semibold text-zinc-50">Asisten AI</p>
      <p class="truncate text-[11px] text-zinc-500">
        {#if settings.current}{`${AI_PROVIDER_LABEL[settings.current.ai.provider]} · `}{/if}Fokus:
        {pageLabel(router.current)}
      </p>
    </div>
    <Button
      size="icon-sm"
      variant="ghost"
      icon="plus"
      tooltip="Percakapan baru"
      disabled={!ai.entries.length}
      onclick={() => ai.reset()}
    />
    <Button
      size="icon-sm"
      variant="ghost"
      icon="external"
      tooltip="Buka layar penuh"
      onclick={() => router.go('assistant')}
    />
    <Button
      size="icon-sm"
      variant="ghost"
      icon="x"
      tooltip="Tutup (Ctrl+J)"
      onclick={() => (ai.panelOpen = false)}
    />
  </header>
  <div class="min-h-0 flex-1">
    <AiChatSafe compact />
  </div>
  <p class="border-t border-border px-3 py-1.5 text-[11px] text-zinc-500">
    <Kbd>Ctrl</Kbd>
    <Kbd>J</Kbd> buka/tutup panel
  </p>
</aside>
