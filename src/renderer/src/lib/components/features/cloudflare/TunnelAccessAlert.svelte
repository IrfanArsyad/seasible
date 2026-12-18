<script lang="ts">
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
  const account = $derived(cloudflare.status?.account?.name ?? 'akun Anda')

  async function recheck(): Promise<void> {
    const ok = await attempt(async () => {
      await cloudflare.refresh()
      await cloudflare.insightPending
      return true
    })
    if (!ok) return
    if (cloudflare.insight?.hidden.some((h) => h.state === 'no-access'))
      toast.error('Token masih belum bisa melihat tunnel. Periksa lagi Account Resources token.')
    else toast.success(`${cloudflare.tunnels.length} tunnel terbaca.`)
  }

  async function replace(): Promise<void> {
    busy = true
    const ok = await attempt(() => cloudflare.connect(token.trim()), 'Token diperbarui.')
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
    title={`DNS Anda memakai ${blocked.length} tunnel, tetapi token ini belum bisa melihatnya`}
    class="mb-5"
  >
    <div class="mt-1 flex flex-col gap-2 text-[13px] leading-relaxed">
      {#if !insight?.accountAccess}
        <p>
          Token hanya punya akses ke domain (Zone), belum ke akun. Untuk token seperti ini
          Cloudflare mengembalikan daftar tunnel kosong tanpa pesan error.
        </p>
      {:else}
        <p>Token belum punya izin Cloudflare Tunnel di akun ini.</p>
      {/if}
      <ol class="list-decimal space-y-0.5 pl-5">
        <li>
          Buka
          <a
            href="https://dash.cloudflare.com/profile/api-tokens"
            target="_blank"
            rel="noreferrer"
            class="font-medium underline"
          >
            API Tokens
          </a>, lalu klik <b>Edit</b> pada token yang dipakai Seasible.
        </li>
        <li>Di <b>Permissions</b>, pastikan ada <b>Account › Cloudflare Tunnel › Edit</b>.</li>
        <li>Di <b>Account Resources</b>, pilih <b>Include › {account}</b>.</li>
        <li>
          Simpan. Token yang diedit tidak berubah, jadi cukup klik <b>Cek ulang</b>.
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
          Cek ulang
        </Button>
        <Button size="sm" variant="ghost" icon="key" onclick={() => (changing = true)}>
          Ganti token
        </Button>
      </div>
    {/snippet}
  </Alert>
{:else if missing.length}
  <Alert
    tone="info"
    title={`${missing.length} tunnel yang dirujuk DNS sudah tidak ada di akun ini`}
    class="mb-5"
  >
    Record DNS-nya menggantung: domain tersebut tidak bisa dibuka. Hapus atau arahkan ulang record
    itu di tab Domain &amp; DNS.
  </Alert>
{/if}

<Modal
  bind:open={changing}
  title="Ganti token Cloudflare"
  description="Tempel token baru. Pastikan izinnya mencakup Account › Cloudflare Tunnel › Edit dan Account Resources memilih akun Anda."
>
  <form
    id="cf-token-form"
    onsubmit={(event) => {
      event.preventDefault()
      void replace()
    }}
  >
    <PasswordInput bind:value={token} placeholder="Token API Cloudflare" generator={false} />
  </form>
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (changing = false)}>Batal</Button>
    <Button
      type="submit"
      form="cf-token-form"
      variant="primary"
      loading={busy}
      disabled={!token.trim()}
    >
      Simpan token
    </Button>
  {/snippet}
</Modal>
