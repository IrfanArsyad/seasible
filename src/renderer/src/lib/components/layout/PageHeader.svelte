<script lang="ts">
  import type { Snippet } from 'svelte'
  import AiButton from '../features/ai/AiButton.svelte'
  import ThemeToggle from './ThemeToggle.svelte'

  interface Props {
    title: string
    description?: string
    actions?: Snippet
    /** Sejajarkan isi header dengan konten halaman yang dibatasi lebarnya (max-w-7xl). */
    contained?: boolean
  }

  let { title, description, actions, contained = false }: Props = $props()
</script>

<header class="@container shrink-0 border-b border-border">
  <div
    class={[
      'flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-3 lg:px-8',
      contained && 'mx-auto max-w-7xl'
    ]}
  >
    <div class="min-w-0 flex-1 basis-64">
      <h1 class="truncate text-lg font-semibold tracking-tight text-zinc-50">{title}</h1>
      {#if description}<p class="mt-0.5 truncate text-[13px] text-zinc-500">{description}</p>{/if}
    </div>
    <div class="flex flex-wrap items-center justify-end gap-2">
      {@render actions?.()}
      <AiButton />
      <ThemeToggle />
    </div>
  </div>
</header>
