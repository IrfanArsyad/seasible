import {
  snippetCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult
} from '@codemirror/autocomplete'
import { linter, type Diagnostic } from '@codemirror/lint'
import { EditorState, type Extension, type Range } from '@codemirror/state'
import {
  Decoration,
  EditorView,
  MatchDecorator,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate
} from '@codemirror/view'
import { parseDocument } from 'yaml'
import { translate, type TranslateParams } from '@shared/i18n'

/** Penerjemah antarmuka, diberikan halaman supaya modul ini tidak bergantung pada browser. */
type Translate = (text: string, params?: TranslateParams) => string
const untranslated: Translate = (text, params) => translate('id', text, params)

/* ---------- Potongan kode: dipakai saran otomatis dan panel panduan ---------- */

export interface AnsibleSnippet {
  /** Nama modul atau kata kunci, mis. "ansible.builtin.apt". */
  label: string
  /** Penjelasan singkat dalam bahasa Indonesia. */
  info: string
  /** Isi lengkap task (tanpa indentasi awal) untuk panel panduan. */
  task: string
}

export interface GuideSection {
  title: string
  icon: 'package' | 'file' | 'terminal' | 'settings' | 'shield' | 'code' | 'book'
  items: AnsibleSnippet[]
}

export const GUIDE: GuideSection[] = [
  {
    title: 'Paket & service',
    icon: 'package',
    items: [
      {
        label: 'ansible.builtin.apt',
        info: 'Pasang, perbarui, atau hapus paket (Ubuntu/Debian).',
        task: '- name: Pasang paket\n  ansible.builtin.apt:\n    name: [curl, git]\n    state: present\n    update_cache: true\n'
      },
      {
        label: 'ansible.builtin.service',
        info: 'Nyalakan, matikan, restart, atau aktifkan service saat boot.',
        task: '- name: Nyalakan service\n  ansible.builtin.service:\n    name: nginx\n    state: started\n    enabled: true\n'
      },
      {
        label: 'ansible.builtin.systemd_service',
        info: 'Seperti service, plus daemon_reload setelah mengubah unit file.',
        task: '- name: Muat ulang systemd lalu restart\n  ansible.builtin.systemd_service:\n    name: app\n    state: restarted\n    daemon_reload: true\n'
      }
    ]
  },
  {
    title: 'File & konfigurasi',
    icon: 'file',
    items: [
      {
        label: 'ansible.builtin.copy',
        info: 'Tulis file dengan isi tertentu (atau salin dari komputer ini).',
        task: '- name: Tulis file\n  ansible.builtin.copy:\n    dest: /etc/app/config.env\n    content: |\n      PORT=3000\n    owner: root\n    mode: "0644"\n'
      },
      {
        label: 'ansible.builtin.lineinfile',
        info: 'Pastikan satu baris ada di file (ganti bila cocok regexp).',
        task: '- name: Atur satu baris config\n  ansible.builtin.lineinfile:\n    path: /etc/ssh/sshd_config\n    regexp: "^#?MaxAuthTries"\n    line: "MaxAuthTries 4"\n    validate: /usr/sbin/sshd -t -f %s\n'
      },
      {
        label: 'ansible.builtin.file',
        info: 'Buat folder, symlink, atur izin, atau hapus file.',
        task: '- name: Buat folder\n  ansible.builtin.file:\n    path: /opt/app\n    state: directory\n    mode: "0755"\n'
      },
      {
        label: 'ansible.builtin.template',
        info: 'Tulis file dari template Jinja (.j2) dengan variabel.',
        task: '- name: Pasang config dari template\n  ansible.builtin.template:\n    src: nginx.conf.j2\n    dest: /etc/nginx/sites-available/app\n'
      }
    ]
  },
  {
    title: 'Perintah',
    icon: 'terminal',
    items: [
      {
        label: 'ansible.builtin.command',
        info: 'Jalankan perintah tanpa shell (tanpa pipe |, > atau &&).',
        task: '- name: Cek versi\n  ansible.builtin.command: nginx -v\n  register: hasil\n  changed_when: false\n'
      },
      {
        label: 'ansible.builtin.shell',
        info: 'Jalankan perintah lewat shell (boleh pipe dan redirect).',
        task: '- name: Folder terbesar\n  ansible.builtin.shell: du -sh /var/* | sort -rh | head -n 5\n  register: hasil\n  changed_when: false\n'
      },
      {
        label: 'ansible.builtin.debug',
        info: 'Tampilkan pesan atau isi variabel di log run.',
        task: '- name: Tampilkan hasil\n  ansible.builtin.debug:\n    var: hasil.stdout_lines\n'
      }
    ]
  },
  {
    title: 'User & keamanan',
    icon: 'shield',
    items: [
      {
        label: 'ansible.builtin.user',
        info: 'Buat atau ubah user beserta grupnya.',
        task: '- name: Buat user\n  ansible.builtin.user:\n    name: deploy\n    groups: sudo\n    append: true\n    shell: /bin/bash\n'
      },
      {
        label: 'ansible.posix.authorized_key',
        info: 'Pasang SSH public key ke user.',
        task: '- name: Pasang SSH key\n  ansible.posix.authorized_key:\n    user: deploy\n    key: "ssh-ed25519 AAAA..."\n'
      },
      {
        label: 'community.general.ufw',
        info: 'Atur firewall UFW: buka port, aktifkan.',
        task: '- name: Buka port web\n  community.general.ufw:\n    rule: allow\n    port: "443"\n    proto: tcp\n'
      }
    ]
  },
  {
    title: 'Aplikasi & lainnya',
    icon: 'code',
    items: [
      {
        label: 'ansible.builtin.git',
        info: 'Ambil kode dari repo Git ke folder di server.',
        task: '- name: Ambil kode\n  ansible.builtin.git:\n    repo: https://github.com/contoh/app.git\n    dest: /opt/app\n    version: main\n'
      },
      {
        label: 'ansible.builtin.get_url',
        info: 'Unduh file dari internet ke server.',
        task: '- name: Unduh file\n  ansible.builtin.get_url:\n    url: https://example.com/file.tar.gz\n    dest: /tmp/file.tar.gz\n'
      },
      {
        label: 'ansible.builtin.cron',
        info: 'Jadwalkan perintah berkala (cron).',
        task: '- name: Backup tiap malam\n  ansible.builtin.cron:\n    name: backup harian\n    hour: "2"\n    minute: "0"\n    job: /usr/local/bin/backup.sh\n'
      },
      {
        label: 'ansible.builtin.uri',
        info: 'Panggil URL/API dan cek status responsnya.',
        task: '- name: Cek aplikasi hidup\n  ansible.builtin.uri:\n    url: http://127.0.0.1:3000/health\n    status_code: 200\n'
      }
    ]
  },
  {
    title: 'Alur & kondisi',
    icon: 'settings',
    items: [
      {
        label: 'when',
        info: 'Jalankan task hanya bila kondisi benar.',
        task: "- name: Hanya di Ubuntu\n  ansible.builtin.debug:\n    msg: Ini Ubuntu\n  when: ansible_distribution == 'Ubuntu'\n"
      },
      {
        label: 'loop',
        info: 'Ulangi task untuk setiap item daftar.',
        task: '- name: Buat beberapa folder\n  ansible.builtin.file:\n    path: "{{ item }}"\n    state: directory\n  loop:\n    - /opt/app/logs\n    - /opt/app/data\n'
      },
      {
        label: 'notify / handlers',
        info: 'Restart service hanya bila ada perubahan. Tulis handler di bagian handlers play.',
        task: '- name: Ubah config\n  ansible.builtin.copy:\n    dest: /etc/nginx/conf.d/app.conf\n    content: "# config"\n  notify: Reload nginx\n'
      },
      {
        label: 'block / rescue',
        info: 'Kelompokkan task; rescue jalan bila salah satunya gagal.',
        task: '- name: Deploy aman\n  block:\n    - name: Langkah deploy\n      ansible.builtin.command: /opt/app/deploy.sh\n  rescue:\n    - name: Kembalikan versi lama\n      ansible.builtin.command: /opt/app/rollback.sh\n'
      }
    ]
  }
]

