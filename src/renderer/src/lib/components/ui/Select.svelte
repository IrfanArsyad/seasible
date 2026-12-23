<script lang="ts" module>
  export interface SelectOption<V> {
    value: V
    label: string
    /** Teks kecil di bawah label pada daftar pilihan. */
    description?: string
    disabled?: boolean
  }

  export interface SelectGroup<V> {
    label: string
    options: SelectOption<V>[]
  }
</script>

<script lang="ts" generics="T extends string | number">
  import { tk } from '@shared/i18n'
  import { t } from '../../i18n/index.svelte'
  import type { ClassValue } from 'svelte/elements'
  import { Select } from 'bits-ui'
  import Field from './Field.svelte'
  import Icon from './Icon.svelte'
  import { controlBorder, controlClass, menuItemClass, popoverClass } from './styles'

  interface Props {
    label?: string
    hint?: string
    error?: string
    value?: T
    options?: SelectOption<T>[]
    groups?: SelectGroup<T>[]
    placeholder?: string
    disabled?: boolean
    id?: string
    class?: ClassValue | null
    /** Kelas untuk tombol pemicu, misalnya lebar tetap. */
    triggerClass?: ClassValue | null
    'aria-label'?: string
    onchange?: (value: T) => void
    /**
     * Kotak cari di atas daftar: ketik untuk menyaring pilihan. Default otomatis aktif bila
     * pilihannya 5 atau lebih.
     */
    searchable?: boolean
  }

  let {
    label,
    hint,
    error,
    value = $bindable(),
    options = [],
    groups = [],
    placeholder = tk('Pilih...'),
    disabled = false,
    id,
    class: className,
    triggerClass,
    'aria-label': ariaLabel,
    onchange,
    searchable
  }: Props = $props()

  const generatedId = $props.id()
  const selectId = $derived(id ?? generatedId)

  const all = $derived([...options, ...groups.flatMap((g) => g.options)])
  const withSearch = $derived(searchable ?? all.length >= 5)

  let open = $state(false)
  let query = $state('')
  let searchInput = $state<HTMLInputElement | null>(null)

  /** Cocok bila semua kata yang diketik ada di label atau keterangan, tanpa beda huruf besar. */
  const words = $derived(query.toLowerCase().split(/\s+/).filter(Boolean))
  const matches = (o: SelectOption<T>): boolean => {
    if (!words.length) return true
    const text = `${o.label} ${o.description ?? ''} ${o.value}`.toLowerCase()
    return words.every((w) => text.includes(w))
  }
  const shownOptions = $derived(options.filter(matches))
  const shownGroups = $derived(
    groups
      .map((g) => ({ ...g, options: g.options.filter(matches) }))
      .filter((g) => g.options.length)
  )
  const shownCount = $derived(
    shownOptions.length + shownGroups.reduce((n, g) => n + g.options.length, 0)
  )

  const items = $derived(
    [...shownOptions, ...shownGroups.flatMap((g) => g.options)].map((o) => ({
      value: String(o.value),
      label: o.label,
      disabled: o.disabled
    }))
  )

  /** Potong label menjadi bagian biasa dan bagian yang cocok dengan pencarian. */
  function highlight(label: string): { text: string; hit: boolean }[] {
    const word = words.find((w) => label.toLowerCase().includes(w))
    if (!word) return [{ text: label, hit: false }]
    const at = label.toLowerCase().indexOf(word)
    return [
      { text: label.slice(0, at), hit: false },
      { text: label.slice(at, at + word.length), hit: true },
      { text: label.slice(at + word.length), hit: false }
    ].filter((part) => part.text)
  }

  // Begitu terbuka, kursor langsung di kotak cari (setelah Select selesai memindah fokus).
  $effect(() => {
    if (!open || !withSearch) return
    const timer = setTimeout(() => searchInput?.focus(), 30)
    return () => clearTimeout(timer)
  })

  /**
   * Ketikan di kotak cari tidak boleh diambil alih pencarian-per-huruf bawaan Select,
   * tetapi panah, Enter, dan Esc tetap diteruskan supaya navigasi keyboard berjalan.
   */
  /** Pilihan yang disorot saat mengetik di kotak cari (fokus tetap di kotak cari). */
  let activeIndex = $state(0)
  /** Sudah memakai panah: sorotan tampil walau belum mengetik apa pun. */
  let navigated = $state(false)
  const shownList = $derived(
    [...shownOptions, ...shownGroups.flatMap((g) => g.options)].filter((o) => !o.disabled)
  )
  $effect(() => {
    void query
    activeIndex = 0
  })
  const isActive = (option: SelectOption<T>): boolean =>
    withSearch && (query !== '' || navigated) && shownList[activeIndex] === option

  function onSearchKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      event.stopPropagation()
      const step = event.key === 'ArrowDown' ? 1 : -1
      navigated = true
      activeIndex = (activeIndex + step + shownList.length) % Math.max(shownList.length, 1)
      requestAnimationFrame(() =>
        searchInput
          ?.closest('[role="listbox"]')
          ?.querySelector('[data-search-active="true"]')
          ?.scrollIntoView({ block: 'nearest' })
      )
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      const chosen = shownList[activeIndex]
      if (chosen) {
        change(String(chosen.value))
        open = false
      }
      return
    }
    if (['Escape', 'Tab'].includes(event.key)) return
    event.stopPropagation()
  }

  const selected = $derived(all.find((o) => o.value === value))

  function change(next: string): void {
    const option = all.find((o) => String(o.value) === next)
    if (!option) return
    value = option.value
    onchange?.(option.value)
  }
