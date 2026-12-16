<script lang="ts" module>
  import type { IconName } from './Icon.svelte'

  export type MenuItem =
    | {
        label: string
        icon?: IconName
        onselect: () => void
        danger?: boolean
        disabled?: boolean
        shortcut?: string
      }
    | { separator: true }
    | { heading: string }
</script>

<script lang="ts">
  import type { Snippet } from 'svelte'
  import { DropdownMenu } from 'bits-ui'
  import Icon from './Icon.svelte'
  import { menuItemClass, popoverClass } from './styles'

  interface Props {
    items: MenuItem[]
    align?: 'start' | 'center' | 'end'
    /** Tombol pemicu. Sebarkan `props` ke elemen tersebut. */
    trigger: Snippet<[props: Record<string, unknown>]>
  }

  let { items, align = 'end', trigger }: Props = $props()
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}{@render trigger(props)}{/snippet}
  </DropdownMenu.Trigger>
  <DropdownMenu.Portal>
    <DropdownMenu.Content
      {align}
      sideOffset={6}
      collisionPadding={8}
      class={[popoverClass, 'min-w-48 origin-(--bits-floating-transform-origin)']}
    >
      {#each items as item, index (index)}
        {#if 'separator' in item}
          <DropdownMenu.Separator class="-mx-1 my-1 h-px bg-border" />
        {:else if 'heading' in item}
          <p class="px-2 pt-1.5 pb-1 text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
            {item.heading}
          </p>
        {:else}
          <DropdownMenu.Item
            onSelect={item.onselect}
            disabled={item.disabled}
            class={[
              menuItemClass,
              item.danger &&
                'text-red-400 data-highlighted:bg-red-500/10 data-highlighted:text-red-300'
            ]}
          >
            {#if item.icon}
              <Icon
                name={item.icon}
                size={14}
                class={item.danger ? 'text-red-400' : 'text-zinc-400'}
              />
            {/if}
            <span class="flex-1">{item.label}</span>
            {#if item.shortcut}
              <span class="text-xs tracking-wider text-zinc-500">{item.shortcut}</span>
            {/if}
          </DropdownMenu.Item>
        {/if}
      {/each}
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>
