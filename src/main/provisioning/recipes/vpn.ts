import { t } from '../../app/locale'
import { tk } from '@shared/i18n'
import { accessInfo, aptInstall, ensureDocker, type AnsibleTask, type Recipe } from '../recipe'

const PORT = { pattern: '^\\d{1,5}$', patternMessage: tk('Isi nomor port, misalnya 51820.') }
const ENDPOINT = {
  pattern: '^[A-Za-z0-9.:-]*$',
  patternMessage: tk('Isi IP atau nama domain saja, tanpa http:// atau port.')
}
/** Alamat server di dalam VPN selalu .1 dari subnet /24 ini. */
const SUBNET = {
  pattern: '^\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}\\.0/24$',
  patternMessage: tk('Gunakan subnet /24, misalnya 10.8.0.0/24.')
}

/** Alamat publik server bila isian dikosongkan: alamat host di inventory. */
const PUBLIC_ADDRESS = '{{ ansible_host | default(inventory_hostname) }}'

function portOf(value: string, label: string): number {
  const port = Number(value)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(t('{label}: port harus di antara 1 dan 65535.', { label }))
  }
  return port
}

/** Buka port di UFW hanya bila UFW sedang aktif, supaya tidak menyalakan firewall diam-diam. */
function ufwAllow(name: string, rules: string[]): AnsibleTask {
  return {
    name,
    'ansible.builtin.shell': [
      'if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then',
      ...rules.map((rule) => `  ufw allow ${rule} >/dev/null && echo "ufw: ${rule} dibuka"`),
      'fi'
    ].join('\n'),
    register: 'seasible_ufw',
    changed_when: "'dibuka' in seasible_ufw.stdout"
  }
}

/**
 * Skrip yang idempoten: key server dan key tiap klien dibuat sekali lalu dipakai ulang,
 * IP klien tetap (disimpan di folder klien), dan wg0.conf hanya ditulis ulang bila isinya berubah.
 * Klien yang dihapus dari daftar dicabut dari server, tetapi file-nya disimpan supaya IP-nya
 * tidak dipakai klien lain.
 */
function wireguardScript(options: {
  port: number
  prefix: string
  endpoint: string
  dns: string
  allowedIps: string
  clients: string[]
}): string {
  const { port, prefix, endpoint, dns, allowedIps, clients } = options
  return `set -eu
umask 077
WG=/etc/wireguard
PREFIX=${prefix}
CHANGED=0
mkdir -p "$WG/clients"

if [ ! -s "$WG/server.key" ]; then wg genkey > "$WG/server.key"; CHANGED=1; fi
SERVER_PUB=$(wg pubkey < "$WG/server.key")
OUT=$(ip route show default | awk '{for (i = 1; i <= NF; i++) if ($i == "dev") { print $(i + 1); exit }}')
[ -n "$OUT" ] || { echo "Interface internet (default route) tidak ditemukan." >&2; exit 1; }

used_ip() { cat "$WG"/clients/*/ip 2>/dev/null | grep -qx "$1"; }
next_ip() {
  n=2
  while [ "$n" -le 254 ]; do
    if ! used_ip "$PREFIX.$n"; then echo "$PREFIX.$n"; return 0; fi
    n=$((n + 1))
  done
  echo "Subnet penuh: tidak ada IP tersisa untuk klien baru." >&2; exit 1
}

NEW=$(mktemp)
{
  echo "# Dibuat otomatis oleh Seasible. Perubahan manual akan ditimpa."
  echo "[Interface]"
  echo "Address = $PREFIX.1/24"
  echo "ListenPort = ${port}"
  echo "PrivateKey = $(cat "$WG/server.key")"
  echo "PostUp = iptables -t nat -A POSTROUTING -s $PREFIX.0/24 -o $OUT -j MASQUERADE; iptables -I FORWARD 1 -i %i -j ACCEPT; iptables -I FORWARD 1 -o %i -j ACCEPT"
  echo "PostDown = iptables -t nat -D POSTROUTING -s $PREFIX.0/24 -o $OUT -j MASQUERADE; iptables -D FORWARD -i %i -j ACCEPT; iptables -D FORWARD -o %i -j ACCEPT"
} > "$NEW"

for NAME in ${clients.join(' ')}; do
  DIR="$WG/clients/$NAME"
  if [ ! -s "$DIR/private.key" ]; then
    mkdir -p "$DIR"
    wg genkey > "$DIR/private.key"
    CHANGED=1
  fi
  [ -s "$DIR/ip" ] || next_ip > "$DIR/ip"
  IP=$(cat "$DIR/ip")
  PUB=$(wg pubkey < "$DIR/private.key")
  printf '\\n# %s\\n[Peer]\\nPublicKey = %s\\nAllowedIPs = %s/32\\n' "$NAME" "$PUB" "$IP" >> "$NEW"
  cat > "$DIR/$NAME.conf" <<CONF
[Interface]
PrivateKey = $(cat "$DIR/private.key")
Address = $IP/32
DNS = ${dns}

[Peer]
PublicKey = $SERVER_PUB
Endpoint = ${endpoint}:${port}
AllowedIPs = ${allowedIps}
PersistentKeepalive = 25
CONF
done

if ! cmp -s "$NEW" "$WG/wg0.conf"; then
  install -m 600 "$NEW" "$WG/wg0.conf"
  CHANGED=1
fi
rm -f "$NEW"

if [ "$CHANGED" = 1 ] || ! systemctl is-active --quiet wg-quick@wg0; then
  systemctl enable wg-quick@wg0 >/dev/null 2>&1
  systemctl restart wg-quick@wg0
  echo SEASIBLE_CHANGED
fi
echo "Server WireGuard aktif di port ${port}/udp, alamat VPN $PREFIX.1"`
}

