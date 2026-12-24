<script lang="ts">
  import { Popover } from 'bits-ui'
  import type { ClassValue } from 'svelte/elements'
  import { t } from '../../../i18n/index.svelte'
  import { targetText } from '../../../utils/host-target'
  import { Icon } from '../../ui'
  import { controlBorder, controlClass, popoverClass } from '../../ui/styles'
  import ServerPicker from './ServerPicker.svelte'

  /** Kolom ringkas untuk memilih server; daftarnya terbuka saat diklik. */
  interface Props {
    value?: string
    placeholder?: string
    invalid?: boolean
    onchange?: (value: string) => void
    'aria-label'?: string
    class?: ClassValue | null
  }

  let {
    value = $bindable(''),
    placeholder,
    invalid = false,
    onchange,
    'aria-label': ariaLabel,
    class: className
  }: Props = $props()
</script>

<Popover.Root>
  <Popover.Trigger
    aria-label={ariaLabel ?? t('Server tujuan')}
    class={[
      controlClass,
      controlBorder(invalid),
      'flex h-8 items-center gap-2 text-left state-open:border-primary-500/70 state-open:ring-[3px] state-open:ring-ring',
      className
    ]}
  >
    <Icon name="server" size={14} class="shrink-0 text-zinc-500" />
    <span class={['min-w-0 flex-1 truncate', !value && 'text-zinc-500']}>
      {value ? targetText(value) : (placeholder ?? targetText(''))}
    </span>
    <Icon name="chevronUpDown" size={13} class="shrink-0 text-zinc-500" />
  </Popover.Trigger>
  <Popover.Portal>
    <Popover.Content
      align="start"
      sideOffset={6}
      collisionPadding={12}
      class={[
        popoverClass,
        'max-h-[min(24rem,var(--bits-popover-content-available-height))] w-72 overflow-y-auto p-3'
      ]}
    >
      <ServerPicker
        {value}
        onchange={(next) => {
          value = next
          onchange?.(next)
        }}
      />
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>
