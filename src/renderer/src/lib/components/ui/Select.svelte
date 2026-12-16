<script lang="ts" module>
  export interface SelectOption<V> {
    value: V
    label: string
    /** Teks kecil di bawah label pada daftar pilihan. */
    description?: string
    disabled?: boolean
  }

  export interface SelectGroup<V> {
    label: string
    options: SelectOption<V>[]
  }
</script>

<script lang="ts" generics="T extends string | number">
  import type { ClassValue } from 'svelte/elements'
  import { Select } from 'bits-ui'
  import Field from './Field.svelte'
  import Icon from './Icon.svelte'
  import { controlBorder, controlClass, menuItemClass, popoverClass } from './styles'

  interface Props {
    label?: string
    hint?: string
    error?: string
    value?: T
    options?: SelectOption<T>[]
    groups?: SelectGroup<T>[]
    placeholder?: string
    disabled?: boolean
    id?: string
    class?: ClassValue | null
    /** Kelas untuk tombol pemicu, misalnya lebar tetap. */
    triggerClass?: ClassValue | null
    'aria-label'?: string
    onchange?: (value: T) => void
  }

  let {
    label,
    hint,
    error,
    value = $bindable(),
    options = [],
    groups = [],
    placeholder = 'Pilih...',
    disabled = false,
    id,
    class: className,
    triggerClass,
    'aria-label': ariaLabel,
    onchange
  }: Props = $props()

  const generatedId = $props.id()
  const selectId = $derived(id ?? generatedId)

  const all = $derived([...options, ...groups.flatMap((g) => g.options)])
  const items = $derived(
    all.map((o) => ({ value: String(o.value), label: o.label, disabled: o.disabled }))
  )
  const selected = $derived(all.find((o) => o.value === value))

  function change(next: string): void {
    const option = all.find((o) => String(o.value) === next)
    if (!option) return
    value = option.value
    onchange?.(option.value)
  }
</script>

{#snippet item(option: (typeof all)[number])}
  <Select.Item
    value={String(option.value)}
    label={option.label}
    disabled={option.disabled}
    class={[menuItemClass, 'pr-8']}
  >
    {#snippet children({ selected: isSelected })}
      <span class="flex min-w-0 flex-col">
        <span class="truncate">{option.label}</span>
        {#if option.description}
          <span class="truncate text-xs text-zinc-500">{option.description}</span>
        {/if}
      </span>
      {#if isSelected}
        <Icon name="check" size={14} class="absolute right-2 text-primary-400" />
      {/if}
    {/snippet}
  </Select.Item>
{/snippet}

<Field id={selectId} {label} {hint} {error} class={className}>
  <Select.Root
    type="single"
    value={value === undefined || value === null ? '' : String(value)}
    onValueChange={change}
    {items}
    {disabled}
  >
    <Select.Trigger
      id={selectId}
      aria-label={ariaLabel ?? label}
      aria-invalid={Boolean(error)}
      class={[
        controlClass,
        controlBorder(Boolean(error)),
        'flex h-8 items-center justify-between gap-2 text-left state-open:border-primary-500/70 state-open:ring-[3px] state-open:ring-ring',
        triggerClass
      ]}
    >
      <span class={['truncate', !selected && 'text-zinc-500']}>
        {selected?.label ?? placeholder}
      </span>
      <Icon name="chevronUpDown" size={14} class="text-zinc-500" />
    </Select.Trigger>
    <Select.Portal>
      <Select.Content
        sideOffset={6}
        collisionPadding={8}
        class={[
          popoverClass,
          'max-h-[min(var(--bits-floating-available-height),20rem)] w-(--bits-floating-anchor-width) min-w-44 origin-(--bits-floating-transform-origin) overflow-y-auto'
        ]}
      >
        <Select.Viewport>
          {#each options as option (option.value)}
            {@render item(option)}
          {/each}
          {#each groups as group (group.label)}
            {#if group.options.length > 0}
              <Select.Group>
                <Select.GroupHeading
                  class="px-2 pt-2 pb-1 text-[11px] font-medium tracking-wide text-zinc-500 uppercase"
                >
                  {group.label}
                </Select.GroupHeading>
                {#each group.options as option (option.value)}
                  {@render item(option)}
                {/each}
              </Select.Group>
            {/if}
          {/each}
          {#if all.length === 0}
            <p class="px-2 py-3 text-center text-xs text-zinc-500">Tidak ada pilihan.</p>
          {/if}
        </Select.Viewport>
      </Select.Content>
    </Select.Portal>
  </Select.Root>
</Field>
