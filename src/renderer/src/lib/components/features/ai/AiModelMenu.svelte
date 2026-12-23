<script lang="ts">
  import { Popover } from 'bits-ui'
  import type { AiModelOption, AiProvider, AiSettings } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { aiModels } from '../../../stores/ai-models.svelte'
  import { router } from '../../../stores/router.svelte'
  import { settings } from '../../../stores/settings.svelte'
  import { attempt } from '../../../utils/action'
  import { AI_PROVIDERS, claudeModelLabel } from '../../../utils/ai-providers'
  import { HUE_TEXT } from '../../../utils/hues'
  import { Icon } from '../../ui'
  import { popoverClass } from '../../ui/styles'

  /** Pilih provider dan model asisten langsung dari kotak chat. */
  /** `compact`: label lebih pendek, untuk panel samping yang sempit. */
  let { disabled = false, compact = false }: { disabled?: boolean; compact?: boolean } = $props()

  let open = $state(false)
  let query = $state('')
  let active = $state(0)
  let search = $state<HTMLInputElement | null>(null)

  const ai = $derived(settings.current?.ai)
  const provider = $derived(AI_PROVIDERS.find((p) => p.id === ai?.provider) ?? AI_PROVIDERS[0])
  const settingsKey = $derived(ai ? `${ai.provider}|${ai.baseUrl}` : '')
  /** Daftar hanya dipakai bila masih milik provider yang sama dengan pengaturan. */
  const list = $derived(aiModels.list?.provider === ai?.provider ? aiModels.list : null)

  /** Model yang tersimpan di pengaturan untuk provider aktif. */
  const stored = $derived.by(() => {
    if (!ai) return ''
    if (ai.provider === 'claude') return ai.claudeModel
    if (ai.provider === 'codex') return ai.codexModel
    return ai.model
  })
  /** Model yang benar-benar dipakai (Codex lama tanpa pilihan memakai model teratas). */
  const current = $derived(stored || list?.current || '')

  const models = $derived.by((): AiModelOption[] => {
    const items = list?.models ?? []
    // Model tersimpan yang tidak ada di daftar (diketik manual) tetap terlihat dan tercentang.
    if (current && !items.some((m) => m.value === current))
      return [
        { value: current, label: labelOf(current), description: t('Model pilihan Anda') },
        ...items
      ]
    return items
  })

  const shown = $derived.by(() => {
    const q = query.trim().toLowerCase()
    if (!q) return models
    return models.filter((m) =>
      `${m.label} ${m.value} ${m.description ?? ''}`.toLowerCase().includes(q)
    )
  })

  const modelLabel = $derived(current ? labelOf(current) : t('Pilih model'))

  function labelOf(value: string): string {
    if (ai?.provider === 'claude') return t(claudeModelLabel(value))
    return list?.models.find((m) => m.value === value)?.label ?? value
  }

  const FIELD: Record<AiProvider, keyof AiSettings> = {
    claude: 'claudeModel',
    codex: 'codexModel',
    router: 'model'
  }

  async function update(patch: Partial<AiSettings>, message: string): Promise<boolean> {
    const now = settings.current
    if (!now) return false
    const saved = await attempt(
      () => settings.save({ ...now, ai: { ...now.ai, ...patch } }),
      message
    )
    return Boolean(saved)
  }

  async function pickProvider(id: AiProvider): Promise<void> {
    if (id === ai?.provider) return
    const label = AI_PROVIDERS.find((p) => p.id === id)?.label
    if (
      await update({ provider: id }, t('Asisten sekarang memakai {provider}.', { provider: label }))
    ) {
      query = ''
      void refresh()
    }
  }

  async function pickModel(value: string): Promise<void> {
    const model = value.trim()
    if (!ai || !model) return
    if (model !== stored)
      await update(
        { [FIELD[ai.provider]]: model },
        t('Model asisten: {model}.', { model: labelOf(model) })
      )
    open = false
  }

  async function refresh(force = false): Promise<void> {
    if (!settingsKey) return
    await attempt(() => aiModels.load(settingsKey, force))
  }

  // Codex lama tanpa model tersimpan: muat daftar sekali supaya label menunjukkan model yang dipakai.
  $effect(() => {
    if (ai?.provider === 'codex' && !stored && !list) void refresh()
  })

  $effect(() => {
    if (!open) return
    void refresh()
    const timer = setTimeout(() => search?.focus(), 30)
    return () => clearTimeout(timer)
  })

  $effect(() => {
    if (!open) {
      query = ''
    }
  })

  // Sorot model terpilih saat daftar tampil; kembali ke atas saat mencari.
  $effect(() => {
    const index = query ? 0 : shown.findIndex((m) => m.value === current)
    active = Math.max(0, index)
  })

  function onSearchKey(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!shown.length) return
      const step = event.key === 'ArrowDown' ? 1 : -1
      active = (active + step + shown.length) % shown.length
      document.getElementById(`ai-model-${active}`)?.scrollIntoView({ block: 'nearest' })
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const pick = shown[active]
      // Tidak ada yang cocok: anggap teks pencarian sebagai nama model.
      void pickModel(pick ? pick.value : query)
    }
  }
</script>

