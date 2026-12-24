import { t } from '../../app/locale'
import { tk } from '@shared/i18n'
import { accessInfo, ensureDocker, HOST_ADDRESS, type AnsibleTask, type Recipe } from '../recipe'

/**
 * Mail server open source Stalwart (SMTP, IMAP, JMAP, DKIM, anti-spam, panel admin) dalam satu
 * container. Data dan konfigurasi di named volume, jadi aman dijalankan ulang.
 * Dokumentasi: https://stalw.art/docs/install/platform/docker
 */

const IMAGE = 'stalwartlabs/stalwart:v1'
const SECRET_DIR = '/root/.seasible'
const PASS_FILE = `${SECRET_DIR}/stalwart-admin`
const ENV_FILE = `${SECRET_DIR}/stalwart.env`
/** Port surat: SMTP masuk, submission TLS dan STARTTLS, IMAP TLS. */
const MAIL_PORTS = [25, 465, 587, 993]

const DOMAIN = {
  pattern: '^([A-Za-z0-9-]+\\.)+[A-Za-z]{2,}$|^$',
  patternMessage: tk('Isi domain saja, misalnya contoh.com.')
}
const PASSWORD = {
  pattern: '^[A-Za-z0-9._~!@#%^*+=-]*$',
  patternMessage: tk('Gunakan huruf, angka, dan . _ ~ ! @ # % ^ * + = -')
}

/** Skrip idempoten: siapkan password, bereskan bentrok port, lalu jalankan container. */
function stalwartScript(hasPassword: boolean, webPort: string): string {
  return [
    'set -e',
    `mkdir -p ${SECRET_DIR} && chmod 700 ${SECRET_DIR}`,
    // Password admin: dari isian, atau yang sudah tersimpan, atau dibuat acak sekali.
    hasPassword
      ? `printf '%s' "$SEASIBLE_MAIL_PASS" > ${PASS_FILE}`
      : `[ -s ${PASS_FILE} ] || (head -c 32 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 20 > ${PASS_FILE})`,
    `chmod 600 ${PASS_FILE}`,
    `printf 'STALWART_RECOVERY_ADMIN=admin:%s\\n' "$(cat ${PASS_FILE})" > ${ENV_FILE}`,
    `chmod 600 ${ENV_FILE}`,
    '',
    // Postfix/Exim bawaan sering memakai port 25; mail server ini menggantikannya.
    'for mta in postfix exim4 sendmail; do',
    '  if systemctl is-active --quiet "$mta" 2>/dev/null; then',
    '    systemctl disable --now "$mta" >/dev/null 2>&1 && echo "SEASIBLE_NOTE: $mta dimatikan karena memakai port 25."',
    '  fi',
    'done',
    `for p in ${MAIL_PORTS.join(' ')}; do`,
    '  USED=$(ss -ltnpH "( sport = :$p )" 2>/dev/null | grep -v docker-proxy || true)',
    '  if [ -n "$USED" ]; then',
    '    echo "Port $p sudah dipakai program lain: $USED" >&2',
    '    echo "Hentikan program itu dulu, lalu jalankan resep ini lagi." >&2',
    '    exit 1',
    '  fi',
    'done',
    '',
    // Port web (HTTPS): pakai yang sudah dipakai container ini, lalu 443 bila kosong, atau 8443.
    webPort
      ? `WEB=${webPort}`
      : [
          'WEB=$(docker port stalwart 443/tcp 2>/dev/null | head -n 1 | sed "s/.*://")',
          'if [ -z "$WEB" ]; then',
          '  if ss -ltnH "( sport = :443 )" 2>/dev/null | grep -q .; then WEB=8443; else WEB=443; fi',
          'fi'
        ].join('\n'),
    'echo "SEASIBLE_WEB=$WEB"',
    '',
    `ARGS="${MAIL_PORTS.map((p) => `-p ${p}:${p}`).join(' ')} -p $WEB:443 -p 127.0.0.1:8080:8080 -v stalwart-etc:/etc/stalwart -v stalwart-data:/var/lib/stalwart --env-file ${ENV_FILE} ${IMAGE}"`,
    `WANT=$(printf '%s %s' "$ARGS" "$(cat ${ENV_FILE})" | sha256sum | cut -c1-16)`,
    'if docker inspect stalwart >/dev/null 2>&1; then',
    '  if docker inspect stalwart | grep -q "\\"seasible.args\\": *\\"$WANT\\""; then',
    '    docker start stalwart >/dev/null',
    '    exit 0',
    '  fi',
    '  docker rm -f stalwart >/dev/null',
    '  echo "SEASIBLE_NOTE: pengaturan berubah, container dibuat ulang (data tetap)."',
    'fi',
    'docker run -d --name stalwart --init --restart unless-stopped --label seasible.args=$WANT $ARGS >/dev/null',
    'echo SEASIBLE_CHANGED'
  ].join('\n')
}

