<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { cloudflare } from '../../../stores/cloudflare.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { attempt } from '../../../utils/action'
  import { Alert, Button, Modal, PasswordInput } from '../../ui'

  /**
   * Peringatan bila DNS menunjuk ke tunnel yang tidak bisa dilihat token. Cloudflare
   * mengembalikan daftar tunnel kosong tanpa error untuk token seperti ini, jadi tanpa
   * peringatan ini pengguna hanya melihat "belum ada tunnel".
   */

  let changing = $state(false)
  let token = $state('')
  let busy = $state(false)

  const insight = $derived(cloudflare.insight)
  const blocked = $derived(insight?.hidden.filter((h) => h.state === 'no-access') ?? [])
  const missing = $derived(insight?.hidden.filter((h) => h.state === 'missing') ?? [])
  const account = $derived(cloudflare.status?.account?.name ?? t('akun Anda'))

  async function recheck(): Promise<void> {
    const ok = await attempt(async () => {
      await cloudflare.refresh()
      await cloudflare.insightPending
      return true
    })
    if (!ok) return
    if (cloudflare.insight?.hidden.some((h) => h.state === 'no-access'))
      toast.error(t('Token masih belum bisa melihat tunnel. Periksa lagi Account Resources token.'))
    else toast.success(t('{n} tunnel terbaca.', { n: cloudflare.tunnels.length }))
  }

  async function replace(): Promise<void> {
    busy = true
    const ok = await attempt(() => cloudflare.connect(token.trim()), t('Token diperbarui.'))
    busy = false
    if (ok === undefined) return
    token = ''
    changing = false
  }
</script>

{#if blocked.length}
  <Alert
    tone="warning"
    icon="lock"
    title={t('DNS Anda memakai {n} tunnel, tetapi token ini belum bisa melihatnya', {
      n: blocked.length
    })}
    class="mb-5"
  >
    <div class="mt-1 flex flex-col gap-2 text-[13px] leading-relaxed">
      {#if !insight?.accountAccess}
        <p>
          {t(
            'Token hanya punya akses ke domain (Zone), belum ke akun. Untuk token seperti ini Cloudflare mengembalikan daftar tunnel kosong tanpa pesan error.'
          )}
        </p>
      {:else}
        <p>{t('Token belum punya izin Cloudflare Tunnel di akun ini.')}</p>
      {/if}
      <ol class="list-decimal space-y-0.5 pl-5">
        <li>
          {t('Buka')}
          <a
            href="https://dash.cloudflare.com/profile/api-tokens"
            target="_blank"
            rel="noreferrer"
            class="font-medium underline"
          >
            API Tokens
          </a>{t(', lalu klik')} <b>Edit</b>
          {t('pada token yang dipakai Seasible.')}
        </li>
        <li>
          {t('Di')} <b>Permissions</b>{t(', pastikan ada')}
          <b>Account › Cloudflare Tunnel › Edit</b>.
        </li>
        <li>
          {t('Di')} <b>Account Resources</b>{t(', pilih')} <b>Include › {account}</b>.
        </li>
        <li>
          {t('Simpan. Token yang diedit tidak berubah, jadi cukup klik')}
          <b>{t('Cek ulang')}</b>.
        </li>
      </ol>
    </div>
    {#snippet action()}
      <div class="flex shrink-0 flex-col gap-2">
        <Button
          size="sm"
          variant="primary"
          icon="refresh"
          loading={cloudflare.loading || cloudflare.insightLoading}
          onclick={recheck}
        >
          {t('Cek ulang')}
        </Button>
        <Button size="sm" variant="ghost" icon="key" onclick={() => (changing = true)}>
          {t('Ganti token')}
        </Button>
      </div>
    {/snippet}
  </Alert>
{:else if missing.length}
  <Alert
    tone="info"
    title={t('{n} tunnel yang dirujuk DNS sudah tidak ada di akun ini', { n: missing.length })}
    class="mb-5"
  >
    {t(
      'Record DNS-nya menggantung: domain tersebut tidak bisa dibuka. Hapus atau arahkan ulang record itu di tab Domain & DNS.'
    )}
  </Alert>
{/if}

<Modal
  bind:open={changing}
  title={t('Ganti token Cloudflare')}
  description={t(
    'Tempel token baru. Pastikan izinnya mencakup Account › Cloudflare Tunnel › Edit dan Account Resources memilih akun Anda.'
  )}
>
  <form
    id="cf-token-form"
    onsubmit={(event) => {
      event.preventDefault()
      void replace()
    }}
  >
    <PasswordInput bind:value={token} placeholder={t('Token API Cloudflare')} generator={false} />
  </form>
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (changing = false)}>{t('Batal')}</Button>
    <Button
      type="submit"
      form="cf-token-form"
      variant="primary"
      loading={busy}
      disabled={!token.trim()}
    >
      {t('Simpan token')}
    </Button>
  {/snippet}
</Modal>
