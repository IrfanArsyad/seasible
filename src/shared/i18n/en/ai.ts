/** Terjemahan bahasa Inggris: Asisten AI. Lihat `core.ts` untuk aturan kunci. */
export const AI: Record<string, string> = {
  /* ---------- Halaman Asisten dan panel samping ---------- */
  'Riwayat aksi': 'Action history',
  Skill: 'Skills',
  'Riwayat percakapan': 'Chat history',
  'Percakapan baru': 'New chat',
  'Skill asisten': 'Assistant skills',
  'Buka layar penuh': 'Open full screen',
  'Tutup ({keys})': 'Close ({keys})',
  'buka/tutup panel': 'open/close panel',
  'Fokus: {page}': 'Focus: {page}',
  'Ubah lebar panel asisten': 'Resize assistant panel',
  'Tarik untuk mengubah lebar · klik dua kali untuk lebar awal':
    'Drag to resize · double-click to reset width',
  'Tampilan chat error': 'The chat view ran into an error',
  'Percakapan tetap tersimpan. Detail: {error}': 'Your chat is still saved. Details: {error}',
  'Tampilkan lagi': 'Show again',

  /* ---------- Riwayat percakapan ---------- */
  'Hari ini': 'Today',
  Kemarin: 'Yesterday',
  '7 hari terakhir': 'Last 7 days',
  'Lebih lama': 'Older',
  'Hapus percakapan?': 'Delete chat?',
  '"{title}" dihapus dari riwayat di komputer ini.':
    '"{title}" will be removed from the history on this computer.',
  'Cari percakapan': 'Search chats',
  'Hapus {name}': 'Delete {name}',
  'Belum ada riwayat': 'No history yet',
  'Coba kata lain.': 'Try another word.',
  'Percakapan tersimpan otomatis di komputer ini dan bisa dilanjutkan kapan saja.':
    'Chats are saved automatically on this computer and can be continued any time.',

  /* ---------- Chat ---------- */
  'Asisten belum diatur': 'Assistant not set up',
  'Pilih Claude (Claude Code), ChatGPT (Codex), atau 9router di Settings, bagian Asisten AI.':
    'Choose Claude (Claude Code), ChatGPT (Codex), or 9router in Settings, under AI assistant.',
  'Maksimal {n} gambar per pesan.': 'Up to {n} images per message.',
  'Hanya {n} gambar pertama yang dilampirkan.': 'Only the first {n} images were attached.',
  'Jawaban asisten': 'Assistant answer',
  'Jawaban disalin.': 'Answer copied.',
  'Pesan disalin.': 'Message copied.',
  'Buang perubahan di canvas?': 'Discard canvas changes?',
  'Workflow yang sedang terbuka punya perubahan yang belum disimpan.':
    'The open workflow has unsaved changes.',
  'Buang dan buka': 'Discard and open',
  'Perbesar gambar {n}': 'Enlarge image {n}',
  'Lampiran {n}': 'Attachment {n}',
  'Salin pesan': 'Copy message',
  'Ubah pesan ini dan kirim ulang': 'Edit this message and resend',
  'Salin jawaban': 'Copy answer',
  'Jadikan file untuk dibagikan': 'Turn into a file to share',
  'Jadikan file (PDF/MD) lalu bagikan ke WhatsApp atau Telegram':
    'Turn into a file (PDF/MD) and share it to WhatsApp or Telegram',
  'Jadikan file': 'Make file',
  'Minta jawaban baru': 'Regenerate answer',
  'Token masuk → keluar untuk jawaban ini': 'Input → output tokens for this answer',
  '{input} → {output} token': '{input} → {output} tokens',
  'Perkiraan setara API': 'Estimated API equivalent',
  Ulangi: 'Retry',
  'Rencana kerja': 'Work plan',
  'Buka di canvas': 'Open in canvas',
  'Buka di Playbooks': 'Open in Playbooks',
  'Masih berjalan di server. Output baru muncul setelah perintah selesai. Perintah seperti certbot renew, apt upgrade, atau docker pull memang bisa lama.':
    'Still running on the server. Output appears once the command finishes. Commands like certbot renew, apt upgrade, or docker pull can take a while.',
  'Perhatian: perintah ini {reason}.': 'Caution: {reason}.',
  'Mode Otomatis tetap meminta izin untuk perintah berisiko.':
    'Auto mode still asks before running risky commands.',
  Izinkan: 'Allow',
  'Izinkan & jangan tanya lagi': "Allow & don't ask again",
  Tolak: 'Deny',
  Ditolak: 'Denied',
  'Dijalankan otomatis': 'Ran automatically',
  Diizinkan: 'Allowed',
  Dihentikan: 'Stopped',
  'Ada yang bisa dibantu?': 'How can I help?',
  'Asisten bisa melihat server, log run, dan membuatkan workflow atau playbook.':
    'The assistant can look at your servers and run logs, and build workflows or playbooks for you.',
  'Asisten melihat halaman {page} yang sedang Anda buka dan membahasnya lebih dulu.':
    'The assistant sees the {page} page you have open and starts from there.',
  'Perintah ke server menunggu izin Anda.': 'Commands to servers wait for your approval.',
  'Mode Otomatis: perintah aman langsung dijalankan.': 'Auto mode: safe commands run right away.',
  'Menyiapkan langkah berikutnya…': 'Preparing the next step…',
  'Berpikir…': 'Thinking…',
  'Esc untuk berhenti': 'Esc to stop',
  'Ke pesan terbaru': 'Jump to latest message',
  'Tulis pesan': 'Write a message',
  'Lepas gambar di sini': 'Drop images here',
  'Lihat lampiran {n}': 'View attachment {n}',
  'Gambar {n}': 'Image {n}',
  'Hapus lampiran {n}': 'Remove attachment {n}',
  Pesan: 'Message',
  'Tanya apa saja… (@ sebut server)': 'Ask anything… (@ to mention a server)',
  'Contoh: nginx di @server tidak mau jalan, cek kenapa. Ketik @ untuk memilih server.':
    "Example: nginx on @server won't start, find out why. Type @ to pick a server.",
  'Atur asisten dulu di Settings': 'Set up the assistant in Settings first',
  'Lampirkan gambar (bisa juga paste atau seret ke sini)':
    'Attach images (you can also paste or drag them here)',
  'Lampirkan gambar': 'Attach images',
  'Sebut server, group, domain, workflow, playbook, atau skill (@)':
    'Mention a server, group, domain, workflow, playbook, or skill (@)',
  'Sebut server': 'Mention a server',
  Hentikan: 'Stop',
  Kirim: 'Send',
  'Enter kirim · Shift+Enter baris baru · @ sebut server · ↑ panggil pesan terakhir · Esc berhenti · Paste atau seret screenshot ke kotak ini':
    'Enter to send · Shift+Enter for a new line · @ to mention a server · ↑ to recall the last message · Esc to stop · Paste or drag screenshots into this box',
  'Tutup gambar': 'Close image',
  Lampiran: 'Attachment',
  Gambar: 'Image',
  'Percakapan ini tidak ditemukan lagi.': 'This chat could not be found anymore.',

  /* ---------- Contoh pertanyaan di chat kosong (dari page-context) ---------- */
  'Cek kondisi semua server saya': 'Check the health of all my servers',
  'Kenapa run terakhir gagal? Bantu perbaiki': 'Why did the last run fail? Help me fix it',
  'Buatkan workflow untuk menyiapkan server baru yang aman':
    'Build a workflow to set up a new, secure server',
  'Service apa yang gagal di server saya?': 'Which services are failing on my servers?',
  'Server mana yang belum bisa dihubungi?': "Which servers can't be reached yet?",
  'Cek akses root semua server': 'Check root access on all servers',
  'Rapikan group server saya': 'Tidy up my server groups',
  'Server mana yang perlu diperhatikan sekarang?': 'Which servers need attention right now?',
  'Kenapa CPU/RAM server ini tinggi?': 'Why is CPU/RAM high on this server?',
  'Perbaiki service yang gagal': 'Fix the failed services',
  'Jelaskan user dan database di server ini': 'Explain the users and databases on this server',
  'Kenapa database tidak bisa diakses dari luar?':
    "Why can't the database be reached from outside?",
  'Langkah aman membuat user aplikasi baru': 'Safe steps to create a new app user',
  'Apa saja yang ikut dan tidak ikut saat clone?': 'What is and isn’t copied when cloning?',
  'Kenapa langkah clone ini gagal? Bantu perbaiki': 'Why did this clone step fail? Help me fix it',
  'Checklist setelah pindah ke server baru': 'Checklist after moving to a new server',
  'Online-kan aplikasi di port 3000 lewat tunnel':
    'Put the app on port 3000 online through a tunnel',
  'Cek DNS domain ini, ada yang salah?': 'Check this domain’s DNS, is anything wrong?',
  'Kenapa tunnel saya down?': 'Why is my tunnel down?',
  'Arahkan subdomain baru ke server saya': 'Point a new subdomain to my server',
  'Jelaskan workflow ini langkah demi langkah': 'Explain this workflow step by step',
  'Apa yang kurang dari workflow ini supaya server aman?':
    'What is this workflow missing to keep the server secure?',
  'Tambahkan Certbot untuk SSL ke workflow ini': 'Add Certbot for SSL to this workflow',
  'Paket apa yang cocok untuk server Laravel?': 'Which packages suit a Laravel server?',
  'Jelaskan paket yang saya centang': 'Explain the packages I checked',
  'Port apa saja yang perlu dibuka di firewall?': 'Which ports should be open in the firewall?',
  'Jelaskan playbook yang sedang terbuka': 'Explain the open playbook',
  'Buatkan playbook backup database harian': 'Write a playbook for daily database backups',
  'Periksa playbook ini, ada yang salah?': 'Review this playbook, is anything wrong?',
  'Perintah untuk cek disk yang hampir penuh': 'A command to find disks that are almost full',
  'Cek port yang terbuka di semua server': 'Check open ports on all servers',
  'Jelaskan hasil perintah terakhir': 'Explain the output of the last command',
  'Jelaskan error di terminal ini': 'Explain the error in this terminal',
  'Perintah apa berikutnya untuk memperbaikinya?': 'What command should I run next to fix it?',
  'Cek kenapa service ini tidak jalan': "Check why this service isn't running",
  'Kenapa run ini gagal? Bantu perbaiki': 'Why did this run fail? Help me fix it',
  'Ringkas hasil run ini': 'Summarize this run',
  'Run mana yang gagal hari ini?': 'Which runs failed today?',
  'Bantu cek koneksi control node': 'Help me check the control node connection',
  'Bedanya mode langsung dan control node?':
    "What's the difference between direct mode and a control node?",
  'Kenapa Ansible tidak terdeteksi?': "Why isn't Ansible detected?",

  /* ---------- Rujukan @ ---------- */
  'Sebut server, group, domain, workflow, playbook, atau skill':
    'Mention a server, group, domain, workflow, playbook, or skill',
  Mencari: 'Searching',
  '↑↓ pilih · Enter/Tab sisipkan · Esc tutup': '↑↓ select · Enter/Tab insert · Esc close',
  'Tidak ada yang cocok dengan "{query}".': 'Nothing matches "{query}".',
  'Belum ada data. Tambahkan server di Inventory dulu.':
    'No data yet. Add a server in Inventory first.',
  '{n} langkah': 'Steps: {n}',

  /* ---------- Mode izin ---------- */
  Manual: 'Manual',
  'Perintah yang mengubah server dan workflow menunggu izin Anda. Pengecekan yang hanya membaca (status, log, port) langsung jalan.':
    'Commands that change servers and workflows wait for your approval. Read-only checks (status, logs, ports) run right away.',
  'Langsung dijalankan. Perintah berisiko (hapus data, reboot) tetap ditanyakan.':
    'Runs right away. Risky commands (deleting data, reboot) still ask first.',
  'Mode izin: {mode}': 'Approval mode: {mode}',
  'Izin perintah': 'Command approval',

  /* ---------- Pemilih model ---------- */
  'Model pilihan Anda': 'Your chosen model',
  'Pilih model': 'Choose model',
  'Asisten sekarang memakai {provider}.': 'The assistant now uses {provider}.',
  'Model asisten: {model}.': 'Assistant model: {model}.',
  'Pilih model AI': 'Choose AI model',
  'Cari atau ketik nama model…': 'Search or type a model name…',
  'Cari model': 'Search models',
  'Muat ulang daftar model': 'Reload model list',
  'Memuat daftar model…': 'Loading models…',
  'Tidak ada model "{model}" di daftar.': 'No model "{model}" in the list.',
  'Pakai "{model}"': 'Use "{model}"',
  'Belum ada model. Ketik nama model di atas.': 'No models yet. Type a model name above.',
  'Pengaturan asisten': 'Assistant settings',
  'Claude Code · langganan claude.ai': 'Claude Code · claude.ai subscription',
  'Codex CLI · akun ChatGPT': 'Codex CLI · ChatGPT account',
  'Atau API kompatibel OpenAI': 'Or an OpenAI-compatible API',

  /* ---------- Pemakaian token ---------- */
  '{n} jt': '{n}M',
  'Token masuk': 'Input tokens',
  'Token keluar': 'Output tokens',
  'Dari cache': 'From cache',
  'Konteks terakhir': 'Last context',
  'Panggilan model': 'Model calls',
  'Pemakaian token': 'Token usage',
  'Server AI ini tidak melaporkan pemakaian token': "This AI server doesn't report token usage",
  token: 'tokens',
  'Pemakaian percakapan ini': 'Usage for this chat',
  '{percent}% jendela konteks terpakai': '{percent}% of the context window used',
  'Percakapan sudah panjang: tiap langkah membawa ±{tokens} token. Untuk topik baru, mulai percakapan baru supaya lebih hemat; fakta penting tetap diingat lewat Memori.':
    'This chat is getting long: each step carries about {tokens} tokens. For a new topic, start a new chat to save tokens; important facts are still remembered through Memory.',
  'Setara {cost} bila lewat API.': 'Equivalent to {cost} through the API.',
  'Anda memakai langganan Claude, jadi tidak ditagih per token; angka ini memotong kuota langganan.':
    "You're on a Claude subscription, so you aren't billed per token; this counts against your subscription quota.",
  'Memakai kuota akun ChatGPT, tidak ditagih per token.':
    'Uses your ChatGPT account quota, not billed per token.',

  /* ---------- Gambar ---------- */
  'File ini bukan gambar.': 'This file is not an image.',
  'Gambar tidak bisa dibaca. Pakai PNG, JPG, WebP, atau GIF.':
    "The image can't be read. Use PNG, JPG, WebP, or GIF.",
  'Gambar tidak bisa diproses.': "The image can't be processed.",

  /* ---------- Kartu dokumen ---------- */
  'Siap dikirim ke WhatsApp': 'Ready to send to WhatsApp',
  'Siap dikirim ke Telegram': 'Ready to send to Telegram',
  'Dokumen disimpan': 'Document saved',
  'Dokumen {name}': 'Document {name}',
  'Seret ke jendela chat WhatsApp atau Telegram untuk mengirim':
    'Drag into a WhatsApp or Telegram chat window to send',
  'Sudah dihapus dari komputer ini': 'Already removed from this computer',
  'dihapus otomatis pukul {time}': 'removed automatically at {time}',
  'file sementara, bisa diseret ke chat': 'temporary file, can be dragged into a chat',
  'Simpan salinan…': 'Save a copy…',
  'Hapus sekarang': 'Delete now',
  'Sudah terkirim? Hapus sekarang dengan ikon tempat sampah.':
    'Already sent? Delete it now with the trash icon.',

  /* ---------- Teks jawaban ---------- */
  'Kode disalin.': 'Code copied.',
  kode: 'code',
  'Salin kode': 'Copy code',

  /* ---------- Riwayat aksi AI ---------- */
  Berhasil: 'Succeeded',
  'Simpan playbook': 'Save playbook',
  'Simpan workflow': 'Save workflow',
  'Salin file': 'Copy files',
  'Unggah file': 'Upload file',
  'Semua server': 'All servers',
  'Perintah pemulihan disalin. Jalankan di terminal server tersebut.':
    'Restore command copied. Run it in a terminal on that server.',
  'Kosongkan riwayat?': 'Clear history?',
  'Riwayat aksi AI dihapus. Backup file di server tidak ikut terhapus.':
    'The AI action history will be cleared. File backups on the servers are kept.',
  Kosongkan: 'Clear',
  'Semua yang diubah asisten: perintah, file yang ditulis atau disalin, playbook, workflow, dan Cloudflare. File yang ditimpa punya backup yang bisa dipulihkan.':
    'Everything the assistant changed: commands, files written or copied, playbooks, workflows, and Cloudflare. Overwritten files have a backup you can restore.',
  'Cari aksi, file…': 'Search actions, files…',
  'Tidak ada yang cocok': 'No matches',
  'Belum ada aksi': 'No actions yet',
  'Aksi yang mengubah server, playbook, workflow, atau Cloudflare akan tercatat di sini. Perintah yang hanya membaca tidak dicatat.':
    "Actions that change servers, playbooks, workflows, or Cloudflare are recorded here. Read-only commands aren't recorded.",
  Pulihkan: 'Restore',

  /* ---------- Memori ---------- */
  'Umum (semua server)': 'General (all servers)',
  'Server sudah tidak ada': 'Server no longer exists',
  'Lama tidak diperbarui': 'Not updated in a while',
  'Mirip catatan lain': 'Similar to another note',
  'Hapus {n} catatan?': 'Delete {n} note(s)?',
  'Catatan untuk server yang sudah dihapus dari inventory tidak dipakai lagi oleh asisten.':
    'Notes for servers removed from the inventory are no longer used by the assistant.',
  'Catatan dihapus.': 'Notes deleted.',
  'Hapus catatan?': 'Delete note?',
  '"{text}" tidak akan diingat asisten lagi.': 'The assistant will no longer remember "{text}".',
  'Memori asisten': 'Assistant memory',
  'Fakta yang diingat asisten lintas percakapan, misalnya lokasi aplikasi, port, cara deploy, dan aturan Anda. Dengan memori, asisten tidak perlu mengecek ulang hal yang sama, jadi lebih hemat token.':
    "Facts the assistant remembers across chats, such as app locations, ports, how to deploy, and your rules. With memory, the assistant doesn't have to check the same things again, so it uses fewer tokens.",
  'Cari catatan…': 'Search notes…',
  'Catatan baru': 'New note',
  '{n} catatan perlu ditinjau: server sudah tidak ada, lama, atau mirip catatan lain.':
    'Notes to review: {n}. The server is gone, the note is old, or it is similar to another note.',
  'Semua catatan terlihat sehat.': 'All notes look good.',
  'Hapus {n} catatan server hilang': 'Delete {n} note(s) for missing servers',
  'Rapikan dengan AI': 'Tidy up with AI',
  'Berlaku untuk': 'Applies to',
  'Aplikasi kasir ada di /var/www/kasir, dijalankan oleh PM2 di port 3001.':
    'The cashier app lives in /var/www/kasir and runs under PM2 on port 3001.',
  'Satu fakta, singkat. Jangan tulis password atau token.':
    "One short fact. Don't write passwords or tokens.",
  'Belum ada yang diingat': 'Nothing remembered yet',
  'Asisten menyimpan fakta penting sendiri saat bekerja. Anda juga bisa menambah catatan, misalnya aturan seperti “aplikasi X tidak boleh dipasang di server Y”.':
    'The assistant saves important facts on its own while it works. You can add notes too, for example a rule like “app X must not be installed on server Y”.',
  Anda: 'You',
  'Ubah catatan': 'Edit note',
  'Hapus catatan': 'Delete note',
  'Pengenalan server tersimpan · berlaku 12 jam': 'Saved server scans · valid for 12 hours',
  'Pindai ulang': 'Rescan',

  /* ---------- Skill ---------- */
  'Buang perubahan?': 'Discard changes?',
  'Perubahan skill yang belum disimpan akan hilang.': 'Unsaved skill changes will be lost.',
  Buang: 'Discard',
  'Skill "{title}" tersimpan. Asisten memakainya mulai pesan berikutnya.':
    'Skill "{title}" saved. The assistant uses it from the next message.',
  'Kembalikan ke bawaan?': 'Restore the built-in version?',
  'Hapus skill?': 'Delete skill?',
  'Perubahan pada "{title}" dihapus dan skill bawaan dipakai lagi.':
    'Your changes to "{title}" will be removed and the built-in skill used again.',
  '"{title}" dihapus dari komputer ini.': '"{title}" will be removed from this computer.',
  Kembalikan: 'Restore',
  diubah: 'modified',
  'Runbook sysadmin dan DevOps yang dibaca asisten sebelum memasang, mengonfigurasi, atau mendiagnosa. Tambahkan skill sendiri untuk aplikasi atau kebiasaan server Anda.':
    'Sysadmin and DevOps runbooks the assistant reads before installing, configuring, or diagnosing. Add your own skills for your apps or server conventions.',
  'Cari skill…': 'Search skills…',
  'Skill baru': 'New skill',
  'Buatan sendiri': 'Custom',
  Bawaan: 'Built-in',
  'Tidak ada skill yang cocok.': 'No matching skills.',
  'app-toko': 'shop-app',
  'Huruf kecil, angka, dan minus.': 'Lowercase letters, numbers, and hyphens.',
  Judul: 'Title',
  'Aplikasi Toko': 'Shop app',
  'Kapan dipakai': 'When to use',
  'Deploy, restart, dan error aplikasi Toko di server produksi.':
    'Deploying, restarting, and errors of the Shop app on production servers.',
  'Satu kalimat berisi kata kunci gejala; asisten memilih skill dari kalimat ini.':
    'One sentence with symptom keywords; the assistant picks skills based on this sentence.',
  Tag: 'Tags',
  'Isi (Markdown)': 'Content (Markdown)',
  'Simpan skill': 'Save skill',
  'Bawaan, diubah': 'Built-in, modified',
  Sesuaikan: 'Customize',
  '{n} skill siap dipakai': '{n} skills ready to use',
  'Pilih skill untuk melihat isinya, atau buat skill baru berisi catatan aplikasi dan server Anda. Asisten juga bisa menyimpan skill sendiri setelah menyelesaikan masalah baru.':
    'Pick a skill to see its content, or create a new skill with notes about your apps and servers. The assistant can also save its own skills after solving a new problem.',
  /* ---------- Model Claude (src/shared/ai-models.ts) ---------- */
  'Paling cerdas untuk kerja harian': 'Smartest for everyday work',
  'Cepat dan seimbang': 'Fast and balanced',
  'Paling cepat, hemat kuota': 'Fastest, saves quota',
  'Paling kuat, kuota cepat habis': 'Most powerful, uses quota quickly',
  'Opus (versi terbaru)': 'Opus (latest version)',
  'Sonnet (versi terbaru)': 'Sonnet (latest version)',
  'Haiku (versi terbaru)': 'Haiku (latest version)',
  /* ---------- Pesan "Tanya AI" dan rapikan memori (tampil sebagai pesan pengguna) ---------- */
  'Service {unit} di server {host} gagal.': 'Service {unit} on server {host} failed.',
  'Diagnosa awal: {cause}': 'Initial diagnosis: {cause}',
  'Periksa penyebabnya lalu bantu perbaiki.': 'Find the cause and help fix it.',
  'Run "{name}" (id {id}, target {target}) gagal. Baca log-nya, cari penyebabnya, lalu bantu perbaiki.':
    'Run "{name}" (id {id}, target {target}) failed. Read its log, find the cause, and help fix it.',
  'Lihat gambar terlampir.': 'See the attached image.',
  '(tidak ada catatan per server)': '(no per-server notes)',
  'Rapikan memori asisten. Jangan menghubungi atau mengecek server; cukup olah catatannya.':
    "Tidy up the assistant's memory. Do not connect to or check any server; just work on the notes.",
  '1. Baca blok Memori di prompt, lalu panggil recall untuk tiap server yang punya catatan: {list}.':
    '1. Read the Memory block in the prompt, then call recall for each server that has notes: {list}.',
  '2. Gabungkan catatan yang duplikat atau tumpang tindih: simpan versi gabungan dengan remember, lalu hapus yang lama dengan forget.':
    '2. Merge duplicate or overlapping notes: save the merged version with remember, then delete the old ones with forget.',
  '3. Hapus catatan yang jelas sudah tidak berlaku karena dibantah catatan yang lebih baru.':
    '3. Delete notes that are clearly outdated because a newer note contradicts them.',
  '4. Bila ragu apakah sebuah catatan masih benar, jangan dihapus; tanyakan saya.':
    '4. If unsure whether a note is still correct, do not delete it; ask me.',
  'Akhiri dengan ringkasan singkat: berapa catatan digabung, dihapus, dan dibiarkan.':
    'Finish with a short summary: how many notes were merged, deleted, and kept.',
  /* ---------- Langkah dan kartu izin (src/main/ai) ---------- */
  'Membaca skill {name}': 'Reading skill {name}',
  'Mencari skill: {query}': 'Searching skills: {query}',
  'Mengingat ({host}): {text}': 'Remembering ({host}): {text}',
  'Mengingat: {text}': 'Remembering: {text}',
  'Membaca memori {host}': 'Reading memory of {host}',
  'Menghapus catatan memori {id}': 'Deleting memory note {id}',
  'Menyimpan skill {name}': 'Saving skill {name}',
  'Membaca domain dan tunnel Cloudflare': 'Reading Cloudflare domains and tunnels',
  'Membaca DNS {name}': 'Reading DNS of {name}',
  'AI ingin mengubah DNS Cloudflare untuk': 'AI wants to change Cloudflare DNS for',
  'mengubah record DNS yang sudah ada': 'changing an existing DNS record',
  'AI ingin menghapus DNS Cloudflare di': 'AI wants to delete a Cloudflare DNS record on',
  'menghapus record DNS': 'deleting a DNS record',
  'Buat tunnel {name}': 'Create tunnel {name}',
  'AI ingin membuat tunnel di': 'AI wants to create a tunnel on',
  'Rute {hostname} → {service} (tunnel {tunnel})': 'Route {hostname} → {service} (tunnel {tunnel})',
  'AI ingin menambah rute Cloudflare Tunnel': 'AI wants to add a Cloudflare Tunnel route on',
  'menimpa record DNS yang sudah ada': 'overwriting an existing DNS record',
  'Hapus rute {route} dari tunnel {tunnel}': 'Delete route {route} from tunnel {tunnel}',
  'AI ingin menghapus rute Cloudflare Tunnel': 'AI wants to delete the Cloudflare Tunnel route',
  'menghapus rute domain': 'deleting a domain route',
  'Pasang cloudflared untuk tunnel {name}': 'Install cloudflared for tunnel {name}',
  'AI ingin memasang cloudflared di': 'AI wants to install cloudflared on',
  'Mode SSL': 'SSL mode',
  'AI ingin mengubah pengaturan Cloudflare untuk': 'AI wants to change Cloudflare settings for',
  'mengubah pengaturan SSL/HTTPS domain': "changing the domain's SSL/HTTPS settings",
  'Memeriksa {target}': 'Checking {target}',
  'Sumber tidak ada: {path}': 'Source not found: {path}',
  'Tujuan berupa file: {path}': 'Destination is a file: {path}',
  'Disk {host} tidak cukup': 'Not enough disk space on {host}',
  'menimpa file bernama sama di {path} yang sudah berisi {n} item':
    'overwriting files with the same name in {path}, which already has {n} items',
  'menulis ke folder sistem': 'writing to a system folder',
  'Salin file antar server': 'Copy files between servers',
  dari: 'from',
  ke: 'to',
  kecuali: 'except',
  pemilik: 'owner',
  '(folder baru)': '(new folder)',
  'pemilik dan izin file mengikuti sumber': 'file owner and permissions follow the source',
  'Menyalin {target}': 'Copying {target}',
  'Menulis {path} · {host}': 'Writing {path} · {host}',
  '(file baru, {n} baris)': '(new file, {n} lines)',
  '(file lama besar, diganti seluruhnya)': '(large existing file, replaced entirely)',
  'Buat file di': 'Create a file on',
  'Ubah file di': 'Change a file on',
  '(dari {path})': '(from {path})',
  'mengubah file sistem penting (SSH, sudo, jaringan, atau boot)':
    'changing an important system file (SSH, sudo, network, or boot)',
  'Mengunggah {name} → {target}': 'Uploading {name} → {target}',
  'menimpa file yang sudah ada ({size})': 'overwriting an existing file ({size})',
  'Unggah file dari komputer ini ke': 'Upload a file from this computer to',
  '(ditimpa)': '(overwritten)',
  lanjut: 'resume',
  '{size} ({pct}%) sudah ada dari unggahan sebelumnya':
    '{size} ({pct}%) already there from the previous upload',
  cara: 'method',
  '{n} potongan 8 MB, tiap potongan dicek SHA-256, otomatis menyambung ulang bila koneksi putus':
    '{n} chunks of 8 MB, each verified with SHA-256, reconnects automatically if the connection drops',
  'SQL berisiko: {sql}': 'risky SQL: {sql}',
  'Mengimpor {file} → {target}': 'Importing {file} → {target}',
  'Baca SQL': 'Read SQL',
  'mengimpor dump ke database {name}; tabel bernama sama di dalam dump bisa ditimpa':
    'importing a dump into database {name}; tables with the same name in the dump may be overwritten',
  '(dari file)': '(from the file)',
  impor: 'import',
  'Impor database di': 'Import a database on',
  'Jalankan SQL yang mengubah data di': 'Run SQL that changes data on',
  'login dengan kredensial dari {file}': 'log in with credentials from {file}',
  'berjalan {n} menit': 'running for {n} min'
}