export const stalwartRecipe: Recipe = {
  meta: {
    id: 'stalwart',
    label: 'Mail server (Stalwart)',
    description: tk(
      'Email open source untuk domain sendiri: SMTP, IMAP, DKIM, anti-spam, dan panel admin web. Docker dipasang otomatis.'
    ),
    category: 'email',
    options: [
      {
        key: 'domain',
        label: tk('Domain email'),
        type: 'text',
        default: '',
        placeholder: tk('contoh.com'),
        hint: tk(
          'Alamat email nanti berbentuk nama@domain ini. Server mail memakai mail.<domain>.'
        ),
        ...DOMAIN
      },
      {
        key: 'adminPassword',
        label: tk('Password admin panel'),
        type: 'text',
        default: '',
        hint: tk(
          'Kosongkan untuk dibuatkan acak. Password ditampilkan di info akses setelah selesai.'
        ),
        ...PASSWORD
      },
      {
        key: 'webPort',
        label: tk('Port HTTPS web'),
        type: 'text',
        default: '',
        placeholder: tk('otomatis'),
        hint: tk('Kosongkan: 443, atau 8443 bila 443 sudah dipakai Nginx/Caddy.'),
        pattern: '^[0-9]{0,5}$',
        patternMessage: tk('Isi angka port.')
      }
    ]
  },
  tasks(v) {
    const domain = v.text('domain').toLowerCase()
    const password = v.text('adminPassword')
    if (password && password.length < 12) {
      throw new Error(t('Mail server: password admin minimal 12 karakter.'))
    }
    const webPort = v.text('webPort') ? String(v.port('webPort', 443, 'Port HTTPS web')) : ''
    const mailHost = domain ? `mail.${domain}` : HOST_ADDRESS
    const result = 'seasible_stalwart'

    const tasks: AnsibleTask[] = [
      ...ensureDocker(),
      {
        name: 'Jalankan Stalwart mail server',
        'ansible.builtin.shell': stalwartScript(Boolean(password), webPort),
        args: { executable: '/bin/bash' },
        // Password lewat environment supaya tidak tertulis di skrip maupun log.
        ...(password ? { environment: { SEASIBLE_MAIL_PASS: password } } : {}),
        register: result,
        changed_when: `'SEASIBLE_CHANGED' in ${result}.stdout or 'SEASIBLE_NOTE' in ${result}.stdout`
      },
      {
        name: 'Simpan port web mail server',
        'ansible.builtin.set_fact': {
          seasible_mail_web: `{{ ${result}.stdout_lines | select('match', '^SEASIBLE_WEB=') | first | default('SEASIBLE_WEB=443') | replace('SEASIBLE_WEB=', '') }}`
        }
      },
      {
        name: 'Tunggu panel admin siap',
        'ansible.builtin.wait_for': { host: '127.0.0.1', port: 8080, timeout: 120 },
        when: 'not ansible_check_mode'
      },
      {
        name: 'Buka port email di firewall',
        'ansible.builtin.shell': [
          'if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then',
          ...[...MAIL_PORTS.map(String), '{{ seasible_mail_web }}'].map(
            (p) => `  ufw allow ${p}/tcp | grep -q "Rule added" && echo "ufw: ${p}/tcp dibuka"`
          ),
          '  true',
          'fi'
        ].join('\n'),
        register: 'seasible_mail_ufw',
        changed_when: "'ufw:' in seasible_mail_ufw.stdout"
      },
      {
        // Banyak provider VPS memblokir port 25 keluar; tanpa itu email tidak sampai ke Gmail dll.
        name: 'Cek port 25 keluar (kirim email ke server lain)',
        'ansible.builtin.shell':
          "if timeout 8 bash -c 'exec 3<>/dev/tcp/gmail-smtp-in.l.google.com/25' 2>/dev/null; then echo open; else echo blocked; fi",
        args: { executable: '/bin/bash' },
        register: 'seasible_mail_out25',
        changed_when: false,
        check_mode: false
      },
      {
        name: 'Baca password admin',
        'ansible.builtin.command': { argv: ['cat', PASS_FILE] },
        register: 'seasible_mail_pass',
        changed_when: false,
        check_mode: false,
        no_log: true
      },
      accessInfo({
        title: 'Stalwart: panel admin',
        url: 'http://127.0.0.1:8080/admin',
        username: 'admin',
        password: "{{ seasible_mail_pass.stdout | default('') | trim }}",
        note: [
          'Panel hanya terbuka di server: buka dari Seasible, menu Terminal, bagian "Panel web di server", port 8080.',
          `Ikuti wizard: hostname ${domain ? mailHost : 'mail.<domain>'}${domain ? `, domain ${domain}` : ''}. Halaman domain menampilkan record DNS (MX, SPF, DKIM, DMARC) yang tinggal disalin ke DNS domain.`,
          `Tambahkan juga record A ${domain ? mailHost : 'mail.<domain>'} ke IP server, dan minta provider VPS mengatur reverse DNS (PTR) IP ini ke nama yang sama.`
        ].join(' ')
      }),
      accessInfo({
        title: 'Stalwart: aplikasi email (Thunderbird, Outlook, HP)',
        url: `https://${mailHost}{{ '' if seasible_mail_web == '443' else ':' + seasible_mail_web }}`,
        note: [
          `IMAP ${mailHost}:993 (SSL/TLS), SMTP ${mailHost}:465 (SSL/TLS) atau 587 (STARTTLS). Login memakai alamat email dan password akun yang dibuat di panel.`,
          "{{ 'Port 25 keluar terbuka: email bisa dikirim ke Gmail dan server lain.' if 'open' in seasible_mail_out25.stdout else 'PERHATIAN: provider VPS memblokir port 25 keluar, jadi email belum bisa terkirim ke Gmail dan server lain. Minta provider membukanya, atau atur relay SMTP di panel.' }}"
        ].join(' ')
      })
    ]
    return tasks
  }
}
