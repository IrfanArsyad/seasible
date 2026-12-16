<script lang="ts">
  interface Props {
    value?: string
    readonly?: boolean
    placeholder?: string
    onsave?: () => void
  }

  let { value = $bindable(''), readonly = false, placeholder, onsave }: Props = $props()

  let gutter: HTMLDivElement | undefined = $state()
  const lineCount = $derived(value.split('\n').length)

  function onKeydown(event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault()
      onsave?.()
      return
    }
    // Tab menyisipkan dua spasi, karena YAML tidak boleh memakai karakter tab.
    if (event.key === 'Tab' && !readonly) {
      event.preventDefault()
      const el = event.currentTarget
      const { selectionStart: start, selectionEnd: end } = el
      value = `${value.slice(0, start)}  ${value.slice(end)}`
      requestAnimationFrame(() => el.setSelectionRange(start + 2, start + 2))
    }
  }

  function syncScroll(event: Event & { currentTarget: HTMLTextAreaElement }): void {
    if (gutter) gutter.scrollTop = event.currentTarget.scrollTop
  }
</script>

<div
  class="flex h-full min-h-0 overflow-hidden rounded-md border border-border bg-zinc-950 font-mono text-xs leading-5"
>
  <div
    bind:this={gutter}
    class="overflow-hidden border-r border-border bg-card px-3 py-3 text-right text-zinc-500 select-none"
    aria-hidden="true"
  >
    {#each { length: lineCount }, i (i)}
      <div>{i + 1}</div>
    {/each}
  </div>
  <textarea
    bind:value
    {readonly}
    {placeholder}
    spellcheck="false"
    wrap="off"
    aria-label="Editor kode"
    class="min-h-0 flex-1 resize-none bg-transparent px-3 py-3 text-zinc-200 outline-none placeholder:text-zinc-500"
    onkeydown={onKeydown}
    onscroll={syncScroll}></textarea>
</div>
