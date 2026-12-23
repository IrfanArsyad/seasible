<script lang="ts">
  import type { CloudflareDnsRecord, CloudflareDnsType } from '@shared/types'
  import { tk } from '@shared/i18n'
  import { t } from '../../../i18n/index.svelte'
  import { cloudflare } from '../../../stores/cloudflare.svelte'
  import { inventory } from '../../../stores/inventory.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { attempt } from '../../../utils/action'
  import { Button, Input, Modal, Select, Switch } from '../../ui'

  interface Props {
    open?: boolean
    /** Record yang diubah; null berarti record baru. */
    record?: CloudflareDnsRecord | null
    zone: string
  }

  let { open = $bindable(false), record = null, zone }: Props = $props()

  const TYPES: { value: CloudflareDnsType; label: string; description: string }[] = [
    { value: 'A', label: 'A', description: tk('Domain ke alamat IPv4 server') },
    { value: 'AAAA', label: 'AAAA', description: tk('Domain ke alamat IPv6') },
    { value: 'CNAME', label: 'CNAME', description: tk('Alias ke nama host lain') },
    { value: 'TXT', label: 'TXT', description: tk('Verifikasi, SPF, DKIM, DMARC') },
    { value: 'MX', label: 'MX', description: tk('Server email domain') },
    { value: 'NS', label: 'NS', description: tk('Delegasi subdomain') }
  ]
  const TTLS = [
    { value: '1', label: tk('Otomatis') },
    { value: '300', label: tk('5 menit') },
    { value: '3600', label: tk('1 jam') },
    { value: '86400', label: tk('1 hari') }
  ]
  const typeOptions = $derived(TYPES.map((o) => ({ ...o, description: t(o.description) })))
  const ttlOptions = $derived(TTLS.map((o) => ({ ...o, label: t(o.label) })))

  let type = $state<CloudflareDnsType>('A')
  let name = $state('')
  let content = $state('')
  let proxied = $state(true)
  let ttl = $state('1')
  let priority = $state('10')
  let comment = $state('')
  let saving = $state(false)

  const proxiable = $derived(type === 'A' || type === 'AAAA' || type === 'CNAME')
  const servers = $derived(
    inventory.activeHosts.filter((h) =>
      type === 'A' ? /^\d+\.\d+\.\d+\.\d+$/.test(h.address) : h.address.includes(':')
    )
  )
  const fullName = $derived.by(() => {
    const n = name.trim().toLowerCase().replace(/\.$/, '')
    if (!n || n === '@') return zone
    return n === zone || n.endsWith(`.${zone}`) ? n : `${n}.${zone}`
  })

  // Isi ulang form setiap kali modal dibuka.
  $effect(() => {
    if (!open) return
    const r = record
    type = (r?.type as CloudflareDnsType) ?? 'A'
    name = r
      ? r.name === zone
        ? '@'
        : r.name.replace(new RegExp(`\\.${zone.replace(/\./g, '\\.')}$`), '')
      : ''
    content = r?.content ?? ''
    proxied = r ? r.proxied : true
    ttl = r && TTLS.some((t) => t.value === String(r.ttl)) ? String(r.ttl) : '1'
    priority = String(r?.priority ?? 10)
    comment = r?.comment ?? ''
  })

  async function save(): Promise<void> {
    saving = true
    const saved = await attempt(() =>
      cloudflare.saveDns({
        id: record?.id,
        type,
        name,
        content,
        proxied: proxiable && proxied,
        ttl: Number(ttl),
        priority: type === 'MX' ? Number(priority) : undefined,
        comment
      })
    )
    saving = false
    if (!saved) return
    toast.success(
      record
        ? t('Record {name} diperbarui.', { name: saved.name })
        : t('Record {name} dibuat.', { name: saved.name })
    )
    open = false
  }
</script>

<Modal
  bind:open
  title={record ? t('Ubah record DNS') : t('Tambah record DNS')}
  description={t('Domain {zone}. Perubahan langsung berlaku di Cloudflare.', { zone })}
>
  <form
    class="flex flex-col gap-4"
    onsubmit={(event) => {
      event.preventDefault()
      void save()
    }}
  >
    <div class="grid grid-cols-[140px_1fr] gap-3">
      <Select
        label={t('Jenis')}
        options={typeOptions}
        bind:value={type}
        disabled={Boolean(record)}
      />
      <Input
        label={t('Nama')}
        bind:value={name}
        placeholder={t('@ atau app')}
        mono
        hint={t('Hasilnya: {name}', { name: fullName })}
      />
    </div>

    {#if type === 'TXT'}
      <Input
        label={t('Isi')}
        bind:value={content}
        mono
        placeholder="v=spf1 include:_spf.google.com ~all"
      />
    {:else}
      <Input
        label={type === 'A'
          ? t('Alamat IPv4')
          : type === 'AAAA'
            ? t('Alamat IPv6')
            : type === 'MX'
              ? t('Server email')
              : 'Target'}
        bind:value={content}
        mono
        placeholder={type === 'A'
          ? '192.0.2.10'
          : type === 'AAAA'
            ? '2001:db8::1'
            : type === 'MX'
              ? 'mail.domain.com'
              : 'target.domain.com'}
      />
    {/if}

    {#if servers.length && (type === 'A' || type === 'AAAA')}
      <div class="-mt-2 flex flex-wrap items-center gap-1.5">
        <span class="text-xs text-zinc-500">{t('Server di Inventory:')}</span>
        {#each servers as host (host.id)}
          <button
            type="button"
            class={[
              'rounded-md border px-2 py-0.5 text-xs transition-colors',
              content === host.address
                ? 'border-primary-500/40 bg-primary-500/12 text-primary-300'
                : 'border-border text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100'
            ]}
            onclick={() => (content = host.address)}
          >
            {host.name} <span class="font-mono text-zinc-500">{host.address}</span>
          </button>
        {/each}
      </div>
    {/if}

    {#if type === 'MX'}
      <Input label={t('Prioritas')} bind:value={priority} type="number" min="0" max="65535" />
    {/if}

    <div class="grid grid-cols-2 items-end gap-3">
      <Select
        label="TTL"
        options={ttlOptions}
        bind:value={ttl}
        disabled={proxiable && proxied}
        hint={proxiable && proxied ? t('Record ter-proxy selalu otomatis.') : undefined}
      />
      {#if proxiable}
        <div class="pb-1.5">
          <Switch
            bind:checked={proxied}
            label={t('Proxy Cloudflare')}
            description={proxied
              ? t('Lewat Cloudflare: HTTPS, cache, IP server tersembunyi.')
              : t('DNS saja: langsung ke server (perlu untuk SSH, mail, port non-HTTP).')}
          />
        </div>
      {/if}
    </div>

    <Input
      label={t('Catatan')}
      bind:value={comment}
      placeholder={t('Opsional, misalnya: web produksi')}
    />

    <div class="flex justify-end gap-2 pt-1">
      <Button variant="ghost" onclick={() => (open = false)}>{t('Batal')}</Button>
      <Button type="submit" variant="primary" loading={saving} disabled={!content.trim()}>
        {record ? t('Simpan') : t('Tambah record')}
      </Button>
    </div>
  </form>
</Modal>
