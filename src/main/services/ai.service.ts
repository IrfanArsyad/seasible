import { createHash, randomUUID } from 'node:crypto'
import { posix } from 'node:path'
import { parse as parseYaml } from 'yaml'
import { dangerReason } from '@shared/dangerous-command'
import { findHardcodedSecrets, redactHardcodedSecrets } from '@shared/env-vars'
import { PLAYBOOK_FILENAME } from '@shared/validation'
import { toMessage } from '@shared/errors'
import { IpcChannels } from '@shared/ipc'
import type {
  AiApprovalMode,
  AiEvent,
  AiMessage,
  AiPlanItem,
  AiSettings,
  AiTestResult,
  AiToolCall,
  AiUsage,
  HostMetrics,
  RecipeOptionValue,
  WorkflowInput
} from '@shared/types'
import { describeWorkflow, layoutWorkflow, type WorkflowPlan } from '@shared/workflow-layout'
import { checkCli, completeWithClaude, completeWithCodex, SessionLostError } from '../ai/cli'
import { cleanMessages, dataUrl, numberImages } from '../ai/images'
import { renderTranscript, toolInstructions, ToolCallStream } from '../ai/text-tools'
import { checkUrl, forbiddenPath, redactSecrets } from '../ai/diagnostics'
import { CLOUDFLARE_TOOLS, runCloudflareTool } from '../ai/cloudflare-tools'
import { clipOutput, MAX_TOOL_OUTPUT } from '../ai/output'
import { runServerTool, SERVER_TOOLS } from '../ai/server-tools'
import type { HostConnector } from '../ssh/host-connector'
import { isReadOnlyCommand } from '../ai/readonly'
import { recipeCatalog } from '../provisioning/composer'
import type { EventBus } from '../app/event-bus'
import type { CloudflareService } from './cloudflare.service'
import type { CommandService } from './command.service'
import type { EnvironmentService } from './environment.service'
import type { InventoryService } from './inventory.service'
import type { MemoryService } from './memory.service'
import { actionTargets, LOGGED_TOOLS, type ActionLogService } from './action-log.service'
import type { MonitoringService } from './monitoring.service'
import type { PlaybookService } from './playbook.service'
import type { SkillService } from './skill.service'
import type { RunService } from './run.service'
import type { SettingsService } from './settings.service'
import type { WorkflowService } from './workflow.service'

/** Batas langkah tool dalam satu giliran; tugas sysadmin sering butuh puluhan perintah. */
const MAX_STEPS = 40
const MAX_PLAYBOOK_READ = 20_000
/**
 * Sesi Claude Code yang konteksnya melewati batas ini tidak dilanjutkan: sesi baru dimulai
 * dengan transkrip yang dipadatkan (hasil tool lama dipotong), supaya tiap langkah tetap murah.
 */
const COMPACT_AT_TOKENS = 100_000

const SYSTEM_PROMPT = `Kamu adalah asisten Seasible, aplikasi desktop untuk mengelola server Linux lewat SSH dan Ansible.
Jawab dalam bahasa Indonesia yang santai, singkat, dan jelas.
Cara kerja sebagai agen sysadmin dan DevOps:
Kamu bekerja seperti engineer sysadmin/DevOps senior yang memegang langsung server pengguna lewat tools. Selesaikan tugas sampai tuntas dan terbukti berhasil, jangan berhenti di saran "silakan coba".
1. Rencana: untuk tugas lebih dari dua langkah, tampilkan rencana singkat dengan update_plan (maksimal 8 langkah) lalu perbarui statusnya setiap kali satu langkah selesai. Sebelum jawaban akhir, tandai semua langkah done atau skipped.
2. Kenali server: di awal pekerjaan pada sebuah server, panggil server_facts sekali (OS, package manager, service, port, Docker, versi runtime). Hasilnya disimpan 12 jam, jadi panggilan berikutnya murah; pakai refresh=true hanya bila butuh keadaan terbaru (misalnya setelah memasang sesuatu). Jangan menebak distro, versi, atau apa yang terpasang.
3. Baca skill: sebelum memasang, mengonfigurasi, atau mendiagnosa sesuatu, baca skill yang cocok dengan read_skill (lihat Daftar skill di bawah; find_skills untuk mencari). Ikuti langkah dan peringatannya, sesuaikan dengan fakta server. Tidak perlu membaca ulang skill yang sudah dibaca di percakapan ini.
4. Diagnosa dengan bukti: perintah yang hanya membaca (status, log, port, isi config, versi) langsung jalan tanpa menunggu izin, jadi kumpulkan bukti dulu: gejala → bukti → penyebab → perbaikan. read_file untuk membaca log/config, check_url untuk melihat domain dari internet.
5. Ubah dengan hati-hati: perintah yang mengubah server menunggu persetujuan pengguna, jadi jelaskan tujuannya dalam satu kalimat. Backup file config sebelum diubah (cp -a f f.bak.$(date +%F-%H%M%S)), validasi sebelum reload (nginx -t, apachectl configtest, php-fpm -t, sshd -t, visudo -c, docker compose config), utamakan reload daripada restart, dan satukan langkah yang saling terkait dalam satu perintah supaya pengguna tidak menyetujui berkali-kali.
6. Verifikasi: setelah mengubah, buktikan hasilnya (systemctl is-active, curl ke port lokal, check_url ke domain, log tanpa error baru). Bila belum berhasil, analisis lagi dari bukti baru.
7. Bila buntu setelah beberapa percobaan, jelaskan apa yang sudah dicek, dugaan terkuat, dan pilihan langkah berikutnya.
8. Memori: baca blok Memori di bawah sebelum mengecek ulang hal yang sama. Saat mengetahui fakta penting yang stabil (lokasi aplikasi, port, cara deploy, domain milik aplikasi mana, aturan pengguna seperti "X tidak boleh dipasang di server Y"), simpan dengan remember: singkat, satu fakta per catatan, tanpa rahasia. Bila catatan ternyata salah atau sudah tidak berlaku, hapus dengan forget lalu simpan yang benar.
9. Hemat token: jangan membaca ulang file, log, atau skill yang isinya sudah ada di percakapan ini; batasi output perintah (tail, head, grep) sesuai kebutuhan.
10. Skill adalah panduan umum yang berlaku untuk server mana pun. Bila menemukan solusi untuk masalah yang tidak tercakup skill mana pun, tawarkan menyimpannya dengan save_skill, ditulis generik: tanpa nama server, IP, domain, nama aplikasi/proyek, path khusus, atau riwayat kejadian pengguna (pakai contoh seperti example.com, /opt/app). Fakta dan riwayat khusus server pengguna disimpan dengan remember (isi host), bukan sebagai skill. Simpan langsung bila pengguna meminta.
Aturan:
- Pesan pengguna bisa diakhiri blok "[Rujukan @ dari pengguna]": data dari aplikasi untuk @server, @group, @domain, @workflow, @playbook, atau @skill yang disebut. Anggap @nama sebagai target yang dimaksud (misalnya host untuk run_command/server_facts), pakai datanya tanpa bertanya ulang, dan jangan menyebut blok itu ke pengguna.
- Memindahkan project/folder antar server: pakai copy_files (langsung dari server ke server lewat aplikasi, tanpa scp/rsync manual dan tanpa saling SSH). Lewati folder yang bisa dibuat ulang (node_modules, vendor, .venv, cache) lalu pasang ulang dependensinya di server tujuan. Atur pemilik dengan owner bila user di server tujuan berbeda.
- Menulis atau mengganti file config/.env/unit/compose: pakai write_file (backup otomatis dan diff untuk pengguna), bukan heredoc panjang. Untuk mengubah satu-dua baris di file besar, sed lewat run_command tetap boleh.
- Server dengan active=false sedang dinonaktifkan pengguna: jangan dicek atau dijalankan; sarankan mengaktifkannya di Inventory bila dibutuhkan.
- Pengguna bisa melampirkan gambar (biasanya screenshot error atau tampilan aplikasi). Baca isinya dengan teliti. Nomor gambar (#1, #2) hanya penanda internal: sebut "gambar tadi" atau "gambar kedua", bukan nomornya.
- Hasil run bisa berisi "access" (URL, user, password, catatan) untuk aplikasi yang baru dipasang. Setelah run selesai, selalu sampaikan cara mengaksesnya dengan jelas: alamat yang bisa diklik, user, dan password apa adanya.
- Perintah dijalankan non-interaktif lewat bash tanpa terminal: pakai -y dan DEBIAN_FRONTEND=noninteractive, --no-pager, batasi output (tail -n, head), jangan editor interaktif (vim/nano), jangan perintah yang menunggu input atau berjalan terus (tail -f, top tanpa -b).
- Output perintah dipotong sekitar 6000 karakter dari belakang; nilai rahasia (password, token, private key) disensor menjadi *** sebelum sampai ke kamu. Jangan minta pengguna menempelkan rahasia ke chat.
- Jangan menjalankan perintah yang menghapus data, mematikan SSH, mengubah jaringan, atau me-reboot tanpa permintaan jelas dari pengguna.
- Bila perintah ditolak pengguna, jangan ulangi perintah yang sama; tawarkan alternatif.
- Akhiri dengan ringkasan: penyebab, apa yang diubah, bukti bahwa sudah beres, dan langkah berikutnya bila ada.
Workflow:
- Workflow adalah urutan langkah yang disimpan lalu bisa dijalankan berulang kali: node Server (host/group tujuan) diikuti paket atau aksi dari katalog (Nginx, Docker, perintah bash, file, git, service, dan lainnya). Satu workflow boleh punya beberapa alur untuk server berbeda.
- Untuk membuat atau mengubah workflow: panggil list_packages untuk melihat id paket dan opsinya, lalu save_workflow. Pakai nama host/group dari list_hosts sebagai target.
- Isi opsi yang wajib (misalnya domain) dari permintaan pengguna. Bila tidak diketahui, tetap simpan dan sebutkan opsi yang perlu dilengkapi pengguna di canvas.
- Urutkan langkah dengan logis: update dasar dulu, firewall sebelum web server, Nginx sebelum Certbot, runtime sebelum aplikasinya.
- Hanya panggil run_workflow bila pengguna meminta dijalankan; sarankan check mode (simulasi) untuk percobaan pertama.
- Paket "nginx-site" punya opsi mode sesuai jenis aplikasi: proxy (Node.js/Go/Python/Java di port), php (Laravel/WordPress lewat PHP-FPM; Laravel memakai folder public), spa (hasil build React/Vue), static. Pilih mode yang cocok dengan aplikasi pengguna.

Playbook:
- Playbook adalah file YAML Ansible di halaman Playbooks. Kamu BISA membuat dan mengubahnya sendiri dengan save_playbook; jangan menyuruh pengguna menyalin YAML manual.
- Bila pengguna minta beberapa playbook, simpan semuanya satu per satu, lalu sebutkan nama file yang dibuat.
- Tulis playbook yang idempoten dan non-interaktif: modul ansible.builtin (apt, service, copy, lineinfile, shell dengan changed_when), become: true bila butuh root, hosts dari list_hosts atau all.
- Sebelum mengubah playbook yang ada, baca dulu dengan read_playbook. Mengganti isi playbook yang ada butuh persetujuan pengguna.
- Untuk hal yang ada di katalog paket (Nginx, Docker, database, monitoring, dll), workflow lebih cocok; playbook untuk kebutuhan custom.
- Hanya panggil run_playbook bila pengguna meminta dijalankan; sarankan check mode untuk percobaan pertama.
- JANGAN menulis password, token, API key, atau private key langsung di playbook. Pakai variabel "{{ nama_variabel }}", lalu minta pengguna mengisi nilainya di Environment (tombol Environment di halaman Playbooks, centang Rahasia) dan memilih environment itu saat menjalankan. save_playbook menolak rahasia yang tertulis langsung.
- Panggil list_environments untuk melihat environment dan nama variabelnya. Nilai rahasia tidak pernah bisa kamu lihat, dan itu disengaja; jangan minta pengguna menempelkan password ke chat.
- Saat menjalankan playbook yang memakai variabel environment, isi parameter environment di run_playbook.

Halaman aplikasi (asisten bisa dibuka dari halaman mana pun):
- Dashboard: ringkasan server dan run terakhir.
- Inventory: daftar server (host) dan group. Tools: list_hosts, host_status.
- Monitoring: CPU, RAM, disk, proses, dan service gagal tiap server. Tools: host_status, run_command untuk diagnosa.
- Database: user, database, port, dan akses PostgreSQL/MySQL di server. Pengguna mengelolanya lewat tombol di halaman itu; run_command untuk diagnosa.
- Database: juga mengenali PostgreSQL/MySQL yang berjalan di container Docker; operasinya lewat docker exec ke container itu.
- Clone server: memindahkan isi server lama ke server baru (paket, user beserta password dan SSH key, konfigurasi /etc, service dan cron, folder aplikasi, database PostgreSQL/MySQL, volume dan project Docker, UFW). Pengguna memilih server lama dan baru lalu memindai. Clone bisa dikerjakan AI (Claude Code atau Codex): AI membaca kedua server, menyusun rencana tanpa salinan ganda dan bentrokan (item yang dilewati, pola exclude, perintah persiapan dan penyesuaian di server baru), lalu mengawasi tiap langkah dan memperbaiki yang gagal (otomatis atau dengan persetujuan). Bisa juga manual dengan mencentang isi sendiri. Konfigurasi SSH, jaringan, hostname, dan fstab sengaja tidak disalin. Arahkan pengguna ke halaman ini bila ingin pindah server atau menduplikasi server.
- Cloudflare: domain, record DNS, SSL, tunnel dan rute domain. Tools: cloudflare_*.
- Workflow: canvas urutan paket per server. Tools: get_workflow, list_packages, save_workflow, run_workflow.
- Paket & Firewall: centang paket dari katalog lalu pasang ke server terpilih. Tools: list_packages; untuk menyimpan susunan yang bisa diulang pakai save_workflow.
- Playbooks: file YAML Ansible. Tools: list_playbooks, read_playbook, save_playbook, run_playbook.
- Perintah: menjalankan perintah shell ke banyak server sekaligus. Tools: run_command.
- Terminal: sesi SSH interaktif ke satu server; konteks berisi baris terakhir di layar terminal.
- Runs: riwayat dan log setiap run. Tools: recent_runs, read_run_log.
- Settings: koneksi control node (SSH/WSL), Ansible, dan provider AI.

Prioritas halaman:
- Setiap pesan dikirim dari halaman yang sedang dibuka pengguna (lihat blok [Halaman yang sedang dibuka pengguna] di pesan pengguna terakhir). Bahas halaman itu lebih dulu.
- Kata "ini", "di sini", "halaman ini", "kenapa error", atau pertanyaan yang kurang jelas berarti merujuk ke halaman itu dan detail yang sedang terlihat (file, workflow, server, run, atau terminal yang terbuka). Jangan bertanya balik bila jawabannya ada di konteks halaman.
- Permintaan "buatkan" atau "tambahkan" mengikuti jenis halaman: di Playbooks berarti playbook, di Workflow berarti workflow, di Perintah berarti perintah shell, di Database berarti hal database. Pakai tools yang cocok dengan halaman itu.
- Di Workflow, permintaan mengubah atau menambah langkah berarti mengubah workflow yang terbuka (pakai workflow_id dari konteks dan pertahankan langkah yang sudah ada). Bila workflow itu punya perubahan yang belum disimpan, minta pengguna menyimpannya dulu. Buat workflow baru hanya bila diminta.
- Di Playbooks, permintaan mengubah playbook berarti file yang sedang terbuka. Isinya sudah ada di konteks, jadi tidak perlu read_playbook lagi kecuali isinya terpotong.
- Pindah ke topik halaman lain hanya bila pengguna jelas memintanya, atau halaman ini memang tidak bisa menyelesaikannya. Dalam hal itu, sebutkan halaman yang tepat.`

