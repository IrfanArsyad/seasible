<script lang="ts">
  import type { HTMLTextareaAttributes } from 'svelte/elements'
  import Field from './Field.svelte'
  import { controlBorder, controlClass } from './styles'

  interface Props extends Omit<HTMLTextareaAttributes, 'value'> {
    label?: string
    hint?: string
    error?: string
    value?: string
    mono?: boolean
  }

  let {
    label,
    hint,
    error,
    value = $bindable(''),
    mono = false,
    rows = 3,
    id,
    class: className,
    ...rest
  }: Props = $props()

  const generatedId = $props.id()
  const inputId = $derived(id ?? generatedId)
</script>

<Field id={inputId} {label} {hint} {error} class={className}>
  <textarea
    id={inputId}
    bind:value
    {rows}
    class={[
      controlClass,
      controlBorder(Boolean(error)),
      'resize-y py-2',
      mono && 'font-mono text-xs'
    ]}
    {...rest}></textarea>
</Field>
