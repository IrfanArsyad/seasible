import { CLOUDFLARE_TOOLS } from './cloudflare-tools'
import { LOCAL_FILE_TOOLS } from './local-files'
import { SERVER_TOOLS } from './server-tools'
import { SQL_TOOLS } from './sql-tool'

/** Definisi tool (format function calling OpenAI) yang bisa dipanggil asisten. */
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
        'Buat workflow baru, atau ganti isi workflow yang ada bila workflow_id diisi. Tidak mengubah server; pengguna bisa membukanya di halaman Workflow.',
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
                  description:
                    'Nama host atau group, boleh beberapa dipisah koma. "all" untuk semua server. Kosong berarti pengguna memilih server sendiri saat menjalankan.'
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
          check_mode: { type: 'boolean', description: 'Simulasi tanpa mengubah server.' },
          target: {
            type: 'string',
            description:
              'Server untuk alur yang targetnya masih kosong: nama host atau group, boleh beberapa dipisah koma, atau "all". Hanya dipakai untuk run ini; workflow tidak berubah.'
          }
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
      name: 'create_document',
      description:
        'Buat file dokumen di komputer pengguna dari isi Markdown: laporan, ringkasan kondisi server, panduan, catatan serah terima. Format md (Markdown) atau pdf. File tampil sebagai kartu di chat dengan tombol bagikan ke WhatsApp/Telegram Desktop, buka, dan simpan; file sementara dihapus otomatis setelah dibagikan. Pakai hanya bila pengguna meminta file/dokumen/PDF. Jangan memuat password, token, atau private key kecuali pengguna memintanya.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Judul dokumen, juga dipakai sebagai nama file.' },
          format: { type: 'string', enum: ['md', 'pdf'], description: 'md atau pdf.' },
          content: {
            type: 'string',
            description:
              'Isi lengkap dalam Markdown (judul, tabel, daftar, blok kode). Tulis untuk penerima yang membacanya di HP.'
          },
          filename: {
            type: 'string',
            description: 'Opsional, nama file tanpa ekstensi, mis. "laporan-server-juni".'
          }
        },
        required: ['title', 'format', 'content']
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

export const TOOLS = [
  ...BASE_TOOLS,
  ...SERVER_TOOLS,
  ...SQL_TOOLS,
  ...LOCAL_FILE_TOOLS,
  ...CLOUDFLARE_TOOLS
]
export const TOOLS_NO_CLOUDFLARE = [
  ...BASE_TOOLS,
  ...SERVER_TOOLS,
  ...SQL_TOOLS,
  ...LOCAL_FILE_TOOLS
]
