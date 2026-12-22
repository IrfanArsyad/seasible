<script lang="ts">
  import { tk } from '@shared/i18n'
  import { t } from '../../i18n/index.svelte'
  import Icon from './Icon.svelte'
  import { labelClass } from './styles'

  interface Option {
    value: string
    label: string
    description?: string
  }

  interface Props {
    label?: string
    options: Option[]
    selected?: string[]
    emptyText?: string
  }

  let {
    label,
    options,
    selected = $bindable([]),
    emptyText = tk('Tidak ada pilihan.')
  }: Props = $props()

  function toggle(value: string, checked: boolean): void {
    selected = checked ? [...selected, value] : selected.filter((v) => v !== value)
  }
</script>

<fieldset class="flex min-w-0 flex-col">
  {#if label}
    <legend class={[labelClass, 'mb-2.5']}>{label}</legend>
  {/if}
  {#if options.length === 0}
    <p class="rounded-md border border-dashed border-input px-3 py-2.5 text-xs text-zinc-500">
      {t(emptyText)}
    </p>
  {:else}
    <div class="flex flex-wrap gap-2">
      {#each options as option (option.value)}
        {@const checked = selected.includes(option.value)}
        <label
          class={[
            'flex h-8 cursor-pointer items-center gap-2 rounded-md border px-2.5 text-[13px] transition-colors select-none',
            'has-focus-visible:ring-[3px] has-focus-visible:ring-ring',
            checked
              ? 'border-primary-500/50 bg-primary-500/10 text-primary-100'
              : 'border-input text-zinc-300 hover:border-white/15 hover:bg-white/[0.03]'
          ]}
          title={option.description}
        >
          <input
            type="checkbox"
            class="sr-only"
            {checked}
            onchange={(e) => toggle(option.value, e.currentTarget.checked)}
          />
          <span
            class={[
              'flex size-4 items-center justify-center rounded-[4px] border transition-colors',
              checked ? 'border-primary-500 bg-primary-500 text-on-primary' : 'border-zinc-600'
            ]}
          >
            {#if checked}<Icon name="check" size={11} strokeWidth={3} />{/if}
          </span>
          {option.label}
        </label>
      {/each}
    </div>
  {/if}
</fieldset>
