/**
 * Contoh playbook siap pakai untuk server Ubuntu/Debian. Dipasang sekali ke workspace
 * pengguna (file yang sudah ada tidak ditimpa). Semua contoh idempoten: aman dijalankan
 * berulang kali, dan bisa dicoba dulu dengan Check mode.
 */
export interface SamplePlaybook {
  name: string
  content: string
}

export const SAMPLE_PLAYBOOKS: SamplePlaybook[] = [
  {
    name: 'ping.yml',
    content: `# Cek apakah semua host bisa dijangkau lewat SSH dan Python tersedia.
- name: Cek koneksi semua host
  hosts: all
  gather_facts: false
  tasks:
    - name: Ping
      ansible.builtin.ping:
`
  },
  {
    name: 'info-server.yml',
    content: `# Ringkasan kondisi server: OS, CPU, RAM, disk, IP, dan uptime. Hanya membaca.
- name: Info server
  hosts: all
  gather_facts: true
  tasks:
    - name: Pemakaian disk
      ansible.builtin.command: df -h -x tmpfs -x devtmpfs
      register: disk
      changed_when: false

    - name: Tampilkan ringkasan
      ansible.builtin.debug:
        msg:
          - "Host      : {{ ansible_hostname }} ({{ ansible_default_ipv4.address | default('-') }})"
          - "OS        : {{ ansible_distribution }} {{ ansible_distribution_version }}, kernel {{ ansible_kernel }}"
          - "CPU       : {{ ansible_processor_vcpus }} vCPU"
          - "RAM       : {{ ansible_memtotal_mb }} MB (bebas {{ ansible_memfree_mb }} MB)"
          - "Uptime    : {{ (ansible_uptime_seconds / 86400) | round(1) }} hari"
          - "{{ disk.stdout_lines }}"
`
  },
  {
    name: 'cek-disk.yml',
    content: `# Peringatkan disk yang hampir penuh dan tampilkan folder terbesar di /var. Hanya membaca.
- name: Cek disk hampir penuh
  hosts: all
  gather_facts: true
  vars:
    batas_persen: 85
  tasks:
    - name: Partisi di atas batas
      ansible.builtin.debug:
        msg: >-
          {{ item.mount }} terisi
          {{ ((1 - item.size_available / item.size_total) * 100) | round(1) }}%
          (sisa {{ (item.size_available / 1073741824) | round(1) }} GB)
      loop: "{{ ansible_mounts | selectattr('size_total', 'gt', 0) | list }}"
      loop_control:
        label: "{{ item.mount }}"
      when: (1 - item.size_available / item.size_total) * 100 >= batas_persen

    - name: Folder terbesar di /var
      ansible.builtin.shell: du -xh --max-depth=2 /var 2>/dev/null | sort -rh | head -n 10
      register: terbesar
      changed_when: false
      become: true

    - name: Tampilkan folder terbesar
      ansible.builtin.debug:
        var: terbesar.stdout_lines
`
  },
  {
    name: 'update-server.yml',
    content: `# Update semua paket (apt). Server tidak di-reboot kecuali reboot_bila_perlu: true.
- name: Update paket server
  hosts: all
  become: true
  vars:
    reboot_bila_perlu: false
  tasks:
    - name: Perbarui daftar paket dan upgrade
      ansible.builtin.apt:
        update_cache: true
        upgrade: safe
        cache_valid_time: 3600

    - name: Hapus paket yang tidak terpakai
      ansible.builtin.apt:
        autoremove: true
        autoclean: true

    - name: Cek apakah perlu reboot
      ansible.builtin.stat:
        path: /var/run/reboot-required
      register: perlu_reboot

    - name: Beri tahu bila perlu reboot
      ansible.builtin.debug:
        msg: "Server perlu reboot supaya update kernel/library berlaku."
      when: perlu_reboot.stat.exists and not reboot_bila_perlu

    - name: Reboot bila diizinkan
      ansible.builtin.reboot:
        reboot_timeout: 600
      when: perlu_reboot.stat.exists and reboot_bila_perlu
`
  },
  {
    name: 'buat-user-sudo.yml',
    content: `# Buat user admin dengan sudo dan login memakai SSH key.
# Ganti nama_user dan public_key sebelum dijalankan.
- name: Buat user admin
  hosts: all
  become: true
  vars:
    nama_user: deploy
    public_key: "ssh-ed25519 AAAA... ganti@dengan-key-anda"
    sudo_tanpa_password: false
  tasks:
    - name: Buat user
      ansible.builtin.user:
        name: "{{ nama_user }}"
        shell: /bin/bash
        groups: sudo
        append: true
        create_home: true

    - name: Pasang SSH key
      ansible.posix.authorized_key:
        user: "{{ nama_user }}"
        key: "{{ public_key }}"
      when: "'AAAA...' not in public_key"

    - name: Sudo tanpa password (opsional)
      ansible.builtin.copy:
        dest: "/etc/sudoers.d/{{ nama_user }}"
        content: "{{ nama_user }} ALL=(ALL) NOPASSWD:ALL\\n"
        mode: "0440"
        validate: visudo -cf %s
      when: sudo_tanpa_password
`
  },
  {
    name: 'amankan-ssh.yml',
    content: `# Perketat SSH: root hanya boleh login dengan key, batasi percobaan login.
# Config divalidasi (sshd -t) sebelum dipakai, jadi koneksi Anda tidak terputus karena salah ketik.
- name: Amankan SSH
  hosts: all
  become: true
  tasks:
    - name: Atur sshd_config
      ansible.builtin.lineinfile:
        path: /etc/ssh/sshd_config
        regexp: "^#?\\\\s*{{ item.key }}\\\\s"
        line: "{{ item.key }} {{ item.value }}"
        validate: /usr/sbin/sshd -t -f %s
        backup: true
      loop:
        - { key: PermitRootLogin, value: prohibit-password }
        - { key: MaxAuthTries, value: "4" }
        - { key: X11Forwarding, value: "no" }
        - { key: ClientAliveInterval, value: "300" }
      loop_control:
        label: "{{ item.key }}"
      notify: Reload SSH

  handlers:
    - name: Reload SSH
      ansible.builtin.service:
        name: "{{ 'ssh' if ansible_os_family == 'Debian' else 'sshd' }}"
        state: reloaded
`
  },
  {
    name: 'pasang-nginx.yml',
    content: `# Pasang Nginx, pastikan berjalan saat boot, dan buka port 80/443 bila UFW aktif.
- name: Pasang Nginx
  hosts: all
  become: true
  tasks:
    - name: Pasang paket nginx
      ansible.builtin.apt:
        name: nginx
        state: present
        update_cache: true
        cache_valid_time: 3600

    - name: Nyalakan nginx
      ansible.builtin.service:
        name: nginx
        state: started
        enabled: true

    - name: Cek UFW
      ansible.builtin.command: ufw status
      register: ufw
      changed_when: false
      failed_when: false

    - name: Buka port web di UFW
      community.general.ufw:
        rule: allow
        name: Nginx Full
      when: "'Status: active' in ufw.stdout"

    - name: Uji halaman
      ansible.builtin.uri:
        url: http://127.0.0.1
        status_code: [200, 403, 404]
`
  },
  {
    name: 'pasang-docker.yml',
    content: `# Pasang Docker Engine dan Compose plugin dari repo resmi Docker (Ubuntu/Debian).
- name: Pasang Docker
  hosts: all
  become: true
  vars:
    user_docker: "{{ ansible_user | default('root') }}"
  tasks:
    - name: Paket pendukung
      ansible.builtin.apt:
        name: [ca-certificates, curl, gnupg]
        state: present
        update_cache: true

    - name: Folder keyring
      ansible.builtin.file:
        path: /etc/apt/keyrings
        state: directory
        mode: "0755"

    - name: Kunci GPG Docker
      ansible.builtin.get_url:
        url: "https://download.docker.com/linux/{{ ansible_distribution | lower }}/gpg"
        dest: /etc/apt/keyrings/docker.asc
        mode: "0644"

    - name: Repo Docker
      ansible.builtin.apt_repository:
        repo: >-
          deb [arch={{ 'arm64' if ansible_architecture == 'aarch64' else 'amd64' }}
          signed-by=/etc/apt/keyrings/docker.asc]
          https://download.docker.com/linux/{{ ansible_distribution | lower }}
          {{ ansible_distribution_release }} stable
        filename: docker
        state: present

    - name: Pasang Docker
      ansible.builtin.apt:
        name: [docker-ce, docker-ce-cli, containerd.io, docker-buildx-plugin, docker-compose-plugin]
        state: present
        update_cache: true

    - name: Nyalakan Docker
      ansible.builtin.service:
        name: docker
        state: started
        enabled: true

    - name: User boleh memakai docker tanpa sudo
      ansible.builtin.user:
        name: "{{ user_docker }}"
        groups: docker
        append: true
      when: user_docker != 'root'
`
  },
  {
    name: 'firewall-ufw.yml',
    content: `# Aktifkan UFW: tolak semua koneksi masuk kecuali SSH dan port yang dipilih.
# Port SSH yang sedang dipakai selalu dibuka lebih dulu supaya Anda tidak terkunci.
- name: Firewall UFW
  hosts: all
  become: true
  vars:
    port_dibuka: [80, 443]
  tasks:
    - name: Pasang ufw
      ansible.builtin.apt:
        name: ufw
        state: present

    - name: Buka port SSH yang sedang dipakai
      community.general.ufw:
        rule: allow
        port: "{{ ansible_port | default(22) | string }}"
        proto: tcp

    - name: Buka port lain
      community.general.ufw:
        rule: allow
        port: "{{ item | string }}"
        proto: tcp
      loop: "{{ port_dibuka }}"

    - name: Tolak koneksi masuk lainnya dan aktifkan
      community.general.ufw:
        state: enabled
        policy: deny
        direction: incoming
`
  },
  {
    name: 'swap-file.yml',
    content: `# Buat swap file (berguna untuk VPS dengan RAM kecil). Dilewati bila swap sudah ada.
- name: Swap file
  hosts: all
  become: true
  vars:
    ukuran_mb: 2048
    swappiness: 10
  tasks:
    - name: Cek swap aktif
      ansible.builtin.command: swapon --show --noheadings
      register: swap_aktif
      changed_when: false

    - name: Buat dan aktifkan /swapfile
      when: swap_aktif.stdout | length == 0
      block:
        - name: Alokasikan file
          ansible.builtin.command: "fallocate -l {{ ukuran_mb }}M /swapfile"
          args:
            creates: /swapfile
        - name: Izin file
          ansible.builtin.file:
            path: /swapfile
            mode: "0600"
        - name: Format swap
          ansible.builtin.command: mkswap /swapfile
        - name: Aktifkan swap
          ansible.builtin.command: swapon /swapfile

    - name: Aktif saat boot
      ansible.builtin.lineinfile:
        path: /etc/fstab
        line: "/swapfile none swap sw 0 0"
      when: swap_aktif.stdout | length == 0

    - name: Atur swappiness
      ansible.posix.sysctl:
        name: vm.swappiness
        value: "{{ swappiness }}"
        state: present
`
  },
  {
    name: 'zona-waktu.yml',
    content: `# Atur zona waktu dan sinkronisasi jam otomatis (NTP).
- name: Zona waktu dan NTP
  hosts: all
  become: true
  vars:
    zona: Asia/Jakarta
  tasks:
    - name: Atur zona waktu
      community.general.timezone:
        name: "{{ zona }}"

    - name: Nyalakan sinkronisasi jam
      ansible.builtin.command: timedatectl set-ntp true
      changed_when: false

    - name: Tampilkan waktu server
      ansible.builtin.command: timedatectl
      register: waktu
      changed_when: false

    - name: Hasil
      ansible.builtin.debug:
        var: waktu.stdout_lines
`
  },
  {
    name: 'restart-service.yml',
    content: `# Restart satu service lalu tampilkan statusnya. Ganti nama_service sebelum dijalankan.
- name: Restart service
  hosts: all
  become: true
  vars:
    nama_service: nginx
  tasks:
    - name: Restart
      ansible.builtin.service:
        name: "{{ nama_service }}"
        state: restarted

    - name: Status
      ansible.builtin.command: "systemctl status {{ nama_service }} --no-pager -n 15"
      register: status
      changed_when: false
      failed_when: false

    - name: Tampilkan status
      ansible.builtin.debug:
        var: status.stdout_lines
`
  },
  {
    name: 'backup-folder.yml',
    content: `# Backup satu folder menjadi .tar.gz bertanggal di /var/backups, simpan beberapa yang terbaru.
- name: Backup folder
  hosts: all
  become: true
  vars:
    folder: /var/www
    tujuan: /var/backups/seasible
    simpan_terbaru: 7
  tasks:
    - name: Folder backup
      ansible.builtin.file:
        path: "{{ tujuan }}"
        state: directory
        mode: "0750"

    - name: Buat arsip
      community.general.archive:
        path: "{{ folder }}"
        dest: "{{ tujuan }}/{{ folder | basename }}-{{ ansible_date_time.date }}-{{ ansible_date_time.hour }}{{ ansible_date_time.minute }}.tar.gz"
        format: gz
        mode: "0640"

    - name: Daftar backup lama
      ansible.builtin.find:
        paths: "{{ tujuan }}"
        patterns: "{{ folder | basename }}-*.tar.gz"
      register: arsip

    - name: Hapus backup di luar jumlah yang disimpan
      ansible.builtin.file:
        path: "{{ item.path }}"
        state: absent
      loop: "{{ (arsip.files | sort(attribute='mtime', reverse=true))[simpan_terbaru:] }}"
      loop_control:
        label: "{{ item.path | basename }}"
`
  },
  {
    name: 'deploy-git.yml',
    content: `# Ambil kode terbaru dari Git, jalankan perintah build, lalu restart service aplikasi.
# Untuk repo private, pasang deploy key di server lebih dulu.
- name: Deploy dari Git
  hosts: all
  become: true
  vars:
    repo: https://github.com/contoh/aplikasi.git
    cabang: main
    folder: /opt/aplikasi
    perintah_build: ""
    nama_service: ""
  tasks:
    - name: Pasang git
      ansible.builtin.apt:
        name: git
        state: present

    - name: Ambil kode
      ansible.builtin.git:
        repo: "{{ repo }}"
        version: "{{ cabang }}"
        dest: "{{ folder }}"
        force: false
      register: kode

    - name: Build
      ansible.builtin.shell: "{{ perintah_build }}"
      args:
        chdir: "{{ folder }}"
      when: perintah_build | length > 0 and kode.changed

    - name: Restart aplikasi
      ansible.builtin.service:
        name: "{{ nama_service }}"
        state: restarted
      when: nama_service | length > 0 and kode.changed

    - name: Versi terpasang
      ansible.builtin.debug:
        msg: "Commit {{ kode.after[:8] }} ({{ 'baru' if kode.changed else 'tidak berubah' }})"
`
  },
  {
    name: 'bersihkan-disk.yml',
    content: `# Kosongkan ruang disk: paket tak terpakai, cache apt, log journal lama, dan file temp lama.
- name: Bersihkan disk
  hosts: all
  become: true
  vars:
    simpan_journal: 7d
    bersihkan_docker: false
  tasks:
    - name: Ruang kosong sebelum
      ansible.builtin.command: df -h /
      register: sebelum
      changed_when: false

    - name: Hapus paket tak terpakai dan cache apt
      ansible.builtin.apt:
        autoremove: true
        autoclean: true
        clean: true

    - name: Rapikan log journal
      ansible.builtin.command: "journalctl --vacuum-time={{ simpan_journal }}"
      changed_when: false

    - name: Hapus file /tmp lebih dari 10 hari
      ansible.builtin.command: find /tmp -xdev -type f -mtime +10 -delete
      changed_when: false

    - name: Bersihkan Docker (image, container, cache yang tak dipakai)
      ansible.builtin.command: docker system prune -af
      when: bersihkan_docker
      changed_when: true

    - name: Ruang kosong sesudah
      ansible.builtin.command: df -h /
      register: sesudah
      changed_when: false

    - name: Hasil
      ansible.builtin.debug:
        msg:
          - "Sebelum: {{ sebelum.stdout_lines[-1] }}"
          - "Sesudah: {{ sesudah.stdout_lines[-1] }}"
`
  }
]