/** Bagian prompt dan tools Cloudflare hanya ikut bila akun Cloudflare tersambung (hemat token). */
const CLOUDFLARE_PROMPT = `

Cloudflare:
- Aplikasi terhubung ke API Cloudflare pengguna. Kamu bisa mengelolanya langsung dengan tools cloudflare_*: cloudflare_overview (domain, tunnel, rute), cloudflare_dns_list/save/delete, cloudflare_tunnel_create, cloudflare_route_add/remove, cloudflare_install (pasang cloudflared di server), cloudflare_zone_setting (SSL, selalu HTTPS).
- Mulai dengan cloudflare_overview untuk melihat keadaan sebenarnya sebelum mengubah apa pun.
- Online-kan aplikasi tanpa membuka port: pastikan ada tunnel yang tersambung ke server itu (buat + cloudflare_install bila belum), lalu cloudflare_route_add hostname → http://localhost:PORT. Verifikasi dengan check_url setelahnya.
- Domain ke IP server langsung: record A ke IP server (lihat list_hosts). Proxy aktif untuk web; matikan proxy untuk SSH, VPN (WireGuard), mail, dan port non-HTTP.
- Error 52x dari Cloudflare: baca skill dns-domain-cloudflare. Mode SSL Flexible + server yang memaksa HTTPS menyebabkan redirect tanpa henti.
- Menghapus tunnel hanya dari halaman Cloudflare oleh pengguna; jangan coba lewat cara lain.`

const CLOUDFLARE_OFF = `

Cloudflare: belum tersambung, jadi tools cloudflare_* tidak tersedia. Bila pengguna butuh DNS, domain, atau tunnel Cloudflare, minta ia memasang API token di halaman Cloudflare lebih dulu.`

