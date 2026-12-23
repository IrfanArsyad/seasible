<script lang="ts">
  /**
   * Teks jawaban AI dengan format markdown sederhana: blok kode (dengan tombol salin), `kode`,
   * **tebal**, *miring*, judul, daftar, tabel, kutipan, dan garis pemisah.
   * Dirender sebagai elemen biasa (tanpa HTML mentah), jadi isi dari model tidak bisa menyisipkan HTML.
   */
  import { t } from '../../../i18n/index.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { Icon } from '../../ui'

  let { text }: { text: string } = $props()

  type Inline = { type: 'text' | 'code' | 'bold' | 'italic'; value: string }
  /** `marker`: "•" untuk daftar biasa, "1." untuk daftar bernomor. */
  type Block =
    | { type: 'code'; value: string; lang: string }
    | { type: 'line'; parts: Inline[]; marker: string; heading: boolean; indent: boolean }
    | { type: 'quote'; parts: Inline[] }
    | { type: 'rule' }
    | { type: 'table'; head: Inline[][]; rows: Inline[][][] }

  function inline(line: string): Inline[] {
    const parts: Inline[] = []
    const pattern = /`([^`]+)`|\*\*([^*]+)\*\*|(?<![\w*])\*([^*\s][^*]*?)\*(?![\w*])/g
    let last = 0
    for (const match of line.matchAll(pattern)) {
      if (match.index > last) parts.push({ type: 'text', value: line.slice(last, match.index) })
      parts.push(
        match[1] !== undefined
          ? { type: 'code', value: match[1] }
          : match[2] !== undefined
            ? { type: 'bold', value: match[2] }
            : { type: 'italic', value: match[3] }
      )
      last = match.index + match[0].length
    }
    if (last < line.length) parts.push({ type: 'text', value: line.slice(last) })
    return parts
  }

  const cells = (row: string): Inline[][] =>
    row
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => inline(c.trim()))

  const isRow = (line: string): boolean => /^\s*\|.*\|\s*$/.test(line)
  const isDivider = (line: string): boolean =>
    /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line)

  const blocks = $derived.by(() => {
    const result: Block[] = []
    // Blok kode yang belum ditutup (masih mengalir) tetap tampil sebagai kode.
    // Baris kosong di awal jawaban tidak perlu ditampilkan.
    const fences = text.replace(/^\s*\n/, '').split(/^[ \t]*```/m)
    fences.forEach((chunk, i) => {
      if (i % 2 === 1) {
        const newline = chunk.indexOf('\n')
        const lang = newline >= 0 ? chunk.slice(0, newline).trim() : ''
        const body = newline >= 0 ? chunk.slice(newline + 1) : ''
        result.push({ type: 'code', value: body.replace(/\n$/, ''), lang })
        return
      }
      const lines = chunk.split('\n')
      for (let n = 0; n < lines.length; n++) {
        const raw = lines[n]
        if (isRow(raw) && n + 1 < lines.length && isDivider(lines[n + 1])) {
          const rows: Inline[][][] = []
          let k = n + 2
          while (k < lines.length && isRow(lines[k])) rows.push(cells(lines[k++]))
          result.push({ type: 'table', head: cells(raw), rows })
          n = k - 1
          continue
        }
        if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(raw)) {
          result.push({ type: 'rule' })
          continue
        }
        const quote = /^\s*>\s?(.*)$/.exec(raw)
        if (quote) {
          result.push({ type: 'quote', parts: inline(quote[1]) })
          continue
        }
        const list = /^(\s*)([-*]|\d+[.)])\s+/.exec(raw)
        const heading = /^#{1,6}\s+/.test(raw)
        const line = raw.slice(list?.[0].length ?? 0).replace(/^#{1,6}\s+/, '')
        const marker = list ? (/\d/.test(list[2]) ? list[2].replace(')', '.') : '•') : ''
        result.push({
          type: 'line',
          parts: inline(line),
          marker,
          heading,
          indent: Boolean(list && list[1].length >= 2)
        })
      }
    })
    return result
  })

  async function copy(value: string): Promise<void> {
    await navigator.clipboard.writeText(value)
    toast.success(t('Kode disalin.'))
  }
</script>

{#snippet spans(parts: Inline[])}
  <!-- prettier-ignore -->
  {#each parts as part, j (j)}{#if part.type === 'code'}<code>{part.value}</code>{:else if part.type === 'bold'}<strong class="font-semibold text-zinc-50">{part.value}</strong>{:else if part.type === 'italic'}<em>{part.value}</em>{:else}{part.value}{/if}{/each}
{/snippet}

<div class="flex flex-col gap-1 text-sm leading-relaxed text-zinc-200">
  {#each blocks as block, i (i)}
    {#if block.type === 'code'}
      <div
        class="group/code relative my-1 overflow-hidden rounded-md border border-border bg-white/[0.03]"
      >
        <div
          class="flex h-7 items-center justify-between border-b border-border/60 bg-white/[0.03] pr-1 pl-3 text-[11px] text-zinc-500"
        >
          <span class="font-mono">{block.lang || t('kode')}</span>
          <button
            type="button"
            class="flex h-5 items-center gap-1 rounded px-1.5 hover:bg-white/[0.08] hover:text-zinc-200"
            aria-label={t('Salin kode')}
            onclick={() => copy(block.value)}
          >
            <Icon name="copy" size={11} />
            {t('Salin')}
          </button>
        </div>
        <pre class="overflow-x-auto px-3 py-2 font-mono text-xs text-zinc-200">{block.value}</pre>
      </div>
    {:else if block.type === 'table'}
      <div class="my-1 overflow-x-auto rounded-md border border-border">
        <table class="w-full text-left text-[13px]">
          <thead class="bg-white/[0.04] text-zinc-100">
            <tr>
              {#each block.head as cell, c (c)}
                <th class="border-b border-border px-3 py-1.5 font-semibold">
                  {@render spans(cell)}
                </th>
              {/each}
            </tr>
          </thead>
          <tbody>
            {#each block.rows as row, r (r)}
              <tr class="border-b border-border/60 last:border-0">
                {#each row as cell, c (c)}
                  <td class="px-3 py-1.5 align-top">{@render spans(cell)}</td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else if block.type === 'rule'}
      <hr class="my-2 border-border" />
    {:else if block.type === 'quote'}
      <p class="border-l-2 border-primary-500/50 pl-3 text-zinc-400">
        {@render spans(block.parts)}
      </p>
    {:else if block.parts.length}
      <p
        class={[
          'break-words',
          block.marker && 'flex gap-2',
          block.indent && 'pl-5',
          block.heading && 'mt-1 font-semibold text-zinc-50'
        ]}
      >
        {#if block.marker}
          <span class={['shrink-0 text-primary-400', block.marker !== '•' && 'tabular-nums']}>
            {block.marker}
          </span>
        {/if}
        <span>{@render spans(block.parts)}</span>
      </p>
    {:else}
      <div class="h-1.5"></div>
    {/if}
  {/each}
</div>
