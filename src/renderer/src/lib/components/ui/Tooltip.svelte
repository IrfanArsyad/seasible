<script lang="ts">
  import type { Snippet } from 'svelte'
  import { Tooltip } from 'bits-ui'

  interface Props {
    content: string
    side?: 'top' | 'right' | 'bottom' | 'left'
    disabled?: boolean
    /** Elemen pemicu. Sebarkan `props` ke elemen tersebut. */
    trigger: Snippet<[props: Record<string, unknown>]>
  }

  let { content, side = 'top', disabled = false, trigger }: Props = $props()
</script>

<Tooltip.Root delayDuration={250} {disabled}>
  <Tooltip.Trigger>
    {#snippet child({ props })}{@render trigger(props)}{/snippet}
  </Tooltip.Trigger>
  <Tooltip.Portal>
    <Tooltip.Content
      {side}
      sideOffset={6}
      collisionPadding={8}
      class={[
        'z-[60] max-w-64 rounded-md border border-border bg-zinc-100 px-2.5 py-1.5 text-xs font-medium text-zinc-900 shadow-popover',
        'state-open:animate-in state-open:fade-in-0 state-open:zoom-in-95',
        'state-closed:animate-out state-closed:fade-out-0 state-closed:zoom-out-95',
        'data-[side=bottom]:slide-in-from-top-1 data-[side=top]:slide-in-from-bottom-1',
        'data-[side=left]:slide-in-from-right-1 data-[side=right]:slide-in-from-left-1'
      ]}
    >
      {content}
    </Tooltip.Content>
  </Tooltip.Portal>
</Tooltip.Root>