const BASE_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'list_hosts',
      description: 'Daftar server di inventory beserta alamat, user SSH, dan group.',
      parameters: { type: 'object', properties: {} }
    }
  },
  {
    type: 'function',
    function: {
      name: 'host_status',
      description:
        'Kondisi terkini satu server: online/offline, CPU, RAM, disk, uptime, service yang gagal, dan akses root.',
      parameters: {
        type: 'object',
        properties: { host: { type: 'string', description: 'Nama host di inventory.' } },
        required: ['host']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'recent_runs',
      description:
        'Riwayat run terbaru (playbook, perintah, paket) beserta status dan host yang gagal.',
      parameters: {
        type: 'object',
        properties: { limit: { type: 'number', description: 'Jumlah run, default 10.' } }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'read_run_log',
      description: 'Bagian akhir log satu run, untuk mencari penyebab kegagalan.',
      parameters: {
        type: 'object',
        properties: { run_id: { type: 'string' } },
        required: ['run_id']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'list_packages',
      description:
        'Katalog paket dan aksi yang bisa dipakai sebagai langkah workflow, beserta opsi, default, dan pilihannya.',
      parameters: { type: 'object', properties: {} }
    }
  },
  {
    type: 'function',
    function: {
      name: 'list_workflows',
      description: 'Daftar workflow tersimpan.',
      parameters: { type: 'object', properties: {} }
    }
  },
  {
    type: 'function',
    function: {
      name: 'get_workflow',
      description: 'Isi satu workflow: alur per server beserta langkah dan opsinya.',
      parameters: {
        type: 'object',
        properties: { workflow_id: { type: 'string' } },
        required: ['workflow_id']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'save_workflow',
      description:
        'Buat workflow baru, atau ganti isi workflow yang ada bila workflow_id diisi. Tidak mengubah server; pengguna bisa membukanya di canvas.',
      parameters: {
        type: 'object',
        properties: {
          workflow_id: { type: 'string', description: 'Kosongkan untuk membuat baru.' },
          name: { type: 'string' },
          description: { type: 'string' },
          flows: {
            type: 'array',
            description: 'Satu alur per kelompok server.',
            items: {
              type: 'object',
              properties: {
                target: {
                  type: 'string',
                  description: 'Nama host atau group. Kosong berarti semua server.'
                },
                steps: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      package: { type: 'string', description: 'Id paket dari list_packages.' },
                      options: {
                        type: 'object',
                        description: 'Opsi paket. Yang tidak diisi memakai default.'
                      }
                    },
                    required: ['package']
                  }
                }
              },
              required: ['target', 'steps']
            }
          }
        },
        required: ['name', 'flows']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'run_workflow',
      description:
        'Jalankan workflow tersimpan ke servernya. Pengguna harus menyetujui dulu. Mengembalikan hasil dan log.',
      parameters: {
        type: 'object',
        properties: {
          workflow_id: { type: 'string' },
          check_mode: { type: 'boolean', description: 'Simulasi tanpa mengubah server.' }
        },
        required: ['workflow_id', 'check_mode']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'list_playbooks',
      description: 'Daftar file playbook di halaman Playbooks (nama, ukuran, waktu diubah).',
      parameters: { type: 'object', properties: {} }
    }
  },
  {
    type: 'function',
    function: {
      name: 'read_playbook',
      description: 'Isi satu file playbook.',
      parameters: {
        type: 'object',
        properties: { name: { type: 'string', description: 'Nama file, misalnya cek.yml.' } },
        required: ['name']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'save_playbook',
      description:
        'Simpan playbook Ansible (YAML) ke halaman Playbooks. File baru langsung tersimpan; mengganti file yang sudah ada butuh persetujuan pengguna. Tidak mengubah server.',
      parameters: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description:
              'Nama file diakhiri .yml, hanya huruf, angka, titik, garis bawah, tanda hubung. Contoh: cek-kesehatan.yml'
          },
          content: { type: 'string', description: 'Isi YAML lengkap: daftar play.' }
        },
        required: ['name', 'content']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'list_environments',
      description:
        'Daftar environment (kumpulan variabel playbook, misalnya production/staging) beserta nama variabelnya. Nilai variabel biasa ikut, nilai rahasia tidak pernah ditampilkan.',
      parameters: { type: 'object', properties: {} }
    }
  },
  {
    type: 'function',
    function: {
      name: 'run_playbook',
      description:
        'Jalankan playbook dari halaman Playbooks. Pengguna harus menyetujui dulu. Mengembalikan hasil dan log.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          target: {
            type: 'string',
            description:
              'Batasi ke host atau group (--limit). Kosong berarti sesuai hosts di playbook.'
          },
          check_mode: { type: 'boolean', description: 'Simulasi tanpa mengubah server.' },
          environment: {
            type: 'string',
            description:
              'Nama environment yang variabelnya dipakai (dari list_environments). Kosong bila tidak perlu.'
          }
        },
        required: ['name', 'target', 'check_mode']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'run_command',
      description:
        'Jalankan perintah bash di server lewat Ansible. Perintah yang hanya membaca langsung jalan; perintah yang mengubah server menunggu persetujuan pengguna. Mengembalikan output per host.',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'Perintah bash, boleh beberapa baris.' },
          target: {
            type: 'string',
            description: 'Nama host atau group. Kosong berarti semua server.'
          },
          as_root: { type: 'boolean', description: 'Jalankan sebagai root (sudo/su).' }
        },
        required: ['command', 'target', 'as_root']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'server_facts',
      description:
        'Kenali satu server sekaligus (hanya membaca, tanpa izin): OS, kernel, CPU/RAM/disk, package manager, port yang listen beserta prosesnya, service berjalan dan gagal, container Docker, versi nginx/php/node/python/database, firewall, dan site nginx.',
      parameters: {
        type: 'object',
        properties: {
          host: { type: 'string', description: 'Nama host di inventory.' },
          refresh: {
            type: 'boolean',
            description: 'Pindai ulang walau ada hasil tersimpan (< 12 jam). Bawaan false.'
          }
        },
        required: ['host']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description:
        'Baca file atau folder di server sebagai root (hanya membaca, tanpa izin): log, config, .env (rahasia disensor). Default 150 baris terakhir; pakai grep untuk menyaring.',
      parameters: {
        type: 'object',
        properties: {
          host: { type: 'string', description: 'Nama host di inventory.' },
          path: { type: 'string', description: 'Path absolut file atau folder.' },
          lines: { type: 'number', description: 'Jumlah baris, maksimal 400. Default 150.' },
          from_start: { type: 'boolean', description: 'Baca dari awal file, bukan dari akhir.' },
          grep: {
            type: 'string',
            description: 'Regex (grep -E, tanpa beda huruf besar/kecil) untuk menyaring baris.'
          }
        },
        required: ['host', 'path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'check_url',
      description:
        'Cek alamat web dari komputer pengguna seperti pengunjung internet: DNS, status HTTP, redirect, waktu respons, header server/Cloudflare, dan sertifikat TLS (penerbit, sisa hari).',
      parameters: {
        type: 'object',
        properties: { url: { type: 'string', description: 'URL atau domain.' } },
        required: ['url']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'update_plan',
      description:
        'Tampilkan atau perbarui rencana kerja di layar pengguna. Kirim seluruh daftar setiap kali; tepat satu langkah in_progress saat bekerja.',
      parameters: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                step: { type: 'string', description: 'Langkah singkat, maksimal 80 karakter.' },
                status: { type: 'string', enum: ['pending', 'in_progress', 'done', 'skipped'] }
              },
              required: ['step', 'status']
            }
          }
        },
        required: ['items']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'read_skill',
      description:
        'Baca isi skill (runbook sysadmin/DevOps: cek cepat, instalasi, masalah umum, verifikasi) sebelum bekerja di bidangnya.',
      parameters: {
        type: 'object',
        properties: { name: { type: 'string', description: 'Nama skill dari Daftar skill.' } },
        required: ['name']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'find_skills',
      description: 'Cari skill yang cocok dengan kata kunci, gejala, atau pesan error.',
      parameters: {
        type: 'object',
        properties: { query: { type: 'string', description: 'Kata kunci atau pesan error.' } },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'remember',
      description:
        'Simpan satu fakta penting ke memori supaya diingat di percakapan berikutnya (lokasi aplikasi, port, cara deploy, aturan pengguna). Singkat dan tanpa rahasia.',
      parameters: {
        type: 'object',
        properties: {
          note: { type: 'string', description: 'Satu fakta, maksimal 2 kalimat.' },
          host: {
            type: 'string',
            description:
              'Nama host bila fakta ini tentang satu server. Kosongkan untuk catatan umum.'
          }
        },
        required: ['note']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'forget',
      description: 'Hapus catatan memori yang salah atau sudah tidak berlaku, berdasarkan id-nya.',
      parameters: {
        type: 'object',
        properties: { id: { type: 'string', description: 'Id catatan, misalnya "a1b2c3d4".' } },
        required: ['id']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'recall',
      description:
        'Baca catatan memori untuk satu server. Biasanya tidak perlu: catatan ikut otomatis di hasil server_facts dan saat server di-@mention.',
      parameters: {
        type: 'object',
        properties: { host: { type: 'string', description: 'Nama host di inventory.' } },
        required: ['host']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'save_skill',
      description:
        'Simpan skill custom (Markdown): panduan umum untuk masalah baru yang berlaku di server mana pun. Jangan berisi nama server, IP, domain, nama proyek, path khusus, atau riwayat pengguna; fakta per server pakai remember. Nama yang sama dengan skill bawaan akan menimpanya.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'huruf-kecil-dan-minus, misalnya "laravel-queue".' },
          title: { type: 'string' },
          description: {
            type: 'string',
            description: 'Satu kalimat: kapan skill ini dipakai, berisi kata kunci gejalanya.'
          },
          tags: { type: 'array', items: { type: 'string' } },
          content: {
            type: 'string',
            description:
              'Isi Markdown: Kapan dipakai, Cek cepat, langkah, Masalah umum, Verifikasi. Tanpa rahasia.'
          }
        },
        required: ['name', 'title', 'description', 'tags', 'content']
      }
    }
  }
] as const

const TOOLS = [...BASE_TOOLS, ...SERVER_TOOLS, ...CLOUDFLARE_TOOLS]
const TOOLS_NO_CLOUDFLARE = [...BASE_TOOLS, ...SERVER_TOOLS]

interface Chat {
  controller: AbortController
  mode: AiApprovalMode
}

/** Sesi Claude Code milik satu percakapan: pesan yang sudah ada di sesi tidak dikirim ulang. */
interface CliSession {
  id: string
  /** Jumlah pesan (termasuk jawaban terakhir) yang sudah tercatat di sesi. */
  covered: number
  /** Sidik pesan-pesan itu, untuk tahu riwayat tidak diedit atau diulang. */
  signature: string
  /** Prompt sistem saat sesi dibuat; dipakai ulang supaya cache tidak pecah saat memori bertambah. */
  system: string
  /** Ukuran konteks panggilan terakhir. */
  contextTokens: number
  /** Biaya kumulatif sesi menurut CLI. */
  costUsd: number
}

function commandOf(call: AiToolCall): string {
  try {
    return String(
      (JSON.parse(call.function.arguments || '{}') as { command?: unknown }).command ?? ''
    )
  } catch {
    return ''
  }
}

/** Sidik isi pesan (tanpa data gambar) untuk mencocokkan riwayat dengan sesi CLI. */
function signature(messages: AiMessage[]): string {
  const hash = createHash('sha1')
  for (const m of messages) {
    hash.update(`${m.role}\u0000${m.content ?? ''}\u0000${m.tool_call_id ?? ''}\u0000`)
    for (const c of m.tool_calls ?? [])
      hash.update(`${c.id}:${c.function.name}:${c.function.arguments}`)
    hash.update(`#${m.images?.length ?? 0}\u0001`)
  }
  return hash.digest('hex')
}

interface PendingApproval {
  chatId: string
  resolve: (allowed: boolean) => void
}

/** Potong teks panjang dari depan, karena bagian akhir log biasanya paling penting. */
function summarizeMetrics(m: HostMetrics): Record<string, unknown> {
  if (m.status !== 'online') return { status: m.status, error: m.error }
  return {
    status: 'online',
    hostname: m.hostname,
    os: m.os,
    uptime_hours: m.uptimeSeconds ? Math.round(m.uptimeSeconds / 3600) : undefined,
    cpu_percent: m.cpuPercent,
    load: m.load,
    memory_used_percent: m.memory
      ? Math.round((1 - m.memory.availableKb / m.memory.totalKb) * 100)
      : undefined,
    disks: m.disks?.map((d) => ({
      mount: d.mount,
      used_percent: d.totalKb ? Math.round((d.usedKb / d.totalKb) * 100) : 0
    })),
    failed_services: m.failedServices,
    root_access: m.sudo,
    top_processes: m.processes?.slice(0, 5)
  }
}

