<script lang="ts">
  import type { RemoteFile } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { files, type FileSortKey } from '../../../stores/files.svelte'
  import { fileVisual, isDirLike, permissionString } from '../../../utils/file-kinds'
  import { formatBytes, formatDateTime } from '../../../utils/format'
  import { Checkbox, DropdownMenu, Icon, type MenuItem } from '../../ui'

  /**
   * Daftar isi folder: klik memilih, Ctrl/Shift+klik memilih banyak, klik ganda membuka folder
   * atau file. Aksi per baris lewat menu titik tiga.
   */
  interface Props {
    entries: RemoteFile[]
    onopen: (file: RemoteFile) => void
    menu: (file: RemoteFile) => MenuItem[]
  }

  let { entries, onopen, menu }: Props = $props()

  /** Titik awal Shift+klik. */
  let anchor = $state<string | null>(null)

  /** Baris yang digambar; ditambah saat digulir, supaya folder berisi ribuan file tetap ringan. */
  const PAGE = 200
  let limit = $state(PAGE)
  let scroller = $state<HTMLElement | null>(null)
  const shown = $derived(entries.slice(0, limit))

  // Lewat $derived: memuat ulang folder yang sama tidak boleh menggulir balik ke atas.
  const path = $derived(files.path)
  $effect(() => {
    // Pindah folder: mulai lagi dari atas.
    void path
    limit = PAGE
    if (scroller) scroller.scrollTop = 0
  })

  function scrolled(): void {
    if (!scroller || limit >= entries.length) return
    if (scroller.scrollTop + scroller.clientHeight > scroller.scrollHeight - 800) limit += PAGE
  }

  let lastOpen = 0
  /**
   * Klik ganda pada nama folder tidak boleh membuka dua tingkat: klik kedua bisa jatuh di isi
   * folder yang baru saja muncul.
   */
  function openOnce(file: RemoteFile): void {
    const now = performance.now()
    if (now - lastOpen < 500) return
    lastOpen = now
    onopen(file)
  }

  const selectedSet = $derived(new Set(files.selected))
  const selectable = $derived(entries.filter((e) => !e.unsupported))
  const allSelected = $derived(
    selectable.length > 0 && selectable.every((e) => selectedSet.has(e.path))
  )
  const someSelected = $derived(!allSelected && entries.some((e) => selectedSet.has(e.path)))

  const columns: { key: FileSortKey; label: string; class: string }[] = $derived([
    { key: 'name', label: t('Nama'), class: 'text-left' },
    { key: 'size', label: t('Ukuran'), class: 'w-24 text-right' },
    { key: 'modified', label: t('Diubah'), class: 'hidden w-48 text-left @lg:table-cell' }
  ])

  function select(event: MouseEvent, file: RemoteFile): void {
    if (file.unsupported) return
    if (event.shiftKey && anchor) {
      const from = entries.findIndex((e) => e.path === anchor)
      const to = entries.findIndex((e) => e.path === file.path)
      if (from !== -1 && to !== -1) {
        const [a, b] = from < to ? [from, to] : [to, from]
        files.selected = entries
          .slice(a, b + 1)
          .filter((e) => !e.unsupported)
          .map((e) => e.path)
        return
      }
    }
    if (event.ctrlKey || event.metaKey) files.toggle(file.path)
    else files.selected = [file.path]
    anchor = file.path
  }

  function toggleAll(checked: boolean): void {
    files.selected = checked ? selectable.map((e) => e.path) : []
  }

  const sizeOf = (file: RemoteFile): string =>
    isDirLike(file) ? '' : file.type === 'link' ? '' : formatBytes(file.size)
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  bind:this={scroller}
  class="min-h-0 flex-1 overflow-auto outline-none"
  tabindex="0"
  role="grid"
  aria-rowcount={entries.length}
  onscroll={scrolled}
