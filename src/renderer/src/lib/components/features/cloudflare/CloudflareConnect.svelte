<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { cloudflare } from '../../../stores/cloudflare.svelte'
  import { attempt } from '../../../utils/action'
  import { HUE_TILE } from '../../../utils/hues'
  import { Button, Card, Icon, PasswordInput } from '../../ui'

  let token = $state('')
  let busy = $state(false)

  const PERMISSIONS = [
    ['Account', 'Cloudflare Tunnel', 'Edit'],
    ['Zone', 'DNS', 'Edit'],
    ['Zone', 'Zone', 'Read'],
    ['Zone', 'Zone Settings', 'Edit'],
    ['Zone', 'Cache Purge', 'Purge']
  ] as const

  async function connect(): Promise<void> {
    busy = true
    const ok = await attempt(() => cloudflare.connect(token), t('Cloudflare terhubung.'))
    busy = false
    if (ok !== undefined) token = ''
  }
</script>

<div class="mx-auto flex w-full max-w-3xl flex-col gap-5">
  <Card padded={false}>
    <div class="flex items-start gap-4 p-6">
      <span
        class={['flex size-11 shrink-0 items-center justify-center rounded-xl', HUE_TILE.orange]}
      >
        <Icon name="cloud" size={22} />
      </span>
      <div class="min-w-0">
        <h2 class="text-base font-semibold text-zinc-50">{t('Hubungkan akun Cloudflare')}</h2>
        <p class="mt-1 text-[13px] leading-relaxed text-zinc-500">
          {t(
            'Dengan Cloudflare Tunnel, aplikasi di server bisa diakses lewat domain Anda dengan HTTPS otomatis, tanpa membuka port dan tanpa IP publik. Seasible membuat tunnel, mengatur domain (DNS), dan memasang cloudflared di server untuk Anda.'
          )}
        </p>
      </div>
    </div>

    <ol class="flex flex-col gap-4 border-t border-border p-6">
      <li class="flex gap-3">
        <span class="step">1</span>
        <div class="min-w-0 text-[13px] text-zinc-300">
          {t('Buka')}
          <a
            href="https://dash.cloudflare.com/profile/api-tokens"
            target="_blank"
            rel="noreferrer"
            class="font-medium text-primary-400 hover:underline"
          >
            dash.cloudflare.com → My Profile → API Tokens
            <Icon name="external" size={12} class="inline" />
          </a>
          {t(', klik')} <b class="text-zinc-100">Create Token</b>{t(', lalu pilih')}
          <b class="text-zinc-100">Create Custom Token</b>.
        </div>
      </li>
      <li class="flex gap-3">
        <span class="step">2</span>
        <div class="min-w-0 flex-1 text-[13px] text-zinc-300">
          {t('Tambahkan izin ini. Di')} <b class="text-zinc-100">Account Resources</b>
          {t('pilih')}
          <b class="text-zinc-100">{t('Include › akun Anda')}</b>
          {t('(tanpa ini daftar tunnel selalu kosong), dan di')}
          <b class="text-zinc-100">Zone Resources</b>
          {t('pilih semua domain:')}
          <div class="mt-2 overflow-hidden rounded-lg border border-border">
            {#each PERMISSIONS as [scope, item, level] (item + level)}
              <div
                class="flex items-center gap-2 border-b border-border px-3 py-2 text-xs last:border-b-0"
              >
                <span class="w-16 text-zinc-500">{scope}</span>
                <span class="flex-1 font-medium text-zinc-100">{item}</span>
                <span
                  class={[
                    'rounded px-1.5 py-0.5 text-[11px] font-medium',
                    level === 'Read' ? HUE_TILE.sky : HUE_TILE.amber
                  ]}
                >
                  {level}
                </span>
              </div>
            {/each}
          </div>
        </div>
      </li>
      <li class="flex gap-3">
        <span class="step">3</span>
        <form
          class="flex min-w-0 flex-1 flex-col gap-2"
          onsubmit={(event) => {
            event.preventDefault()
            void connect()
          }}
        >
          <span class="text-[13px] text-zinc-300">{t('Tempel token di sini:')}</span>
          <div class="flex gap-2">
            <PasswordInput
              bind:value={token}
              placeholder={t('Token API Cloudflare')}
              generator={false}
              class="flex-1"
            />
            <Button type="submit" variant="primary" icon="link" loading={busy} disabled={!token}>
              {t('Hubungkan')}
            </Button>
          </div>
          <p class="text-xs text-zinc-500">
            {t(
              'Token disimpan terenkripsi di komputer ini dan hanya dipakai untuk API Cloudflare.'
            )}
          </p>
        </form>
      </li>
    </ol>
  </Card>
</div>

<style>
  .step {
    display: flex;
    width: 1.5rem;
    height: 1.5rem;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    border-radius: 9999px;
    background: color-mix(in oklab, var(--color-primary-500) 15%, transparent);
    color: var(--color-primary-400);
    font-size: 12px;
    font-weight: 600;
  }
</style>
