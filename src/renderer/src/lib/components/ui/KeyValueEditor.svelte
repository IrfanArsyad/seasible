<script lang="ts">
  import { t } from '../../i18n/index.svelte'
  import { untrack } from 'svelte'
  import type { Vars } from '@shared/types'
  import Icon from './Icon.svelte'
  import { controlBorder, controlClass, labelClass } from './styles'

  interface Props {
    label?: string
    value?: Vars
    keyPlaceholder?: string
    valuePlaceholder?: string
  }

  let {
    label,
    value = $bindable({}),
    keyPlaceholder = 'nama_variabel',
    valuePlaceholder = 'nilai'
  }: Props = $props()

  interface Row {
    id: number
    key: string
    value: string
  }

  let sequence = 0
  let rows = $state<Row[]>(
    untrack(() => Object.entries(value).map(([key, val]) => ({ id: sequence++, key, value: val })))
  )

  function sync(): void {
    value = Object.fromEntries(rows.filter((r) => r.key.trim()).map((r) => [r.key.trim(), r.value]))
  }

  function add(): void {
    rows.push({ id: sequence++, key: '', value: '' })
  }

  function remove(id: number): void {
    rows = rows.filter((r) => r.id !== id)
    sync()
  }
</script>

<div class="flex min-w-0 flex-col gap-2">
  {#if label}<span class={[labelClass, 'mb-0.5']}>{label}</span>{/if}

  {#each rows as row (row.id)}
    <div class="flex items-center gap-2">
      <input
        class={[controlClass, controlBorder(false), 'h-9 font-mono text-[13px]']}
        placeholder={keyPlaceholder}
        aria-label={t('Nama variabel')}
        bind:value={row.key}
        oninput={sync}
      />
      <input
        class={[controlClass, controlBorder(false), 'h-9 font-mono text-[13px]']}
        placeholder={valuePlaceholder}
        aria-label={t('Nilai variabel')}
        bind:value={row.value}
        oninput={sync}
      />
      <button
        type="button"
        class="flex size-9 shrink-0 items-center justify-center rounded-md text-zinc-500 transition-colors outline-none hover:bg-red-500/10 hover:text-red-300 focus-visible:ring-[3px] focus-visible:ring-ring"
        aria-label={t('Hapus variabel')}
        onclick={() => remove(row.id)}
      >
        <Icon name="trash" size={14} />
      </button>
    </div>
  {/each}

  <button
    type="button"
    onclick={add}
    class="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-input text-[13px] text-zinc-400 transition-colors outline-none hover:border-white/20 hover:bg-white/[0.02] hover:text-zinc-200 focus-visible:ring-[3px] focus-visible:ring-ring"
  >
    <Icon name="plus" size={14} />
    {t('Tambah variabel')}
  </button>
</div>
