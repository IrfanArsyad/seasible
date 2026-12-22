<script lang="ts">
  import type { Snippet } from 'svelte'
  import { Tooltip } from 'bits-ui'
  import { ai } from '../../stores/ai.svelte'
  import { layout } from '../../stores/layout.svelte'
  import { router } from '../../stores/router.svelte'
  import AiPanel from '../features/ai/AiPanel.svelte'
  import CommandPalette from './CommandPalette.svelte'
  import Sidebar from './Sidebar.svelte'
  import StatusBar from './StatusBar.svelte'
  import TitleBar from './TitleBar.svelte'

  let { children }: { children: Snippet } = $props()

  function onKeydown(event: KeyboardEvent): void {
    // Di terminal, Ctrl+K/J/B milik shell (hapus baris, enter, mundur satu huruf).
    if (event.target instanceof Element && event.target.closest('.xterm')) return
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      layout.commandOpen = !layout.commandOpen
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'j') {
      event.preventDefault()
      if (router.current === 'assistant') return
      ai.togglePanel()
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') {
      event.preventDefault()
      layout.toggleSidebar()
    }
  }
</script>

<svelte:window bind:innerWidth={layout.width} onkeydown={onKeydown} />

<Tooltip.Provider delayDuration={250}>
  <div class="flex h-full flex-col">
    <TitleBar />
    <div class="flex min-h-0 flex-1">
      <Sidebar />
      <main class="relative min-w-0 flex-1 overflow-hidden bg-background">
        {@render children()}
      </main>
      {#if ai.panelOpen && router.current !== 'assistant'}
        <AiPanel />
      {/if}
    </div>
    <StatusBar />
  </div>
  <CommandPalette />
</Tooltip.Provider>