export const wireguardRecipe: Recipe = {
  meta: {
    id: 'wireguard',
    label: 'WireGuard VPN',
    description: tk(
      'Server VPN WireGuard bawaan Linux, lengkap dengan file konfigurasi untuk tiap perangkat klien. Jangan dipasang bersama wg-easy di port yang sama.'
    ),
    category: 'network',
    options: [
      {
        key: 'clients',
        label: tk('Perangkat klien'),
        type: 'text',
        default: 'laptop, hp',
        hint: tk(
          'Satu nama per perangkat, pisahkan dengan koma. Tambah nama lalu jalankan ulang untuk menambah klien.'
        ),
        pattern: '^[A-Za-z0-9_,\\s-]*$',
        patternMessage: tk('Nama klien hanya huruf, angka, garis bawah, dan tanda hubung.')
      },
      {
        key: 'port',
        label: tk('Port WireGuard (UDP)'),
        type: 'text',
        default: '51820',
        ...PORT
      },
      {
        key: 'subnet',
        label: tk('Subnet VPN'),
        type: 'text',
        default: '10.8.0.0/24',
        hint: tk('Server memakai alamat .1, klien mendapat .2 dan seterusnya.'),
        ...SUBNET
      },
      {
        key: 'endpoint',
        label: tk('Alamat publik server'),
        type: 'text',
        default: '',
        placeholder: tk('Kosongkan untuk alamat host di inventory'),
        hint: tk('IP atau domain yang dihubungi perangkat klien.'),
        ...ENDPOINT
      },
      {
        key: 'route',
        label: tk('Lalu lintas lewat VPN'),
        type: 'select',
        default: 'all',
        choices: [
          { value: 'all', label: tk('Semua internet lewat server (full tunnel)') },
          { value: 'vpn', label: tk('Hanya jaringan VPN (split tunnel)') }
        ]
      },
      {
        key: 'dns',
        label: tk('DNS klien'),
        type: 'text',
        default: '1.1.1.1',
        pattern: '^[0-9a-fA-F.:,\\s]+$',
        patternMessage: tk('Isi alamat IP DNS, misalnya 1.1.1.1')
      },
      {
        key: 'showConfigs',
        label: tk('Tampilkan konfigurasi klien di log run'),
        type: 'boolean',
        default: true,
        hint: tk(
          'Salin isinya ke aplikasi WireGuard di perangkat. Berisi private key klien, jadi log run ikut menyimpannya.'
        )
      }
    ]
  },
  tasks(v) {
    const port = portOf(v.text('port'), 'WireGuard')
    const subnet = v.text('subnet') || '10.8.0.0/24'
    const prefix = subnet.replace(/\.0\/24$/, '')
    const clients = [...new Set(v.list('clients'))]
    if (!clients.length) throw new Error(t('WireGuard: isi minimal satu nama perangkat klien.'))
    const bad = clients.find((name) => !/^[A-Za-z0-9_-]{1,32}$/.test(name))
    if (bad) throw new Error(t('WireGuard: nama klien "{name}" tidak valid.', { name: bad }))
    const dns = v.list('dns').join(', ') || '1.1.1.1'

    const tasks: AnsibleTask[] = [
      aptInstall('Pasang WireGuard', ['wireguard', 'wireguard-tools', 'iptables']),
      {
        name: 'Aktifkan IP forwarding',
        'ansible.builtin.copy': {
          dest: '/etc/sysctl.d/99-seasible-wireguard.conf',
          content: 'net.ipv4.ip_forward = 1\n',
          mode: '0644'
        },
        register: 'seasible_sysctl'
      },
      {
        name: 'Terapkan IP forwarding',
        'ansible.builtin.command': 'sysctl -p /etc/sysctl.d/99-seasible-wireguard.conf',
        when: 'seasible_sysctl.changed',
        changed_when: false
      },
      {
        name: 'Siapkan server dan klien WireGuard',
        'ansible.builtin.shell': {
          cmd: wireguardScript({
            port,
            prefix,
            endpoint: v.text('endpoint') || PUBLIC_ADDRESS,
            dns,
            allowedIps: v.text('route') === 'vpn' ? subnet : '0.0.0.0/0',
            clients
          }),
          executable: '/bin/bash'
        },
        register: 'seasible_wg',
        changed_when: "'SEASIBLE_CHANGED' in seasible_wg.stdout"
      },
      ufwAllow('Buka port WireGuard di firewall', [`${port}/udp`]),
      accessInfo({
        title: 'WireGuard',
        url: `${v.text('endpoint') || PUBLIC_ADDRESS}:${port} (UDP)`,
        note: `Klien: ${clients.join(', ')}. File konfigurasi ada di /etc/wireguard/clients/<nama>/<nama>.conf, impor ke aplikasi WireGuard.`
      })
    ]

    if (v.bool('showConfigs')) {
      tasks.push(
        {
          name: 'Baca konfigurasi klien',
          'ansible.builtin.shell': clients
            .map(
              (name) =>
                `echo "===== ${name} (simpan sebagai ${name}.conf) ====="; cat /etc/wireguard/clients/${name}/${name}.conf; echo`
            )
            .join('\n'),
          register: 'seasible_wg_clients',
          changed_when: false
        },
        {
          name: 'Konfigurasi klien WireGuard',
          'ansible.builtin.debug': { msg: '{{ seasible_wg_clients.stdout_lines }}' }
        }
      )
    }
    return tasks
  }
}

