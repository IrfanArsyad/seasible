<script lang="ts">
  import { DropdownMenu } from 'bits-ui'
  import type { AiProvider, AiSettings } from '@shared/types'
  import { router } from '../../../stores/router.svelte'
  import { settings } from '../../../stores/settings.svelte'
  import { attempt } from '../../../utils/action'
  import { AI_PROVIDERS, CLAUDE_MODELS } from '../../../utils/ai-providers'
  import { HUE_TEXT } from '../../../utils/hues'
  import { Icon } from '../../ui'
  import { menuItemClass, popoverClass } from '../../ui/styles'

  /** Pilih provider dan model asisten langsung dari kotak chat. */
  /** `compact`: hanya nama provider, untuk panel samping yang sempit. */
  let { disabled = false, compact = false }: { disabled?: boolean; compact?: boolean } = $props()

  const ai = $derived(settings.current?.ai)
  const provider = $derived(AI_PROVIDERS.find((p) => p.id === ai?.provider) ?? AI_PROVIDERS[0])
  const modelLabel = $derived.by(() => {
    if (!ai) return ''
    if (ai.provider === 'claude')
      return CLAUDE_MODELS.find((m) => m.value === ai.claudeModel)?.label.replace(
        'Default Claude Code',
        'Default'
      )
    if (ai.provider === 'codex') return ai.codexModel || 'Default'
    return ai.model || 'Pilih model'
  })

  async function update(patch: Partial<AiSettings>, message: string): Promise<void> {
    const current = settings.current
    if (!current) return
    await attempt(() => settings.save({ ...current, ai: { ...current.ai, ...patch } }), message)
  }

  function pickProvider(id: AiProvider): void {
    if (id === ai?.provider) return
    const label = AI_PROVIDERS.find((p) => p.id === id)?.label
    void update({ provider: id }, `Asisten sekarang memakai ${label}.`)
  }
</script>

{#if ai}
  <DropdownMenu.Root>
    <DropdownMenu.Trigger
      {disabled}
      class="flex h-7 max-w-44 min-w-0 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs whitespace-nowrap text-zinc-400 transition-colors outline-none hover:bg-white/[0.06] hover:text-zinc-100 focus-visible:ring-[3px] focus-visible:ring-ring disabled:opacity-50"
      aria-label="Pilih model AI"
      title={`${provider.label} · ${modelLabel}`}
    >
      <Icon name={provider.icon} size={13} class={HUE_TEXT[provider.hue]} />
      <span class="truncate">
        <span class="font-medium text-zinc-200">{provider.label}</span>
        {#if !compact}<span class="text-zinc-500">· {modelLabel}</span>{/if}
      </span>
      <Icon name="chevronDown" size={12} class="text-zinc-500" />
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content
        side="top"
        align="end"
        sideOffset={6}
        collisionPadding={8}
        class={[popoverClass, 'w-64 origin-(--bits-floating-transform-origin)']}
      >
        <p class="px-2 pt-1.5 pb-1 text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
          Provider
        </p>
        {#each AI_PROVIDERS as item (item.id)}
          <DropdownMenu.Item class={menuItemClass} onSelect={() => pickProvider(item.id)}>
            <Icon name={item.icon} size={14} class={HUE_TEXT[item.hue]} />
            <span class="min-w-0 flex-1">
              <span class="block text-[13px] text-zinc-100">{item.label}</span>
              <span class="block truncate text-[11px] text-zinc-500">{item.caption}</span>
            </span>
            {#if item.id === ai.provider}
              <Icon name="check" size={14} class="text-primary-400" />
            {/if}
          </DropdownMenu.Item>
        {/each}
        {#if ai.provider === 'claude'}
          <DropdownMenu.Separator class="-mx-1 my-1 h-px bg-border" />
          <p class="px-2 pt-1.5 pb-1 text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
            Model Claude
          </p>
          {#each CLAUDE_MODELS as model (model.value)}
            <DropdownMenu.Item
              class={menuItemClass}
              onSelect={() => update({ claudeModel: model.value }, `Model Claude: ${model.label}.`)}
            >
              <span class="min-w-0 flex-1">
                <span class="text-[13px] text-zinc-100">{model.label}</span>
                <span class="ml-1 text-[11px] text-zinc-500">{model.description}</span>
              </span>
              {#if model.value === ai.claudeModel}
                <Icon name="check" size={14} class="text-primary-400" />
              {/if}
            </DropdownMenu.Item>
          {/each}
        {/if}
        <DropdownMenu.Separator class="-mx-1 my-1 h-px bg-border" />
        <DropdownMenu.Item class={menuItemClass} onSelect={() => router.go('settings', 'ai')}>
          <Icon name="settings" size={14} class="text-zinc-400" />
          <span class="flex-1 text-[13px]">Pengaturan asisten</span>
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
{/if}