>
  <table class="w-full table-fixed border-separate border-spacing-0 text-[13px]">
    <thead class="sticky top-0 z-10 bg-card">
      <tr class="text-xs text-zinc-500">
        <th class="w-10 border-b border-border py-2 pl-4">
          <Checkbox
            checked={allSelected}
            indeterminate={someSelected}
            aria-label={t('Pilih semua')}
            onchange={toggleAll}
          />
        </th>
        {#each columns as column (column.key)}
          <th class={['border-b border-border px-3 py-2 font-medium', column.class]}>
            <button
              type="button"
              class={[
                'inline-flex items-center gap-1 hover:text-zinc-200',
                files.sortKey === column.key && 'text-zinc-200'
              ]}
              onclick={() => files.sortBy(column.key)}
            >
              {column.label}
              {#if files.sortKey === column.key}
                <Icon
                  name="chevronDown"
                  size={12}
                  class={files.sortDir === 1 ? 'rotate-180' : ''}
                />
              {/if}
            </button>
          </th>
        {/each}
        <th
          class="hidden w-44 border-b border-border px-3 py-2 text-left font-medium @3xl:table-cell"
        >
          {t('Izin & pemilik')}
        </th>
        <th class="w-12 border-b border-border py-2 pr-3"></th>
      </tr>
    </thead>
    <tbody>
      {#each shown as file (file.path)}
        {@const visual = fileVisual(file)}
        {@const selected = selectedSet.has(file.path)}
        <tr
          class={[
            'group cursor-default select-none',
            selected ? 'bg-primary-500/[0.10]' : 'hover:bg-white/[0.03]'
          ]}
          aria-selected={selected}
          onclick={(e) => select(e, file)}
          ondblclick={() => openOnce(file)}
        >
          <td
            class="border-b border-border/60 py-1.5 pl-4"
            onclick={(e) => e.stopPropagation()}
            ondblclick={(e) => e.stopPropagation()}
          >
            <Checkbox
              checked={selected}
              disabled={file.unsupported}
              aria-label={t('Pilih {name}', { name: file.name })}
              onchange={(on) => files.toggle(file.path, on)}
            />
          </td>
          <td class="border-b border-border/60 px-3 py-1.5">
            <div class="flex min-w-0 items-center gap-2.5">
              <Icon name={visual.icon} size={16} class={visual.color} />
              <button
                type="button"
                class={[
                  'truncate text-left outline-none focus-visible:underline',
                  isDirLike(file) ? 'font-medium text-zinc-100' : 'text-zinc-200',
                  (file.name.startsWith('.') || file.unsupported) && 'opacity-70'
                ]}
                title={file.linkTo ? `${file.name} → ${file.linkTo}` : file.name}
                onclick={(e) => {
                  // Klik nama folder langsung membuka, seperti Explorer dengan satu klik.
                  if (isDirLike(file) && !e.ctrlKey && !e.shiftKey && !e.metaKey) {
                    e.stopPropagation()
                    openOnce(file)
                  }
                }}
              >
                {file.name}
              </button>
              {#if file.linkTo}
                <span class="hidden truncate font-mono text-[11px] text-zinc-500 @3xl:inline">
                  → {file.linkTo}
                </span>
              {/if}
            </div>
          </td>
          <td class="border-b border-border/60 px-3 py-1.5 text-right text-zinc-400 tabular-nums">
            {sizeOf(file)}
          </td>
          <td
            class="hidden truncate border-b border-border/60 px-3 py-1.5 text-zinc-400 tabular-nums @lg:table-cell"
          >
            {formatDateTime(new Date(file.modified).toISOString())}
          </td>
          <td
            class="hidden truncate border-b border-border/60 px-3 py-1.5 font-mono text-[11px] text-zinc-500 @3xl:table-cell"
            title={`${file.mode} ${file.owner}:${file.group}`}
          >
            {permissionString(file.mode, file.type)} · {file.owner}
          </td>
          <td
            class="border-b border-border/60 py-1.5 pr-3 text-right"
            onclick={(e) => e.stopPropagation()}
            ondblclick={(e) => e.stopPropagation()}
          >
            <DropdownMenu items={menu(file)}>
              {#snippet trigger(props)}
                <button
                  {...props}
                  type="button"
                  class="rounded p-1 text-zinc-500 opacity-0 group-hover:opacity-100 hover:bg-white/[0.08] hover:text-zinc-200 focus-visible:opacity-100 data-[state=open]:opacity-100"
                  aria-label={t('Aksi untuk {name}', { name: file.name })}
                >
                  <Icon name="more" size={16} />
                </button>
              {/snippet}
            </DropdownMenu>
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>
