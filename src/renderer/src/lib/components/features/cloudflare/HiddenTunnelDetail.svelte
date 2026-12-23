<script lang="ts">
  import type { CloudflareHiddenTunnel } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { Badge, Card, Icon } from '../../ui'

  /** Tunnel yang hanya diketahui dari DNS: tampilkan domain yang memakainya dan alasannya tidak terbaca. */
  let { tunnel }: { tunnel: CloudflareHiddenTunnel } = $props()

  const blocked = $derived(tunnel.state === 'no-access')
</script>

<div class="flex min-w-0 flex-col gap-5">
  <Card>
    <div class="flex items-start gap-3">
      <span
        class={[
          'flex size-10 shrink-0 items-center justify-center rounded-xl',
          blocked ? 'bg-amber-500/15 text-amber-400' : 'bg-zinc-500/15 text-zinc-400'
        ]}
      >
        <Icon name={blocked ? 'lock' : 'cloud'} size={20} />
      </span>
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-2">
          <p class="text-base font-semibold text-zinc-50">Tunnel {tunnel.id.slice(0, 8)}</p>
          <Badge tone={blocked ? 'warning' : 'neutral'}>
            {blocked ? t('Butuh izin token') : t('Tidak ditemukan')}
          </Badge>
        </div>
        <p class="mt-0.5 font-mono text-[11px] break-all text-zinc-500">{tunnel.id}</p>
        <p class="mt-2 text-[13px] leading-relaxed text-zinc-400">
          {#if blocked}
            {t(
              'Tunnel ini dipakai DNS Anda, tetapi nama, status, server, dan rutenya baru bisa dibaca setelah izin token diperbaiki (lihat peringatan di atas).'
            )}
          {:else}
            {t(
              'Tunnel ini tidak ada di akun Cloudflare ini, mungkin sudah dihapus atau milik akun lain. Domain di bawah tidak akan terbuka sampai record DNS-nya diarahkan ulang atau dihapus.'
            )}
          {/if}
        </p>
      </div>
    </div>
  </Card>

  <Card padded={false}>
    <div class="border-b border-border px-4 py-3">
      <p class="text-sm font-semibold text-zinc-50">{t('Domain yang memakai tunnel ini')}</p>
      <p class="text-xs text-zinc-500">
        {t('Dari record CNAME ke {id}….cfargotunnel.com', { id: tunnel.id.slice(0, 8) })}
      </p>
    </div>
    <div class="divide-y divide-border/60">
      {#each tunnel.hostnames as hostname (hostname)}
        <a
          href={`https://${hostname}`}
          target="_blank"
          rel="noreferrer"
          class="flex items-center gap-2 px-4 py-2.5 text-[13px] text-zinc-200 hover:bg-white/[0.03]"
        >
          <Icon name="globe" size={14} class="shrink-0 text-sky-400" />
          <span class="min-w-0 flex-1 truncate">{hostname}</span>
          <Icon name="external" size={12} class="shrink-0 text-zinc-600" />
        </a>
      {/each}
    </div>
  </Card>
</div>