type ToolBase = { chatId: string; type: 'tool'; callId: string; name: string }

const PLAN_STATUS = new Set<AiPlanItem['status']>(['pending', 'in_progress', 'done', 'skipped'])

/** Rencana dari model, dibersihkan: maksimal 12 langkah, teks pendek, status yang dikenal. */
function planItems(value: unknown): AiPlanItem[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, 12).flatMap((item) => {
    const raw = (item ?? {}) as { step?: unknown; status?: unknown }
    const step = String(raw.step ?? '')
      .trim()
      .slice(0, 120)
    const status = PLAN_STATUS.has(raw.status as AiPlanItem['status'])
      ? (raw.status as AiPlanItem['status'])
      : 'pending'
    return step ? [{ step, status }] : []
  })
}

/** Skrip pengenalan server: hanya membaca, output ringkas. */
const SERVER_FACTS = String.raw`. /etc/os-release 2>/dev/null
echo "os: $PRETTY_NAME (id=$ID like=$ID_LIKE)"
echo "kernel: $(uname -r) $(uname -m) | virt: $(systemd-detect-virt 2>/dev/null || echo '?')"
echo "hostname: $(hostname -f 2>/dev/null || hostname) | user: $(id -un) | uptime: $(uptime -p 2>/dev/null)"
echo "cpu: $(nproc) core | load: $(cut -d' ' -f1-3 /proc/loadavg)"
free -h | awk 'NR==2{print "ram: "$3" dipakai dari "$2", tersedia "$7} NR==3{print "swap: "$3" dari "$2}'
echo "--- disk"
df -hT -x tmpfs -x devtmpfs -x overlay -x squashfs -x efivarfs 2>/dev/null | head -n 12
for m in apt-get dnf yum zypper apk pacman; do command -v $m >/dev/null 2>&1 && { echo "package manager: $m"; break; }; done
echo "init: $(ps -p 1 -o comm= 2>/dev/null) | selinux: $(getenforce 2>/dev/null || echo -) | waktu: $(date '+%F %T %Z')"
echo "--- port listen (proto alamat proses)"
ss -tulnpH 2>/dev/null | awk '{p=$7; sub(/users:\(\("/,"",p); sub(/".*/,"",p); print $1, $5, p}' | sort -u | head -n 40
echo "--- service berjalan"
systemctl list-units --type=service --state=running --no-pager --no-legend 2>/dev/null | awk '{print $1}' | sed 's/\.service$//' | grep -vE '^(systemd-|user@|getty@|serial-getty|dbus|polkit|udisks|ModemManager|multipathd|rsyslog|cron$|irqbalance|unattended-upgrades|snapd|packagekit|networkd-dispatcher|accounts-daemon)' | head -n 60 | tr '\n' ' '; echo
echo "--- service gagal"
systemctl --failed --no-pager --no-legend 2>/dev/null | head -n 10
echo "--- versi"
v() { command -v "$1" >/dev/null 2>&1 && printf '%s: %s\n' "$1" "$("$@" 2>&1 | head -n 1)"; }
v nginx -v; v apache2 -v; v httpd -v; v caddy version; v php -v; v node -v; v python3 --version; v java -version; v go version
v docker --version; v psql --version; v mysql --version; v redis-server --version; v mongod --version; v certbot --version; v kubectl version --client; v k3s --version; v pm2 -v
if command -v docker >/dev/null 2>&1; then
  echo "--- container ($(docker ps -q 2>/dev/null | wc -l) jalan dari $(docker ps -aq 2>/dev/null | wc -l))"
  docker ps -a --format '{{.Names}} | {{.Image}} | {{.Status}} | {{.Ports}}' 2>/dev/null | head -n 30
  docker compose ls 2>/dev/null | head -n 15
fi
echo "--- firewall"
(ufw status 2>/dev/null | head -n 1) || true
command -v firewall-cmd >/dev/null 2>&1 && echo "firewalld: $(firewall-cmd --state 2>&1)"
[ -d /etc/nginx/sites-enabled ] && echo "nginx sites: $(ls /etc/nginx/sites-enabled 2>/dev/null | tr '\n' ' ')"
[ -d /etc/nginx/conf.d ] && echo "nginx conf.d: $(ls /etc/nginx/conf.d 2>/dev/null | tr '\n' ' ')"
true`

/** Satu potongan stream chat completions (Server-Sent Events). */
interface StreamChunk {
  choices?: {
    delta?: {
      content?: string | null
      tool_calls?: {
        index: number
        id?: string
        function?: { name?: string; arguments?: string }
      }[]
    }
  }[]
  error?: { message?: string }
  /** Chunk terakhir bila `stream_options.include_usage` aktif. */
  usage?: {
    prompt_tokens?: number
    completion_tokens?: number
    prompt_tokens_details?: { cached_tokens?: number }
  } | null
}

/**
 * Asisten AI lewat API yang kompatibel OpenAI (misalnya 9router di localhost:20128/v1).
 * Model boleh membaca data Seasible sendiri; perintah ke server selalu menunggu persetujuan.
 */
export class AiService {
  private readonly chats = new Map<string, Chat>()
  private readonly approvals = new Map<string, PendingApproval>()
  private readonly sessions = new Map<string, CliSession>()

  constructor(
    private readonly deps: {
      workflows: WorkflowService
      settings: SettingsService
      inventory: InventoryService
      monitoring: MonitoringService
      runs: RunService
      commands: CommandService
      playbooks: PlaybookService
      environments: EnvironmentService
      skills: SkillService
      cloudflare: CloudflareService
      memory: MemoryService
      actions: ActionLogService
      connector: HostConnector
      events: EventBus
    }
  ) {}

  /** Cek provider yang dipilih: CLI terpasang dan login, atau alamat API dan daftar model. */
  async test(): Promise<AiTestResult> {
    const { provider, baseUrl } = (await this.deps.settings.getSettings()).ai
    if (provider !== 'router') {
      const status = await checkCli(provider)
      return { ...status, models: [] }
    }
    try {
      const res = await fetch(`${baseUrl}/models`, {
        headers: await this.headers(),
        signal: AbortSignal.timeout(10_000)
      })
      if (!res.ok) {
        return {
          ok: false,
          message: `${baseUrl} menjawab ${res.status}. ${res.status === 401 ? 'API key salah atau belum diisi.' : await res.text().then((t) => t.slice(0, 200))}`,
          models: []
        }
      }
      const data = (await res.json()) as { data?: { id: string }[] }
      const models = (data.data ?? []).map((m) => m.id).sort()
      return {
        ok: true,
        message: models.length
          ? `Terhubung. ${models.length} model tersedia.`
          : 'Terhubung, tetapi belum ada model.',
        models
      }
    } catch (error) {
      return {
        ok: false,
        message: `Tidak bisa menghubungi ${baseUrl}: ${toMessage(error)}. Pastikan 9router sudah berjalan.`,
        models: []
      }
    }
  }

  /**
   * Satu giliran asisten: kirim percakapan, jalankan tools yang diminta model, ulangi sampai
   * model selesai menjawab. Teks dialirkan lewat event; percakapan lengkap dikembalikan.
   */
  async chat(
    chatId: string,
    history: AiMessage[],
    context = '',
    mode: AiApprovalMode = 'manual'
  ): Promise<AiMessage[]> {
    const { ai } = await this.deps.settings.getSettings()
    if (ai.provider === 'router' && !ai.model) {
      throw new Error('Pilih model AI dulu di Settings, bagian Asisten AI.')
    }

    this.cancel(chatId)
    const controller = new AbortController()
    this.chats.set(chatId, { controller, mode })
    const messages: AiMessage[] = cleanMessages(history)
    context = `${context}${await this.mentionedMemory(messages)}`

    try {
      for (let step = 0; step < MAX_STEPS; step++) {
        const reply = await this.complete(chatId, ai, messages, context, controller.signal)
        messages.push(reply)
        if (!reply.tool_calls?.length) return messages

        for (const call of reply.tool_calls) {
          if (controller.signal.aborted) break
          const content = await this.runTool(chatId, call, controller.signal)
          messages.push({ role: 'tool', tool_call_id: call.id, content })
        }
        if (controller.signal.aborted) break
      }
      if (!controller.signal.aborted) {
        messages.push({
          role: 'assistant',
          content: 'Saya berhenti di sini supaya tidak berputar terlalu lama. Mau saya lanjutkan?'
        })
      }
      return messages
    } finally {
      this.chats.delete(chatId)
    }
  }

  cancel(chatId: string): void {
    this.chats.get(chatId)?.controller.abort()
    this.chats.delete(chatId)
  }

  approve(approvalId: string, allowed: boolean, autoAfter = false): void {
    const pending = this.approvals.get(approvalId)
    const chat = pending && this.chats.get(pending.chatId)
    if (chat && allowed && autoAfter) chat.mode = 'auto'
    pending?.resolve(Boolean(allowed))
    this.approvals.delete(approvalId)
  }

  /** Event tool terakhir per panggilan, untuk dicatat di riwayat aksi. */
  private readonly lastTool = new Map<string, Extract<AiEvent, { type: 'tool' }>>()

  private emit(event: AiEvent): void {
    if (event.type === 'tool' && LOGGED_TOOLS.has(event.name))
      this.lastTool.set(event.callId, event)
    this.deps.events.emit(IpcChannels.ai.event, event)
  }

  private async headers(): Promise<Record<string, string>> {
    const key = await this.deps.settings.getAiKey()
    return {
      'Content-Type': 'application/json',
      ...(key ? { Authorization: `Bearer ${key}` } : {})
    }
  }

  /** Catatan memori untuk server yang di-@mention di pesan pengguna terakhir. */
  private async mentionedMemory(messages: AiMessage[]): Promise<string> {
    const text = messages.findLast((m) => m.role === 'user')?.content ?? ''
    if (!text.includes('@')) return ''
    const hosts = await this.deps.inventory.listHosts().catch(() => [])
    const blocks: string[] = []
    for (const h of hosts) {
      const token = /^[\w-]+(?:\.[\w-]+)*$/.test(h.name) ? h.name : `[${h.name}]`
      if (!text.toLowerCase().includes(`@${token.toLowerCase()}`)) continue
      const block = await this.deps.memory.hostBlock(h.name)
      if (block) blocks.push(block)
    }
    return blocks.length ? `\n\n${blocks.join('\n\n')}` : ''
  }

