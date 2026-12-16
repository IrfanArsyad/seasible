<script lang="ts">
  import '@xterm/xterm/css/xterm.css'
  import type { TerminalTab } from '../../../stores/terminal.svelte'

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
    return () => observer.disconnect()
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