/** Kerangka playbook baru, untuk tombol "Kerangka playbook" di panduan. */
export const PLAYBOOK_SKELETON = `- name: Nama playbook
  hosts: all
  become: true
  vars:
    contoh: nilai
  tasks:
    - name: Langkah pertama
      ansible.builtin.debug:
        msg: "Halo dari {{ inventory_hostname }}"
`

/* ---------- Saran otomatis ---------- */

const PLAY_KEYS: [string, string][] = [
  ['hosts', 'Server tujuan: all, nama group, atau nama host'],
  ['become', 'Jalankan sebagai root (sudo)'],
  ['gather_facts', 'Kumpulkan info server (ansible_*) sebelum mulai'],
  ['vars', 'Variabel play'],
  ['tasks', 'Daftar langkah'],
  ['handlers', 'Task yang dipanggil lewat notify'],
  ['pre_tasks', 'Langkah sebelum roles'],
  ['post_tasks', 'Langkah setelah tasks'],
  ['roles', 'Daftar role']
]

const TASK_KEYS: [string, string][] = [
  ['name', 'Judul langkah, tampil di log run'],
  ['when', 'Kondisi: task jalan hanya bila benar'],
  ['register', 'Simpan hasil task ke variabel'],
  ['loop', 'Ulangi untuk setiap item'],
  ['notify', 'Panggil handler bila task mengubah sesuatu'],
  ['changed_when', 'Kapan task dianggap mengubah (false untuk perintah baca)'],
  ['failed_when', 'Kapan task dianggap gagal'],
  ['ignore_errors', 'Lanjut walau task gagal'],
  ['become', 'Jalankan task ini sebagai root'],
  ['tags', 'Label untuk menjalankan sebagian task'],
  ['vars', 'Variabel khusus task ini'],
  ['block', 'Kelompok task'],
  ['rescue', 'Task bila block gagal'],
  ['always', 'Task yang selalu jalan setelah block'],
  ['args', 'Opsi tambahan modul (mis. chdir, creates)'],
  ['delegate_to', 'Jalankan task di host lain'],
  ['run_once', 'Jalankan sekali saja untuk semua host']
]

