<script lang="ts">
  import type { Snippet } from 'svelte'
  import PageHeader from './PageHeader.svelte'

  interface Props {
    title: string
    description?: string
    /** `fill`: konten mengisi tinggi layar (untuk editor/log). `scroll`: konten bisa digulir. */
    layout?: 'scroll' | 'fill'
    actions?: Snippet
    children: Snippet
  }

  let { title, description, layout = 'scroll', actions, children }: Props = $props()
</script>

<div class="flex h-full flex-col">
  <PageHeader {title} {description} {actions} contained={layout === 'scroll'} />
  {#if layout === 'scroll'}
    <div class="min-h-0 flex-1 overflow-y-auto">
      <div class="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-6 lg:px-8">
        {@render children()}
      </div>
    </div>
  {:else}
    <div class="flex min-h-0 flex-1 flex-col gap-4 px-6 py-5 lg:px-8">
      {@render children()}
    </div>
  {/if}
</div>
