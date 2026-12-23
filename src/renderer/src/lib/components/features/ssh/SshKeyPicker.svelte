<script lang="ts">
  import { onMount } from 'svelte'
  import type { SshKeyFile } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { ssh } from '../../../stores/ssh.svelte'
  import { attempt } from '../../../utils/action'
  import { DropdownMenu, Field, Icon, type MenuItem } from '../../ui'
  import { controlBorder, controlClass } from '../../ui/styles'

  interface Props {
    value?: string
    label?: string
    hint?: string
    placeholder?: string
  }

  let {
    value = $bindable(''),
    label = 'Private key',
    hint,
    placeholder = '~/.ssh/id_ed25519'
  }: Props = $props()

  const inputId = $props.id()

  onMount(() => {
    void attempt(() => ssh.loadKeys())
  })

  const keyLabel = (key: SshKeyFile): string =>
    [key.name, key.format === 'ppk' && 'PuTTY', key.encrypted && 'passphrase']
      .filter(Boolean)
      .join(' · ')

  const keyItems = (keys: SshKeyFile[]): MenuItem[] =>
    keys.map((key) => ({
      label: keyLabel(key),
      icon: 'key' as const,
      onselect: () => (value = key.path)
    }))

  async function browse(): Promise<void> {
    const key = await attempt(() => ssh.browseKey())
    if (key) value = key.path
  }

  const items: MenuItem[] = $derived([
    ...(ssh.keys.length
      ? [{ heading: t('Key di folder .ssh') }, ...keyItems(ssh.keys)]
      : [{ heading: t('Tidak ada key di folder .ssh') }]),
    ...(ssh.picked.length
      ? [{ heading: t('Dipilih dari folder lain') }, ...keyItems(ssh.picked)]
      : []),
    { separator: true as const },
    {
      label: t('Cari file key… (.ppk, .pem)'),
      icon: 'folder' as const,
      onselect: () => void browse()
    }
  ])
</script>

<Field id={inputId} {label} {hint}>
  <div class="relative">
    <input
      id={inputId}
      class={[controlClass, controlBorder(false), 'h-9 pr-28 font-mono text-[13px]']}
      {placeholder}
      bind:value
      spellcheck="false"
    />
    <div class="absolute inset-y-0 right-1 flex items-center">
      <DropdownMenu {items}>
        {#snippet trigger(props)}
          <button
            {...props}
            type="button"
            class="flex h-7 items-center gap-1.5 rounded px-2 text-xs font-medium text-zinc-400 transition-colors outline-none hover:bg-white/[0.06] hover:text-zinc-100 focus-visible:ring-2 focus-visible:ring-ring state-open:bg-white/[0.06] state-open:text-zinc-100"
          >
            <Icon name="key" size={13} />
            {t('Pilih key')}
            <Icon name="chevronDown" size={12} />
          </button>
        {/snippet}
      </DropdownMenu>
    </div>
  </div>
</Field>
