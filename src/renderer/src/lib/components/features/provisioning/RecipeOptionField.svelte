<script lang="ts">
  import { untrack } from 'svelte'
  import type { RecipeOption, RecipeOptionValue } from '@shared/types'
  import { Input, Select, Switch, Textarea } from '../../ui'

  interface Props {
    option: RecipeOption
    value: RecipeOptionValue
  }

  let { option, value = $bindable() }: Props = $props()

  // Workflow lama atau buatan AI bisa tidak menyimpan opsi ini: isi dengan nilai bawaan resep,
  // karena Switch dan Textarea menolak bind ke `undefined`.
  untrack(() => {
    if (value === undefined) value = option.default ?? (option.type === 'boolean' ? false : '')
  })

  const error = $derived.by(() => {
    if ((option.type !== 'text' && option.type !== 'textarea') || !option.pattern) return undefined
    return new RegExp(option.pattern).test(String(value).trim()) ? undefined : option.patternMessage
  })
</script>

{#if option.type === 'boolean'}
  <Switch label={option.label} description={option.hint} bind:checked={value as boolean} />
{:else if option.type === 'select'}
  <Select
    label={option.label}
    hint={option.hint}
    options={option.choices ?? []}
    bind:value={value as string}
  />
{:else if option.type === 'textarea'}
  <Textarea
    label={option.label}
    hint={option.hint}
    placeholder={option.placeholder}
    {error}
    mono
    rows={4}
    bind:value={value as string}
  />
{:else}
  <Input
    label={option.label}
    hint={option.hint}
    placeholder={option.placeholder}
    {error}
    bind:value={value as string}
  />
{/if}
