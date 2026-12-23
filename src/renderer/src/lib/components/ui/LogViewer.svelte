<script lang="ts">
  import { tk } from '@shared/i18n'
  import { t } from '../../i18n/index.svelte'
  import { tick } from 'svelte'
  import type { AnsiSegment } from '../../utils/ansi'

  interface Props {
    chunks: AnsiSegment[][]
    placeholder?: string
  }

  let { chunks, placeholder = tk('Belum ada output.') }: Props = $props()

  let container: HTMLPreElement | undefined = $state()
  let followTail = true

  function onScroll(): void {
    if (!container) return
    const distance = container.scrollHeight - container.scrollTop - container.clientHeight
    followTail = distance < 40
  }

  // Ikuti output terbaru selama pengguna tidak sedang menggulir ke atas.
  $effect(() => {
    void chunks
    void chunks.length
    if (!followTail) return
    void tick().then(() => {
      if (container) container.scrollTop = container.scrollHeight
    })
  })
</script>

<pre
  bind:this={container}
  onscroll={onScroll}
  class="h-full min-h-0 overflow-auto bg-zinc-950 p-4 font-mono text-xs leading-5 break-all whitespace-pre-wrap text-zinc-300">{#if chunks.length === 0}<span
      class="text-zinc-500">{t(placeholder)}</span
    >{:else}{#each chunks as chunk, i (i)}{#each chunk as segment, j (j)}<span
          class={segment.className}>{segment.text}</span
        >{/each}{/each}{/if}</pre>