{#if ai}
  <Popover.Root bind:open>
    <Popover.Trigger
      {disabled}
      class={[
        'flex h-7 min-w-0 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs whitespace-nowrap text-zinc-400 transition-colors outline-none hover:bg-white/[0.06] hover:text-zinc-100 focus-visible:ring-[3px] focus-visible:ring-ring disabled:opacity-50',
        compact ? 'max-w-36' : 'max-w-56'
      ]}
      aria-label={t('Pilih model AI')}
      title={`${provider.label} · ${modelLabel}`}
    >
      <Icon name={provider.icon} size={13} class={HUE_TEXT[provider.hue]} />
      <span class="truncate">
        {#if compact}
          <span class="font-medium text-zinc-200">{modelLabel.replace(/^Claude /, '')}</span>
        {:else}
          <span class="font-medium text-zinc-200">{provider.label}</span>
          <span class="text-zinc-500">· {modelLabel}</span>
        {/if}
      </span>
      <Icon name="chevronDown" size={12} class="shrink-0 text-zinc-500" />
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content
        side="top"
        align="end"
        sideOffset={6}
        collisionPadding={8}
        class={[popoverClass, 'flex w-80 flex-col p-0 origin-(--bits-floating-transform-origin)']}
      >
        <div
          class="grid grid-cols-3 gap-1 border-b border-border p-1.5"
          role="radiogroup"
          aria-label={t('Provider AI')}
        >
          {#each AI_PROVIDERS as item (item.id)}
            {@const selected = item.id === ai.provider}
            <button
              type="button"
              role="radio"
              aria-checked={selected}
              title={t(item.caption)}
              onclick={() => pickProvider(item.id)}
              class={[
                'flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
                selected
                  ? 'bg-white/[0.08] font-medium text-zinc-50 ring-1 ring-white/10'
                  : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100'
              ]}
            >
              <Icon name={item.icon} size={13} class={HUE_TEXT[item.hue]} />
              {item.label}
            </button>
          {/each}
        </div>

        <div class="flex items-center gap-2 border-b border-border px-2.5">
          <Icon name="search" size={13} class="shrink-0 text-zinc-500" />
          <input
            bind:this={search}
            bind:value={query}
            onkeydown={onSearchKey}
            placeholder={t('Cari atau ketik nama model…')}
            aria-label={t('Cari model')}
            role="combobox"
            aria-expanded="true"
            aria-controls="ai-model-list"
            aria-activedescendant={shown.length ? `ai-model-${active}` : undefined}
            class="h-9 min-w-0 flex-1 bg-transparent text-[13px] text-zinc-100 outline-none placeholder:text-zinc-500"
          />
          <button
            type="button"
            class="grid size-6 shrink-0 place-items-center rounded text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200 disabled:opacity-50"
            title={t('Muat ulang daftar model')}
            aria-label={t('Muat ulang daftar model')}
            disabled={aiModels.loading}
            onclick={() => refresh(true)}
          >
            <Icon name="refresh" size={12} class={aiModels.loading ? 'animate-spin' : undefined} />
          </button>
        </div>

        <div
          id="ai-model-list"
          role="listbox"
          aria-label="Model"
          class="max-h-72 overflow-y-auto p-1"
        >
          {#if aiModels.loading && !list}
            <p class="px-2 py-3 text-center text-xs text-zinc-500">{t('Memuat daftar model…')}</p>
          {:else}
            {#each shown as model, i (model.value)}
              {@const selected = model.value === current}
              <button
                id={`ai-model-${i}`}
                type="button"
                role="option"
                aria-selected={selected}
                onclick={() => pickModel(model.value)}
                onmouseenter={() => (active = i)}
                class={[
                  'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left outline-none',
                  i === active && 'bg-white/[0.07]'
                ]}
              >
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-[13px] text-zinc-100">{model.label}</span>
                  {#if model.description || model.label !== model.value}
                    <span class="block truncate text-[11px] text-zinc-500">
                      {model.description ? t(model.description) : model.value}
                    </span>
                  {/if}
                </span>
                {#if selected}
                  <Icon name="check" size={14} class="shrink-0 text-emerald-400" />
                {/if}
              </button>
            {:else}
              <div class="flex flex-col gap-1 px-2 py-3 text-center text-xs text-zinc-500">
                {#if query.trim()}
                  <span>{t('Tidak ada model "{model}" di daftar.', { model: query.trim() })}</span>
                  <button
                    type="button"
                    class="mx-auto rounded-md bg-white/[0.06] px-2 py-1 text-zinc-200 hover:bg-white/[0.1]"
                    onclick={() => pickModel(query)}
                  >
                    {t('Pakai "{model}"', { model: query.trim() })}
                  </button>
                {:else}
                  <span>{list?.error ?? t('Belum ada model. Ketik nama model di atas.')}</span>
                {/if}
              </div>
            {/each}
          {/if}
        </div>

        {#if list?.error && shown.length}
          <p class="border-t border-border px-3 py-1.5 text-[11px] text-amber-400">{list.error}</p>
        {/if}

        <button
          type="button"
          class="flex items-center gap-2 border-t border-border px-3 py-2 text-left text-xs text-zinc-400 outline-none hover:bg-white/[0.05] hover:text-zinc-100 focus-visible:bg-white/[0.05]"
          onclick={() => ((open = false), router.go('settings', 'ai'))}
        >
          <Icon name="settings" size={13} />
          <span class="flex-1">{t('Pengaturan asisten')}</span>
        </button>
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
{/if}
