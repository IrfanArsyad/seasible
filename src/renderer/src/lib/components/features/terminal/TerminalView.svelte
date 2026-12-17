<script lang="ts">
  import '@xterm/xterm/css/xterm.css'
  import { terminals, type TerminalTab } from '../../../stores/terminal.svelte'

  let { tab }: { tab: TerminalTab } = $props()

  let container = $state<HTMLDivElement | null>(null)

  /** Ukur ulang terminal; diabaikan saat elemen belum terlihat. */
  function fit(target: TerminalTab): void {
    try {
      target.fit.fit()
    } catch {
      // Elemen belum punya ukuran.
    }
  }

  $effect(() => {
    const el = container
    const current = tab
    if (!el) return
    // xterm hanya bisa di-`open` sekali; saat kembali ke halaman ini elemennya dipindahkan saja.
    if (current.term.element) el.appendChild(current.term.element)
    else current.term.open(el)

    const observer = new ResizeObserver(() => fit(current))
    observer.observe(el)
    fit(current)
    current.term.focus()

    const onContextMenu = (event: MouseEvent): void => {
      event.preventDefault()
      terminals.contextAction(current.term)
    }
    // Ctrl+scroll mengubah ukuran huruf; ditangkap lebih dulu supaya xterm tidak ikut menggulir.
    const onWheel = (event: WheelEvent): void => {
      if (!event.ctrlKey || event.deltaY === 0) return
      event.preventDefault()
      event.stopPropagation()
      terminals.zoom(event.deltaY < 0 ? 1 : -1)
    }
    el.addEventListener('contextmenu', onContextMenu)
    el.addEventListener('wheel', onWheel, { capture: true, passive: false })
    return () => {
      observer.disconnect()
      el.removeEventListener('contextmenu', onContextMenu)
      el.removeEventListener('wheel', onWheel, { capture: true })
    }
  })
</script>

<div bind:this={container} class="terminal-host h-full w-full overflow-hidden"></div>

<style>
  .terminal-host :global(.xterm) {
    height: 100%;
    padding: 10px 12px;
  }
  .terminal-host :global(.xterm-viewport) {
    background-color: transparent !important;
  }
</style>
