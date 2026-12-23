<script lang="ts" module>
  export interface ChoiceItem {
    id: string
    label: string
    description?: string
    /** Keterangan singkat di kanan, misalnya ukuran. */
    detail?: string
  }
</script>

<script lang="ts">
  import type { Snippet } from 'svelte'
  import { t } from '../../i18n/index.svelte'
  import Button from './Button.svelte'
  import Checkbox from './Checkbox.svelte'
  import Modal from './Modal.svelte'

  /** Pilih beberapa hal dengan centang, lalu jalankan semuanya dengan satu tombol. */
  interface Props {
    open: boolean
    title: string
    description?: string
    items: ChoiceItem[]
    selected: string[]
    confirmLabel: string
    onconfirm: (ids: string[]) => void
    onclose: () => void
    /** Isi tambahan di bawah daftar. */
    children?: Snippet
  }

  let {
    open,
    title,
    description,
    items,
    selected = $bindable(),
    confirmLabel,
    onconfirm,
    onclose,
    children
  }: Props = $props()

  const chosen = $derived(items.filter((i) => selected.includes(i.id)).map((i) => i.id))
</script>

<Modal {open} {title} {description} {onclose}>
  <ul class="divide-y divide-border rounded-lg border border-border">
    {#each items as item (item.id)}
      <li class="flex items-start gap-3 px-3 py-2.5">
        <Checkbox
          class="min-w-0 flex-1"
          label={item.label}
          description={item.description}
          checked={selected.includes(item.id)}
          onchange={(on) =>
            (selected = on ? [...selected, item.id] : selected.filter((id) => id !== item.id))}
        />
        {#if item.detail}
          <span class="text-[13px] leading-5 text-zinc-400 tabular-nums">{item.detail}</span>
        {/if}
      </li>
    {/each}
  </ul>
  {@render children?.()}
  {#snippet footer()}
    <Button variant="ghost" onclick={onclose}>{t('Batal')}</Button>
    <Button variant="primary" disabled={!chosen.length} onclick={() => onconfirm(chosen)}>
      {confirmLabel}
    </Button>
  {/snippet}
</Modal>
