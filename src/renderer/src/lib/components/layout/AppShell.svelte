<script lang="ts">
  import type { Snippet } from 'svelte'
  import { Tooltip } from 'bits-ui'
  import { ai } from '../../stores/ai.svelte'
  import { layout } from '../../stores/layout.svelte'
  import { router } from '../../stores/router.svelte'
  import { isMac } from '../../utils/platform'
  import AiPanel from '../features/ai/AiPanel.svelte'
  import CommandPalette from './CommandPalette.svelte'
  import Sidebar from './Sidebar.svelte'
  import StatusBar from './StatusBar.svelte'
  import TitleBar from './TitleBar.svelte'

  let { children }: { children: Snippet } = $props()

  /**
   * Jaring pengaman: modal/menu (bits-ui) mengunci klik di <body> selama terbuka. Bila modal
   * hilang sebelum sempat menutup dengan benar (mis. halamannya dimuat ulang), kunci itu
   * tertinggal dan seluruh aplikasi tidak bisa diklik. Lepaskan bila tidak ada lapisan terbuka.
   */
  const OPEN_LAYER =
    '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"][data-state="open"], [role="listbox"][data-state="open"]'
  $effect(() => {
    const timer = setInterval(() => {
      if (document.body.style.pointerEvents !== 'none') return
      if (document.querySelector(OPEN_LAYER)) return
      document.body.style.pointerEvents = ''
    }, 1500)
    return () => clearInterval(timer)
  })

  const OPEN_DIALOG = ['dialog', 'alertdialog']
    .map((role) => `[role="${role}"][data-state="open"]`)
    .join()

  function onKeydown(event: KeyboardEvent): void {
    // Sudah dipakai komponen yang terfokus, mis. Ctrl+J dan Ctrl+K di editor file.
    if (event.defaultPrevented) return
    // Di terminal, Ctrl+K/J/B milik shell (hapus baris, enter, mundur satu huruf). Di macOS
    // hanya ⌘ yang dipakai, dan itu tidak pernah milik shell.
    if (!isMac && event.target instanceof Element && event.target.closest('.xterm')) return
    const mod = event.metaKey || (event.ctrlKey && !isMac)
    if (mod && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      // Dialog yang terbuka bisa berisi ketikan yang belum disimpan; pindah halaman membuangnya.
      if (!layout.commandOpen && document.querySelector(OPEN_DIALOG)) return
      layout.commandOpen = !layout.commandOpen
    }
    if (mod && event.key.toLowerCase() === 'j') {
      event.preventDefault()
      if (router.current === 'assistant') return
      ai.togglePanel()
    }
    if (mod && event.key.toLowerCase() === 'b') {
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
