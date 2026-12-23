/** Terjemahan bahasa Inggris: pesan main process selain services dan provisioning. Lihat `core.ts` untuk aturan kunci. */
export const MAIN_SYSTEM: Record<string, string> = {
  'Seasible gagal dimulai': 'Seasible failed to start',
  /* Khusus macOS. */
  'Password dan token tersimpan tidak bisa dibuka karena akses ke Keychain ditolak. Buka ulang Seasible, lalu pilih Selalu Izinkan (Always Allow).':
    'Saved passwords and tokens cannot be opened because access to the Keychain was denied. Reopen Seasible, then choose Always Allow.',
  'Bila server ada di jaringan lokal, izinkan Seasible di System Settings > Privacy & Security > Local Network, lalu coba lagi.':
    'If the server is on your local network, allow Seasible in System Settings > Privacy & Security > Local Network, then try again.',
  'macOS belum mengizinkan Seasible berjalan saat login. Aktifkan di System Settings > General > Login Items.':
    'macOS has not allowed Seasible to open at login. Turn it on in System Settings > General > Login Items.',
  'Pemantauan server tetap aktif. Klik ikon Seasible di menu bar lalu pilih Keluar untuk menutup sepenuhnya.':
    'Server monitoring keeps running. Click the Seasible icon in the menu bar and choose Quit to close it completely.',
  /* Menu aplikasi di macOS. */
  'Tentang Seasible': 'About Seasible',
  'Sembunyikan Seasible': 'Hide Seasible',
  'Sembunyikan yang lain': 'Hide Others',
  'Tampilkan semua': 'Show All',
  Urungkan: 'Undo',
  'Kerjakan lagi': 'Redo',
  Potong: 'Cut',
  Jendela: 'Window',
  Kecilkan: 'Minimize',
  'Tutup jendela': 'Close Window',
  /* Pesan "Tanya AI" dari alert: tampil sebagai pesan pengguna, jadi ikut bahasa pilihan. */
  'Server {host} tidak bisa dihubungi dari aplikasi ({error}). Diagnosa penyebabnya dari sisi jaringan dan SSH, lalu sarankan langkah pemulihan.':
    'Server {host} cannot be reached from the app ({error}). Diagnose the cause on the network and SSH side, then suggest recovery steps.',
  'koneksi SSH gagal': 'SSH connection failed',
  'Disk {mount} di server {host} sudah {used}% terpakai. Cari apa yang paling memakan ruang (folder terbesar, log, journal, cache paket, image/volume Docker), lalu tawarkan pembersihan yang aman. Jangan hapus apa pun sebelum saya setujui.':
    'Disk {mount} on server {host} is {used}% full. Find what takes the most space (largest folders, logs, journal, package cache, Docker images/volumes), then offer a safe cleanup. Do not delete anything until I approve.',
  'RAM server {host} sudah {used}% terpakai. Cari proses yang paling banyak memakai memori, cek apakah ada kebocoran atau OOM di log, lalu sarankan perbaikannya.':
    'RAM on server {host} is {used}% used. Find the processes using the most memory, check the logs for leaks or OOM, then suggest a fix.',
  'Service {service} di server {host} dalam keadaan failed. Baca status dan log-nya (systemctl status, journalctl), temukan penyebabnya, lalu tawarkan perbaikan.':
    'Service {service} on server {host} has failed. Read its status and logs (systemctl status, journalctl), find the cause, then offer a fix.',
  /* ---------- Monitoring: alert ---------- */
  '{host} tidak bisa dihubungi': '{host} is unreachable',
  'Koneksi SSH gagal.': 'SSH connection failed.',
  'Disk {mount} di {host} {used}% terpakai': 'Disk {mount} on {host} is {used}% full',
  'Sisa {free} GB dari {total} GB.': '{free} GB free of {total} GB.',
  'RAM {host} {used}% terpakai': 'RAM on {host} is {used}% used',
  'Tersisa {free} MB.': '{free} MB free.',
  'Service {service} gagal di {host}': 'Service {service} failed on {host}',
  'systemd melaporkan service ini dalam keadaan failed.': 'systemd reports this service as failed.',

  /* ---------- Monitoring: Telegram ---------- */
  'Seasible: {n} masalah server baru': 'Seasible: {n} new server issues',
  'Seasible: masalah server': 'Seasible: server issue',
  '{n} masalah sudah pulih': '{n} issues recovered',
  'Sudah pulih': 'Recovered',
  'Buka Seasible untuk daftar lengkap.': 'Open Seasible for the full list.',
  'Format token bot tidak valid. Salin token dari @BotFather, misalnya 123456789:AA...':
    'Invalid bot token format. Copy the token from @BotFather, for example 123456789:AA...',
  'Tidak bisa menghubungi Telegram: {reason}': 'Could not reach Telegram: {reason}',
  'Token bot ditolak Telegram. Periksa lagi token dari @BotFather.':
    'Telegram rejected the bot token. Check the token from @BotFather again.',
  'Chat tidak ditemukan. Kirim pesan apa saja ke bot Anda dulu, lalu coba lagi.':
    'Chat not found. Send any message to your bot first, then try again.',
  'Bot diblokir di chat itu. Buka chat bot di Telegram lalu tekan Start/Unblock.':
    'The bot is blocked in that chat. Open the bot chat in Telegram and tap Start/Unblock.',
  'Telegram menolak: {description}': 'Telegram refused: {description}',

  /* ---------- Monitoring: diagnosa service ---------- */
  'Service ini mengambil berita Ubuntu untuk pesan saat login SSH. Biasanya gagal karena server tidak bisa menghubungi motd.ubuntu.com (DNS atau internet keluar diblokir) atau layanan beritanya sedang error. Aplikasi Anda tidak terpengaruh sama sekali.':
    'This service fetches Ubuntu news for the SSH login message. It usually fails because the server cannot reach motd.ubuntu.com (DNS or outbound internet is blocked) or the news service is down. Your apps are not affected at all.',
  'Service ini mengunduh daftar update paket secara otomatis. Biasanya gagal karena mirror atau internet sedang bermasalah, lalu dicoba lagi sendiri pada jadwal berikutnya.':
    'This service downloads package update lists automatically. It usually fails because the mirror or internet is having trouble, and it retries on its next schedule.',
  'Service ini memasang update keamanan otomatis. Biasanya gagal karena ada proses apt lain yang sedang berjalan, lalu dicoba lagi sendiri pada jadwal berikutnya.':
    'This service installs security updates automatically. It usually fails because another apt process is running, and it retries on its next schedule.',
  'Service ini mengecek update firmware. Di VPS tidak ada firmware yang bisa di-update, jadi aman diabaikan.':
    'This service checks for firmware updates. A VPS has no firmware to update, so it is safe to ignore.',
  'Service ini menyimpan cache info Ubuntu Pro (ESM). Gagal tidak memengaruhi server.':
    'This service caches Ubuntu Pro (ESM) info. Its failure does not affect the server.',
  'Service ini mengecek status Ubuntu Pro. Gagal tidak memengaruhi server.':
    'This service checks Ubuntu Pro status. Its failure does not affect the server.',
  'Service ini menunggu semua kartu jaringan online saat boot. Gagal bila ada interface yang memang tidak dipakai; koneksi server tetap normal.':
    'This service waits for all network interfaces to come online at boot. It fails when an interface is unused; the server connection stays normal.',
  'Service ini memperbarui indeks halaman manual (man). Tidak penting untuk server.':
    'This service updates the manual page (man) index. Not important for a server.',
  'Service ini membersihkan snapshot pemeriksaan disk. Tidak penting.':
    'This service cleans up disk check snapshots. Not important.',
  'Service ini mencadangkan database paket harian. Tidak penting.':
    'This service backs up the package database daily. Not important.',
  'Service ini mengatur layar boot grafis. Tidak dipakai di server.':
    'This service manages the graphical boot screen. Not used on servers.',
  'proses lain': 'another process',
  '{name} sekarang sudah berjalan normal. Status gagal berasal dari percobaan sebelumnya.':
    '{name} is now running normally. The failed status is from an earlier attempt.',
  'Hapus status gagal': 'Clear failed status',
  'Hanya membersihkan catatan gagal lama.': 'Only clears the old failure record.',
  'Matikan & abaikan': 'Disable & ignore',
  'Matikan {timer} supaya tidak gagal lagi, lalu hapus status gagalnya.':
    'Disable {timer} so it stops failing, then clear its failed status.',
  Abaikan: 'Ignore',
  'Hapus status gagalnya. Service ini akan dicoba lagi sendiri sesuai jadwal.':
    'Clear its failed status. This service retries on its own schedule.',
  'IPv6 dimatikan di server ini, tetapi konfigurasi {name} masih mendengarkan alamat IPv6{listen}. Jadikan baris "listen [::]:..." sebagai komentar (atau aktifkan lagi IPv6), lalu jalankan {name} lagi. Minta Asisten AI bila ingin dikerjakan otomatis.':
    'IPv6 is disabled on this server, but the {name} configuration still listens on an IPv6 address{listen}. Comment out the "listen [::]:..." line (or re-enable IPv6), then start {name} again. Ask the AI assistant to do it automatically.',
  'Konfigurasi {name} salah, jadi {name} menolak menyala. Perbaiki baris yang disebut di bawah (file dan nomor barisnya tertulis di pesan), lalu jalankan lagi.':
    'The {name} configuration is invalid, so {name} refuses to start. Fix the line mentioned below (the file and line number are in the message), then start it again.',
  '{name} gagal karena port {port} sedang dipakai saat itu. Sekarang port {port} sudah kosong, jadi {name} bisa dijalankan lagi.':
    '{name} failed because port {port} was in use at the time. Port {port} is free now, so {name} can be started again.',
  'Jalankan {name}': 'Start {name}',
  'Port sudah bebas.': 'The port is free.',
  'container Docker': 'a Docker container',
  'Port {port} sudah dipakai {who}, jadi {name} tidak bisa menyala di port yang sama.':
    'Port {port} is already used by {who}, so {name} cannot start on the same port.',
  'Biasanya {holder} ikut terpasang tanpa sengaja. Matikan {holder} bila memang {name} yang dipakai.':
    '{holder} is usually installed by accident. Disable {holder} if {name} is the one you use.',
  'Ubah port container itu (tab Docker), atau ubah port {name}.':
    'Change that container port (Docker tab), or change the {name} port.',
  'Ubah port salah satunya, atau hentikan {process} bila tidak dipakai.':
    'Change the port of one of them, or stop {process} if it is not used.',
  'Matikan {holder}, jalankan {name}': 'Disable {holder}, start {name}',
  '{holder} dihentikan dan tidak dinyalakan lagi saat boot, lalu {name} dijalankan.':
    '{holder} is stopped and no longer started at boot, then {name} is started.',
  '{name} dihentikan kernel karena RAM server habis. Kurangi aplikasi lain, tambah swap, atau upgrade RAM.':
    'The kernel stopped {name} because the server ran out of RAM. Reduce other apps, add swap, or upgrade RAM.',
  'Jalankan lagi {name}': 'Start {name} again',
  'Menyalakan ulang service.': 'Restarts the service.',
  '{name} tidak punya izin membaca atau menulis file yang dibutuhkan (permission denied). Cek pemilik dan izin file yang disebut di log.':
    '{name} lacks permission to read or write a file it needs (permission denied). Check the owner and permissions of the file named in the log.',
  'Ada file atau program yang dibutuhkan {name} tetapi tidak ada. Biasanya paket belum lengkap atau path di konfigurasi salah.':
    'A file or program that {name} needs is missing. Usually a package is incomplete or a path in the configuration is wrong.',
  '{name} gagal membaca sertifikat SSL/TLS. Cek path dan masa berlaku sertifikat.':
    '{name} failed to read the SSL/TLS certificate. Check the certificate path and expiry.',
  '{name} terlalu lama menyala sehingga dihentikan systemd (timeout).':
    '{name} took too long to start, so systemd stopped it (timeout).',
  '{name} crash berulang kali sehingga systemd berhenti mencoba. Penyebab aslinya ada di log di bawah.':
    '{name} crashed repeatedly, so systemd stopped trying. The root cause is in the log below.',
  '{name} sudah tidak terpasang, tetapi status gagalnya masih tercatat.':
    '{name} is no longer installed, but its failed status is still recorded.',
  '{name} berhenti dengan error (kode {code}). Penjelasannya ada di log di bawah.':
    '{name} exited with an error (code {code}). Details are in the log below.',
  '{name} berhenti dengan error. Penjelasannya ada di log di bawah.':
    '{name} exited with an error. Details are in the log below.',
  'Service sudah tidak ada.': 'The service no longer exists.',
  'Coba jalankan lagi': 'Try starting again',
  'Menyalakan ulang service. Bila penyebabnya belum diperbaiki, akan gagal lagi.':
    'Restarts the service. If the cause is not fixed yet, it will fail again.',
  'Jawaban host tidak lengkap. Apakah host ini Linux?':
    'The host reply was incomplete. Is this host running Linux?',

  /* ---------- Monitoring: analisa disk ---------- */
  'Journal systemd': 'systemd journal',
  'Log sistem dari journald. Aman dipangkas ke 200 MB; log terbaru tetap ada.':
    'System logs from journald. Safe to trim to 200 MB; the latest logs are kept.',
  'Log lain di /var/log': 'Other logs in /var/log',
  'Log aplikasi dan sistem selain journal. Log hasil rotasi lama (.gz, .1) aman dihapus; cek juga file besar di daftar file terbesar.':
    'App and system logs other than the journal. Old rotated logs (.gz, .1) are safe to delete; also check big files in the largest files list.',
  'Cache paket apt': 'apt package cache',
  'File .deb yang sudah terpasang. Aman dihapus, akan diunduh lagi bila perlu.':
    'Already installed .deb files. Safe to delete; they are downloaded again when needed.',
  'Image, container, volume, dan cache build. Image tanpa tag dan cache build aman dibersihkan; container dan volume tidak disentuh.':
    'Images, containers, volumes, and build cache. Untagged images and build cache are safe to clean; containers and volumes are not touched.',
  'Data runtime container (dipakai Docker atau Kubernetes).':
    'Container runtime data (used by Docker or Kubernetes).',
  'Snap menyimpan beberapa revisi lama tiap aplikasi. Revisi yang nonaktif aman dihapus.':
    'Snap keeps several old revisions of each app. Disabled revisions are safe to delete.',
  'Laporan crash': 'Crash reports',
  'Dump aplikasi yang crash. Aman dihapus setelah tidak diperlukan untuk diagnosa.':
    'Dumps of crashed apps. Safe to delete once no longer needed for diagnosis.',
  'Core dump systemd': 'systemd core dumps',
  'Dump memori proses yang crash. Aman dihapus.':
    'Memory dumps of crashed processes. Safe to delete.',
  'File sementara /tmp': 'Temporary files in /tmp',
  'Dibersihkan otomatis saat reboot.': 'Cleaned automatically on reboot.',
  'File sementara /var/tmp': 'Temporary files in /var/tmp',
  'Tidak hilang saat reboot. Periksa isinya sebelum menghapus.':
    'Kept across reboots. Check the contents before deleting.',
  'Data MySQL/MariaDB': 'MySQL/MariaDB data',
  'Isi database. Jangan dihapus; cek binlog lama bila sangat besar.':
    'Database contents. Do not delete; check old binlogs if it is very large.',
  'Data PostgreSQL': 'PostgreSQL data',
  'Isi database. Jangan dihapus; cek WAL atau database yang tidak dipakai.':
    'Database contents. Do not delete; check WAL or unused databases.',
  'Backup sistem': 'System backups',
  'Cadangan bawaan Debian/Ubuntu, biasanya kecil.':
    'Built-in Debian/Ubuntu backups, usually small.',
  'Cache user root': 'root user cache',
  'Cache pip, npm, dan lainnya.': 'pip, npm, and other caches.',
  'Cache user di /home': 'User caches in /home',
  'Jumlah folder ~/.cache semua user (pip, npm, browser, dan lainnya).':
    'Total of every user ~/.cache folder (pip, npm, browsers, and more).',
  'Tempat sampah': 'Trash',
  'File yang "dihapus" lewat desktop masih memakan disk sampai sampah dikosongkan.':
    'Files "deleted" from a desktop still use disk space until the trash is emptied.',
  'Ruang swap yang dialokasikan. Normal, bukan sampah.': 'Allocated swap space. Normal, not junk.',
  'Pangkas journal ke 200 MB': 'Trim the journal to 200 MB',
  'Hapus log hasil rotasi lama': 'Delete old rotated logs',
  'Kosongkan cache apt': 'Empty the apt cache',
  'Hapus image tanpa tag dan cache build Docker': 'Delete untagged images and Docker build cache',
  'Hapus revisi snap yang nonaktif': 'Delete disabled snap revisions',
  'Hapus laporan crash dan core dump': 'Delete crash reports and core dumps',
  'Hapus kernel lama dan paket yang tidak dipakai': 'Remove old kernels and unused packages',

  /* ---------- SSH ---------- */
  'koneksi ditolak, port SSH tertutup atau salah':
    'connection refused, the SSH port is closed or wrong',
  'alamat tidak ditemukan': 'address not found',
  'host tidak terjangkau dari jaringan ini': 'host is unreachable from this network',
  'koneksi ditutup server sebelum login selesai':
    'the server closed the connection before login finished',
  'waktu habis. Biasanya sementara, coba lagi sebentar. Bila sering terjadi, host mati, port SSH diblokir firewall, atau IP Anda dibatasi sementara (ufw limit / fail2ban) karena terlalu banyak koneksi':
    'timed out. Usually temporary, try again shortly. If it happens often, the host is down, the SSH port is blocked by a firewall, or your IP is temporarily limited (ufw limit / fail2ban) for too many connections',
  'Periksa user SSH dan private key.': 'Check the SSH user and private key.',
  'Periksa user dan password SSH. Bila keduanya benar, server mungkin menolak login password (PasswordAuthentication no di /etc/ssh/sshd_config); pakai SSH key.':
    'Check the SSH user and password. If both are correct, the server may reject password logins (PasswordAuthentication no in /etc/ssh/sshd_config); use an SSH key.',
  'Key dan password sama-sama ditolak. Periksa user SSH, private key, dan password.':
    'Both the key and the password were rejected. Check the SSH user, private key, and password.',
  'login ditolak.': 'login rejected.',
  'Host ini belum memakai private key, dan tidak ada key default (id_ed25519, id_rsa) atau ssh-agent di komputer ini. Pilih private key, atau login dengan password, lewat Edit host.':
    'This host has no private key, and this computer has no default key (id_ed25519, id_rsa) or ssh-agent. Choose a private key, or log in with a password, via Edit host.',
  'Host ini login dengan password, tetapi password SSH belum diisi. Isi lewat Edit host.':
    'This host logs in with a password, but the SSH password is not set. Enter it via Edit host.',
  'Host ini belum memilih private key, jadi Seasible memakai key default {name}, yang dikunci passphrase.':
    'This host has no private key selected, so Seasible uses the default key {name}, which is locked with a passphrase.',
  'Server menolak menjalankan perintah lewat SSH. Biasanya akun ini dibatasi (ForceCommand, git-shell/rbash, atau khusus SFTP). Pakai user lain yang punya shell biasa, atau cek /etc/ssh/sshd_config di server.':
    'The server refused to run commands over SSH. This account is usually restricted (ForceCommand, git-shell/rbash, or SFTP only). Use another user with a normal shell, or check /etc/ssh/sshd_config on the server.',
  'Waktu habis menunggu jawaban host.': 'Timed out waiting for the host to reply.',
  'Server tidak menjawab perintah pemeriksaan.': 'The server did not answer the check command.',
  'Login berhasil sebagai {user}.': 'Logged in as {user}.',
  'Login berhasil.': 'Logged in.',
  'Password root untuk su tidak diuji di sini; dipakai saat perintah root dijalankan.':
    'The root password for su is not tested here; it is used when root commands run.',
  'Isi password root supaya Seasible bisa menjadi root lewat su.':
    'Enter the root password so Seasible can become root with su.',
  'Akses root siap.': 'Root access is ready.',
  'User ini tidak punya sudo; pilih "su ke root" dan isi password root bila butuh akses root.':
    'This user has no sudo; choose "su to root" and enter the root password if you need root access.',
  'Password sudo cocok, akses root siap.': 'The sudo password is correct, root access is ready.',
  'Tetapi sudo menolak password yang diisi: password salah, atau user ini tidak punya hak sudo.':
    'But sudo rejected the password: either it is wrong, or this user has no sudo rights.',
  'Sudo meminta password; isi password sudo supaya perintah root bisa jalan.':
    'sudo asks for a password; enter the sudo password so root commands can run.',
  'Isi alamat host dulu.': 'Enter the host address first.',
  'Alamat host tidak boleh mengandung spasi.': 'The host address cannot contain spaces.',
  'Port harus di antara 1 dan 65535.': 'The port must be between 1 and 65535.',
  'Isi passphrase di Inventory, menu Edit host.':
    'Enter the passphrase in Inventory, menu Edit host.',
  'Isi passphrase key di Settings, bagian control node.':
    'Enter the key passphrase in Settings, control node section.',
  'Private key tidak bisa dibaca: {path}': 'Could not read the private key: {path}',
  'File {name} adalah public key. Pilih file private key-nya.':
    '{name} is a public key. Choose its private key file.',
  'File {name} bukan private key.': '{name} is not a private key.',
  'Key {name} tidak memakai passphrase. Kosongkan kolom passphrase.':
    'Key {name} has no passphrase. Leave the passphrase field empty.',
  'Passphrase untuk key {name} salah.': 'Wrong passphrase for key {name}.',
  'Key {name} memakai passphrase.': 'Key {name} is protected by a passphrase.',
  'Passphrase salah.': 'Wrong passphrase.',
  'Format private key rusak.': 'The private key format is corrupt.',
  'Cipher key "{cipher}" belum didukung. Ubah passphrase key dengan: ssh-keygen -p -Z aes256-ctr -f <key>':
    'Key cipher "{cipher}" is not supported yet. Change the key passphrase with: ssh-keygen -p -Z aes256-ctr -f <key>',
  'KDF key "{kdf}" belum didukung.': 'Key KDF "{kdf}" is not supported yet.',
  'Gagal menurunkan kunci dari passphrase.': 'Failed to derive the key from the passphrase.',
  'File .ppk tidak valid: {detail}.': 'Invalid .ppk file: {detail}.',
  'jumlah baris {name} salah': 'wrong {name} line count',
  'ini format PuTTY lama (versi 1). Buka di PuTTYgen lalu simpan ulang dengan Save private key':
    'this is the old PuTTY format (version 1). Open it in PuTTYgen and save it again with Save private key',
  'versi tidak dikenal': 'unknown version',
  'bagian key tidak lengkap': 'key sections are incomplete',
  'enkripsi "{encryption}" tidak didukung': 'encryption "{encryption}" is not supported',
  'derivasi kunci "{type}" tidak didukung': 'key derivation "{type}" is not supported',
  'parameter Argon2 rusak': 'Argon2 parameters are corrupt',
  'parameter Argon2 terlalu besar': 'Argon2 parameters are too large',
  'isi key terpotong': 'key data is truncated',
  'jenis key tidak cocok': 'key type does not match',
  'key ed25519 rusak': 'ed25519 key is corrupt',
  'Jenis key {type} tidak didukung OpenSSH maupun Ansible. Buat key baru jenis ed25519 atau RSA.':
    'Key type {type} is not supported by OpenSSH or Ansible. Create a new ed25519 or RSA key.',
  'panjang data terenkripsi salah': 'encrypted data length is wrong',
  'isi key rusak atau sudah diubah (MAC tidak cocok)':
    'key data is corrupt or was modified (MAC mismatch)',
  'Host key {name} ditandai @revoked di known_hosts. Koneksi ditolak.':
    'Host key {name} is marked @revoked in known_hosts. Connection refused.',
  'Host key {name} tidak cocok dengan ~/.ssh/known_hosts (sekarang {fingerprint}). Bisa jadi server diinstal ulang, atau koneksi disadap. Bila yakin aman, jalankan: ssh-keygen -R "{name}"':
    'Host key {name} does not match ~/.ssh/known_hosts (now {fingerprint}). The server may have been reinstalled, or the connection is being intercepted. If you are sure it is safe, run: ssh-keygen -R "{name}"',
  'Host key {name} berubah (dulu {old}, sekarang {fingerprint}). Bisa jadi server diinstal ulang, atau koneksi disadap. Bila yakin aman, lupakan fingerprint lama di halaman Monitoring.':
    'Host key {name} changed (was {old}, now {fingerprint}). The server may have been reinstalled, or the connection is being intercepted. If you are sure it is safe, forget the old fingerprint on the Monitoring page.',
  'Host tidak ditemukan. Mungkin sudah dihapus dari Inventory.':
    'Host not found. It may have been removed from Inventory.',
  'Host {name} sedang nonaktif. Aktifkan dulu di Inventory.':
    'Host {name} is disabled. Enable it in Inventory first.',

  /* ---------- Ansible executor ---------- */
  'Host yang login dengan password butuh sshpass di mesin yang menjalankan Ansible. Pasang sekali dengan: sudo apt install -y sshpass (atau klik Pasang Ansible di Settings, yang kini ikut memasang sshpass).':
    'Hosts that log in with a password need sshpass on the machine running Ansible. Install it once with: sudo apt install -y sshpass (or click Install Ansible in Settings, which now installs sshpass too).',
  'Gagal terhubung: {error}': 'Connection failed: {error}',
  'Terhubung, tetapi control node tidak menjawab dalam {seconds} detik. Periksa apakah login shell user ini meminta input.':
    'Connected, but the control node did not answer within {seconds} seconds. Check whether this user login shell asks for input.',
  'Terhubung, tetapi ansible-playbook tidak ditemukan. Pasang Ansible di mesin tersebut.':
    'Connected, but ansible-playbook was not found. Install Ansible on that machine.',
  'Terhubung dan Ansible siap dipakai.': 'Connected and Ansible is ready.',
  'Ansible terpasang ({version}).': 'Ansible installed ({version}).',
  'Ansible terpasang.': 'Ansible installed.',
  'Sudo di control node meminta password. Isi password sudo di host inventory yang dipakai sebagai control node (Inventory, Edit host), lalu coba lagi. Atau masuk ke control node dan jalankan: sudo apt install -y ansible':
    'sudo on the control node asks for a password. Enter the sudo password on the inventory host used as the control node (Inventory, Edit host), then try again. Or log in to the control node and run: sudo apt install -y ansible',
  'Password sudo control node salah. Perbarui di Inventory, Edit host, lalu coba lagi.':
    'The control node sudo password is wrong. Update it in Inventory, Edit host, then try again.',
  'Package manager tidak dikenali. Pasang Ansible manual di control node.':
    'Unknown package manager. Install Ansible manually on the control node.',
  'Pemasangan Ansible gagal. Lihat output di bawah.':
    'Ansible install failed. See the output below.',
  'Memasang sshpass untuk login SSH dengan password...':
    'Installing sshpass for SSH password logins...',
  'sshpass terpasang.': 'sshpass installed.',
  'sshpass gagal dipasang otomatis.': 'sshpass could not be installed automatically.',
  'Gagal menyiapkan folder kerja: {output}': 'Failed to prepare the work folder: {output}',
  'Gagal mengunggah {path}: {output}': 'Failed to upload {path}: {output}',
  'Mode langsung siap. Seasible terhubung dari komputer ini ke tiap server lewat SSH; Ansible dipasang otomatis di server saat run pertama.':
    'Direct mode is ready. Seasible connects from this computer to each server over SSH; Ansible is installed on the server automatically on the first run.',
  'Pada mode langsung, Ansible dipasang otomatis di tiap server saat run pertama.':
    'In direct mode, Ansible is installed on each server automatically on the first run.',
  'Tidak ada host di inventory yang cocok dengan target "{target}".':
    'No inventory host matches the target "{target}".',
  'semua host': 'all hosts',
  'Ansible belum ada di {host}. Memasang otomatis, hanya sekali (1-3 menit)...':
    'Ansible is not on {host} yet. Installing automatically, only once (1-3 minutes)...',
  'Ansible terpasang di {host}.': 'Ansible installed on {host}.',
  'butuh akses root, tetapi sudo meminta password. Isi password sudo (atau pilih "su ke root" dan isi password root) di Inventory, Edit host.':
    'root access is needed, but sudo asks for a password. Enter the sudo password (or choose "su to root" and enter the root password) in Inventory, Edit host.',
  'package manager server tidak dikenali. Pasang Ansible manual lewat menu Terminal.':
    'the server package manager is not recognized. Install Ansible manually from the Terminal menu.',
  'password sudo yang tersimpan salah. Perbarui di Inventory, Edit host.':
    'the saved sudo password is wrong. Update it in Inventory, Edit host.',
  'password root salah atau su ditolak. Periksa password root di Inventory, Edit host.':
    'the root password is wrong or su was refused. Check the root password in Inventory, Edit host.',
  'lihat output di atas.': 'see the output above.',
  'Ansible gagal dipasang: {reason}': 'Ansible install failed: {reason}',
  'Sesi ini tidak mendukung su.': 'This session does not support su.',
  'Host dan username control node belum diisi di Settings.':
    'The control node host and username are not set in Settings.',
  'Password SSH belum disimpan di Settings.': 'The SSH password is not saved in Settings.',
  'SSH agent tidak ditemukan. Di Windows, nyalakan service "OpenSSH Authentication Agent".':
    'SSH agent not found. On Windows, start the "OpenSSH Authentication Agent" service.',
  'Playbook belum dijalankan dan host target belum dihubungi. Perbaiki atau ganti "Host control node" di Settings, atau ubah Mode ke "Langsung ke server".':
    'The playbook was not run and the target hosts were not contacted. Fix or change "Control node host" in Settings, or switch Mode to "Direct to servers".',
  'Mode WSL hanya tersedia di Windows.': 'WSL mode is only available on Windows.',
  'wsl.exe tidak bisa dijalankan: {error}': 'Could not run wsl.exe: {error}',

  /* ---------- Database ---------- */
  'Nama container tidak valid.': 'Invalid container name.',
  'Login root ditolak. Password root tidak ada di environment container (MYSQL_ROOT_PASSWORD / MARIADB_ROOT_PASSWORD), misalnya karena memakai RANDOM_ROOT_PASSWORD atau sudah diganti setelah container dibuat.':
    'Root login rejected. The root password is not in the container environment (MYSQL_ROOT_PASSWORD / MARIADB_ROOT_PASSWORD), for example because RANDOM_ROOT_PASSWORD is used or it was changed after the container was created.',
  'Login superuser ditolak. Password di environment container (POSTGRES_PASSWORD) tidak cocok, biasanya karena password sudah diganti setelah volume dibuat.':
    'Superuser login rejected. The password in the container environment (POSTGRES_PASSWORD) does not match, usually because it was changed after the volume was created.',
  'User di environment container (POSTGRES_USER) bukan superuser, jadi daftar user tidak bisa dibaca.':
    'The user in the container environment (POSTGRES_USER) is not a superuser, so the user list cannot be read.',
  'Klien {client} tidak ada di image container ini.':
    'The {client} client is not in this container image.',
  'Gagal membaca database di container.': 'Failed to read the database in the container.',
  'Port dan akses database di container diatur oleh Docker (opsi ports di docker compose atau -p di docker run), bukan dari sini.':
    'Database port and access in a container are set by Docker (the ports option in docker compose or -p in docker run), not from here.',
  'Port dan akses database di container diatur oleh Docker (ports di docker compose atau -p di docker run).':
    'Database port and access in a container are set by Docker (ports in docker compose or -p in docker run).',
  'Nama user': 'User name',
  'Nama database': 'Database name',
  'Pemilik database': 'Database owner',
  '{label} tidak valid. Gunakan huruf kecil, angka, atau _, diawali huruf atau _, maksimal 32 karakter.':
    '{label} is invalid. Use lowercase letters, digits, or _, starting with a letter or _, up to 32 characters.',
  '{label} tidak valid. Gunakan huruf kecil, angka, atau _, diawali huruf atau _, maksimal 63 karakter.':
    '{label} is invalid. Use lowercase letters, digits, or _, starting with a letter or _, up to 63 characters.',
  'User sistem "{name}" tidak boleh diubah dari sini.':
    'System user "{name}" cannot be changed from here.',
  'Database sistem "{name}" tidak boleh diubah atau dihapus dari sini.':
    'System database "{name}" cannot be changed or deleted from here.',
  'Host MySQL tidak valid. Contoh: localhost, %, atau 10.0.0.%.':
    'Invalid MySQL host. Examples: localhost, %, or 10.0.0.%.',
  'Password tidak boleh berisi baris baru.': 'The password cannot contain line breaks.',
  'Password minimal 8 karakter.': 'The password must be at least 8 characters.',
  'Password maksimal 128 karakter.': 'The password can be at most 128 characters.',
  'Pilih engine database yang valid.': 'Choose a valid database engine.',
  'Target tidak boleh berisi baris baru.': 'The target cannot contain line breaks.',
  'Target terlalu panjang.': 'The target is too long.',
  'Port harus angka 1–65535.': 'The port must be a number from 1 to 65535.',
  'Port 22 dipakai SSH. Pilih port lain.': 'Port 22 is used by SSH. Choose another port.',
  'Isi alamat IP atau CIDR, misalnya 203.0.113.5 atau 10.0.0.0/24.':
    'Enter an IP address or CIDR, for example 203.0.113.5 or 10.0.0.0/24.',
  'Pilih akses yang valid.': 'Choose a valid access option.',
  'Pilih hak akses yang valid.': 'Choose a valid privilege.',
  'Nama "{name}" dipakai user sistem.': 'The name "{name}" is used by a system user.',
  'Operasi database tidak dikenal.': 'Unknown database operation.',
  'Operasi di container hanya untuk satu host. Pilih host-nya dulu.':
    'Container operations are for a single host only. Choose the host first.',
  'Gagal membaca database.': 'Failed to read the database.',
  'Output database tidak bisa dibaca.': 'The database output could not be read.',
  'Output database di container tidak bisa dibaca.':
    'The container database output could not be read.',
  'Host tidak bisa dijangkau.': 'The host is unreachable.',
  'Gagal membaca host.': 'Failed to read the host.',
  'User {user} tidak ditemukan.': 'User {user} not found.',

  /* ---------- Clone server ---------- */
  'menghapus folder sistem': 'deleting system folders',
  'mengubah disk': 'changing disks',
  'menulis langsung ke disk': 'writing directly to a disk',
  'mematikan atau me-reboot server': 'shutting down or rebooting the server',
  'mengubah akses SSH': 'changing SSH access',
  'mengganggu layanan SSH': 'disrupting the SSH service',
  'mematikan firewall atau menutup SSH': 'disabling the firewall or closing SSH',
  'mengosongkan firewall': 'flushing the firewall',
  'mengganti password': 'changing passwords',
  'menghapus user': 'deleting a user',
  'mengubah jaringan, hostname, atau mount': 'changing network, hostname, or mounts',
  'fork bomb': 'fork bomb',
  'mengubah izin seluruh sistem': 'changing permissions on the whole system',
  'menghapus data Docker': 'deleting Docker data',
  'menghapus database': 'deleting a database',
  'Jawaban AI tidak berisi JSON yang valid.': 'The AI reply did not contain valid JSON.',
  'Perintah AI': 'AI command',
  'Butuh akses root. Login sebagai root, atur sudo tanpa password, atau simpan password sudo di Edit host.':
    'Root access required. Log in as root, set up passwordless sudo, or save the sudo password in Edit host.',
  'Dibatalkan.': 'Cancelled.',
  'Waktu habis menunggu server.': 'Timed out waiting for the server.',
  'Koneksi macet: tidak ada data bergerak.': 'Connection stalled: no data is moving.',
  'Zona waktu dan swap': 'Time zone and swap',
  'zona waktu {timezone}': 'time zone {timezone}',
  'Pengaturan dasar sistem': 'Basic system settings',
  'Repository APT tambahan': 'Extra APT repositories',
  'Kunci repository': 'Repository keys',
  'Paket yang dipasang': 'Installed packages',
  '{n} paket': '{n} packages',
  'Paket Snap': 'Snap packages',
  'User Linux, password, dan SSH key': 'Linux users, passwords, and SSH keys',
  'Konfigurasi layanan (/etc)': 'Service configuration (/etc)',
  '{n} file konfigurasi yang diubah': '{n} modified config files',
  'Konfigurasi SSH, jaringan, hostname, dan fstab sengaja tidak disalin.':
    'SSH, network, hostname, and fstab configuration are deliberately not copied.',
  'Service, timer, dan cron job': 'Services, timers, and cron jobs',
  '{n} unit buatan sendiri': '{n} custom units',
  '{n} service aktif': '{n} enabled services',
  "Sertifikat SSL (Let's Encrypt)": "SSL certificates (Let's Encrypt)",
  'Aturan firewall (UFW)': 'Firewall rules (UFW)',
  '{n} aturan, aktif': '{n} rules, active',
  '{n} aturan, tidak aktif': '{n} rules, inactive',
  'Port SSH server baru selalu dibuka lebih dulu supaya akses tidak terkunci.':
    'The SSH port on the new server is always opened first so access is never locked out.',
  'Disk terpisah (mount)': 'Separate disk (mount)',
  'Folder di luar standar': 'Non-standard folder',
  'Folder ini disk terpisah di server lama. Di server baru isinya masuk ke disk utama.':
    'This folder is a separate disk on the old server. On the new server its contents go to the main disk.',
  'hanya user dan database bawaan': 'only built-in users and databases',
  'semua user dan password ikut': 'all users and passwords included',
  'tidak ada database aplikasi': 'no app databases',
  'user dan hak akses ikut': 'users and privileges included',
  'Docker: project compose dan volume': 'Docker: compose projects and volumes',
  '{n} project': '{n} projects',
  '{n} volume': '{n} volumes',
  '{n} container': '{n} containers',
  '{n} container dibuat tanpa compose ({names}): volumenya ikut disalin, tetapi containernya perlu dibuat ulang dengan docker run.':
    '{n} containers were created without compose ({names}): their volumes are copied, but the containers must be recreated with docker run.',
  'Container {name} ({image}) dibuat tanpa docker compose. Buat ulang dengan perintah docker run yang sama di server baru.':
    'Container {name} ({image}) was created without docker compose. Recreate it with the same docker run command on the new server.',
  'PM2 dipakai di {homes}: daftar proses dipulihkan otomatis (pm2 resurrect) bila folder home ikut disalin.':
    'PM2 is used in {homes}: the process list is restored automatically (pm2 resurrect) if the home folder is copied.',
  '{path} adalah disk terpisah di server lama. Tambahkan disk serupa di server baru bila datanya besar.':
    '{path} is a separate disk on the old server. Add a similar disk to the new server if the data is large.',
  'Alamat IP berubah: arahkan DNS domain ke IP server baru setelah clone selesai dan dicek.':
    'The IP address changes: point domain DNS to the new server IP after the clone is done and checked.',
  'Website dan aplikasi web': 'Websites and web apps',
  'Data layanan': 'Service data',
  'Aplikasi yang dipasang manual': 'Manually installed apps',
  'Program dan skrip buatan sendiri (/usr/local/bin, npm global)':
    'Custom programs and scripts (/usr/local/bin, global npm)',
  'Home root: skrip, .env, kredensial Docker, project':
    'root home: scripts, .env, Docker credentials, projects',
  'Home semua user: project, .env, nvm, PM2': 'All user homes: projects, .env, nvm, PM2',

  /* ---------- Cloudflare API ---------- */
  'Account › Cloudflare Tunnel › Edit, Zone › DNS › Edit, dan Zone › Zone › Read':
    'Account › Cloudflare Tunnel › Edit, Zone › DNS › Edit, and Zone › Zone › Read',
  'waktu habis': 'timed out',
  'tidak terhubung': 'not connected',
  'Tidak bisa menghubungi api.cloudflare.com ({reason}). Periksa koneksi internet komputer ini.':
    'Could not reach api.cloudflare.com ({reason}). Check this computer internet connection.',
  'Tidak bisa menghubungi api.cloudflare.com. Periksa koneksi internet komputer ini.':
    'Could not reach api.cloudflare.com. Check this computer internet connection.',
  'Buka dash.cloudflare.com › My Profile › API Tokens › Edit pada token ini':
    'Open dash.cloudflare.com › My Profile › API Tokens › Edit on this token',
  'Detail: {detail}': 'Details: {detail}',
  'Token tidak punya akses untuk {what}. {edit}: pastikan izinnya {permissions}, dan Account Resources mencakup akun Anda.':
    'The token has no access to {what}. {edit}: make sure its permissions are {permissions}, and that Account Resources includes your account.',
  'Token belum punya izin untuk {what}. {edit}, tambahkan izin itu, lalu simpan (tokennya tetap sama). Izin lengkap untuk Seasible: {permissions}.':
    'The token does not have permission for {what} yet. {edit}, add that permission, then save (the token stays the same). Full permissions for Seasible: {permissions}.',
  'Token Cloudflare ditolak. Pastikan token disalin lengkap dan belum dicabut.':
    'Cloudflare rejected the token. Make sure it was copied completely and has not been revoked.',
  'Terlalu banyak permintaan ke Cloudflare. Tunggu sebentar lalu coba lagi.':
    'Too many requests to Cloudflare. Wait a moment, then try again.',
  'Server Cloudflare sedang bermasalah ({status}). Coba lagi nanti.':
    'Cloudflare servers are having problems ({status}). Try again later.',
  'Cloudflare menolak permintaan {what}.': 'Cloudflare refused the {what} request.',
  'Layanan tidak valid. Isi port (3000) atau alamat lengkap seperti http://localhost:3000, https://localhost:8443, atau ssh://localhost:22.':
    'Invalid service. Enter a port (3000) or a full address such as http://localhost:3000, https://localhost:8443, or ssh://localhost:22.',
  'Subdomain hanya boleh berisi huruf, angka, dan tanda minus, misalnya "app".':
    'A subdomain can only contain letters, digits, and hyphens, for example "app".',

  /* ---------- Workflow ---------- */
  'Tambahkan node Server sebagai titik awal workflow.':
    'Add a Server node as the starting point of the workflow.',
  'Jalur yang dipilih sudah tidak ada di canvas.': 'The selected path is no longer on the canvas.',
  'Ada sambungan ke node yang sudah dihapus.': 'A connection points to a deleted node.',
  'Node Server tidak boleh menerima sambungan masuk.':
    'A Server node cannot have incoming connections.',
  'Server "{name}" belum tersambung ke langkah apa pun.':
    'Server "{name}" is not connected to any step yet.',
  'Workflow memiliki sambungan melingkar.': 'The workflow has a circular connection.',
  'Node "{name}" tidak valid.': 'Node "{name}" is invalid.',
  'Node "{name}" belum tersambung ke node Server.':
    'Node "{name}" is not connected to a Server node yet.',

  /* ---------- IPC, dialog file, update, cadangan ---------- */
  'Isi token bot Telegram dulu.': 'Enter the Telegram bot token first.',
  'Isi chat ID dulu, atau tekan "Cari chat" setelah mengirim pesan ke bot.':
    'Enter the chat ID first, or press "Find chat" after sending a message to the bot.',
  'Seasible terhubung. Notifikasi server akan dikirim ke chat ini.':
    'Seasible is connected. Server alerts will be sent to this chat.',
  'Konfigurasi Seasible': 'Seasible configuration',
  'Ekspor konfigurasi': 'Export configuration',
  'Impor konfigurasi': 'Import configuration',
  'Pilih private key': 'Choose private key',
  'Semua file': 'All files',
  'Key PuTTY (.ppk)': 'PuTTY key (.ppk)',
  'Key PEM (.pem, .key)': 'PEM key (.pem, .key)',
  'Gagal membuka file: {error}': 'Could not open the file: {error}',
  'Simpan dokumen': 'Save document',
  'Percakapan tidak valid.': 'Invalid conversation.',
  'Data skill tidak valid.': 'Invalid skill data.',
  'Catatan tidak valid.': 'Invalid note.',
  'Data record tidak valid.': 'Invalid record data.',
  'Belum ada rilis yang bisa diunduh di halaman rilis Seasible. Coba lagi nanti.':
    'There is no downloadable release on the Seasible releases page yet. Try again later.',
  'Tidak bisa menghubungi GitHub. Periksa koneksi internet.':
    'Could not reach GitHub. Check your internet connection.',
  'GitHub sedang membatasi permintaan. Seasible mencoba lagi otomatis nanti.':
    'GitHub is rate limiting requests. Seasible will retry automatically later.',
  'Tidak ada versi baru untuk diunduh.': 'There is no new version to download.',
  'Versi ini diperbarui manual dari halaman rilis.':
    'This version is updated manually from the releases page.',
  'Belum ada update yang siap dipasang.': 'No update is ready to install yet.',
  'Konfigurasi terlalu besar untuk diekspor (> 50 MB).':
    'The configuration is too large to export (> 50 MB).',
  'File ini bukan JSON yang valid.': 'This file is not valid JSON.',
  'File ini bukan ekspor konfigurasi Seasible.':
    'This file is not a Seasible configuration export.',
  'Ekspor ini dari versi Seasible yang lebih baru. Perbarui aplikasi dulu.':
    'This export is from a newer Seasible version. Update the app first.',
  'Isi paket tidak dikenal: {path}': 'Unknown bundle content: {path}',
  'Isi {path} rusak.': '{path} is corrupt.',
  'Enkripsi sistem operasi tidak tersedia, rahasia tidak bisa disimpan dengan aman.':
    'Operating system encryption is not available, so secrets cannot be stored safely.',
  'Gagal menyalin file ke clipboard.': 'Failed to copy the file to the clipboard.',
  'Dibuat dengan Seasible · {date}': 'Made with Seasible · {date}'
}
