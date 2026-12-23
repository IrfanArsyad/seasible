<script lang="ts">
  import { tk } from '@shared/i18n'
  import type { RunStatus } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import Badge, { type BadgeTone } from '../../ui/Badge.svelte'

  let { status }: { status: RunStatus } = $props()

  const map: Record<RunStatus, { tone: BadgeTone; label: string }> = {
    running: { tone: 'info', label: tk('Berjalan') },
    success: { tone: 'success', label: tk('Sukses') },
    failed: { tone: 'danger', label: tk('Gagal') },
    cancelled: { tone: 'warning', label: tk('Dibatalkan') }
  }
</script>

<Badge tone={map[status].tone} dot pulse={status === 'running'}>{t(map[status].label)}</Badge>