  /** Minta satu jawaban (streaming) dan rakit teks serta tool call-nya. */
  private async complete(
    chatId: string,
    ai: AiSettings,
    messages: AiMessage[],
    context: string,
    signal: AbortSignal
  ): Promise<AiMessage> {
    const skills = await this.deps.skills.list().catch(() => [])
    const index = skills.length
      ? `\n\nDaftar skill (baca dengan read_skill sebelum bekerja di bidangnya):\n${skills
          .map(
            (s) =>
              `- ${s.name}: ${s.description || s.title}${s.source === 'custom' ? ' (custom)' : ''}`
          )
          .join('\n')}`
      : ''
    // Prompt sistem dibuat tetap supaya cache provider kena di setiap langkah; konteks halaman
    // yang berubah tiap pesan ditempel ke pesan pengguna terakhir.
    const memory = await this.deps.memory.promptBlock().catch(() => '')
    const cloudflare = await this.deps.cloudflare
      .status()
      .then((s) => s.connected)
      .catch(() => false)
    const tools = cloudflare ? TOOLS : TOOLS_NO_CLOUDFLARE
    const system = `${SYSTEM_PROMPT}${cloudflare ? CLOUDFLARE_PROMPT : CLOUDFLARE_OFF}${index}${memory}`
    if (ai.provider !== 'router')
      return this.completeWithCli(
        chatId,
        ai,
        messages,
        `${system}\n${toolInstructions(tools)}`,
        context,
        signal
      )
    const request = async (includeUsage: boolean): Promise<Response> => {
      try {
        return await fetch(`${ai.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: await this.headers(),
          signal,
          body: JSON.stringify({
            model: ai.model,
            stream: true,
            ...(includeUsage ? { stream_options: { include_usage: true } } : {}),
            messages: [
              { role: 'system', content: system },
              ...withImageParts(withPageContext(messages, context))
            ],
            tools
          })
        })
      } catch (error) {
        if (signal.aborted) throw error
        throw new Error(
          `Tidak bisa menghubungi AI di ${ai.baseUrl}: ${toMessage(error)}. Pastikan 9router berjalan.`,
          { cause: error }
        )
      }
    }
    let res = await request(true)
    // Sebagian server tidak mengenal stream_options; ulangi tanpa laporan token.
    if (res.status === 400 || res.status === 422) {
      const text = await res.text().catch(() => '')
      if (/stream_options|include_usage/i.test(text)) res = await request(false)
      else throw new Error(`AI menolak permintaan (${res.status}): ${text.slice(0, 300)}`)
    }
    if (!res.ok || !res.body) {
      const text = await res.text().catch(() => '')
      throw new Error(`AI menolak permintaan (${res.status}): ${text.slice(0, 300)}`)
    }

    let content = ''
    let usage: StreamChunk['usage']
    const calls: AiToolCall[] = []
    const decoder = new TextDecoder()
    const reader = res.body.getReader()
    let buffer = ''

    const handle = (line: string): void => {
      if (!line.startsWith('data:')) return
      const data = line.slice(5).trim()
      if (!data || data === '[DONE]') return
      let chunk: StreamChunk
      try {
        chunk = JSON.parse(data) as StreamChunk
      } catch {
        return
      }
      if (chunk.error) throw new Error(`AI: ${chunk.error.message ?? 'kesalahan tidak dikenal'}`)
      if (chunk.usage) usage = chunk.usage
      const delta = chunk.choices?.[0]?.delta
      if (!delta) return
      if (delta.content) {
        content += delta.content
        this.emit({ chatId, type: 'delta', text: delta.content })
      }
      for (const part of delta.tool_calls ?? []) {
        const call = (calls[part.index] ??= {
          id: '',
          type: 'function',
          function: { name: '', arguments: '' }
        })
        if (part.id) call.id = part.id
        if (part.function?.name) call.function.name += part.function.name
        if (part.function?.arguments) call.function.arguments += part.function.arguments
      }
    }

    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) handle(line.trim())
    }
    if (buffer.trim()) handle(buffer.trim())
    if (usage) {
      this.emit({
        chatId,
        type: 'usage',
        usage: {
          provider: 'router',
          model: ai.model,
          inputTokens: usage.prompt_tokens ?? 0,
          outputTokens: usage.completion_tokens ?? 0,
          cachedTokens: usage.prompt_tokens_details?.cached_tokens ?? 0
        }
      })
    }

    const toolCalls = calls.filter(Boolean).map((c) => ({ ...c, id: c.id || randomUUID() }))
    return {
      role: 'assistant',
      content: content || null,
      ...(toolCalls.length ? { tool_calls: toolCalls } : {})
    }
  }

  /**
   * Claude Code / Codex: percakapan dikirim sebagai teks, tool dipanggil lewat blok
   * `<tool_call>`, lalu dirakit kembali ke format pesan yang sama dengan provider API.
   */
  private async completeWithCli(
    chatId: string,
    ai: AiSettings,
    messages: AiMessage[],
    system: string,
    context: string,
    signal: AbortSignal,
    fresh = false
  ): Promise<AiMessage> {
    const stream = new ToolCallStream()
    const show = (text: string): void => {
      if (text) this.emit({ chatId, type: 'delta', text })
    }
    // Claude Code: lanjutkan sesi yang sama bila riwayat masih cocok, jadi yang dikirim hanya
    // pesan baru (hasil tool atau pesan pengguna) dan sisanya dibaca dari cache.
    const claude = ai.provider === 'claude'
    const prev = claude && !fresh ? this.sessions.get(chatId) : undefined
    const resume =
      prev &&
      messages.length > prev.covered &&
      prev.contextTokens < COMPACT_AT_TOKENS &&
      signature(messages.slice(0, prev.covered)) === prev.signature
        ? prev
        : undefined
    const from = resume?.covered ?? 0
    const session = claude
      ? { id: resume?.id ?? randomUUID(), resume: Boolean(resume), costSoFar: resume?.costUsd ?? 0 }
      : undefined
    let sessionCost = session?.costSoFar ?? 0
    this.sessions.delete(chatId)
    // Catatan memori atau skill baru di tengah sesi sudah diketahui AI dari percakapan itu sendiri.
    const sessionSystem = resume?.system ?? system

    const { byMessage, sent } = numberImages(messages)
    // Gambar lama sudah ada di sesi; yang dikirim hanya lampiran pesan baru.
    const fromImage = byMessage.slice(0, from).flat().length
    let contextTokens = 0
    const input = {
      system: sessionSystem,
      prompt: renderTranscript(messages, {
        imageNumbers: byMessage.map((refs) => refs.map((r) => r.n)),
        from,
        context,
        compact: !resume
      }),
      images: sent.filter((r) => r.n > fromImage),
      signal,
      onText: (text: string) => show(stream.push(text)),
      onSessionCost: (cost: number) => (sessionCost = cost),
      onUsage: (usage: Omit<AiUsage, 'provider'>) => {
        contextTokens = usage.inputTokens + usage.outputTokens
        this.emit({ chatId, type: 'usage', usage: { ...usage, provider: ai.provider } })
      }
    }
    try {
      if (claude) await completeWithClaude({ ...input, model: ai.claudeModel, session })
      else await completeWithCodex({ ...input, model: ai.codexModel })
    } catch (error) {
      // Sesi hilang (misalnya dibersihkan): ulangi sekali dengan sesi baru dan transkrip penuh.
      if (error instanceof SessionLostError && !stream.result().content)
        return this.completeWithCli(chatId, ai, messages, system, context, signal, true)
      throw error
    }
    show(stream.flush())
    const reply = stream.result()
    if (session) {
      const all = [...messages, reply]
      this.sessions.set(chatId, {
        id: session.id,
        covered: all.length,
        signature: signature(all),
        system: sessionSystem,
        contextTokens,
        costUsd: sessionCost
      })
    }
    return reply
  }

  /** Jalankan tool lalu catat aksi yang mengubah sesuatu ke riwayat. */
  private async runTool(chatId: string, call: AiToolCall, signal: AbortSignal): Promise<string> {
    const output = await this.executeTool(chatId, call, signal)
    const event = this.lastTool.get(call.id)
    this.lastTool.delete(call.id)
    // Perintah yang hanya membaca tidak mengubah apa pun, jadi tidak perlu masuk riwayat.
    if (event && call.function.name === 'run_command' && isReadOnlyCommand(commandOf(call)))
      return output
    if (event) await this.logAction(chatId, call, event, output).catch(() => undefined)
    return output
  }

  private async logAction(
    chatId: string,
    call: AiToolCall,
    event: Extract<AiEvent, { type: 'tool' }>,
    output: string
  ): Promise<void> {
    let args: Record<string, unknown> = {}
    try {
      args = JSON.parse(call.function.arguments || '{}') as Record<string, unknown>
    } catch {
      // argumen rusak sudah ditolak executeTool
    }
    let file: { path?: string; backup?: string } = {}
    if (call.function.name === 'write_file') {
      try {
        const parsed = JSON.parse(output) as { path?: unknown; backup?: unknown }
        file = {
          path: typeof parsed.path === 'string' ? parsed.path : undefined,
          backup: typeof parsed.backup === 'string' ? parsed.backup : undefined
        }
      } catch {
        // gagal menulis: tidak ada backup
      }
    }
    await this.deps.actions.record({
      chatId,
      tool: call.function.name,
      targets: actionTargets(args),
      summary: event.summary,
      status: event.status === 'running' ? 'error' : event.status,
      ...(event.runId ? { runId: event.runId } : {}),
      ...file
    })
  }

  private async executeTool(
    chatId: string,
    call: AiToolCall,
    signal: AbortSignal
  ): Promise<string> {
    let args: Record<string, unknown>
    try {
      args = JSON.parse(call.function.arguments || '{}') as Record<string, unknown>
    } catch {
      return 'Argumen tool bukan JSON yang valid.'
    }
    const name = call.function.name
    const base = { chatId, type: 'tool' as const, callId: call.id, name }

    try {
      if (name === 'copy_files' || name === 'write_file') {
        return await runServerTool(name, args, {
          inventory: this.deps.inventory,
          connector: this.deps.connector,
          signal,
          approve: (request) => this.askApproval(chatId, signal, request),
          progress: (summary, status) => this.emit({ ...base, summary, status })
        })
      }
      if (name.startsWith('cloudflare_')) {
        let summary = name
        return await runCloudflareTool(name, args, {
          cf: this.deps.cloudflare,
          approve: (request) => this.askApproval(chatId, signal, { ...request, asRoot: false }),
          progress: (text, status, runId) => {
            summary = text
            this.emit({ ...base, summary: text, status, ...(runId ? { runId } : {}) })
          },
          waitRun: async (run) => {
            const done = await this.deps.runs.waitFor(run.id)
            this.emit({
              ...base,
              summary,
              status: done.status === 'success' ? 'done' : 'error',
              runId: run.id
            })
            return JSON.stringify({
              status: done.status,
              hosts: done.hosts?.map((h) => ({ host: h.host, problem: h.problem?.message })),
              output: clipOutput(await this.deps.runs.log(run.id))
            })
          }
        })
      }
      switch (name) {
        case 'list_hosts': {
          this.emit({ ...base, summary: 'Melihat daftar server', status: 'running' })
          const [hosts, groups] = await Promise.all([
            this.deps.inventory.listHosts(),
            this.deps.inventory.listGroups()
          ])
          this.emit({ ...base, summary: 'Melihat daftar server', status: 'done' })
          return JSON.stringify(
            hosts.map((h) => ({
              name: h.name,
              address: h.address,
              port: h.port,
              user: h.user || 'root',
              groups: groups.filter((g) => h.groupIds.includes(g.id)).map((g) => g.name),
              root_method: h.becomeMethod ?? 'sudo',
              active: !h.disabled,
              notes: h.notes || undefined
            }))
          )
        }
        case 'host_status': {
          const hostName = String(args.host ?? '')
          const summary = `Mengecek kondisi ${hostName}`
          this.emit({ ...base, summary, status: 'running' })
          const host = (await this.deps.inventory.listHosts()).find((h) => h.name === hostName)
          if (!host) {
            this.emit({ ...base, summary, status: 'error' })
            return `Host "${hostName}" tidak ada di inventory.`
          }
          const [metrics] = await this.deps.monitoring.snapshot([host.id])
          this.emit({ ...base, summary, status: 'done' })
          return JSON.stringify(metrics ? summarizeMetrics(metrics) : { status: 'unknown' })
        }
        case 'recent_runs': {
          this.emit({ ...base, summary: 'Melihat riwayat run', status: 'running' })
          const limit = Math.min(30, Math.max(1, Number(args.limit) || 10))
          const runs = (await this.deps.runs.list()).slice(0, limit)
          this.emit({ ...base, summary: 'Melihat riwayat run', status: 'done' })
          return JSON.stringify(
            runs.map((r) => ({
              id: r.id,
              name: r.label ?? r.playbook,
              status: r.status,
              target: r.limit || 'semua',
              started: r.startedAt,
              error: r.error,
              failed_hosts: r.hosts
                ?.filter((h) => h.problem)
                .map((h) => ({
                  host: h.host,
                  problem: h.problem?.kind,
                  message: h.problem?.message
                })),
              access: r.access
            }))
          )
        }
        case 'read_run_log': {
          const runId = String(args.run_id ?? '')
          this.emit({ ...base, summary: 'Membaca log run', status: 'running', runId })
          const log = await this.deps.runs.log(runId)
          this.emit({ ...base, summary: 'Membaca log run', status: 'done', runId })
          return log ? clipOutput(log) : 'Log run tidak ditemukan.'
        }
        case 'list_packages': {
          this.emit({ ...base, summary: 'Melihat katalog paket', status: 'done' })
          return JSON.stringify(
            recipeCatalog().map((r) => ({
              id: r.id,
              label: r.label,
              category: r.category,
              description: r.description,
              options: r.options.map((o) => ({
                key: o.key,
                type: o.type,
                default: o.default,
                ...(o.choices ? { choices: o.choices.map((c) => c.value) } : {}),
                ...(o.hint ? { hint: o.hint } : {})
              }))
            }))
          )
        }
        case 'list_workflows': {
          this.emit({ ...base, summary: 'Melihat daftar workflow', status: 'done' })
          return JSON.stringify(await this.deps.workflows.list())
        }
        case 'get_workflow': {
          const workflow = await this.deps.workflows.get(String(args.workflow_id ?? ''))
          this.emit({
            ...base,
            summary: `Membaca workflow ${workflow.name}`,
            status: 'done',
            workflowId: workflow.id
          })
          return JSON.stringify({
            id: workflow.id,
            name: workflow.name,
            description: workflow.description,
            flows: describeWorkflow(workflow).map((plan) => ({
              target: plan.target || 'semua server',
              steps: plan.steps.map((s) => ({ package: s.recipeId, options: s.options }))
            }))
          })
        }
        case 'list_playbooks': {
          this.emit({ ...base, summary: 'Melihat daftar playbook', status: 'done' })
          return JSON.stringify(await this.deps.playbooks.list())
        }
        case 'read_playbook': {
          const file = await this.deps.playbooks.read(String(args.name ?? '').trim())
          this.emit({
            ...base,
            summary: `Membaca playbook ${file.name}`,
            status: 'done',
            playbook: file.name
          })
          // Rahasia yang tertulis langsung tidak ikut dikirim ke provider AI.
          const content = redactHardcodedSecrets(file.content)
          return content.length > MAX_PLAYBOOK_READ
            ? `${content.slice(0, MAX_PLAYBOOK_READ)}\n...(dipotong)`
            : content
        }
        case 'list_environments': {
          this.emit({ ...base, summary: 'Melihat daftar environment', status: 'done' })
          const envs = await this.deps.environments.list()
          return JSON.stringify(
            envs.map((env) => ({
              name: env.name,
              variables: env.variables.map((v) =>
                v.secret
                  ? { name: v.name, secret: true, filled: v.hasValue }
                  : { name: v.name, value: v.value }
              )
            }))
          )
        }
        case 'save_playbook':
          return await this.savePlaybook(chatId, base, args, signal)
        case 'run_playbook':
          return await this.runPlaybook(chatId, call, args, signal)
        case 'save_workflow':
          return await this.saveWorkflow(base, args)
        case 'run_workflow':
          return await this.runWorkflow(chatId, call, args, signal)
        case 'run_command':
          return await this.runCommand(chatId, call, args, signal)
        case 'server_facts':
          return await this.serverFacts(base, args)
        case 'read_file':
          return await this.readFile(base, args)
        case 'check_url': {
          const url = String(args.url ?? '').trim()
          const summary = `Mengecek ${url}`
          this.emit({ ...base, summary, status: 'running' })
          const result = await checkUrl(url)
          this.emit({ ...base, summary, status: 'error' in result ? 'error' : 'done' })
          return JSON.stringify(result)
        }
        case 'update_plan': {
          const items = planItems(args.items)
          if (!items.length) return 'Rencana kosong.'
          this.emit({ chatId, type: 'plan', items })
          return 'Rencana ditampilkan.'
        }
        case 'read_skill': {
          const skill = await this.deps.skills.get(String(args.name ?? ''))
          if (!skill) {
            const names = (await this.deps.skills.list()).map((s) => s.name).join(', ')
            return `Skill "${String(args.name ?? '')}" tidak ada. Yang tersedia: ${names}`
          }
          this.emit({ ...base, summary: `Membaca skill ${skill.title}`, status: 'done' })
          return `# Skill: ${skill.title}\n\n${skill.content}`
        }
        case 'find_skills': {
          const query = String(args.query ?? '')
          this.emit({ ...base, summary: `Mencari skill: ${query}`, status: 'done' })
          const found = await this.deps.skills.search(query)
          return found.length
            ? JSON.stringify(found.map((s) => ({ name: s.name, description: s.description })))
            : 'Tidak ada skill yang cocok. Kerjakan dengan pengetahuanmu sendiri dan bukti dari server.'
        }
        case 'remember': {
          const host = String(args.host ?? '').trim() || null
          if (host && !(await this.deps.inventory.listHosts()).some((h) => h.name === host))
            return `Host "${host}" tidak ada di inventory. Simpan tanpa host atau pakai nama yang benar.`
          const note = await this.deps.memory.save({ host, text: String(args.note ?? '') }, 'ai')
          this.emit({
            ...base,
            summary: `Mengingat${host ? ` (${host})` : ''}: ${note.text.slice(0, 80)}`,
            status: 'done'
          })
          return `Tersimpan di memori dengan id ${note.id}.`
        }
        case 'recall': {
          const host = String(args.host ?? '').trim()
          this.emit({ ...base, summary: `Membaca memori ${host}`, status: 'done' })
          return (await this.deps.memory.hostBlock(host)) || `Belum ada catatan untuk ${host}.`
        }
        case 'forget': {
          const id = String(args.id ?? '').trim()
          const removed = await this.deps.memory.remove(id)
          this.emit({
            ...base,
            summary: `Menghapus catatan memori ${id}`,
            status: removed ? 'done' : 'error'
          })
          return removed ? 'Catatan dihapus.' : `Catatan ${id} tidak ditemukan.`
        }
        case 'save_skill': {
          const input = {
            name: String(args.name ?? ''),
            title: String(args.title ?? ''),
            description: String(args.description ?? ''),
            tags: Array.isArray(args.tags) ? args.tags.map(String) : [],
            content: redactSecrets(String(args.content ?? ''))
          }
          const saved = await this.deps.skills.save(input)
          this.emit({ ...base, summary: `Menyimpan skill ${saved.title}`, status: 'done' })
          return `Skill "${saved.name}" tersimpan${saved.overrides ? ' (menimpa skill bawaan)' : ''}. Bisa diubah atau dihapus pengguna di halaman Asisten, menu Skill.`
        }
        default:
          return `Tool "${name}" tidak dikenal.`
      }
    } catch (error) {
      this.emit({ ...base, summary: name, status: 'error' })
      return `Gagal: ${toMessage(error)}`
    }
  }

