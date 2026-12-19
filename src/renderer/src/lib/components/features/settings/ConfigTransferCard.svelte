<script lang="ts">
  import type { ConfigSummary } from '@shared/types'
  import { api } from '../../../api/client'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { attempt } from '../../../utils/action'
  import { formatDateTime } from '../../../utils/format'
  import { Button, Card } from '../../ui'

  let exporting = $state(false)
  let importing = $state(false)

  const describe = (s: ConfigSummary): string =>
    [
      `${s.hosts} server`,
      `${s.groups} group`,
      `${s.workflows} workflow`,
      `${s.playbooks} file playbook`,
      `${s.environments} environment`,
      `${s.skills} skill custom`,
      `${s.notes} catatan memori`
    ].join(', ')

  async function exportConfig(): Promise<void> {
    exporting = true
    const result = await attempt(() => api.app.exportConfig())
    exporting = false
    if (result) toast.success('Konfigurasi diekspor', `${describe(result.summary)}. ${result.path}`)
  }

  async function importConfig(): Promise<void> {
    importing = true
    try {
      const preview = await attempt(() => api.app.previewConfig())
      if (!preview) return
      const ok = await confirmDialog.ask({
        title: 'Impor konfigurasi?',
        message: `Ekspor dari Seasible ${preview.appVersion}, ${formatDateTime(preview.exportedAt)}: ${describe(preview.summary)}. Data sekarang diganti dan dicadangkan dulu di folder backups. Aplikasi akan dibuka ulang. Password, passphrase, dan token perlu diisi lagi.`,
        confirmLabel: 'Impor dan buka ulang',
        danger: true
      })
      if (!ok) return
      await attempt(() => api.app.importConfig(preview.path))
    } finally {
      importing = false
    }
  }
</script>

<Card
  title="Pindah komputer & cadangan"
  description="Simpan server, group, workflow, playbook, environment, skill, memori, dan pengaturan ke satu file. Password, passphrase, token, dan API key tidak ikut karena terenkripsi khusus komputer ini."
>
  <div class="flex flex-wrap gap-2">
    <Button icon="download" loading={exporting} onclick={exportConfig}>Ekspor</Button>
    <Button variant="ghost" icon="folder" loading={importing} onclick={importConfig}>Impor…</Button>
  </div>
  <p class="mt-3 text-[11.5px] leading-relaxed text-zinc-500">
    Isi playbook dan workflow ikut apa adanya. Bila Anda menulis password langsung di dalamnya,
    simpan file ekspor di tempat aman.
  </p>
</Card>
