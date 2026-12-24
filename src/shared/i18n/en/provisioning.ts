/** Terjemahan bahasa Inggris: Paket & Firewall serta katalog resep. Lihat `core.ts` untuk aturan kunci. */
export const PROVISIONING: Record<string, string> = {
  /* ---------- Halaman Paket & Firewall ---------- */
  'Cari paket, misalnya nginx, docker, vpn…': 'Search packages, e.g. nginx, docker, vpn…',
  'Cari paket': 'Search packages',
  Kategori: 'Category',
  'Semua kategori': 'All categories',
  '{n} paket': '{n} packages',
  'Yang dipilih': 'Selected',
  'Tidak ada paket yang cocok': 'No matching packages',
  'Coba kata lain atau pilih kategori Semua.': 'Try another word or choose All categories.',

  /* ---------- Panel ringkasan ---------- */
  'semua host ({n})': 'all hosts ({n})',
  'Jalankan provisioning?': 'Run provisioning?',
  '{n} paket akan dipasang ke {target}.': '{n} packages will be installed on {target}.',
  '{n} paket akan dipasang ke {target} dalam check mode.':
    '{n} packages will be installed on {target} in check mode.',
  Jalankan: 'Run',
  'Provisioning dimulai.': 'Provisioning started.',
  'Disimpan sebagai {name}.': 'Saved as {name}.',
  'Paket dipilih': 'Selected packages',
  'Centang paket di sebelah kiri.': 'Check packages on the left.',
  'Simulasi: tampilkan apa yang akan berubah tanpa mengubah server.':
    'Simulation: show what would change without changing the server.',
  'Pasang sekarang': 'Install now',
  'Lihat YAML': 'View YAML',
  Simpan: 'Save',
  'Kosongkan pilihan': 'Clear selection',
  'Tambahkan host di Inventory terlebih dahulu.': 'Add hosts in Inventory first.',
  'Simpan sebagai playbook': 'Save as playbook',
  'Playbook disalin.': 'Playbook copied.',
  'Pratinjau playbook': 'Playbook preview',
  'Playbook yang akan dijalankan.': 'The playbook that will run.',

  /* ---------- Kategori ---------- */
  'Keamanan & firewall': 'Security & firewall',
  'Bahasa & runtime': 'Languages & runtimes',
  'VPN & jaringan': 'VPN & networking',
  Pemantauan: 'Monitoring',
  Aplikasi: 'Apps',

  /* ---------- Opsi umum resep ---------- */
  'Pisahkan nama paket dengan koma.': 'Separate package names with commas.',
  'Hanya huruf, angka, titik, dan tanda hubung.': 'Letters, numbers, dots, and hyphens only.',
  'Gunakan huruf kecil, angka, garis bawah, atau tanda hubung.':
    'Use lowercase letters, numbers, underscores, or hyphens.',
  'Gunakan huruf, angka, dan garis bawah, diawali huruf.':
    'Use letters, numbers, and underscores, starting with a letter.',
  'Isi angka port 1–65535.': 'Enter a port number from 1 to 65535.',
  'Bawaan {port}. Ganti bila port itu sudah dipakai aplikasi lain.':
    'Default {port}. Change it if another app already uses that port.',
  'Akses panel web': 'Web panel access',
  'Hanya lewat Seasible (aman)': 'Only through Seasible (safe)',
  'Terbuka ke internet': 'Open to the internet',
  'Mode aman: buka dari menu Terminal, bagian "Panel web di server" (port bawaan {port}).':
    'Safe mode: open it from the Terminal menu, in "Web panels on the server" (default port {port}).',
  'Port panel': 'Panel port',
  'Port web': 'Web port',
  'Zona waktu': 'Time zone',
  'Contoh: Asia/Jakarta': 'Example: Asia/Jakarta',
  'Domain (opsional)': 'Domain (optional)',
  'app.contoh.com': 'app.example.com',
  'Isi domain saja, misalnya app.contoh.com.':
    'Enter the domain only, for example app.example.com.',
  Versi: 'Version',
  Ukuran: 'Size',
  Paket: 'Packages',
  'Kosongkan untuk user SSH': 'Leave empty for the SSH user',

  /* ---------- Sistem ---------- */
  'Update & paket dasar': 'Updates & base packages',
  'Perbarui daftar paket, pasang utilitas umum, dan atur zona waktu.':
    'Refresh the package list, install common utilities, and set the time zone.',
  'Upgrade semua paket': 'Upgrade all packages',
  'Menjalankan apt upgrade. Bisa memakan waktu lama.': 'Runs apt upgrade. This can take a while.',
  'Paket dasar': 'Base packages',
  'Kosongkan bila tidak diubah': 'Leave empty to keep it unchanged',
  'Buat swap file. Berguna untuk VPS dengan RAM kecil.':
    'Create a swap file. Useful for VPSes with little RAM.',
  'User admin (sudo)': 'Admin user (sudo)',
  'Buat user baru dengan akses sudo dan login SSH memakai key. Lebih aman daripada login root.':
    'Create a new user with sudo access and SSH key login. Safer than logging in as root.',
  'Nama user': 'User name',
  'Public key SSH': 'SSH public key',
  'Satu key per baris. Kosongkan untuk menyalin key user SSH yang sekarang dipakai Seasible.':
    'One key per line. Leave empty to copy the key of the SSH user Seasible currently uses.',
  'sudo tanpa password': 'Passwordless sudo',
  'Praktis untuk otomasi. Matikan bila ingin sudo selalu meminta password.':
    'Handy for automation. Turn off if sudo should always ask for a password.',
  'Bersihkan sistem': 'System cleanup',
  'Hapus paket tak terpakai, cache apt, dan log journal lama untuk mengosongkan disk.':
    'Remove unused packages, the apt cache, and old journal logs to free up disk space.',
  'Batas ukuran log journal': 'Journal log size limit',
  'Contoh: 200M atau 1G': 'Example: 200M or 1G',
  'Bersihkan image dan container Docker yang tidak dipakai':
    'Remove unused Docker images and containers',

  /* ---------- Keamanan ---------- */
  'Update keamanan otomatis': 'Automatic security updates',
  'Pasang patch keamanan setiap hari secara otomatis (unattended-upgrades).':
    'Install security patches automatically every day (unattended-upgrades).',
  'Reboot otomatis bila dibutuhkan': 'Reboot automatically when required',
  'Beberapa update kernel butuh reboot. Bila mati, reboot manual saat sempat.':
    'Some kernel updates need a reboot. If off, reboot manually when convenient.',
  'Jam reboot': 'Reboot time',
  'Format jam 24, misalnya 03:00.': '24-hour format, for example 03:00.',
  'Amankan SSH': 'Harden SSH',
  'Matikan login password dan batasi login root. Dicek dulu supaya Anda tidak terkunci dari server.':
    'Disable password login and restrict root login. Checked first so you do not get locked out of the server.',
  'Matikan login dengan password': 'Disable password login',
  'Login hanya dengan key. Menutup serangan tebak password.':
    'Log in with keys only. Stops password-guessing attacks.',
  'Login root': 'Root login',
  'Hanya dengan key': 'Key only',
  'Dilarang sama sekali': 'Not allowed at all',
  'Biarkan seperti sekarang': 'Leave as is',
  'Maksimal percobaan login': 'Max login attempts',
  'Angka 1 sampai 99.': 'A number from 1 to 99.',
  'Tolak semua koneksi masuk kecuali port yang diizinkan. Port SSH selalu dibuka otomatis.':
    'Block all incoming connections except allowed ports. The SSH port is always opened automatically.',
  'Port yang diizinkan': 'Allowed ports',
  'Pisahkan dengan koma. Contoh: 80/tcp, 443/tcp, 5432/tcp from 10.0.0.0/8':
    'Separate with commas. Example: 80/tcp, 443/tcp, 5432/tcp from 10.0.0.0/8',
  'Batasi percobaan login SSH': 'Rate-limit SSH logins',
  'Memblokir sementara IP yang membuka lebih dari 6 koneksi SSH dalam 30 detik, termasuk Seasible sendiri saat monitoring dan menjalankan perintah, sehingga bisa muncul "waktu habis". Untuk menangkal brute force, lebih baik pakai Fail2ban.':
    'Temporarily blocks IPs that open more than 6 SSH connections in 30 seconds, including Seasible itself while monitoring and running commands, which can cause "timed out" errors. Fail2ban is a better choice against brute force.',
  'Blokir otomatis IP yang gagal login SSH berulang kali.':
    'Automatically block IPs that repeatedly fail SSH login.',
  'Maksimal percobaan gagal': 'Max failed attempts',
  '3 kali': '3 times',
  '5 kali': '5 times',
  '10 kali': '10 times',
  'Lama blokir': 'Ban duration',
  '10 menit': '10 minutes',
  '1 jam': '1 hour',
  '1 hari': '1 day',
  'Audit keamanan (Lynis)': 'Security audit (Lynis)',
  'Periksa keamanan server dan beri skor (hardening index) beserta peringatan yang perlu dibereskan. Tidak mengubah apa pun.':
    'Checks server security and gives a score (hardening index) with warnings to fix. Changes nothing.',

  /* ---------- Web server ---------- */
  'Web server dan reverse proxy.': 'Web server and reverse proxy.',
  'Hapus situs default': 'Remove default site',
  'Menghapus halaman "Welcome to nginx".': 'Removes the "Welcome to nginx" page.',
  'Sertifikat SSL gratis untuk Nginx. Domain harus sudah mengarah ke server.':
    'Free SSL certificates for Nginx. The domain must already point to the server.',
  'contoh.com, www.contoh.com': 'example.com, www.example.com',
  'Kosongkan untuk memasang Certbot saja tanpa membuat sertifikat.':
    'Leave empty to install Certbot only, without creating a certificate.',
  'Pisahkan domain dengan koma.': 'Separate domains with commas.',
  'Email notifikasi': 'Notification email',
  'admin@contoh.com': 'admin@example.com',
  'Format email tidak valid.': 'Invalid email format.',
  'Isi nama domain saja, misalnya app.contoh.com.':
    'Enter the domain name only, for example app.example.com.',
  'Isi port (3000) atau alamat:port (127.0.0.1:3000).':
    'Enter a port (3000) or address:port (127.0.0.1:3000).',
  'Token hanya berisi huruf, angka, dan . _ = + / -':
    'Tokens contain only letters, numbers, and . _ = + / -',
  'Web server dengan HTTPS otomatis. Cukup isi domain dan port aplikasi. Jangan dipasang bersama Nginx di port 80/443.':
    'Web server with automatic HTTPS. Just enter the domain and app port. Do not install alongside Nginx on ports 80/443.',
  'Kosongkan untuk memasang Caddy saja. Domain harus sudah mengarah ke IP server.':
    'Leave empty to install Caddy only. The domain must already point to the server IP.',
  'Teruskan ke aplikasi': 'Forward to app',
  '3000 atau 127.0.0.1:3000': '3000 or 127.0.0.1:3000',
  'Situs Nginx (domain ke aplikasi)': 'Nginx site (domain to app)',
  'Arahkan domain ke aplikasi: Node/Go/Python lewat port, PHP/Laravel lewat PHP-FPM, React/Vue (SPA), atau folder statis.':
    'Point a domain to an app: Node/Go/Python by port, PHP/Laravel via PHP-FPM, React/Vue (SPA), or a static folder.',
  'Jenis aplikasi': 'App type',
  'Aplikasi di port (Node.js, Go, Python, Java, Docker)':
    'App on a port (Node.js, Go, Python, Java, Docker)',
  'Single-page app (hasil build React, Vue, Angular)':
    'Single-page app (React, Vue, Angular build)',
  'Folder HTML statis': 'Static HTML folder',
  'Port aplikasi': 'App port',
  'Untuk "Aplikasi di port". Contoh: Node 3000, Go 8080, Django/Gunicorn 8000.':
    'For "App on a port". Examples: Node 3000, Go 8080, Django/Gunicorn 8000.',
  'Folder web': 'Web folder',
  'Untuk PHP, SPA, dan statis. Laravel: arahkan ke folder public, misalnya /var/www/app/public. SPA: folder hasil build (dist).':
    'For PHP, SPA, and static. Laravel: point to the public folder, for example /var/www/app/public. SPA: the build output folder (dist).',
  'Path absolut, misalnya /var/www/contoh.': 'Absolute path, for example /var/www/example.',
  'Sertakan www.<domain>': 'Include www.<domain>',
  'Pastikan DNS www juga mengarah ke server ini.':
    'Make sure the www DNS record also points to this server.',
  'Batas ukuran upload': 'Upload size limit',
  'Contoh: 64M, 512M, 1G.': 'Example: 64M, 512M, 1G.',

  /* ---------- Bahasa & runtime ---------- */
  'Node.js sistem dari repository resmi NodeSource.':
    'System-wide Node.js from the official NodeSource repository.',
  'Paket npm global': 'Global npm packages',
  'Node Version Manager per user, untuk memakai beberapa versi Node.js.':
    'Per-user Node Version Manager, for using several Node.js versions.',
  'Versi NVM': 'NVM version',
  'Versi Node.js': 'Node.js version',
  'Contoh: lts/*, 24, 22.11.0. Kosongkan bila hanya memasang NVM.':
    'Example: lts/*, 24, 22.11.0. Leave empty to install NVM only.',
  'Contoh: lts/* atau 24': 'Example: lts/* or 24',
  'PHP beserta ekstensi umum, dengan opsi Composer.':
    'PHP with common extensions, with an option for Composer.',
  'Sumber paket': 'Package source',
  'PPA ondrej/php (Ubuntu, bisa pilih versi)': 'PPA ondrej/php (Ubuntu, choose a version)',
  'Bawaan distro (versi mengikuti OS)': 'Distro default (version follows the OS)',
  Ekstensi: 'Extensions',
  'Pasang Composer': 'Install Composer',
  'Python 3 dengan pip dan venv.': 'Python 3 with pip and venv.',
  'Bahasa Go dari go.dev, dipasang di /usr/local/go.':
    'The Go language from go.dev, installed in /usr/local/go.',
  'Kosongkan untuk versi terbaru': 'Leave empty for the latest version',
  'Contoh: 1.23.4': 'Example: 1.23.4',
  'Java runtime dan compiler dari repo distro.':
    'Java runtime and compiler from the distro repository.',
  'Bawaan distro (paling aman)': 'Distro default (safest)',
  'Process manager untuk aplikasi Node.js: auto-restart dan jalan saat server boot. Butuh Node.js.':
    'Process manager for Node.js apps: auto-restart and start on server boot. Requires Node.js.',
  'User yang menjalankan aplikasi': 'User that runs the apps',
  'Package manager PHP (Laravel, Symfony, WordPress). Butuh PHP, pasang resep PHP lebih dulu.':
    'PHP package manager (Laravel, Symfony, WordPress). Requires PHP, so install the PHP package first.',
  'Jaga proses tetap hidup, misalnya worker antrean Laravel (queue:work) atau bot. Restart otomatis bila mati.':
    'Keeps processes running, such as Laravel queue workers (queue:work) or bots. Restarts them automatically if they stop.',
  'Nama program': 'Program name',
  'Kosongkan untuk memasang Supervisor saja.': 'Leave empty to install Supervisor only.',
  'Gunakan huruf, angka, garis bawah, atau tanda hubung.':
    'Use letters, numbers, underscores, or hyphens.',
  'Isi path absolut, misalnya /var/www/app.': 'Enter an absolute path, for example /var/www/app.',
  'Jumlah proses': 'Number of processes',

  /* ---------- Database ---------- */
  'Bisa diakses': 'Reachable from',
  'Hanya dari server ini (aman)': 'This server only (safe)',
  'Dari jaringan': 'Network',
  'Dari jaringan (dilindungi password)': 'Network (password protected)',
  'Dari komputer Anda tetap bisa lewat tunnel SSH di halaman Database.':
    'You can still connect from your computer through an SSH tunnel on the Database page.',
  'Port Docker tidak dibatasi UFW: "Dari jaringan" berarti terbuka ke internet.':
    'UFW does not restrict Docker ports: "Network" means open to the internet.',
  'Izinkan dari (bila dari jaringan)': 'Allow from (for network access)',
  '10.0.0.0/24 atau any': '10.0.0.0/24 or any',
  'IP atau CIDR server aplikasi. Isi any untuk semua alamat (tidak disarankan).':
    'IP or CIDR of the app servers. Enter any for all addresses (not recommended).',
  'Isi IP, CIDR, atau any.': 'Enter an IP, CIDR, or any.',
  'Database PostgreSQL, dengan opsi membuat user dan database.':
    'PostgreSQL database, with an option to create a user and database.',
  'User database': 'Database user',
  'Password user': 'User password',
  'Disimpan di playbook sementara saat run. Dukungan Ansible Vault menyusul.':
    'Kept in the playbook temporarily during the run. Ansible Vault support is coming.',
  'Nama database': 'Database name',
  'Database MariaDB, pengganti MySQL yang kompatibel.':
    'MariaDB database, a MySQL-compatible replacement.',
  'Penyimpanan key-value di memori, untuk cache dan antrean.':
    'In-memory key-value store for caching and queues.',
  'Password Redis': 'Redis password',
  'Wajib bila bisa diakses dari jaringan. Kosong = tanpa password.':
    'Required if reachable from the network. Empty = no password.',
  'Gunakan huruf, angka, dan . _ ~ ! @ # % ^ * + = -':
    'Use letters, numbers, and . _ ~ ! @ # % ^ * + = -',
  'Database dokumen (NoSQL) MongoDB 8 dengan user admin dan password acak.':
    'MongoDB 8 document database (NoSQL) with an admin user and a random password.',
  'Message broker untuk antrean job dan event antar aplikasi, dengan panel admin.':
    'Message broker for job queues and events between apps, with an admin panel.',
  'Cache memori sederhana dan cepat untuk aplikasi PHP, Python, dan lainnya.':
    'Simple, fast memory cache for PHP, Python, and other apps.',
  'Batas memori': 'Memory limit',

  /* ---------- Tools dan aplikasi ---------- */
  'Docker Engine dan Docker Compose dari skrip resmi get.docker.com.':
    'Docker Engine and Docker Compose from the official get.docker.com script.',
  'Izinkan user menjalankan docker tanpa sudo': 'Let a user run docker without sudo',
  'Panel web untuk mengelola container Docker. Docker dipasang otomatis bila belum ada.':
    'Web panel for managing Docker containers. Docker is installed automatically if missing.',
  'Otomasi alur kerja tanpa koding (seperti Zapier): webhook, API, Google Sheets, Telegram, AI.':
    'No-code workflow automation (like Zapier): webhooks, APIs, Google Sheets, Telegram, AI.',
  'Untuk dibuka lewat domain + HTTPS: pasang juga "Situs Nginx (domain ke aplikasi)" ke port {port}, lalu Certbot.':
    'To open it through a domain + HTTPS: also install "Nginx site (domain to app)" on port {port}, then Certbot.',
  'Git server sendiri seperti GitHub: repo, issue, pull request, dan CI ringan.':
    'Your own Git server like GitHub: repos, issues, pull requests, and light CI.',
  'Port SSH Git': 'Git SSH port',
  'Untuk git clone lewat SSH. Bukan port 22, supaya tidak bentrok dengan SSH server.':
    'For git clone over SSH. Not port 22, so it does not clash with the server SSH.',
  'Password manager sendiri, kompatibel dengan aplikasi dan ekstensi Bitwarden di HP dan browser.':
    'Your own password manager, compatible with Bitwarden apps and extensions on phones and browsers.',
  'Wajib untuk dipakai dari HP atau aplikasi Bitwarden: Bitwarden hanya mau lewat HTTPS.':
    'Required for phones and Bitwarden apps: Bitwarden only works over HTTPS.',
  'Izinkan daftar akun baru': 'Allow new account sign-ups',
  'Matikan setelah akun Anda dibuat, lalu jalankan resep ini lagi.':
    'Turn off after your account is created, then install this package again.',
  'Kelola database PostgreSQL dan MariaDB/MySQL lewat browser (seperti phpMyAdmin, satu file ringan).':
    'Manage PostgreSQL and MariaDB/MySQL databases in the browser (like phpMyAdmin, a single lightweight file).',

  /* ---------- Pemantauan ---------- */
  'Pantau website dan server, kirim notifikasi (Telegram, WhatsApp, email) saat down.':
    'Monitor websites and servers, and send alerts (Telegram, WhatsApp, email) when they go down.',
  'Monitoring real-time yang sangat detail (CPU, disk, network, service) lewat panel web.':
    'Highly detailed real-time monitoring (CPU, disk, network, services) in a web panel.',
  'Kirim data server ini (CPU, RAM, disk, service) ke Zabbix server. Dari repo resmi Zabbix 7.0 LTS, cocok untuk Zabbix server 7.x dan 8.0.':
    "Sends this server's data (CPU, RAM, disk, services) to a Zabbix server. From the official Zabbix 7.0 LTS repository, works with Zabbix server 7.x and 8.0.",
  'Alamat Zabbix server': 'Zabbix server address',
  'IP atau nama host Zabbix server, pisahkan dengan koma. Bila Zabbix server (Docker) ada di mesin ini juga, isi 127.0.0.1, 172.16.0.0/12.':
    'IP or hostname of the Zabbix server, separated by commas. If the Zabbix server (Docker) runs on this machine too, enter 127.0.0.1, 172.16.0.0/12.',
  'Isi IP, CIDR, atau nama host, pisahkan dengan koma.':
    'Enter IPs, CIDRs, or hostnames, separated by commas.',
  'Nama host di Zabbix': 'Host name in Zabbix',
  'Kosongkan untuk nama di inventory': 'Leave empty for the inventory name',
  'Harus sama persis dengan "Host name" saat host ditambahkan di Zabbix.':
    'Must exactly match the "Host name" used when adding the host in Zabbix.',
  'Gunakan huruf, angka, titik, spasi, garis bawah, atau tanda hubung.':
    'Use letters, numbers, dots, spaces, underscores, or hyphens.',
  'Server monitoring lengkap: dashboard, grafik, alert (email, Telegram). Berjalan di Docker bersama PostgreSQL dan panel web.':
    'Full server monitoring: dashboards, graphs, alerts (email, Telegram). Runs in Docker with PostgreSQL and a web panel.',
  '7.0 LTS (stabil)': '7.0 LTS (stable)',
  '8.0 LTS (terbaru)': '8.0 LTS (latest)',
  'Naik versi aman (database di-upgrade otomatis). Turun versi tidak didukung.':
    'Upgrading is safe (the database is upgraded automatically). Downgrading is not supported.',
  'Metrik server (CPU, RAM, disk, jaringan) untuk Prometheus atau Grafana di port 9100.':
    'Server metrics (CPU, RAM, disk, network) for Prometheus or Grafana on port 9100.',
  'Izinkan dari': 'Allow from',
  'IP Prometheus, misalnya 203.0.113.5': 'Prometheus IP, for example 203.0.113.5',
  'Kosongkan bila hanya dibaca dari server ini sendiri (paling aman). Isi any untuk semua alamat.':
    'Leave empty if it is only read from this server itself (safest). Enter any for all addresses.',
  'Dashboard grafik untuk data Prometheus, Zabbix, database, dan lainnya. Berjalan di Docker.':
    'Graph dashboards for Prometheus, Zabbix, databases, and more. Runs in Docker.',

  /* ---------- VPN & jaringan ---------- */
  'VPN mesh tanpa buka port: akses server dari laptop/HP lewat jaringan pribadi Tailscale.':
    'Mesh VPN without opening ports: reach servers from your laptop or phone over a private Tailscale network.',
  'Buat di admin Tailscale (Settings, Keys). Disarankan key sekali pakai. Kosongkan untuk login manual lewat Terminal: sudo tailscale up':
    'Create one in the Tailscale admin (Settings, Keys). A one-time key is recommended. Leave empty to log in manually from Terminal: sudo tailscale up',
  'Aktifkan Tailscale SSH': 'Enable Tailscale SSH',
  'Jadikan exit node': 'Use as exit node',
  'Perangkat lain bisa memakai internet lewat server ini.':
    'Other devices can use the internet through this server.',
  'Online-kan aplikasi lewat Cloudflare tanpa membuka port dan tanpa IP publik. Atur domain di dashboard Cloudflare Zero Trust.':
    'Put apps online through Cloudflare without opening ports or a public IP. Set up domains in the Cloudflare Zero Trust dashboard.',
  'Token tunnel': 'Tunnel token',
  'Dari Cloudflare Zero Trust, Networks, Tunnels, Create tunnel. Kosongkan untuk memasang saja.':
    'From Cloudflare Zero Trust, Networks, Tunnels, Create tunnel. Leave empty to install only.',
  'Isi nomor port, misalnya 51820.': 'Enter a port number, for example 51820.',
  'Isi IP atau nama domain saja, tanpa http:// atau port.':
    'Enter an IP or domain name only, without http:// or a port.',
  'Gunakan subnet /24, misalnya 10.8.0.0/24.': 'Use a /24 subnet, for example 10.8.0.0/24.',
  'Server VPN WireGuard bawaan Linux, lengkap dengan file konfigurasi untuk tiap perangkat klien. Jangan dipasang bersama wg-easy di port yang sama.':
    "Linux's built-in WireGuard VPN server, with a config file for each client device. Do not install alongside wg-easy on the same port.",
  'Perangkat klien': 'Client devices',
  'Satu nama per perangkat, pisahkan dengan koma. Tambah nama lalu jalankan ulang untuk menambah klien.':
    'One name per device, separated by commas. Add a name and run again to add a client.',
  'Nama klien hanya huruf, angka, garis bawah, dan tanda hubung.':
    'Client names use only letters, numbers, underscores, and hyphens.',
  'Port WireGuard (UDP)': 'WireGuard port (UDP)',
  'Subnet VPN': 'VPN subnet',
  'Server memakai alamat .1, klien mendapat .2 dan seterusnya.':
    'The server uses the .1 address; clients get .2 and up.',
  'Alamat publik server': 'Server public address',
  'Kosongkan untuk alamat host di inventory': 'Leave empty for the host address in the inventory',
  'IP atau domain yang dihubungi perangkat klien.':
    'The IP or domain that client devices connect to.',
  'Lalu lintas lewat VPN': 'Traffic through VPN',
  'Semua internet lewat server (full tunnel)': 'All internet through the server (full tunnel)',
  'Hanya jaringan VPN (split tunnel)': 'VPN network only (split tunnel)',
  'DNS klien': 'Client DNS',
  'Isi alamat IP DNS, misalnya 1.1.1.1': 'Enter a DNS IP address, for example 1.1.1.1',
  'Tampilkan konfigurasi klien di log run': 'Show client configs in the run log',
  'Salin isinya ke aplikasi WireGuard di perangkat. Berisi private key klien, jadi log run ikut menyimpannya.':
    'Copy it into the WireGuard app on the device. It contains the client private key, so the run log stores it too.',
  'wg-easy (WireGuard + panel web)': 'wg-easy (WireGuard + web panel)',
  'WireGuard dengan panel web untuk menambah klien, QR code, dan statistik. Berjalan di Docker (dipasang otomatis bila belum ada).':
    'WireGuard with a web panel for adding clients, QR codes, and stats. Runs in Docker (installed automatically if missing).',
  'Hanya lewat tunnel Seasible (aman)': 'Only through a Seasible tunnel (safe)',
  'Terbuka ke internet (HTTP, tidak disarankan)': 'Open to the internet (HTTP, not recommended)',
  'Mode aman: panel dibuka dari Seasible, menu Terminal, bagian "Panel web di server".':
    'Safe mode: open the panel from Seasible, Terminal menu, in "Web panels on the server".',
  'Port panel web': 'Web panel port',
  'Username admin panel': 'Panel admin username',
  'Hanya huruf, angka, titik, garis bawah, dan tanda hubung.':
    'Letters, numbers, dots, underscores, and hyphens only.',

  /* ---------- Email ---------- */
  'Isi domain saja, misalnya contoh.com.': 'Enter the domain only, for example example.com.',
  'Email open source untuk domain sendiri: SMTP, IMAP, DKIM, anti-spam, dan panel admin web. Docker dipasang otomatis.':
    'Open source email for your own domain: SMTP, IMAP, DKIM, anti-spam, and a web admin panel. Docker is installed automatically.',
  'Domain email': 'Email domain',
  'contoh.com': 'example.com',
  'Alamat email nanti berbentuk nama@domain ini. Server mail memakai mail.<domain>.':
    'Email addresses will look like name@this-domain. The mail server uses mail.<domain>.',
  'Password admin panel': 'Admin panel password',
  'Kosongkan untuk dibuatkan acak. Password ditampilkan di info akses setelah selesai.':
    'Leave empty to generate a random one. The password is shown in the access info when done.',
  'Port HTTPS web': 'Web HTTPS port',
  otomatis: 'automatic',
  'Kosongkan: 443, atau 8443 bila 443 sudah dipakai Nginx/Caddy.':
    'Empty: 443, or 8443 if Nginx/Caddy already uses 443.',
  'Isi angka port.': 'Enter a port number.',

  /* ---------- Aksi (canvas Workflow) ---------- */
  'Jalankan perintah shell di server.': 'Run a shell command on the server.',
  'Folder kerja': 'Working directory',
  'Jalankan sebagai user': 'Run as user',
  'Start, stop, restart, atau reload service systemd.':
    'Start, stop, restart, or reload a systemd service.',
  'Nama service': 'Service name',
  'Contoh: nginx atau php8.3-fpm': 'Example: nginx or php8.3-fpm',
  'Aktif saat boot': 'Start on boot',
  'Paket apt': 'Apt packages',
  'Pasang, hapus, atau perbarui paket apt.': 'Install, remove, or upgrade apt packages.',
  Pasang: 'Install',
  'Pasang versi terbaru': 'Install latest version',
  Hapus: 'Delete',
  'Tulis file': 'Write file',
  'Tulis isi file di server, misalnya konfigurasi.':
    'Write a file on the server, such as a config file.',
  'Harus path absolut tanpa spasi.': 'Must be an absolute path without spaces.',
  'Isi file': 'File content',
  Izin: 'Permissions',
  'Contoh: 0644': 'Example: 0644',
  Pemilik: 'Owner',
  'Ambil atau perbarui kode dari repository Git.': 'Clone or update code from a Git repository.',
  'Folder tujuan': 'Destination folder',
  'Branch atau tag': 'Branch or tag',
  'Pemilik folder': 'Folder owner',
  'Restart server lalu tunggu sampai bisa dijangkau lagi.':
    'Restart the server and wait until it is reachable again.',
  'Hanya bila diperlukan': 'Only when required',
  'Reboot hanya bila ada /var/run/reboot-required, misalnya setelah update kernel.':
    'Reboot only if /var/run/reboot-required exists, for example after a kernel update.',

  /* ---------- Pemeriksaan isian resep ---------- */
  '{field} tidak boleh berisi {{, {% atau {#.': '{field} cannot contain {{, {% or {#.',
  '{field}: pilihan "{value}" tidak tersedia.': '{field}: option "{value}" is not available.',
  '{field} tidak valid.': '{field} is not valid.',
  'Command: perintah wajib diisi.': 'Command: enter a command.',
  'Paket apt: nama paket wajib diisi.': 'Apt packages: enter a package name.',
  'Git: repository wajib diisi.': 'Git: enter a repository.',
  'User admin: nama user wajib diisi.': 'Admin user: enter a user name.',
  'User admin: "{key}..." bukan public key SSH yang valid.':
    'Admin user: "{key}..." is not a valid SSH public key.',
  'Situs Nginx: domain wajib diisi.': 'Nginx site: enter a domain.',
  '{label}: isi "Izinkan dari" dengan IP/CIDR server aplikasi, atau any.':
    '{label}: set "Allow from" to the app server IP/CIDR, or any.',
  'PostgreSQL: password wajib diisi bila user database diisi.':
    'PostgreSQL: a password is required when a database user is set.',
  'Redis: bila dibuka ke jaringan, isi password minimal 12 karakter.':
    'Redis: when open to the network, set a password of at least 12 characters.',
  'RabbitMQ: port 5672 dipakai koneksi aplikasi (AMQP).':
    'RabbitMQ: port 5672 is used for app connections (AMQP).',
  'Mail server: password admin minimal 12 karakter.':
    'Mail server: the admin password needs at least 12 characters.',
  'Zabbix Agent: alamat Zabbix server wajib diisi.':
    'Zabbix Agent: enter the Zabbix server address.',
  'Firewall: aturan "{line}" tidak valid. Contoh: 80/tcp atau 5432/tcp from 10.0.0.0/8':
    'Firewall: rule "{line}" is not valid. Example: 80/tcp or 5432/tcp from 10.0.0.0/8',
  'Gitea: port web dan port SSH tidak boleh sama.': 'Gitea: the web port and SSH port must differ.',
  'Supervisor: nama program tidak valid.': 'Supervisor: the program name is not valid.',
  'Supervisor: perintah wajib diisi bila nama program diisi.':
    'Supervisor: a command is required when a program name is set.',
  'Supervisor: perintah harus satu baris dan tidak boleh berisi {{ atau {%.':
    'Supervisor: the command must be one line and cannot contain {{ or {%.',
  '{label}: port harus di antara 1 dan 65535.': '{label}: the port must be between 1 and 65535.',
  'WireGuard: isi minimal satu nama perangkat klien.':
    'WireGuard: enter at least one client device name.',
  'WireGuard: nama klien "{name}" tidak valid.': 'WireGuard: client name "{name}" is not valid.',
  'wg-easy: port WireGuard dan port panel harus berbeda.':
    'wg-easy: the WireGuard port and panel port must differ.',
  'Certbot: email wajib diisi bila domain diisi.':
    'Certbot: an email is required when a domain is set.'
}
