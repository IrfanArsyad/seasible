<script lang="ts">
  import type { ClassValue } from 'svelte/elements'
  import { t } from '../../../i18n/index.svelte'
  import { inventory } from '../../../stores/inventory.svelte'
  import Select, { type SelectGroup } from '../../ui/Select.svelte'

  interface Props {
    /** Nilai `--limit`. String kosong berarti semua host. */
    value?: string
    label?: string
    class?: ClassValue | null
    triggerClass?: ClassValue | null
    onchange?: (value: string) => void
  }

  let {
    value = $bindable(''),
    label = 'Target',
    class: className,
    triggerClass,
    onchange
  }: Props = $props()

  const groups: SelectGroup<string>[] = $derived([
    {
      label: t('Group'),
      options: inventory.groups.map((g) => ({
        value: g.name,
        label: g.name,
        description: t('{n} host', {
          n: inventory.activeHosts.filter((h) => h.groupIds.includes(g.id)).length
        })
      }))
    },
    {
      label: t('Host'),
      options: inventory.activeHosts.map((h) => ({
        value: h.name,
        label: h.name,
        description: h.address
      }))
    }
  ])
</script>

<Select
  label={label || undefined}
  aria-label="Target"
  bind:value
  options={[{ value: '', label: t('Semua host ({n})', { n: inventory.activeHosts.length }) }]}
  {groups}
  class={className}
  {triggerClass}
  {onchange}
/>