</script>

{#snippet item(option: (typeof all)[number])}
  <Select.Item
    value={String(option.value)}
    label={option.label}
    disabled={option.disabled}
    data-search-active={isActive(option)}
    class={[menuItemClass, 'pr-8', isActive(option) && 'bg-white/[0.07]']}
  >
    {#snippet children({ selected: isSelected })}
      <span class="flex min-w-0 flex-col">
        <span class="truncate">
          {#each highlight(option.label) as part, i (i)}{#if part.hit}<mark
                class="rounded-[3px] bg-primary-400/25 text-zinc-50"
              >
                {part.text}
              </mark>{:else}{part.text}{/if}{/each}
        </span>
        {#if option.description}
          <span class="truncate text-xs text-zinc-500">{option.description}</span>
        {/if}
      </span>
      {#if isSelected}
        <Icon name="check" size={14} class="absolute right-2 text-primary-400" />
      {/if}
    {/snippet}
  </Select.Item>
{/snippet}

<Field id={selectId} {label} {hint} {error} class={className}>
  <Select.Root
    type="single"
    value={value === undefined || value === null ? '' : String(value)}
    onValueChange={change}
    {items}
    {disabled}
    bind:open
    onOpenChange={(next) => {
      if (!next) {
        query = ''
        navigated = false
      }
    }}
  >
    <Select.Trigger
      id={selectId}
      aria-label={ariaLabel ?? label}
      aria-invalid={Boolean(error)}
      class={[
        controlClass,
        controlBorder(Boolean(error)),
        'flex h-8 items-center justify-between gap-2 text-left state-open:border-primary-500/70 state-open:ring-[3px] state-open:ring-ring',
        triggerClass
      ]}
    >
      <span class={['truncate', !selected && 'text-zinc-500']}>
        {selected?.label ?? t(placeholder)}
      </span>
      <Icon name="chevronUpDown" size={14} class="text-zinc-500" />
    </Select.Trigger>
    <Select.Portal>
      <Select.Content
        sideOffset={6}
        collisionPadding={8}
        class={[
          popoverClass,
          'max-h-[min(var(--bits-floating-available-height),20rem)] w-(--bits-floating-anchor-width) min-w-44 origin-(--bits-floating-transform-origin) overflow-y-auto'
        ]}
      >
        {#if withSearch}
          <div
            class="sticky top-0 z-10 -mx-1 -mt-1 mb-1 border-b border-border bg-popover px-1 pt-1 pb-1"
          >
            <div class="flex items-center gap-2 rounded-md px-2">
              <Icon name="search" size={13} class="shrink-0 text-zinc-500" />
              <input
                bind:this={searchInput}
                bind:value={query}
                onkeydown={onSearchKeydown}
                placeholder={t('Ketik untuk mencari…')}
                aria-label={t('Cari pilihan')}
                class="h-8 min-w-0 flex-1 bg-transparent text-[13px] text-zinc-100 outline-none placeholder:text-zinc-500"
              />
              {#if query}
                <span class="shrink-0 text-[11px] text-zinc-500 tabular-nums">{shownCount}</span>
              {/if}
            </div>
          </div>
        {/if}
        <Select.Viewport>
          {#each shownOptions as option (option.value)}
            {@render item(option)}
          {/each}
          {#each shownGroups as group (group.label)}
            {#if group.options.length > 0}
              <Select.Group>
                <Select.GroupHeading
                  class="px-2 pt-2 pb-1 text-[11px] font-medium tracking-wide text-zinc-500 uppercase"
                >
                  {group.label}
                </Select.GroupHeading>
                {#each group.options as option (option.value)}
                  {@render item(option)}
                {/each}
              </Select.Group>
            {/if}
          {/each}
          {#if all.length === 0}
            <p class="px-2 py-3 text-center text-xs text-zinc-500">{t('Tidak ada pilihan.')}</p>
          {:else if shownCount === 0}
            <p class="px-2 py-3 text-center text-xs text-zinc-500">
              {t('Tidak ada yang cocok dengan “{query}”.', { query })}
            </p>
          {/if}
        </Select.Viewport>
      </Select.Content>
    </Select.Portal>
  </Select.Root>
</Field>