/** Isi modul dari panduan, tanpa baris "- name:" pertama, untuk disisipkan di posisi kursor. */
function moduleBody(task: string): string {
  const lines = task.replace(/\n$/, '').split('\n').slice(1)
  return lines
    .map((l) => l.replace(/^ {2}/, ''))
    .join('\n')
    .replace(/^[^:]+:\s?/, '')
}

const MODULE_COMPLETIONS: Completion[] = GUIDE.flatMap((s) => s.items)
  .filter((i) => i.label.includes('.'))
  .map((item) => {
    const body = moduleBody(item.task)
    // Snippet CodeMirror menyesuaikan indentasi baris berikutnya dengan baris kursor.
    const template = `${item.label}:${body.startsWith('\n') ? body : ` ${body}`}`
    return snippetCompletion(
      template.replace(/[#$]\{/g, (m) => `\\${m}`),
      {
        label: item.label,
        detail: 'modul',
        info: item.info,
        type: 'function'
      }
    )
  })

const keyCompletions = (keys: [string, string][], detail: string): Completion[] =>
  keys.map(([label, info]) => ({ label, info, detail, type: 'property', apply: `${label}: ` }))

/** Saran kunci play/task dan modul Ansible di awal kunci YAML. */
export function ansibleCompletions(context: CompletionContext): CompletionResult | null {
  const line = context.state.doc.lineAt(context.pos)
  const before = line.text.slice(0, context.pos - line.from)
  // Hanya di posisi nama kunci: awal baris (setelah spasi atau "- "), belum ada ":".
  const match = /^(\s*)(-\s+)?([\w.]*)$/.exec(before)
  if (!match) return null
  const word = match[3]
  if (!word && !context.explicit) return null
  const indent = match[1].length + (match[2]?.length ?? 0)
  const options =
    indent <= 2
      ? [...keyCompletions(PLAY_KEYS, 'play'), ...keyCompletions(TASK_KEYS, 'task')]
      : [...keyCompletions(TASK_KEYS, 'task'), ...MODULE_COMPLETIONS]
  return { from: context.pos - word.length, options, validFor: /^[\w.]*$/ }
}

/* ---------- Cek error ---------- */

/** Kesalahan YAML dan struktur playbook beserta posisinya di teks. */
export function playbookDiagnostics(text: string, t: Translate = untranslated): Diagnostic[] {
  if (!text.trim()) return []
  const diagnostics: Diagnostic[] = []
  const doc = parseDocument(text, { prettyErrors: false })
  for (const error of doc.errors) {
    const [from, to] = error.pos
    diagnostics.push({
      from: Math.min(from, text.length),
      to: Math.min(Math.max(to, from + 1), text.length),
      severity: 'error',
      message: `YAML: ${error.message.split('\n')[0]}`
    })
  }
  const tab = text.indexOf('\t')
  if (tab >= 0)
    diagnostics.push({
      from: tab,
      to: tab + 1,
      severity: 'error',
      message: t('YAML tidak boleh memakai karakter Tab; pakai spasi.')
    })
  if (diagnostics.length) return diagnostics

  const end = text.indexOf('\n')
  const atStart = { from: 0, to: end < 0 ? text.length : end }
  const data = doc.toJS() as unknown
  if (!Array.isArray(data)) {
    return [
      {
        ...atStart,
        severity: 'error',
        message: t('Playbook harus berupa daftar play, diawali "- name: ..." lalu hosts dan tasks.')
      }
    ]
  }
  data.forEach((play: unknown, index) => {
    if (!play || typeof play !== 'object' || Array.isArray(play)) return
    const keys = play as Record<string, unknown>
    if ('import_playbook' in keys || 'ansible.builtin.import_playbook' in keys) return
    if (!('hosts' in keys)) {
      diagnostics.push({
        ...atStart,
        severity: 'error',
        message: t('Play ke-{n} belum punya "hosts" (mis. hosts: all).', { n: index + 1 })
      })
    }
    for (const section of ['tasks', 'pre_tasks', 'post_tasks', 'handlers']) {
      if (section in keys && keys[section] !== null && !Array.isArray(keys[section])) {
        diagnostics.push({
          ...atStart,
          severity: 'error',
          message: t('"{section}" di play ke-{n} harus berupa daftar task (diawali "- ").', {
            section,
            n: index + 1
          })
        })
      }
    }
  })
  return diagnostics
}

/** Error langsung digaris bawah merah di barisnya saat mengetik. */
const ansibleLinter = (t?: Translate): Extension =>
  linter((view) => playbookDiagnostics(view.state.doc.toString(), t), { delay: 400 })

/* ---------- Penanda warna khusus Ansible ---------- */

function marker(regexp: RegExp, className: string, group = 0): MatchDecorator {
  const mark = Decoration.mark({ class: className })
  return new MatchDecorator({
    regexp,
    decorate: (add, from, _to, match) => {
      if (!group) {
        add(from, from + match[0].length, mark)
        return
      }
      const start = from + match[0].indexOf(match[group])
      add(start, start + match[group].length, mark)
    }
  })
}

const decorators = [
  marker(/^\s*(?:-\s+)?([a-z0-9_]+\.[a-z0-9_]+\.[a-z0-9_]+)(?=\s*:)/g, 'cm-ansible-module', 1),
  marker(/^\s*-\s+name:\s*(.+)$/g, 'cm-ansible-task', 1),
  marker(/\{\{.*?\}\}|\{%.*?%\}/g, 'cm-jinja'),
  // Nilai boolean/angka/null polos (bukan string berkutip) setelah "kunci:" atau "- ".
  marker(
    /(?::|^\s*-)\s+(true|false|yes|no|True|False|null|~|-?\d+(?:\.\d+)?)\s*(?:#.*)?$/gm,
    'cm-yaml-scalar',
    1
  )
]

const ansibleMarks = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = build(view)
    }
    update(update: ViewUpdate): void {
      if (update.docChanged || update.viewportChanged) this.decorations = build(update.view)
    }
  },
  { decorations: (v) => v.decorations }
)

function build(view: EditorView): DecorationSet {
  const ranges: Range<Decoration>[] = []
  for (const decorator of decorators) {
    const iter = decorator.createDeco(view).iter()
    while (iter.value) {
      ranges.push(iter.value.range(iter.from, iter.to))
      iter.next()
    }
  }
  return Decoration.set(ranges, true)
}

/** Semua fitur editor khusus playbook Ansible. */
export function ansibleEditor(t?: Translate): Extension[] {
  return [
    ansibleMarks,
    ansibleLinter(t),
    EditorState.languageData.of(() => [{ autocomplete: ansibleCompletions }])
  ]
}
