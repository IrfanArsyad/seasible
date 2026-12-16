<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements'
  import Field from './Field.svelte'
  import Icon, { type IconName } from './Icon.svelte'
  import { controlBorder, controlClass } from './styles'

  interface Props extends Omit<HTMLInputAttributes, 'value'> {
    label?: string
    hint?: string
    error?: string
    value?: string | number | null
    /** Huruf monospace untuk path, host, atau perintah. */
    mono?: boolean
    /** Ikon di dalam kolom sebelah kiri, misalnya `search`. */
    icon?: IconName
  }

  let {
    label,
    hint,
    error,
    value = $bindable(),
    mono = false,
    icon,
    id,
    class: className,
    ...rest
  }: Props = $props()

  const generatedId = $props.id()
  const inputId = $derived(id ?? generatedId)
</script>

<Field id={inputId} {label} {hint} {error} class={className}>
  <div class="relative">
    {#if icon}
      <Icon
        name={icon}
        size={14}
        class="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-zinc-500"
      />
    {/if}
    <input
      id={inputId}
      bind:value
      aria-invalid={Boolean(error)}
      class={[
        controlClass,
        controlBorder(Boolean(error)),
        'h-8',
        icon && 'pl-8',
        mono && 'font-mono text-[13px]'
      ]}
      {...rest}
    />
  </div>
</Field>