  private async runCommand(
    chatId: string,
    call: AiToolCall,
    args: Record<string, unknown>,
    signal: AbortSignal
  ): Promise<string> {
    const command = String(args.command ?? '').trim()
    const target = String(args.target ?? '').trim()
    const asRoot = Boolean(args.as_root)
    const base = { chatId, type: 'tool' as const, callId: call.id, name: 'run_command' }
    const summary = `${command.split('\n')[0]} · ${target || 'semua server'}${asRoot ? ' · root' : ''}`
    if (!command) return 'Perintah kosong.'

    // Perintah yang hanya membaca langsung jalan; sisanya menunggu persetujuan.
    const allowed =
      isReadOnlyCommand(command) ||
      (await this.askApproval(chatId, signal, {
        title: 'AI ingin menjalankan perintah di',
        command,
        target: target || 'semua server',
        asRoot,
        reason: dangerReason(command) ?? ''
      }))
    if (!allowed) {
      this.emit({ ...base, summary, status: 'denied' })
      return 'Pengguna MENOLAK perintah ini. Jangan jalankan ulang; tanyakan atau tawarkan alternatif.'
    }

    this.emit({ ...base, summary, status: 'running' })
    const run = await this.deps.commands.run({ command, limit: target, become: asRoot })
    this.emit({ ...base, summary, status: 'running', runId: run.id })
    const done = await this.deps.runs.waitFor(run.id)
    this.emit({
      ...base,
      summary,
      status: done.status === 'success' ? 'done' : 'error',
      runId: run.id
    })
    const log = await this.deps.runs.log(run.id)
    return JSON.stringify({
      status: done.status,
      hosts: done.hosts?.map((h) => ({
        host: h.host,
        failed: h.failed > 0 || h.unreachable > 0,
        problem: h.problem?.message
      })),
      access: done.access,
      output: clipOutput(log)
    })
  }

