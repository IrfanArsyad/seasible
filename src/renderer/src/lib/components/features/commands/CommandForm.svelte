<script lang="ts">
  import { commands } from '../../../stores/commands.svelte'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { attempt } from '../../../utils/action'
  import { dangerReason } from '@shared/dangerous-command'
  import { Button, Card, Kbd, Switch, Textarea } from '../../ui'
  import TargetSelect from '../inventory/TargetSelect.svelte'
  import SnippetPicker from './SnippetPicker.svelte'

  const PLACEHOLDER = 'systemctl status nginx\n# Boleh beberapa baris, seperti skrip bash.'

  let running = $state(false)
  const empty = $derived(!commands.draft.command.trim())

  async function run(): Promise<void> {
    if (empty || running) return
    const reason = dangerReason(commands.draft.command)
    if (reason) {
      const target = commands.draft.limit || 'semua host'
      const ok = await confirmDialog.ask({
        title: 'Jalankan perintah berisiko?',
        message: `Perintah ini terdeteksi ${reason}, dan akan dijalankan di ${target}${commands.draft.become ? ' sebagai root' : ''}. Pastikan sudah benar sebelum lanjut.`,
        confirmLabel: 'Tetap jalankan',
        danger: true
      })
      if (!ok) return
    }
    running = true
    await attempt(() => commands.run(), 'Perintah dijalankan.')
    running = false
  }

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      void run()
    }
  }
</script>

<Card
  title="Jalankan perintah"
  description="Perintah bash dijalankan di setiap server target lewat Ansible. Output tampil per server dan tersimpan di riwayat."
>
  <div class="flex flex-col gap-4">
    <Textarea
      label="Perintah"
      placeholder={PLACEHOLDER}
      rows={5}
      mono
      spellcheck="false"
      bind:value={commands.draft.command}
      {onkeydown}
    />

    <SnippetPicker onpick={(command) => (commands.draft.command = command)} />

    <div class="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
      <TargetSelect bind:value={commands.draft.limit} />
      <div class="flex items-center gap-4 pb-1">
        <Switch
          label="Sebagai root"
          description="Lewat sudo di server."
          bind:checked={commands.draft.become}
        />
        <Button variant="primary" icon="play" loading={running} disabled={empty} onclick={run}>
          Jalankan
        </Button>
      </div>
    </div>

    <p class="flex items-center gap-1.5 text-xs text-zinc-500">
      <Kbd>Ctrl</Kbd><Kbd>Enter</Kbd> untuk menjalankan. Perintah interaktif (nano, htop, top) tidak didukung;
      pakai versi non-interaktif, misalnya <code class="font-mono">top -bn1</code>.
    </p>
  </div>
</Card>
