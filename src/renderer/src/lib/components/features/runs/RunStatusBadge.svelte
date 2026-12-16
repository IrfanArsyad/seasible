<script lang="ts">
  import type { RunStatus } from '@shared/types'
  import Badge, { type BadgeTone } from '../../ui/Badge.svelte'

  let { status }: { status: RunStatus } = $props()

  const map: Record<RunStatus, { tone: BadgeTone; label: string }> = {
    running: { tone: 'info', label: 'Berjalan' },
    success: { tone: 'success', label: 'Sukses' },
    failed: { tone: 'danger', label: 'Gagal' },
    cancelled: { tone: 'warning', label: 'Dibatalkan' }
  }
</script>

<Badge tone={map[status].tone} dot pulse={status === 'running'}>{map[status].label}</Badge>
