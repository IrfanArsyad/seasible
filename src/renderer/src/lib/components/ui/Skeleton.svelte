<script lang="ts">
  import type { ClassValue } from 'svelte/elements'

  let { class: className }: { class?: ClassValue | null } = $props()
</script>

<div
  aria-hidden="true"
  class={[
    'animate-shimmer rounded-md bg-[linear-gradient(90deg,rgb(255_255_255/0.04)_25%,rgb(255_255_255/0.09)_37%,rgb(255_255_255/0.04)_63%)] bg-[length:400%_100%]',
    className
  ]}
></div>
