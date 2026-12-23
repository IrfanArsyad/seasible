<script lang="ts">
  import { t } from '../lib/i18n/index.svelte'
  import { onMount } from 'svelte'
  import TerminalShortcuts from '../lib/components/features/terminal/TerminalShortcuts.svelte'
  import TerminalView from '../lib/components/features/terminal/TerminalView.svelte'
  import TunnelPanel from '../lib/components/features/terminal/TunnelPanel.svelte'
  import Page from '../lib/components/layout/Page.svelte'
  import { Button, Card, EmptyState, Icon, Select } from '../lib/components/ui'
  import { inventory } from '../lib/stores/inventory.svelte'
  import { terminals } from '../lib/stores/terminal.svelte'
  import { attempt } from '../lib/utils/action'
  import { isMac } from '../lib/utils/platform'

  let hostId = $state('')
  /** Panel web di server disembunyikan sampai dibutuhkan. */
  let showTunnels = $state(false)

  const hostOptions = $derived(
    inventory.activeHosts.map((h) => ({ value: h.id, label: h.name, description: h.address }))
  )
  const active = $derived(terminals.active)

  onMount(() => {
    void attempt(async () => {
      await inventory.load()
      if (!hostId) hostId = active?.session.hostId ?? inventory.activeHosts[0]?.id ?? ''
    })
  })

  async function connect(): Promise<void> {
    if (!hostId) return
    await attempt(() => terminals.open(hostId))
  }
</script>

<Page
  title={t('Terminal')}
  description={isMac
    ? t('SSH langsung ke server dari komputer ini. Tidak butuh Ansible.')
    : t('SSH langsung ke server dari komputer ini. Tidak butuh WSL maupun Ansible.')}
  layout="fill"
>
  {#snippet actions()}
    <div class="flex items-center gap-2">
      <Select
        aria-label="Server"
        placeholder={t('Pilih server')}
        options={hostOptions}
        bind:value={hostId}
        triggerClass="w-56"
      />
      <Button
        variant={showTunnels ? 'soft' : 'secondary'}
        icon="link"
        tooltip={t('Buka panel web yang berjalan di server (misalnya wg-easy) lewat SSH')}
        onclick={() => (showTunnels = !showTunnels)}
      >
        {t('Panel web')}{#if terminals.tunnels.length}<span
            class="ml-1 rounded-full bg-primary-500/20 px-1.5 text-[11px] text-primary-300 tabular-nums"
          >
            {terminals.tunnels.length}
          </span>{/if}
      </Button>
      <Button
        variant="primary"
        icon="terminal"
        loading={terminals.connecting}
        disabled={!hostId}
        onclick={connect}
      >
        {t('Buka terminal')}
      </Button>
    </div>
  {/snippet}

  <div class={['grid min-h-0 flex-1 gap-6', showTunnels ? 'grid-cols-[1fr_300px]' : 'grid-cols-1']}>
    <Card padded={false} class="min-h-0 overflow-hidden">
      <div class="flex h-full flex-col">
        {#if terminals.tabs.length}
          <div class="flex items-center gap-1 border-b border-border px-2 py-1.5">
            <div class="flex min-w-0 flex-1 gap-1 overflow-x-auto">
              {#each terminals.tabs as tab (tab.session.id)}
                {@const selected = tab.session.id === terminals.activeId}
                <div
                  class={[
                    'group flex shrink-0 items-center gap-1 rounded-md pr-1 text-sm transition-colors',
                    selected
                      ? 'bg-white/[0.08] text-zinc-100'
                      : 'text-zinc-400 hover:bg-white/[0.04]'
                  ]}
                >
                  <button
                    type="button"
                    class="flex items-center gap-2 py-1 pl-2.5 outline-none"
                    title={tab.session.target}
                    onclick={() => (terminals.activeId = tab.session.id)}
                  >
                    <span
                      class={[
                        'size-1.5 rounded-full',
                        tab.closed ? 'bg-zinc-600' : 'bg-emerald-400'
                      ]}
                    ></span>
                    {tab.session.hostName}
                  </button>
                  <button
                    type="button"
                    class="rounded p-0.5 text-zinc-500 hover:bg-white/10 hover:text-zinc-200"
                    aria-label={t('Tutup terminal {name}', { name: tab.session.hostName })}
                    onclick={() => attempt(() => terminals.close(tab.session.id))}
                  >
                    <Icon name="x" size={13} />
                  </button>
                </div>
              {/each}
            </div>
            {#if active}
              <TerminalShortcuts />
              <Button
                size="sm"
                variant="soft"
                icon="crown"
                disabled={active.closed}
                tooltip={t(
                  'Jalankan sudo -i atau su - sesuai pengaturan host. Password tersimpan diisi otomatis.'
                )}
                onclick={() => attempt(() => terminals.becomeRoot(active.session.id))}
              >
                {t('Jadi root')}
              </Button>
              {#if active.closed}
                <Button
                  size="sm"
                  variant="soft"
                  icon="refresh"
                  onclick={() => attempt(() => terminals.open(active.session.hostId))}
                >
                  {t('Sambung lagi')}
                </Button>
              {/if}
            {/if}
          </div>
          <div class="min-h-0 flex-1 bg-[#050912]">
            {#if active}
              {#key active.session.id}
                <TerminalView tab={active} />
              {/key}
            {/if}
          </div>
        {:else}
          <div class="flex flex-1 items-center justify-center">
            <EmptyState
              icon="terminal"
              title={t('Belum ada terminal')}
              description={t(
                'Pilih server di kanan atas lalu Buka terminal. Bisa membuka beberapa server sekaligus dalam tab.'
              )}
            />
          </div>
        {/if}
      </div>
    </Card>

    {#if showTunnels}
      <TunnelPanel
        hostId={active?.session.hostId ?? (hostId || null)}
        hostName={active?.session.hostName}
        onclose={() => (showTunnels = false)}
      />
    {/if}
  </div>
</Page>
