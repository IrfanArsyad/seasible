<script lang="ts">
  import type { Snippet } from 'svelte'

  let { children }: { children: Snippet } = $props()
</script>

<kbd
  class="pointer-events-none inline-flex h-5 min-w-5 items-center justify-center gap-0.5 rounded border border-white/10 bg-white/[0.05] px-1 font-sans text-[10px] font-medium text-zinc-400"
>
  {@render children()}
</kbd>
