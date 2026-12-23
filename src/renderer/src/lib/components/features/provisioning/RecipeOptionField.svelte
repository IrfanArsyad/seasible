<script lang="ts">
  import { untrack } from 'svelte'
  import type { RecipeOption, RecipeOptionValue } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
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
    if (new RegExp(option.pattern).test(String(value).trim())) return undefined
    return option.patternMessage && t(option.patternMessage)
  })

  // Label, petunjuk, dan pilihan dari katalog resep ditandai `tk()` di main process.
  const label = $derived(t(option.label))
  const hint = $derived(
    option.hintI18n
      ? t(option.hintI18n.text, option.hintI18n.params)
      : option.hint && t(option.hint)
  )
  const placeholder = $derived(option.placeholder && t(option.placeholder))
  const choices = $derived((option.choices ?? []).map((c) => ({ ...c, label: t(c.label) })))
</script>

{#if option.type === 'boolean'}
  <Switch {label} description={hint} bind:checked={value as boolean} />
{:else if option.type === 'select'}
  <Select {label} {hint} options={choices} bind:value={value as string} />
{:else if option.type === 'textarea'}
  <Textarea {label} {hint} {placeholder} {error} mono rows={4} bind:value={value as string} />
{:else}
  <Input {label} {hint} {placeholder} {error} bind:value={value as string} />
{/if}
