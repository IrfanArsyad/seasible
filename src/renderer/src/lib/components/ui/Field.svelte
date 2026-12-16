<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { ClassValue } from 'svelte/elements'
  import { slide } from 'svelte/transition'
  import { labelClass } from './styles'

  interface Props {
    id?: string
    label?: string
    hint?: string
    error?: string
    class?: ClassValue | null
    children: Snippet
  }

  let { id, label, hint, error, class: className, children }: Props = $props()
</script>

<div class={['flex min-w-0 flex-col gap-1.5', className]}>
  {#if label}
    <label for={id} class={labelClass}>{label}</label>
  {/if}
  {@render children()}
  {#if error}
    <p class="text-xs text-red-400" transition:slide={{ duration: 120 }}>{error}</p>
  {:else if hint}
    <p class="text-xs leading-relaxed text-zinc-500">{hint}</p>
  {/if}
</div>
