<script lang="ts">
  import type { ConfigSummary } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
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
      t('{n} server', { n: s.hosts }),
      t('{n} group', { n: s.groups }),
      t('{n} workflow', { n: s.workflows }),
      t('{n} file playbook', { n: s.playbooks }),
      t('{n} environment', { n: s.environments }),
      t('{n} skill custom', { n: s.skills }),
      t('{n} catatan memori', { n: s.notes })
    ].join(', ')

  async function exportConfig(): Promise<void> {
    exporting = true
    const result = await attempt(() => api.app.exportConfig())
    exporting = false
    if (result) {
      toast.success(t('Konfigurasi diekspor'), `${describe(result.summary)}. ${result.path}`)
    }
  }

  async function importConfig(): Promise<void> {
    importing = true
    try {
      const preview = await attempt(() => api.app.previewConfig())
      if (!preview) return
      const ok = await confirmDialog.ask({
        title: t('Impor konfigurasi?'),
        message: t(
          'Ekspor dari Seasible {version}, {date}: {summary}. Data sekarang diganti dan dicadangkan dulu di folder backups. Aplikasi akan dibuka ulang. Password, passphrase, dan token perlu diisi lagi.',
          {
            version: preview.appVersion,
            date: formatDateTime(preview.exportedAt),
            summary: describe(preview.summary)
          }
        ),
        confirmLabel: t('Impor dan buka ulang'),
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
  title={t('Pindah komputer & cadangan')}
  description={t(
    'Simpan server, group, workflow, playbook, environment, skill, memori, dan pengaturan ke satu file. Password, passphrase, token, dan API key tidak ikut karena terenkripsi khusus komputer ini.'
  )}
>
  <div class="flex flex-wrap gap-2">
    <Button icon="download" loading={exporting} onclick={exportConfig}>{t('Ekspor')}</Button>
    <Button variant="ghost" icon="folder" loading={importing} onclick={importConfig}>
      {t('Impor…')}
    </Button>
  </div>
  <p class="mt-3 text-[11.5px] leading-relaxed text-zinc-500">
    {t(
      'Isi playbook dan workflow ikut apa adanya. Bila Anda menulis password langsung di dalamnya, simpan file ekspor di tempat aman.'
    )}
  </p>
</Card>
