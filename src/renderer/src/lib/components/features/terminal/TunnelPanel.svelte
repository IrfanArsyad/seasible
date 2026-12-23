<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { terminals } from '../../../stores/terminal.svelte'
  import { attempt } from '../../../utils/action'
  import { Button, Card, EmptyState, Icon, Input } from '../../ui'

  interface Props {
    /** Host terminal yang sedang aktif; tunnel baru dibuat ke host ini. */
    hostId: string | null
    hostName?: string
    /** Tombol tutup panel. */
    onclose?: () => void
  }

  let { hostId, hostName, onclose }: Props = $props()

  let port = $state('51821')
  let opening = $state(false)

  const portValid = $derived(/^\d{1,5}$/.test(port) && Number(port) >= 1 && Number(port) <= 65535)

  async function open(event: SubmitEvent): Promise<void> {
    event.preventDefault()
    if (!hostId || !portValid) return
    opening = true
    const tunnel = await attempt(() => terminals.openTunnel(hostId, Number(port)))
    opening = false
    if (tunnel) window.open(tunnel.url, '_blank')
  }
</script>

<Card
  title={t('Panel web di server')}
  description={t(
    'Buka panel yang berjalan di server (misalnya wg-easy) tanpa membuka port ke internet. Lalu lintasnya lewat koneksi SSH ke server.'
  )}
  class="min-h-0"
>
  {#snippet actions()}
    {#if onclose}
      <Button
        size="icon-sm"
        variant="ghost"
        icon="x"
        tooltip={t('Sembunyikan panel')}
        onclick={onclose}
      />
    {/if}
  {/snippet}
  <form class="flex items-end gap-2" onsubmit={open}>
    <Input
      label={hostName ? t('Port panel di {name}', { name: hostName }) : t('Port panel di server')}
      bind:value={port}
      mono
      inputmode="numeric"
      class="flex-1"
      disabled={!hostId}
    />
    <Button
      type="submit"
      variant="primary"
      icon="link"
      loading={opening}
      disabled={!hostId || !portValid}
    >
      {t('Buka')}
    </Button>
  </form>

  <div class="mt-4 flex flex-col gap-1">
    {#each terminals.tunnels as tunnel (tunnel.id)}
      <div class="flex items-center gap-3 rounded-md px-3 py-2 hover:bg-white/[0.04]">
        <Icon name="link" class="text-zinc-500" />
        <div class="flex min-w-0 flex-1 items-center justify-between gap-2">
          <div class="min-w-0">
            <p class="truncate text-sm text-zinc-200">{tunnel.hostName}</p>
            <p class="truncate text-xs text-zinc-500">
              {t('Panel port {port}', { port: tunnel.remotePort })}
            </p>
          </div>
          <div class="flex shrink-0 gap-1">
            <Button
              size="icon-sm"
              variant="ghost"
              icon="external"
              tooltip={t('Buka panel di browser')}
              onclick={() => window.open(tunnel.url, '_blank')}
            />
            <Button
              size="icon-sm"
              variant="ghost"
              icon="x"
              tooltip={t('Tutup akses panel')}
              onclick={() => attempt(() => terminals.closeTunnel(tunnel.id))}
            />
          </div>
        </div>
      </div>
    {:else}
      <EmptyState
        compact
        icon="link"
        title={t('Belum ada panel yang dibuka')}
        description={hostId
          ? t('Isi port panel lalu Buka. Panel server terbuka di browser.')
          : t('Pilih server dulu.')}
      />
    {/each}
  </div>
</Card>