export const wgEasyRecipe: Recipe = {
  meta: {
    id: 'wg-easy',
    label: tk('wg-easy (WireGuard + panel web)'),
    description: tk(
      'WireGuard dengan panel web untuk menambah klien, QR code, dan statistik. Berjalan di Docker (dipasang otomatis bila belum ada).'
    ),
    category: 'network',
    options: [
      {
        key: 'host',
        label: tk('Alamat publik server'),
        type: 'text',
        default: '',
        placeholder: tk('Kosongkan untuk alamat host di inventory'),
        ...ENDPOINT
      },
      {
        key: 'panel',
        label: tk('Akses panel web'),
        type: 'select',
        default: 'tunnel',
        choices: [
          { value: 'tunnel', label: tk('Hanya lewat tunnel Seasible (aman)') },
          { value: 'public', label: tk('Terbuka ke internet (HTTP, tidak disarankan)') }
        ],
        hint: tk(
          'Mode aman: panel dibuka dari Seasible, menu Terminal, bagian "Panel web di server".'
        )
      },
      { key: 'wgPort', label: tk('Port WireGuard (UDP)'), type: 'text', default: '51820', ...PORT },
      { key: 'uiPort', label: tk('Port panel web'), type: 'text', default: '51821', ...PORT },
      {
        key: 'username',
        label: tk('Username admin panel'),
        type: 'text',
        default: 'admin',
        pattern: '^[A-Za-z0-9_.-]+$',
        patternMessage: tk('Hanya huruf, angka, titik, garis bawah, dan tanda hubung.')
      }
    ]
  },
  tasks(v) {
    const wgPort = portOf(v.text('wgPort'), 'wg-easy WireGuard')
    const uiPort = portOf(v.text('uiPort'), 'wg-easy panel')
    if (wgPort === uiPort)
      throw new Error(t('wg-easy: port WireGuard dan port panel harus berbeda.'))
    const host = v.text('host') || PUBLIC_ADDRESS
    const username = v.text('username') || 'admin'
    const publicPanel = v.text('panel') === 'public'
    const bind = publicPanel ? '' : '127.0.0.1:'

    const compose = [
      'services:',
      '  wg-easy:',
      '    image: ghcr.io/wg-easy/wg-easy:15',
      '    container_name: wg-easy',
      '    restart: unless-stopped',
      '    env_file: .env',
      '    environment:',
      `      - PORT=${uiPort}`,
      // Panel memakai HTTP; mode aman hanya bisa dibuka lewat tunnel SSH.
      '      - INSECURE=true',
      '    volumes:',
      '      - ./data:/etc/wireguard',
      '      - /lib/modules:/lib/modules:ro',
      '    ports:',
      `      - "${wgPort}:${wgPort}/udp"`,
      `      - "${bind}${uiPort}:${uiPort}/tcp"`,
      '    cap_add:',
      '      - NET_ADMIN',
      '      - SYS_MODULE',
      '    sysctls:',
      '      - net.ipv4.ip_forward=1',
      '      - net.ipv4.conf.all.src_valid_mark=1',
      '      - net.ipv6.conf.all.disable_ipv6=0',
      '      - net.ipv6.conf.all.forwarding=1',
      '      - net.ipv6.conf.default.forwarding=1',
      ''
    ].join('\n')

    return [
      ...ensureDocker(),
      {
        name: 'Buat folder wg-easy',
        'ansible.builtin.file': { path: '/opt/wg-easy', state: 'directory', mode: '0700' }
      },
      {
        // Password admin dibuat acak di server sekali saja; wg-easy hanya membaca INIT_* saat
        // pertama kali dijalankan.
        name: 'Siapkan akun admin wg-easy',
        'ansible.builtin.shell': {
          cmd: [
            'umask 077',
            `PW=$(tr -dc 'A-Za-z0-9' </dev/urandom | head -c 20)`,
            'cat > /opt/wg-easy/.env <<ENV',
            'INIT_ENABLED=true',
            `INIT_USERNAME=${username}`,
            'INIT_PASSWORD=$PW',
            `INIT_HOST=${host}`,
            `INIT_PORT=${wgPort}`,
            'ENV'
          ].join('\n'),
          creates: '/opt/wg-easy/.env',
          executable: '/bin/bash'
        }
      },
      {
        name: 'Tulis docker-compose wg-easy',
        'ansible.builtin.copy': {
          dest: '/opt/wg-easy/docker-compose.yml',
          content: compose,
          mode: '0600'
        }
      },
      {
        name: 'Jalankan wg-easy',
        'ansible.builtin.command': {
          cmd: 'docker compose up -d --remove-orphans',
          chdir: '/opt/wg-easy'
        },
        register: 'seasible_wgeasy',
        changed_when:
          "'Started' in seasible_wgeasy.stderr or 'Recreated' in seasible_wgeasy.stderr or 'Created' in seasible_wgeasy.stderr"
      },
      ufwAllow('Buka port wg-easy di firewall', [
        `${wgPort}/udp`,
        ...(publicPanel ? [`${uiPort}/tcp`] : [])
      ]),
      {
        name: 'Baca akun admin wg-easy',
        'ansible.builtin.shell': "sed -n 's/^INIT_PASSWORD=//p' /opt/wg-easy/.env",
        register: 'seasible_wgeasy_login',
        changed_when: false,
        failed_when: false,
        check_mode: false,
        no_log: true
      },
      accessInfo({
        title: 'Panel wg-easy',
        url: `http://${publicPanel ? host : '127.0.0.1'}:${uiPort}`,
        username,
        password: "{{ seasible_wgeasy_login.stdout | default('') | trim }}",
        note: [
          publicPanel
            ? ''
            : `Panel hanya terbuka di server. Buka dari Seasible: menu Terminal, bagian "Panel web di server", port ${uiPort}.`,
          'Akun ini dipakai saat pertama login. Bila password sudah diganti di panel, gunakan password baru.'
        ]
          .filter(Boolean)
          .join(' ')
      })
    ]
  }
}
