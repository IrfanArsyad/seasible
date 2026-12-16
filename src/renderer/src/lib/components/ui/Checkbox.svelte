<script lang="ts">
  import { Checkbox } from 'bits-ui'
  import type { ClassValue } from 'svelte/elements'
  import Icon from './Icon.svelte'

  /** Checkbox gaya shadcn/ui, dengan label dan deskripsi opsional. */
  interface Props {
    checked?: boolean
    /** Sebagian terpilih, misalnya checkbox "pilih semua". */
    indeterminate?: boolean
    disabled?: boolean
    label?: string
    description?: string
    'aria-label'?: string
    onchange?: (checked: boolean) => void
    class?: ClassValue | null
  }

  let {
    checked = $bindable(false),
    indeterminate = false,
    disabled = false,
    label,
    description,
    'aria-label': ariaLabel,
    onchange,
    class: className
  }: Props = $props()

  const id = $props.id()
</script>

{#snippet box()}
  <Checkbox.Root
    {id}
    bind:checked
    {indeterminate}
    {disabled}
    aria-label={label ? undefined : ariaLabel}
    onCheckedChange={(value) => onchange?.(value)}
    class={[
      'peer flex size-4 shrink-0 items-center justify-center rounded-[4px] border shadow-xs outline-none',
      'transition-[background-color,border-color,box-shadow] duration-150',
      'border-zinc-600 hover:border-zinc-500 focus-visible:ring-[3px] focus-visible:ring-ring',
      'data-[state=checked]:border-primary-500 data-[state=checked]:bg-primary-500 data-[state=checked]:text-on-primary',
      'data-[state=indeterminate]:border-primary-500 data-[state=indeterminate]:bg-primary-500 data-[state=indeterminate]:text-on-primary',
      'disabled:cursor-not-allowed disabled:opacity-50',
      !label && className
    ]}
  >
    {#snippet children({ checked: on, indeterminate: partial })}
      {#if partial}
        <Icon name="minus" size={11} strokeWidth={3} class="animate-in zoom-in-50 duration-150" />
      {:else if on}
        <Icon name="check" size={11} strokeWidth={3} class="animate-in zoom-in-50 duration-150" />
      {/if}
    {/snippet}
  </Checkbox.Root>
{/snippet}

{#if label}
  <div class={['flex items-start gap-2.5', className]}>
    <div class="flex h-5 items-center">{@render box()}</div>
    <label
      for={id}
      class={[
        'min-w-0 cursor-pointer text-sm leading-5 text-zinc-200 select-none',
        disabled && 'cursor-not-allowed opacity-50'
      ]}
    >
      {label}
      {#if description}
        <span class="mt-0.5 block text-xs leading-relaxed text-zinc-500">{description}</span>
      {/if}
    </label>
  </div>
{:else}
  {@render box()}
{/if}
