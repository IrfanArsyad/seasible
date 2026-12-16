<script lang="ts">
  /**
   * Teks jawaban AI dengan format markdown sederhana: blok kode, `kode`, **tebal**, dan daftar.
   * Dirender sebagai elemen biasa (tanpa HTML mentah), jadi isi dari model tidak bisa menyisipkan HTML.
   */
  let { text }: { text: string } = $props()

  type Inline = { type: 'text' | 'code' | 'bold'; value: string }
  /** `marker`: "•" untuk daftar biasa, "1." untuk daftar bernomor. */
  type Block =
    | { type: 'code'; value: string }
    | { type: 'line'; parts: Inline[]; marker: string; heading: boolean }

  function inline(line: string): Inline[] {
    const parts: Inline[] = []
    const pattern = /`([^`]+)`|\*\*([^*]+)\*\*/g
    let last = 0
    for (const match of line.matchAll(pattern)) {
      if (match.index > last) parts.push({ type: 'text', value: line.slice(last, match.index) })
      parts.push(
        match[1] !== undefined
          ? { type: 'code', value: match[1] }
          : { type: 'bold', value: match[2] }
      )
      last = match.index + match[0].length
    }
    if (last < line.length) parts.push({ type: 'text', value: line.slice(last) })
    return parts
  }

  const blocks = $derived.by(() => {
    const result: Block[] = []
    const fences = text.split(/```[\w-]*\n?/)
    fences.forEach((chunk, i) => {
      if (i % 2 === 1) {
        result.push({ type: 'code', value: chunk.replace(/\n$/, '') })
        return
      }
      for (const raw of chunk.split('\n')) {
        const list = /^\s*([-*]|\d+[.)])\s+/.exec(raw)
        const heading = /^#{1,6}\s+/.test(raw)
        const line = raw.slice(list?.[0].length ?? 0).replace(/^#{1,6}\s+/, '')
        const marker = list ? (/\d/.test(list[1]) ? list[1].replace(')', '.') : '•') : ''
        result.push({ type: 'line', parts: inline(line), marker, heading })
      }
    })
    return result
  })
</script>

<div class="flex flex-col gap-1 text-sm leading-relaxed text-zinc-200">
  {#each blocks as block, i (i)}
    {#if block.type === 'code'}
      <pre
        class="my-1 overflow-x-auto rounded-md border border-border bg-black/40 px-3 py-2 font-mono text-xs text-zinc-200">{block.value}</pre>
    {:else if block.parts.length}
      <p
        class={[
          'break-words',
          block.marker && 'flex gap-2',
          block.heading && 'mt-1 font-semibold text-zinc-50'
        ]}
      >
        {#if block.marker}
          <span class={['shrink-0 text-primary-400', block.marker !== '•' && 'tabular-nums']}>
            {block.marker}
          </span>
        {/if}
        <span>
          <!-- prettier-ignore -->
          {#each block.parts as part, j (j)}{#if part.type === 'code'}<code>{part.value}</code>{:else if part.type === 'bold'}<strong class="font-semibold text-zinc-50">{part.value}</strong>{:else}{part.value}{/if}{/each}
        </span>
      </p>
    {:else}
      <div class="h-1.5"></div>
    {/if}
  {/each}
</div>