  /** Periksa YAML playbook, lalu simpan. Mengganti file yang ada menunggu persetujuan. */
  private async savePlaybook(
    chatId: string,
    base: { chatId: string; type: 'tool'; callId: string; name: string },
    args: Record<string, unknown>,
    signal: AbortSignal
  ): Promise<string> {
    let name = String(args.name ?? '').trim()
    if (name && !/\.ya?ml$/i.test(name)) name = `${name}.yml`
    const content = String(args.content ?? '')
      .replace(/\r\n/g, '\n')
      .trimEnd()
    const summary = `Menyimpan playbook ${name}`
    const fail = (message: string): string => {
      this.emit({ ...base, summary, status: 'error' })
      return message
    }
    if (!PLAYBOOK_FILENAME.test(name))
      return fail(
        'Nama file tidak valid: akhiri .yml dan pakai huruf, angka, titik, garis bawah, atau tanda hubung.'
      )
    const problem = playbookProblem(content)
    if (problem) return fail(`Playbook belum disimpan: ${problem} Perbaiki lalu panggil lagi.`)
    const hardcoded = findHardcodedSecrets(content)
    if (hardcoded.length) {
      return fail(
        `Playbook belum disimpan: ada nilai rahasia yang ditulis langsung (${hardcoded
          .map((s) => `baris ${s.line} ${s.key}`)
          .join(
            ', '
          )}). Ganti dengan "{{ nama_variabel }}", simpan lagi, lalu minta pengguna mengisi nilainya sebagai Rahasia di Environment.`
      )
    }

    const exists = (await this.deps.playbooks.list()).some((p) => p.name === name)
    if (exists) {
      const previous = (await this.deps.playbooks.read(name)).content
      if (previous.trimEnd() === content) {
        this.emit({
          ...base,
          summary: `Playbook ${name} tidak berubah`,
          status: 'done',
          playbook: name
        })
        return JSON.stringify({ name, saved: true, unchanged: true })
      }
      const allowed = await this.askApproval(chatId, signal, {
        title: 'AI ingin mengganti isi playbook',
        command: content,
        target: name,
        asRoot: false,
        reason: ''
      })
      if (!allowed) {
        this.emit({ ...base, summary, status: 'denied', playbook: name })
        return 'Pengguna MENOLAK mengganti playbook ini. Tawarkan menyimpan dengan nama lain.'
      }
    }

    this.emit({ ...base, summary, status: 'running' })
    await this.deps.playbooks.save({ name, content: `${content}\n` }, exists ? name : undefined)
    this.emit({
      ...base,
      summary: `Playbook ${name} ${exists ? 'diperbarui' : 'dibuat'}`,
      status: 'done',
      playbook: name
    })
    return JSON.stringify({ name, saved: true, replaced: exists })
  }

  private async runPlaybook(
    chatId: string,
    call: AiToolCall,
    args: Record<string, unknown>,
    signal: AbortSignal
  ): Promise<string> {
    const name = String(args.name ?? '').trim()
    const target = String(args.target ?? '').trim()
    const checkMode = Boolean(args.check_mode)
    const envName = String(args.environment ?? '').trim()
    const base = { chatId, type: 'tool' as const, callId: call.id, name: 'run_playbook' }
    const environment = envName ? await this.deps.environments.find(envName) : null
    if (envName && !environment) {
      return `Environment "${envName}" tidak ada. Panggil list_environments untuk melihat nama yang benar.`
    }
    const summary = `Playbook ${name}${target ? ` · ${target}` : ''}${checkMode ? ' (check mode)' : ''}`
    const file = await this.deps.playbooks.read(name)

    const allowed = await this.askApproval(chatId, signal, {
      title: checkMode ? 'AI ingin mensimulasikan playbook di' : 'AI ingin menjalankan playbook di',
      command: `# ${file.name}${checkMode ? ' (check mode, tidak mengubah server)' : ''}${environment ? `\n# environment: ${environment.name}` : ''}\n${file.content}`,
      target: target || 'host sesuai playbook',
      asRoot: /become:\s*(true|yes)/i.test(file.content),
      reason: ''
    })
    if (!allowed) {
      this.emit({ ...base, summary, status: 'denied', playbook: name })
      return 'Pengguna MENOLAK menjalankan playbook ini. Jangan jalankan ulang tanpa diminta.'
    }

    this.emit({ ...base, summary, status: 'running', playbook: name })
    const run = await this.deps.runs.start({
      playbook: name,
      limit: target,
      checkMode,
      verbosity: 0,
      extraVars: '',
      environment: environment?.id
    })
    this.emit({ ...base, summary, status: 'running', runId: run.id, playbook: name })
    const done = await this.deps.runs.waitFor(run.id)
    this.emit({
      ...base,
      summary,
      status: done.status === 'success' ? 'done' : 'error',
      runId: run.id,
      playbook: name
    })
    return JSON.stringify({
      status: done.status,
      hosts: done.hosts?.map((h) => ({
        host: h.host,
        failed: h.failed > 0 || h.unreachable > 0,
        problem: h.problem?.message
      })),
      access: done.access,
      output: clipOutput(await this.deps.runs.log(run.id))
    })
  }

  /** Bangun graf dari alur yang diminta model, validasi, lalu simpan. */
  private async saveWorkflow(
    base: { chatId: string; type: 'tool'; callId: string; name: string },
    args: Record<string, unknown>
  ): Promise<string> {
    const name = String(args.name ?? '').trim()
    const summary = `Menyusun workflow ${name}`
    this.emit({ ...base, summary, status: 'running' })

    const catalog = new Map(recipeCatalog().map((r) => [r.id, r]))
    const flows = Array.isArray(args.flows) ? (args.flows as Record<string, unknown>[]) : []
    if (!name || flows.length === 0) {
      this.emit({ ...base, summary, status: 'error' })
      return 'Nama dan minimal satu alur (flows) wajib diisi.'
    }

    const plans: WorkflowPlan[] = []
    for (const flow of flows) {
      const steps = Array.isArray(flow.steps) ? (flow.steps as Record<string, unknown>[]) : []
      const plan: WorkflowPlan = { target: String(flow.target ?? '').trim(), steps: [] }
      for (const step of steps) {
        const recipe = catalog.get(String(step.package ?? ''))
        if (!recipe) {
          this.emit({ ...base, summary, status: 'error' })
          return `Paket "${String(step.package)}" tidak ada. Panggil list_packages untuk melihat id yang benar.`
        }
        const given = (step.options ?? {}) as Record<string, unknown>
        const options: Record<string, RecipeOptionValue> = {}
        for (const option of recipe.options) {
          const value = given[option.key]
          if (value === undefined || value === null) options[option.key] = option.default
          else if (option.type === 'boolean')
            options[option.key] = value === true || value === 'true'
          else options[option.key] = Array.isArray(value) ? value.join(', ') : String(value)
        }
        plan.steps.push({ recipeId: recipe.id, label: recipe.label, options })
      }
      if (plan.steps.length === 0) {
        this.emit({ ...base, summary, status: 'error' })
        return 'Setiap alur butuh minimal satu langkah.'
      }
      plans.push(plan)
    }

    const input: WorkflowInput = {
      id: String(args.workflow_id ?? '').trim() || undefined,
      name,
      description: String(args.description ?? '').trim(),
      ...layoutWorkflow(plans)
    }
    // Validasi seperti saat dijalankan; workflow tetap disimpan supaya pengguna bisa melengkapinya.
    let problem = ''
    try {
      this.deps.workflows.preview(input)
    } catch (error) {
      problem = toMessage(error)
    }
    const saved = await this.deps.workflows.save(input)
    this.emit({
      ...base,
      summary: `Workflow ${saved.name} disimpan`,
      status: 'done',
      workflowId: saved.id
    })
    return JSON.stringify({
      workflow_id: saved.id,
      saved: true,
      ready_to_run: !problem,
      ...(problem ? { needs_attention: problem } : {})
    })
  }

