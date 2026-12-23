/** Terjemahan bahasa Inggris: Cloudflare dan Database. Lihat `core.ts` untuk aturan kunci. */
export const CLOUDFLARE: Record<string, string> = {
  /* ---------- Cloudflare: hubungkan akun ---------- */
  'Cloudflare terhubung.': 'Cloudflare connected.',
  'Hubungkan akun Cloudflare': 'Connect your Cloudflare account',
  'Dengan Cloudflare Tunnel, aplikasi di server bisa diakses lewat domain Anda dengan HTTPS otomatis, tanpa membuka port dan tanpa IP publik. Seasible membuat tunnel, mengatur domain (DNS), dan memasang cloudflared di server untuk Anda.':
    'With Cloudflare Tunnel, apps on your server are reachable through your domain with automatic HTTPS, without opening ports or needing a public IP. Seasible creates the tunnel, sets up the domain (DNS), and installs cloudflared on the server for you.',
  Buka: 'Open',
  ', klik': ', click',
  ', lalu pilih': ', then select',
  'Tambahkan izin ini. Di': 'Add these permissions. Under',
  'Include › akun Anda': 'Include › your account',
  '(tanpa ini daftar tunnel selalu kosong), dan di':
    '(without it the tunnel list is always empty), and under',
  'pilih semua domain:': 'select all domains:',
  'Tempel token di sini:': 'Paste the token here:',
  'Token API Cloudflare': 'Cloudflare API token',
  Hubungkan: 'Connect',
  'Token disimpan terenkripsi di komputer ini dan hanya dipakai untuk API Cloudflare.':
    'The token is stored encrypted on this computer and only used for the Cloudflare API.',

  /* ---------- Cloudflare: status tunnel ---------- */
  Tersambung: 'Connected',
  Sebagian: 'Degraded',
  Terputus: 'Down',
  'Belum dipasang': 'Not installed',

  /* ---------- Cloudflare: tunnel tersembunyi ---------- */
  'Butuh izin token': 'Needs token permission',
  'Tidak ditemukan': 'Not found',
  'Tunnel ini dipakai DNS Anda, tetapi nama, status, server, dan rutenya baru bisa dibaca setelah izin token diperbaiki (lihat peringatan di atas).':
    'Your DNS uses this tunnel, but its name, status, server, and routes can only be read once the token permissions are fixed (see the warning above).',
  'Tunnel ini tidak ada di akun Cloudflare ini, mungkin sudah dihapus atau milik akun lain. Domain di bawah tidak akan terbuka sampai record DNS-nya diarahkan ulang atau dihapus.':
    'This tunnel is not in this Cloudflare account. It may have been deleted or belong to another account. The domains below will not load until their DNS records are pointed elsewhere or removed.',
  'Domain yang memakai tunnel ini': 'Domains using this tunnel',
  'Dari record CNAME ke {id}….cfargotunnel.com': 'From CNAME records to {id}….cfargotunnel.com',

  /* ---------- Cloudflare: record DNS ---------- */
  'Domain ke alamat IPv4 server': 'Domain to the server IPv4 address',
  'Domain ke alamat IPv6': 'Domain to an IPv6 address',
  'Alias ke nama host lain': 'Alias to another hostname',
  'Verifikasi, SPF, DKIM, DMARC': 'Verification, SPF, DKIM, DMARC',
  'Server email domain': 'Mail server for the domain',
  'Delegasi subdomain': 'Subdomain delegation',
  Otomatis: 'Auto',
  '5 menit': '5 minutes',
  '1 jam': '1 hour',
  '1 hari': '1 day',
  'Record {name} diperbarui.': 'Record {name} updated.',
  'Record {name} dibuat.': 'Record {name} created.',
  'Ubah record DNS': 'Edit DNS record',
  'Tambah record DNS': 'Add DNS record',
  'Domain {zone}. Perubahan langsung berlaku di Cloudflare.':
    'Domain {zone}. Changes take effect on Cloudflare right away.',
  Jenis: 'Type',
  Nama: 'Name',
  '@ atau app': '@ or app',
  'Hasilnya: {name}': 'Result: {name}',
  Isi: 'Content',
  'Alamat IPv4': 'IPv4 address',
  'Alamat IPv6': 'IPv6 address',
  'Server email': 'Mail server',
  'Server di Inventory:': 'Servers in Inventory:',
  Prioritas: 'Priority',
  'Record ter-proxy selalu otomatis.': 'Proxied records are always auto.',
  'Proxy Cloudflare': 'Cloudflare proxy',
  'Lewat Cloudflare: HTTPS, cache, IP server tersembunyi.':
    'Through Cloudflare: HTTPS, caching, server IP hidden.',
  'DNS saja: langsung ke server (perlu untuk SSH, mail, port non-HTTP).':
    'DNS only: straight to the server (needed for SSH, mail, non-HTTP ports).',
  Catatan: 'Note',
  'Opsional, misalnya: web produksi': 'Optional, e.g. production web',
  Simpan: 'Save',
  'Tambah record': 'Add record',

  /* ---------- Cloudflare: peringatan akses tunnel ---------- */
  'akun Anda': 'your account',
  'Token masih belum bisa melihat tunnel. Periksa lagi Account Resources token.':
    "The token still can't see tunnels. Check the token's Account Resources again.",
  '{n} tunnel terbaca.': 'Tunnels found: {n}.',
  'Token diperbarui.': 'Token updated.',
  'DNS Anda memakai {n} tunnel, tetapi token ini belum bisa melihatnya':
    "Your DNS uses {n} tunnel(s), but this token can't see them yet",
  'Token hanya punya akses ke domain (Zone), belum ke akun. Untuk token seperti ini Cloudflare mengembalikan daftar tunnel kosong tanpa pesan error.':
    'The token only has access to domains (Zone), not the account. For tokens like this, Cloudflare returns an empty tunnel list without any error.',
  'Token belum punya izin Cloudflare Tunnel di akun ini.':
    "The token doesn't have the Cloudflare Tunnel permission on this account yet.",
  ', lalu klik': ', then click',
  'pada token yang dipakai Seasible.': 'on the token Seasible uses.',
  Di: 'Under',
  ', pastikan ada': ', make sure you have',
  ', pilih': ', select',
  'Simpan. Token yang diedit tidak berubah, jadi cukup klik':
    "Save. An edited token doesn't change, so just click",
  'Cek ulang': 'Recheck',
  'Ganti token': 'Change token',
  '{n} tunnel yang dirujuk DNS sudah tidak ada di akun ini':
    'Tunnels referenced by DNS but no longer in this account: {n}',
  'Record DNS-nya menggantung: domain tersebut tidak bisa dibuka. Hapus atau arahkan ulang record itu di tab Domain & DNS.':
    'Their DNS records are dangling: those domains will not load. Delete or repoint those records in the Domains & DNS tab.',
  'Ganti token Cloudflare': 'Change Cloudflare token',
  'Tempel token baru. Pastikan izinnya mencakup Account › Cloudflare Tunnel › Edit dan Account Resources memilih akun Anda.':
    'Paste a new token. Make sure its permissions include Account › Cloudflare Tunnel › Edit and that Account Resources selects your account.',
  'Simpan token': 'Save token',

  /* ---------- Cloudflare: detail tunnel ---------- */
  'cloudflared terpasang di {target}.': 'cloudflared installed on {target}.',
  'Status tunnel diperbarui sebentar lagi.': 'The tunnel status will update shortly.',
  '{domain} sudah dipakai': '{domain} is already in use',
  'Domain ini sudah punya record DNS {type} ke {content}. Timpa supaya domain ini mengarah ke tunnel? Layanan lama di alamat itu tidak lagi bisa diakses lewat domain ini.':
    'This domain already has a DNS {type} record pointing to {content}. Overwrite it so the domain points to the tunnel? The old service at that address will no longer be reachable through this domain.',
  'Timpa DNS': 'Overwrite DNS',
  'Rute {domain} aktif.': 'Route {domain} is live.',
  'DNS dibuat otomatis. Bisa butuh 1 menit sebelum terbuka.':
    'DNS was created automatically. It may take a minute before it loads.',
  'Hapus rute {host} (path {path})?': 'Delete route {host} (path {path})?',
  'Hapus rute {host}?': 'Delete route {host}?',
  'Hanya aturan ini yang dihapus. Rute lain untuk {host} dan record DNS-nya tetap ada. Aplikasi di server tidak diubah.':
    'Only this rule is deleted. Other routes for {host} and its DNS record stay. Apps on the server are not changed.',
  'Rute dihapus dari tunnel dan record DNS yang mengarah ke tunnel ini ikut dihapus. Aplikasi di server tidak diubah.':
    'The route is removed from the tunnel, along with the DNS record pointing to this tunnel. Apps on the server are not changed.',
  'Hapus rute': 'Delete route',
  'Rute dihapus.': 'Route deleted.',
  'Hapus tunnel {name}?': 'Delete tunnel {name}?',
  'Tunnel dan semua record DNS yang mengarah ke tunnel ini dihapus dari Cloudflare. Server yang masih menjalankan cloudflared akan terputus.':
    'The tunnel and every DNS record pointing to it are deleted from Cloudflare. Servers still running cloudflared will be disconnected.',
  'Hapus tunnel': 'Delete tunnel',
  'Tunnel dihapus.': 'Tunnel deleted.',
  'Server yang menjalankan cloudflared untuk tunnel ini. Satu server cukup; tambah server lain untuk cadangan.':
    'Servers running cloudflared for this tunnel. One server is enough; add more as backups.',
  'Belum ada server yang tersambung. Pasang cloudflared di server supaya rute di bawah bisa diakses.':
    'No servers connected yet. Install cloudflared on a server so the routes below are reachable.',
  'Pasang di': 'Install on',
  'Pilih server': 'Choose a server',
  'Pasang cloudflared': 'Install cloudflared',
  'Sedang memasang…': 'Installing…',
  Terpasang: 'Installed',
  Gagal: 'Failed',
  'Lihat log': 'View log',
  'Rute domain': 'Domain routes',
  'Domain di internet diteruskan ke layanan di server. HTTPS dan DNS diatur otomatis oleh Cloudflare.':
    'Internet domains are forwarded to services on the server. Cloudflare sets up HTTPS and DNS automatically.',
  'Pola path aturan ini': 'Path pattern for this rule',
  'TLS tidak dicek': 'TLS not verified',
  'Belum ada rute. Tambahkan domain di bawah.': 'No routes yet. Add a domain below.',
  'Token belum bisa membaca domain. Pastikan domain sudah ada di Cloudflare dan token punya izin Zone › Zone › Read serta Zone › DNS › Edit.':
    "The token can't read domains yet. Make sure the domain is on Cloudflare and the token has the Zone › Zone › Read and Zone › DNS › Edit permissions.",
  'app (kosong = domain utama)': 'app (empty = root domain)',
  'Pilih domain': 'Choose a domain',
  'Layanan di server': 'Service on the server',
  '3000 atau http://localhost:3000': '3000 or http://localhost:3000',
  'Contoh:': 'Examples:',
  'Jangan cek sertifikat layanan': "Don't verify the service certificate",
  'Untuk layanan HTTPS dengan sertifikat self-signed, misalnya Portainer di port 9443.':
    'For HTTPS services with a self-signed certificate, e.g. Portainer on port 9443.',
  'Tambah rute': 'Add route',

  /* ---------- Cloudflare: detail domain ---------- */
  'Tanpa HTTPS (tidak disarankan)': 'No HTTPS (not recommended)',
  'HTTPS ke pengunjung, HTTP ke server': 'HTTPS to visitors, HTTP to the server',
  'HTTPS ke server, sertifikat apa saja': 'HTTPS to the server, any certificate',
  'HTTPS ke server, sertifikat valid': 'HTTPS to the server, valid certificate',
  'Semua jenis ({n})': 'All types ({n})',
  '{d} hr': '{d}d',
  '{h} jam': '{h}h',
  'Hapus record DNS?': 'Delete DNS record?',
  '{record} dihapus dari Cloudflare.': '{record} will be deleted from Cloudflare.',
  'Domain ini tidak bisa diakses lagi lewat tunnel; hapus juga rutenya di tab Tunnel bila tidak dipakai.':
    'This domain will no longer be reachable through the tunnel; also delete its route in the Tunnels tab if unused.',
  'Domain yang memakai record ini berhenti mengarah ke tujuannya.':
    'Domains using this record stop pointing to their destination.',
  Hapus: 'Delete',
  'Record {name} dihapus.': 'Record {name} deleted.',
  'Kosongkan cache?': 'Purge cache?',
  'Seluruh cache Cloudflare untuk {zone} dihapus. Pengunjung berikutnya mengambil versi terbaru dari server; beban server naik sebentar.':
    'The entire Cloudflare cache for {zone} is purged. The next visitors get the latest version from the server; server load rises briefly.',
  'Kosongkan cache': 'Purge cache',
  'Cache Cloudflare dikosongkan.': 'Cloudflare cache purged.',
  'Disalin.': 'Copied.',
  Aktif: 'Active',
  'Menunggu name server': 'Waiting for name servers',
  Dijeda: 'Paused',
  'Paket tidak diketahui': 'Unknown plan',
  'record DNS belum terbaca': 'DNS records not read yet',
  '{n} record DNS': 'DNS records: {n}',
  'Buka di dashboard': 'Open in dashboard',
  'Domain belum memakai name server Cloudflare':
    "The domain isn't using Cloudflare name servers yet",
  'Ganti name server di tempat Anda membeli domain (registrar) menjadi dua alamat di bawah. Setelah tersimpan, aktif dalam beberapa menit sampai 24 jam.':
    'At the place you bought the domain (registrar), change the name servers to the two addresses below. Once saved, it becomes active within a few minutes to 24 hours.',
  'Saat ini: {list}': 'Current: {list}',
  'Mode SSL/TLS': 'SSL/TLS mode',
  'Mode SSL diubah.': 'SSL mode changed.',
  'Flexible bisa membuat redirect tanpa henti bila server juga memaksa HTTPS. Pakai Full (strict) bila server punya sertifikat.':
    'Flexible can cause an endless redirect if the server also forces HTTPS. Use Full (strict) if the server has a certificate.',
  'Selalu HTTPS': 'Always use HTTPS',
  'Pengaturan disimpan.': 'Settings saved.',
  'Rute yang memakai {zone}': 'Routes using {zone}',
  'Belum ada rute tunnel di domain ini.': 'No tunnel routes on this domain yet.',
  'Belum ada tunnel.': 'No tunnels yet.',
  'Tambahkan di tab Tunnel, atau minta Asisten AI: "online-kan aplikasi di port 3000 ke app.{zone}".':
    'Add one in the Tunnels tab, or ask the AI assistant: "put the app on port 3000 online at app.{zone}".',
  'Belum ada rute di domain ini.': 'No routes on this domain yet.',
  Kelola: 'Manage',
  'Tunnel tidak ada': 'Tunnel missing',
  Lihat: 'View',
  'Record DNS': 'DNS records',
  'Cari nama atau isi…': 'Search name or content…',
  'Token belum punya izin DNS': 'The token has no DNS permission yet',
  'Record DNS tidak bisa dibaca': "DNS records can't be read",
  'Tokennya masih sah, hanya izin Zone › DNS yang belum ada. Tambahkan izinnya:':
    'The token is still valid; only the Zone › DNS permission is missing. Add it:',
  'Buka dash.cloudflare.com › My Profile › API Tokens, klik Edit pada token ini.':
    'Open dash.cloudflare.com › My Profile › API Tokens, click Edit on this token.',
  'Di Permissions, tambah baris': 'Under Permissions, add the row',
  'Di Zone Resources, pilih Include › All zones.':
    'Under Zone Resources, select Include › All zones.',
  'Continue to summary › Update token, lalu klik Cek ulang di sini.':
    'Continue to summary › Update token, then click Recheck here.',
  'Token tidak perlu diganti atau ditempel ulang di Seasible.':
    "You don't need to replace or re-paste the token in Seasible.",
  'Tidak ada record yang cocok.': 'No matching records.',
  'Belum ada record DNS. Klik Tambah record untuk mengarahkan domain ke server.':
    'No DNS records yet. Click Add record to point the domain to a server.',
  'Lewat Cloudflare. Klik untuk DNS saja.': 'Through Cloudflare. Click for DNS only.',
  'DNS saja. Klik untuk lewat Cloudflare.': 'DNS only. Click to go through Cloudflare.',
  'DNS saja': 'DNS only',
  Ubah: 'Edit',

  /* ---------- Cloudflare: halaman ---------- */
  'Domain & DNS': 'Domains & DNS',
  Tunnel: 'Tunnels',
  Domain: 'Domains',
  'Tunnel dibuat.': 'Tunnel created.',
  'Putuskan Cloudflare?': 'Disconnect Cloudflare?',
  'Token dihapus dari komputer ini. Tunnel, rute, dan DNS di Cloudflare tidak diubah dan server tetap tersambung.':
    'The token is removed from this computer. Tunnels, routes, and DNS on Cloudflare are not changed, and servers stay connected.',
  Putuskan: 'Disconnect',
  'Akun Cloudflare': 'Cloudflare account',
  Perbarui: 'Refresh',
  'Cari domain…': 'Search domains…',
  'Belum ada domain yang bisa dibaca token ini. Tambahkan domain di dashboard Cloudflare, atau pastikan Zone Resources token mencakup domain Anda.':
    "This token can't read any domains yet. Add a domain in the Cloudflare dashboard, or make sure the token's Zone Resources include your domains.",
  'Lihat dan atur record DNS, mode SSL, dan cache domain Anda di Cloudflare.':
    'View and manage DNS records, SSL mode, and cache for your Cloudflare domains.',
  Baru: 'New',
  'nama-tunnel, misalnya server-produksi': 'tunnel-name, e.g. production-server',
  'Biasanya satu tunnel per server.': 'Usually one tunnel per server.',
  'Buat tunnel': 'Create tunnel',
  'Memeriksa tunnel yang dipakai DNS…': 'Checking tunnels used by DNS…',
  'Belum ada tunnel. Klik': 'No tunnels yet. Click',
  'untuk membuat.': 'to create one.',
  '1 koneksi': '1 connection',
  '{n} koneksi': '{n} connections',
  'Terdeteksi dari DNS': 'Detected from DNS',
  '1 domain': '1 domain',
  '{n} domain': '{n} domains',
  'butuh izin token': 'needs token permission',
  'tunnel tidak ada': 'tunnel missing',
  'Pilih atau buat tunnel': 'Choose or create a tunnel',
  'Tunnel menghubungkan server ke Cloudflare. Setelah itu tambahkan domain dan pasang cloudflared di server.':
    'A tunnel connects a server to Cloudflare. Then add domains and install cloudflared on the server.',

  /* ---------- Database: store ---------- */
  'Buat user {name}': 'Create user {name}',
  'Buat database {name}': 'Create database {name}',
  'Beri akses {user} ke {database}': 'Grant {user} access to {database}',
  'Ganti password {user}': 'Change password for {user}',
  'Hapus user {user}': 'Delete user {user}',
  'Hapus database {name}': 'Delete database {name}',
  'Ubah port ke {port}, akses jaringan': 'Change port to {port}, network access',
  'Ubah port ke {port}, akses lokal': 'Change port to {port}, local access',
  'Di server': 'On server',
  'Pembacaan dibatalkan.': 'Reading cancelled.',
  'Tidak ada data dari server. Buka log run untuk melihat penyebabnya.':
    'No data from the server. Open the run log to see why.',
  'Pasang {engine} di {host}': 'Install {engine} on {host}',

  /* ---------- Database: kartu koneksi ---------- */
  'Hanya network Docker': 'Docker network only',
  'Port {port} tidak dipublikasikan ke host, jadi hanya container lain di network yang sama yang bisa konek (pakai nama container {container} sebagai host). Aman dari internet.':
    'Port {port} is not published to the host, so only other containers on the same network can connect (use the container name {container} as the host). Safe from the internet.',
  'Hanya dari server': 'Server only',
  'Docker mempublikasikan port {port} hanya di 127.0.0.1, jadi aman dari internet. Aplikasi di server konek ke 127.0.0.1:{port}, container lain ke {container}:{innerPort}.':
    'Docker publishes port {port} on 127.0.0.1 only, so it is safe from the internet. Apps on the server connect to 127.0.0.1:{port}, other containers to {container}:{innerPort}.',
  'Terbuka ke internet': 'Open to the internet',
  'Docker mempublikasikan port {port} di {listen}, dan aturan UFW tidak berlaku untuk port Docker (Docker menulis aturan iptables sendiri). Siapa pun bisa mencoba login. Bila tidak perlu diakses dari luar, ubah ports di docker compose menjadi "127.0.0.1:{port}:{innerPort}" lalu jalankan ulang container.':
    'Docker publishes port {port} on {listen}, and UFW rules do not apply to Docker ports (Docker writes its own iptables rules). Anyone can try to log in. If it does not need outside access, change ports in docker compose to "127.0.0.1:{port}:{innerPort}" and restart the container.',
  'Service tidak berjalan': 'Service not running',
  '{engine} terpasang tetapi tidak sedang mendengarkan port mana pun. Nyalakan service-nya dari Monitoring, tab Service.':
    '{engine} is installed but not listening on any port. Start the service from Monitoring, Services tab.',
  'Database hanya bisa diakses dari dalam server ini, jadi aman dari internet. Aplikasi di server konek ke 127.0.0.1:{port}. Dari komputer Anda, buka tunnel di bawah.':
    'The database is only reachable from inside this server, so it is safe from the internet. Apps on the server connect to 127.0.0.1:{port}. From your computer, open the tunnel below.',
  'Terbuka ke jaringan': 'Open to the network',
  '{engine} menerima koneksi dari jaringan di port {port}, tetapi UFW memblokir port ini dari luar.':
    '{engine} accepts network connections on port {port}, but UFW blocks this port from outside.',
  '{engine} menerima koneksi dari jaringan di port {port} dan firewall tidak memblokirnya: siapa pun bisa mencoba login. Pastikan semua user memakai password kuat, atau batasi lewat firewall.':
    '{engine} accepts network connections on port {port} and the firewall does not block it: anyone can try to log in. Make sure every user has a strong password, or restrict it with the firewall.',
  'Tidak dipublikasikan': 'Not published',
  'Dilewati Docker (UFW tidak berlaku)': 'Bypassed by Docker (UFW does not apply)',
  'Hanya loopback': 'Loopback only',
  'UFW tidak aktif': 'UFW inactive',
  'Port {port} dibuka': 'Port {port} open',
  'Port {port} diblokir': 'Port {port} blocked',
  'UFW tidak terpasang': 'UFW not installed',
  NAMA_DB: 'DB_NAME',
  'tanpa password, lewat user Linux yang sama': 'no password, via the matching Linux user',
  'wajib password': 'password required',
  'TANPA password sama sekali': 'NO password at all',
  ditolak: 'rejected',
  '{what} disalin.': '{what} copied.',
  'Host {host} tidak ada di Inventory.': 'Host {host} is not in Inventory.',
  'Tunnel terbuka di 127.0.0.1:{port}': 'Tunnel open at 127.0.0.1:{port}',
  Koneksi: 'Connection',
  '{engine} di {where}': '{engine} on {where}',
  'Ubah port & akses': 'Change port & access',
  'Mendengarkan di': 'Listening on',
  'tidak ada': 'none',
  'Dari aplikasi di server ini': 'From apps on this server',
  'Ganti USER, PASSWORD, dan {db} dengan user yang punya password.':
    'Replace USER, PASSWORD, and {db} with a user that has a password.',
  'Dari container lain di network Docker yang sama':
    'From other containers on the same Docker network',
  'Nama container dipakai sebagai host, port memakai port di dalam container.':
    'The container name is the host; the port is the one inside the container.',
  'Login admin di server (menu Terminal)': 'Admin login on the server (Terminal menu)',
  'Masuk ke psql di dalam container sebagai superuser (POSTGRES_USER bila diganti).':
    'Opens psql inside the container as the superuser (POSTGRES_USER if changed).',
  'Password root ada di environment container (MYSQL_ROOT_PASSWORD / MARIADB_ROOT_PASSWORD).':
    "The root password is in the container's environment (MYSQL_ROOT_PASSWORD / MARIADB_ROOT_PASSWORD).",
  'User postgres bawaan tidak berpassword: masuk lewat user Linux postgres.':
    'The built-in postgres user has no password: log in through the postgres Linux user.',
  'User root MariaDB login lewat socket, tanpa password.':
    'The MariaDB root user logs in through the socket, without a password.',
  'Dari komputer ini (DBeaver, TablePlus, pgAdmin)':
    'From this computer (DBeaver, TablePlus, pgAdmin)',
  'Diteruskan lewat SSH ke 127.0.0.1:{port} di {host}. Tetap terbuka selama Seasible berjalan.':
    'Forwarded over SSH to 127.0.0.1:{port} on {host}. Stays open while Seasible is running.',
  'Port tidak dipublikasikan ke host, jadi tunnel SSH tidak bisa menjangkaunya. Publikasikan ke 127.0.0.1 (ports "127.0.0.1:{port}:{port}") supaya bisa diakses lewat tunnel tanpa terbuka ke internet.':
    'The port is not published to the host, so an SSH tunnel cannot reach it. Publish it on 127.0.0.1 (ports "127.0.0.1:{port}:{port}") so it is reachable through a tunnel without being open to the internet.',
  'Tunnel SSH meneruskan port {port} di server ke port lokal, tanpa membuka port ke internet.':
    'An SSH tunnel forwards port {port} on the server to a local port, without opening it to the internet.',
  'Salin alamat': 'Copy address',
  'Alamat tunnel': 'Tunnel address',
  'Buka tunnel': 'Open tunnel',
  'Aturan login pg_hba ({n})': 'pg_hba login rules ({n})',
  'ada yang tanpa password': 'some without password',

  /* ---------- Database: modal dan tabel ---------- */
  'Huruf kecil, angka, atau _, diawali huruf/_ (maks. 63).':
    'Lowercase letters, digits, or _, starting with a letter or _ (max. 63).',
  'Huruf kecil, angka, atau _, diawali huruf/_ (maks. 32).':
    'Lowercase letters, digits, or _, starting with a letter or _ (max. 32).',
  Bawaan: 'Built-in',
  'Buat database': 'Create database',
  'Nama database': 'Database name',
  'Memakai charset utf8mb4.': 'Uses the utf8mb4 charset.',
  'Memakai encoding UTF-8.': 'Uses UTF-8 encoding.',
  Pemilik: 'Owner',
  'Minimal {n} karakter.': 'At least {n} characters.',
  'Maksimal {n} karakter.': 'At most {n} characters.',
  'Tidak boleh berisi baris baru.': 'Must not contain line breaks.',
  'Host tidak valid.': 'Invalid host.',
  'Nama database tidak valid.': 'Invalid database name.',
  'Buat user database': 'Create database user',
  'Password hanya dikirim ke server dan tidak disimpan di Seasible.':
    'The password is only sent to the server and is not stored in Seasible.',
  'Nama user': 'User name',
  'Boleh konek dari': 'Can connect from',
  'Server ini saja': 'This server only',
  'Semua host (container)': 'All hosts (container)',
  'Semua host': 'All hosts',
  '% untuk aplikasi di container lain': '% for apps in other containers',
  '% (hati-hati)': '% (careful)',
  'Host/IP tertentu': 'Specific host/IP',
  'Host atau IP': 'Host or IP',
  'Klik ikon tongkat untuk membuat password acak, lalu salin sebelum menyimpan.':
    'Click the wand icon to generate a random password, then copy it before saving.',
  'Boleh membuat database': 'Can create databases',
  'Akses penuh ke semua database.': 'Full access to all databases.',
  'Buat database untuk user ini': 'Create a database for this user',
  'User menjadi pemilik database.': 'The user becomes the database owner.',
  'User mendapat semua hak pada database.': 'The user gets all privileges on the database.',
  'Kosongkan untuk memakai nama user.': 'Leave empty to use the user name.',
  'Buat user': 'Create user',
  'Hapus user': 'Delete user',
  'Hapus database': 'Delete database',
  '{n} database': 'Databases: {n}',
  sistem: 'system',
  'Beri akses ke user': 'Grant access to a user',
  'Aksi untuk {name}': 'Actions for {name}',
  'Belum ada database': 'No databases yet',
  'Akses penuh': 'Full access',
  'Baca, tulis, dan ubah struktur tabel.': 'Read, write, and change table structure.',
  'Hanya baca': 'Read only',
  'Cocok untuk laporan atau backup.': 'Good for reports or backups.',
  'Beri akses database': 'Grant database access',
  'Atur hak user pada satu database.': "Set a user's privileges on one database.",
  'Pilih user': 'Choose a user',
  'Pilih database': 'Choose a database',
  'Jenis akses': 'Access type',
  'Beri akses': 'Grant access',
  'Password tidak valid.': 'Invalid password.',
  'Ganti password': 'Change password',
  'Password baru': 'New password',
  'Simpan password': 'Save password',
  'Hanya dari server ini': 'Only from this server',
  'Paling aman. Dari komputer Anda pakai tunnel SSH.':
    'Safest. From your computer, use an SSH tunnel.',
  'Dari jaringan': 'Network',
  'Aplikasi di server lain bisa konek langsung.': 'Apps on other servers can connect directly.',
  'IP atau CIDR tertentu': 'Specific IP or CIDR',
  Disarankan: 'Recommended',
  'Semua alamat': 'All addresses',
  'Siapa pun di internet bisa mencoba login': 'Anyone on the internet can try to log in',
  'Bawaan {port}. Port lain yang sedang dipakai akan ditolak.':
    'Default {port}. Ports already in use are rejected.',
  'Bisa diakses': 'Reachable from',
  'Izinkan dari': 'Allow from',
  'Alamat IP atau CIDR': 'IP address or CIDR',
  '203.0.113.5 atau 10.0.0.0/24': '203.0.113.5 or 10.0.0.0/24',
  'Alamat server aplikasi yang akan konek ke database.':
    'Address of the app server that will connect to the database.',
  '{engine} akan di-restart sebentar (beberapa detik).':
    '{engine} will restart briefly (a few seconds).',
  'Aplikasi yang memakai port {old} harus diganti ke port {port}.':
    'Apps using port {old} must be switched to port {port}.',
  'Login dari jaringan wajib password (pg_hba).': 'Network logins require a password (pg_hba).',
  'Dari jaringan hanya user dengan host % atau IP itu yang bisa login.':
    'From the network, only users with host % or that IP can log in.',
  'Firewall UFW (bila aktif) dibuka untuk {target}.':
    'The UFW firewall (if active) is opened for {target}.',
  'semua alamat': 'all addresses',
  'alamat itu': 'that address',
  'Aturan firewall untuk port ini ditutup.': 'The firewall rule for this port is closed.',
  Terapkan: 'Apply',
  'Operasi database': 'Database operation',
  'Target: {target}': 'Target: {target}',
  'semua host': 'all hosts',
  'Buka di Runs': 'Open in Runs',
  Atribut: 'Attributes',
  '{n} user di server ini': 'Users on this server: {n}',
  'Tanpa login': 'No login',
  'Tanpa password': 'No password',
  'Belum punya password. Hanya bisa login dari server lewat user Linux yang sama (sudo -u {name} psql). Pakai Ganti password untuk login dari aplikasi.':
    'No password yet. Can only log in from the server through the matching Linux user (sudo -u {name} psql). Use Change password to log in from apps.',
  Lokal: 'Local',
  'Host khusus': 'Specific host',
  'Tanpa password: hanya bisa login dari server lewat socket (sudo mariadb sebagai user Linux {name}).':
    'No password: can only log in from the server through the socket (sudo mariadb as Linux user {name}).',
  'Login via sudo': 'Login via sudo',
  'Belum ada user': 'No users yet',
  'Buat user pertama untuk aplikasi Anda.': 'Create the first user for your app.',

  /* ---------- Database: halaman ---------- */
  '{title} berhasil': '{title} succeeded',
  '{title} dibatalkan': '{title} cancelled',
  '{title} gagal': '{title} failed',
  'Lihat log di panel untuk penyebabnya.': 'See the log in the panel for the cause.',
  'Hapus user {name}?': 'Delete user {name}?',
  'User {name} akan dihapus dari {n} host. Aplikasi yang memakai user ini tidak bisa konek lagi.':
    'User {name} will be deleted from {n} hosts. Apps using this user will no longer be able to connect.',
  'User {name} akan dihapus dari server. Aplikasi yang memakai user ini tidak bisa konek lagi.':
    'User {name} will be deleted from the server. Apps using this user will no longer be able to connect.',
  'Hapus database {name}?': 'Delete database {name}?',
  'Semua tabel dan data di database ini akan hilang permanen. Pastikan sudah ada backup.':
    'All tables and data in this database will be permanently lost. Make sure you have a backup.',
  'Hapus permanen': 'Delete permanently',
  '{engine} terpasang di {host}': '{engine} installed on {host}',
  'Gagal memasang {engine}': 'Failed to install {engine}',
  'Muat ulang': 'Reload',
  'Muat dari server': 'Load from server',
  'Membaca user dan database dari server lewat Ansible...':
    'Reading users and databases from the server via Ansible...',
  Batalkan: 'Cancel run',
  'Pilih server, lalu muat datanya': 'Choose a server, then load its data',
  'Seasible membaca daftar user dan database PostgreSQL serta MySQL/MariaDB dari server lewat Ansible. Tidak ada yang diubah saat membaca.':
    'Seasible reads the PostgreSQL and MySQL/MariaDB users and databases from the server via Ansible. Nothing is changed while reading.',
  'Gagal membaca server': 'Failed to read the server',
  'Coba lagi': 'Try again',
  'Pilih host': 'Choose host',
  'Memuat ulang...': 'Reloading...',
  'Dimuat {time}': 'Loaded {time}',
  'Pilih instance': 'Choose instance',
  '{engine} ini berjalan di container Docker': 'This {engine} runs in the Docker container',
  'di {host}.': 'on {host}.',
  'Operasi dijalankan lewat': 'Operations run through',
  'ke container itu saja, memakai login superuser dari environment container.':
    "into that container only, using the superuser login from the container's environment.",
  'Target berisi {n} host. Operasi seperti buat user dijalankan ke':
    'The target has {n} hosts. Operations such as creating users run on',
  'di target, bukan hanya host yang sedang ditampilkan.': 'in the target, not just the host shown.',
  '{host} tidak bisa dijangkau': '{host} is unreachable',
  '{engine} belum terpasang': '{engine} is not installed',
  'Tidak ditemukan di {host}, baik terpasang langsung maupun sebagai container Docker yang sedang berjalan. Pasang {engine} sekarang dengan pengaturan aman (hanya bisa diakses dari server itu sendiri), lalu data dimuat ulang otomatis.':
    'Not found on {host}, neither installed directly nor as a running Docker container. Install {engine} now with safe settings (reachable only from the server itself), and the data reloads automatically.',
  'Atur opsi di Paket': 'Set options in Packages',
  'Gagal membaca {engine}': 'Failed to read {engine}',
  'Operasi terakhir: {title}': 'Last operation: {title}',
  Berjalan: 'Running',
  'Pilih domain dulu.': 'Choose a domain first.'
}
