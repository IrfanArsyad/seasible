<script lang="ts">
  import type { HostMetrics } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { Badge, Icon, Spinner } from '../../ui'

  /** Status host dengan teks, bukan warna saja. `undefined` berarti belum pernah diambil. */
  let { metrics }: { metrics: HostMetrics | undefined } = $props()
</script>

{#if !metrics}
  <span class="inline-flex items-center gap-1.5 text-[11px] text-zinc-500">
    <Spinner size={11} />
    {t('Menghubungkan')}
  </span>
{:else if metrics.status === 'online'}
  <Badge tone="success" dot beat={metrics.collectedAt}>{t('Online')}</Badge>
{:else if metrics.issue === 'passphrase'}
  <Badge tone="warning"><Icon name="lock" size={11} />{t('Terkunci')}</Badge>
{:else if metrics.status === 'offline'}
  <Badge tone="danger" dot>Offline</Badge>
{:else}
  <Badge tone="warning" dot>Error</Badge>
{/if}