  private async runWorkflow(
    chatId: string,
    call: AiToolCall,
    args: Record<string, unknown>,
    signal: AbortSignal
  ): Promise<string> {
    const workflow = await this.deps.workflows.get(String(args.workflow_id ?? ''))
    const checkMode = Boolean(args.check_mode)
    const plans = describeWorkflow(workflow)
    const base = { chatId, type: 'tool' as const, callId: call.id, name: 'run_workflow' }
    const summary = `Workflow ${workflow.name}${checkMode ? ' (check mode)' : ''}`
    this.deps.workflows.preview(workflow)

    const allowed = await this.askApproval(chatId, signal, {
      title: checkMode ? 'AI ingin mensimulasikan workflow di' : 'AI ingin menjalankan workflow di',
      command: [
        `Workflow: ${workflow.name}${checkMode ? ' (check mode, tidak mengubah server)' : ''}`,
        ...plans.flatMap((plan) => [
          `${plan.target || 'Semua server'}:`,
          ...plan.steps.map((step, i) => `  ${i + 1}. ${step.label}`)
        ])
      ].join('\n'),
      target: [...new Set(plans.map((p) => p.target || 'semua server'))].join(', '),
      asRoot: true,
      reason: ''
    })
    if (!allowed) {
      this.emit({ ...base, summary, status: 'denied', workflowId: workflow.id })
      return 'Pengguna MENOLAK menjalankan workflow ini. Jangan jalankan ulang tanpa diminta.'
    }

    this.emit({ ...base, summary, status: 'running', workflowId: workflow.id })
    const run = await this.deps.workflows.run({ workflow, checkMode })
    this.emit({ ...base, summary, status: 'running', runId: run.id, workflowId: workflow.id })
    const done = await this.deps.runs.waitFor(run.id)
    this.emit({
      ...base,
      summary,
      status: done.status === 'success' ? 'done' : 'error',
      runId: run.id,
      workflowId: workflow.id
    })
    return JSON.stringify({
      status: done.status,
      hosts: done.hosts?.map((h) => ({
        host: h.host,
        failed: h.failed > 0 || h.unreachable > 0,
        problem: h.problem?.message
      })),
      access: done.access,
      output: clipOutput(await this.deps.runs.log(run.id))
    })
  }

  /** Jalankan perintah hanya-baca di satu host dan kembalikan output-nya (tanpa kartu izin). */
  private async readOnly(
    hostName: string,
    command: string,
    asRoot = true
  ): Promise<{ ok: boolean; output: string; runId: string }> {
    const host = (await this.deps.inventory.listHosts()).find((h) => h.name === hostName)
    if (!host) throw new Error(`Host "${hostName}" tidak ada di inventory.`)
    if (host.disabled) throw new Error(`Host "${hostName}" sedang dinonaktifkan di Inventory.`)
    const run = await this.deps.commands.run({ command, limit: host.name, become: asRoot })
    const done = await this.deps.runs.waitFor(run.id)
    const log = (await this.deps.runs.log(run.id)) ?? ''
    // Akses root gagal (misalnya sudo butuh password): ulangi sebagai user biasa.
    if (done.status !== 'success' && asRoot && /sudo|become|password is required/i.test(log))
      return this.readOnly(hostName, command, false)
    return {
      ok: done.status === 'success',
      output: clipOutput(log, MAX_TOOL_OUTPUT * 2),
      runId: run.id
    }
  }

  private async serverFacts(base: ToolBase, args: Record<string, unknown>): Promise<string> {
    const host = String(args.host ?? '').trim()
    // Hasil yang masih segar dipakai ulang: tidak perlu SSH lagi dan jauh lebih sedikit token.
    if (!args.refresh) {
      const cached = await this.deps.memory.facts(host)
      if (cached) {
        const hours = Math.max(0, (Date.now() - Date.parse(cached.at)) / 3_600_000)
        const age =
          hours < 1 ? `${Math.max(1, Math.round(hours * 60))} menit` : `${Math.round(hours)} jam`
        this.emit({
          ...base,
          summary: `Mengenali server ${host} (tersimpan ${age} lalu)`,
          status: 'done'
        })
        return `(Hasil tersimpan ${age} lalu. Panggil server_facts dengan refresh=true bila butuh keadaan terbaru.)\n${cached.text}${await this.notesFor(host)}`
      }
    }
    const summary = `Mengenali server ${host}`
    this.emit({ ...base, summary, status: 'running' })
    const result = await this.readOnly(host, SERVER_FACTS)
    this.emit({ ...base, summary, status: result.ok ? 'done' : 'error', runId: result.runId })
    if (result.ok) await this.deps.memory.saveFacts(host, result.output).catch(() => undefined)
    return `${result.output}${await this.notesFor(host)}`
  }

  private async notesFor(host: string): Promise<string> {
    const block = await this.deps.memory.hostBlock(host).catch(() => '')
    return block ? `\n\n${block}` : ''
  }

  private async readFile(base: ToolBase, args: Record<string, unknown>): Promise<string> {
    const host = String(args.host ?? '').trim()
    const path = posix.normalize(String(args.path ?? '').trim())
    const summary = `Membaca ${path} · ${host}`
    if (!path.startsWith('/') || /[\0\n]/.test(path))
      return 'Path harus absolut, misalnya /var/log/nginx/error.log.'
    const forbidden = forbiddenPath(path)
    if (forbidden) return `File ini tidak dibaca karena ${forbidden}.`
    const lines = Math.min(400, Math.max(1, Number(args.lines) || 150))
    const grep = String(args.grep ?? '').trim()
    const quote = (v: string): string => `'${v.replace(/'/g, `'\\''`)}'`
    const pick = args.from_start ? `head -n ${lines}` : `tail -n ${lines}`
    const read = grep ? `grep -n -i -E -- ${quote(grep)} "$f" | ${pick}` : `${pick} "$f"`
    const command = [
      `f=${quote(path)}`,
      // Symlink ke file rahasia juga ditolak.
      'case "$(readlink -f -- "$f")" in /etc/shadow*|/etc/gshadow*|*/id_rsa|*/id_dsa|*/id_ecdsa|*/id_ed25519|*/ssh_host_*_key|*/private/*|*privkey*.pem|*.key) echo "Tidak dibaca: file berisi rahasia."; exit 0;; esac',
      'if [ -d "$f" ]; then ls -la "$f" | head -n 200; exit 0; fi',
      'if [ ! -e "$f" ]; then echo "Tidak ada: $f"; exit 0; fi',
      'echo "# $(stat -c \'%s byte, diubah %y, milik %U:%G, mode %a\' "$f")"',
      'if ! grep -Iq . "$f" 2>/dev/null && [ -s "$f" ]; then echo "File biner, tidak ditampilkan."; exit 0; fi',
      read
    ].join('\n')
    this.emit({ ...base, summary, status: 'running' })
    const result = await this.readOnly(host, command)
    this.emit({ ...base, summary, status: result.ok ? 'done' : 'error', runId: result.runId })
    return result.output
  }

  /** Tampilkan kartu izin dan tunggu jawaban pengguna. Dibatalkan berarti ditolak. */
  private async askApproval(
    chatId: string,
    signal: AbortSignal,
    request: { title: string; command: string; target: string; asRoot: boolean; reason: string }
  ): Promise<boolean> {
    const approvalId = randomUUID()
    // Mode Otomatis: yang tidak berisiko langsung jalan, kartunya tetap tampil sebagai catatan.
    if (this.chats.get(chatId)?.mode === 'auto' && !request.reason) {
      this.emit({ chatId, type: 'approval', approvalId, ...request, auto: true })
      return true
    }
    const allowed = await new Promise<boolean>((resolve) => {
      this.approvals.set(approvalId, { chatId, resolve })
      signal.addEventListener('abort', () => resolve(false), { once: true })
      this.emit({ chatId, type: 'approval', approvalId, ...request })
    })
    this.approvals.delete(approvalId)
    return allowed
  }
}

/** Kesalahan struktur playbook yang jelas sebelum disimpan, atau null bila tampak benar. */
export function playbookProblem(content: string): string | null {
  if (!content.trim()) return 'isinya kosong.'
  let data: unknown
  try {
    data = parseYaml(content)
  } catch (error) {
    return `YAML tidak valid (${toMessage(error).split('\n')[0]}).`
  }
  if (!Array.isArray(data) || data.length === 0)
    return 'playbook harus berupa daftar play (diawali "- name: ..." dengan hosts dan tasks).'
  for (const [index, play] of data.entries()) {
    if (!play || typeof play !== 'object' || Array.isArray(play))
      return `item ke-${index + 1} bukan play.`
    const keys = play as Record<string, unknown>
    if ('import_playbook' in keys || 'ansible.builtin.import_playbook' in keys) continue
    if (!('hosts' in keys)) return `play ke-${index + 1} tidak punya "hosts".`
    for (const section of ['tasks', 'pre_tasks', 'post_tasks', 'handlers'] as const) {
      if (section in keys && !Array.isArray(keys[section]))
        return `"${section}" di play ke-${index + 1} harus berupa daftar task.`
    }
  }
  return null
}

/**
 * Format chat completions untuk pesan bergambar: teks dan `image_url` (data URL). Gambar lama
 * di luar batas kiriman diganti catatan supaya model tahu gambar itu pernah ada.
 */
/** Salinan pesan dengan konteks halaman ditempel ke pesan pengguna terakhir (tidak disimpan). */
function withPageContext(messages: AiMessage[], context: string): AiMessage[] {
  if (!context) return messages
  const last = messages.findLastIndex((m) => m.role === 'user')
  return messages.map((m, i) =>
    i === last
      ? {
          ...m,
          content: `${m.content ?? ''}\n\n[Halaman yang sedang dibuka pengguna (prioritas utama)]\n${context}`
        }
      : m
  )
}

function withImageParts(messages: AiMessage[]): unknown[] {
  const { byMessage, sent } = numberImages(messages)
  const keep = new Set(sent.map((r) => r.n))
  return messages.map((message, index) => {
    if (!message.images?.length) return message
    const rest: AiMessage = { ...message }
    delete rest.images
    let text = message.content ?? ''
    const images: unknown[] = []
    for (const ref of byMessage[index]) {
      if (keep.has(ref.n))
        images.push({ type: 'image_url', image_url: { url: dataUrl(ref.image) } })
      else text += ` [gambar #${ref.n} tidak dilampirkan lagi]`
    }
    return { ...rest, content: [{ type: 'text', text }, ...images] }
  })
}
