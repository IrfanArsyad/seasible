<script lang="ts" module>
  import type { AiApprovalMode } from '@shared/types'
  import { tk } from '@shared/i18n'
  import type { IconName } from '../../ui/Icon.svelte'

  export const APPROVAL_MODES: {
    id: AiApprovalMode
    label: string
    description: string
    icon: IconName
    tone: string
  }[] = [
    {
      id: 'manual',
      label: tk('Manual'),
      description: tk(
        'Perintah yang mengubah server dan workflow menunggu izin Anda. Pengecekan yang hanya membaca (status, log, port) langsung jalan.'
      ),
      icon: 'hand',
      tone: 'text-sky-400'
    },
    {
      id: 'auto',
      label: tk('Otomatis'),
      description: tk(
        'Langsung dijalankan. Perintah berisiko (hapus data, reboot) tetap ditanyakan.'
      ),
      icon: 'zap',
      tone: 'text-amber-400'
    }
  ]
</script>

<script lang="ts">
  import { DropdownMenu } from 'bits-ui'
  import { t } from '../../../i18n/index.svelte'
  import { ai } from '../../../stores/ai.svelte'
  import { Icon } from '../../ui'
  import { menuItemClass, popoverClass } from '../../ui/styles'

  /** `compact`: hanya ikon, untuk panel samping yang sempit. */
  let { disabled = false, compact = false }: { disabled?: boolean; compact?: boolean } = $props()

  const current = $derived(APPROVAL_MODES.find((m) => m.id === ai.mode) ?? APPROVAL_MODES[0])
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger
    {disabled}
    title={compact ? t('Mode izin: {mode}', { mode: t(current.label) }) : undefined}
    class="flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium whitespace-nowrap text-zinc-300 transition-colors outline-none hover:bg-white/[0.06] hover:text-zinc-50 focus-visible:ring-[3px] focus-visible:ring-ring disabled:opacity-50"
    aria-label={t('Mode izin: {mode}', { mode: t(current.label) })}
  >
    <Icon name={current.icon} size={13} class={current.tone} />
    {#if !compact}{t(current.label)}{/if}
    <Icon name="chevronDown" size={12} class="text-zinc-500" />
  </DropdownMenu.Trigger>
  <DropdownMenu.Portal>
    <DropdownMenu.Content
      side="top"
      align="start"
      sideOffset={6}
      collisionPadding={8}
      class={[popoverClass, 'w-72 origin-(--bits-floating-transform-origin)']}
    >
      <p class="px-2 pt-1.5 pb-1 text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
        {t('Izin perintah')}
      </p>
      {#each APPROVAL_MODES as mode (mode.id)}
        <DropdownMenu.Item
          class={[menuItemClass, 'items-start py-2']}
          onSelect={() => ai.setMode(mode.id)}
        >
          <Icon name={mode.icon} size={15} class={['mt-0.5', mode.tone]} />
          <span class="min-w-0 flex-1">
            <span class="block text-[13px] font-medium text-zinc-100">{t(mode.label)}</span>
            <span class="block text-xs leading-snug text-zinc-500">{t(mode.description)}</span>
          </span>
          {#if mode.id === ai.mode}
            <Icon name="check" size={14} class="mt-0.5 text-primary-400" />
          {/if}
        </DropdownMenu.Item>
      {/each}
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>
