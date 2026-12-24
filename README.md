<p align="center">
  <img src="img/logo.png" alt="Seasible logo" width="96" height="96">
</p>

<h1 align="center">Seasible: Ansible GUI for Windows</h1>

<p align="center">
  Manage, monitor, and automate Linux servers from Windows without memorizing commands.<br>
  A desktop app for Ansible, SSH server monitoring, databases, and an AI DevOps assistant.
</p>

<p align="center">
  <b>English</b> · <a href="README.id.md">Bahasa Indonesia</a>
</p>

<p align="center">
  <img alt="Platform: Windows and macOS" src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS-0078D6">
  <img alt="Ansible GUI" src="https://img.shields.io/badge/Ansible-GUI-EE0000">
  <img alt="Linux servers over SSH" src="https://img.shields.io/badge/server-Linux%20via%20SSH-01193A">
  <img alt="Electron and Svelte" src="https://img.shields.io/badge/Electron-Svelte%205-00DEB7">
</p>

<p align="center">
  <img src="docs/hero.svg" alt="Seasible animation: a full-disk alert arrives, the AI assistant finds the cause, the fix is approved, and the server is healthy again" width="100%">
</p>

**Seasible** is a desktop app for Windows and macOS for managing Linux servers with [Ansible](https://www.ansible.com/) through a graphical interface. It imports servers from `~/.ssh/config`, monitors CPU, RAM, and disk directly over SSH, installs packages and firewall rules with a checkbox, manages PostgreSQL and MySQL databases, and builds automation workflows on a visual canvas. Its AI assistant checks and fixes servers from plain-language requests, and every change waits for your approval. Made by [studiolab.id](https://studiolab.id).

> The app interface starts in Indonesian and can be switched to English with the **ID/EN** button in the title bar. The AI assistant replies in the language you write in.

## Download

Get the latest version from the [Releases page](../../releases/latest).

**Windows 10 and 11**

- `seasible-<version>-setup.exe`: installer. New versions are announced with a notification and installed after you agree.
- `seasible-<version>-portable.exe`: runs without installation.

Windows SmartScreen may warn you because the installer is not code-signed yet. Click **More info**, then **Run anyway**.

**macOS 13 or later** (if the newest release has no `.dmg` yet, take it from the release before it)

- `seasible-<version>-mac-arm64.dmg`: Macs with an Apple chip (M1 and later).
- `seasible-<version>-mac-x64.dmg`: Macs with an Intel processor.

The Mac app is not registered with Apple yet, so macOS blocks it the first time. Drag Seasible to Applications, open it once, then choose **Open Anyway** in **System Settings > Privacy & Security**. New versions are announced in the app and installed the same way. macOS may then ask for your login password so Seasible can read its saved passwords from the Keychain: choose **Always Allow**.

## Who it is for

- **Developers and small teams** with a few VPS who want to deploy, update, and monitor them without juggling terminals.
- **Windows-based sysadmins** who want to use Ansible without setting up WSL or a Linux workstation.
- **DevOps beginners** learning Ansible: every action in the app shows the YAML playbook behind it.

## Features

| Feature | What you can do |
| --- | --- |
| **AI assistant** | Ask or instruct in plain language (mention servers with `@`). The AI reads logs, services, and configuration, then proposes fixes that you approve first. Uses Claude Code, Codex, or any OpenAI-compatible API, with a model picker. |
| **SQL from the assistant** | The assistant runs SQL queries and imports `.sql`/`.sql.gz` dumps on MySQL/MariaDB and PostgreSQL. Database logins are resolved on the server, so the AI never sees database passwords. Read-only queries run inside a read-only transaction. |
| **Upload local files** | Ask the assistant to send a file from your Windows drive (for example `D:\backup\db.sql.gz`) to a server. Uploads use verified 8 MiB chunks, reconnect automatically, and resume after a dropped connection. |
| **File manager** | Browse server files, upload by dragging from Explorer, download files or whole folders, edit text files in place, create folders, rename, and delete. Transfers use 8 MiB chunks with SHA-256 checks and resume after a dropped connection. |
| **Server monitoring** | CPU, RAM, disk, network, top processes, and failed systemd services, directly over SSH with no agent. |
| **Alerts** | Server down, disk or RAM almost full, and failed services, delivered as Windows notifications and to Telegram, with an AI Diagnose button. |
| **Inventory** | Import `~/.ssh/config`. OpenSSH and PuTTY `.ppk` private keys, key passphrases, and per-host sudo passwords, all stored encrypted. **Test connection** checks login and root access before you save a host. |
| **Packages & firewall** | Install Nginx, Node.js, PHP, PostgreSQL, MySQL, Docker, UFW, Fail2ban, and more with one checkbox. |
| **Databases** | Create, drop, and grant access to PostgreSQL and MySQL/MariaDB users and databases. |
| **Workflows** | Build automation steps as a list or on an n8n-style canvas, then run them on the servers you tick. |
| **Playbooks & runs** | Write your own playbooks, run them with realtime logs, and keep the history. |
| **Terminal & commands** | SSH terminal and ad-hoc commands to several servers at once. |
| **Clone server** | Copy configuration, applications, and databases from one server to another. |
| **Cloudflare** | Manage DNS, SSL settings, cache, and Cloudflare Tunnel routes from the same app. |
| **Tray & auto-start** | Keeps monitoring in the background when the window is closed and starts with Windows. |

## FAQ

**Can I run Ansible from Windows?**
Ansible itself does not run on Windows. Seasible runs it on a Linux server you choose as the control node, or in WSL, and shows the results in a Windows app. Monitoring, the terminal, and the AI assistant do not need Ansible at all.

**Can I use Ansible on Windows without WSL?**
Yes. Pick any Linux server you already manage as the control node and Seasible runs `ansible-playbook` there over SSH. If Ansible is missing, the **Install Ansible** button sets it up with apt, dnf, yum, apk, pacman, or zypper.

**Do I need to install an agent on my servers?**
No. Seasible only uses SSH, just like Ansible. Servers need SSH access, plus Python 3 to run playbooks.

**Which servers are supported?**
Any Linux server reachable over SSH for monitoring, terminal, commands, and the AI assistant. The Packages & Firewall and Database recipes target Ubuntu and Debian.

**Does Seasible support PuTTY `.ppk` keys?**
Yes. PuTTY keys version 2 and 3 (RSA, ECDSA, Ed25519, DSA), with or without a passphrase, are converted to OpenSSH format in memory when used. No PuTTYgen step is needed and the original file is never changed.

**How is Seasible different from AWX, Ansible Tower, or Semaphore?**
AWX, Ansible Tower, and Semaphore are web applications you install on a server. Seasible is a desktop app: install it on your computer and it connects to your servers directly over SSH. It also includes monitoring, alerts, and an AI assistant.

**Is there a free Ansible GUI for Windows?**
Seasible is free to download from GitHub Releases and runs on Windows 10 and 11 and on macOS 13 or later.

**Can an AI assistant manage my Linux servers safely?**
In Seasible, anything that changes a server waits for your approval on an approval card. You can choose Manual mode (approve every command) or Automatic mode (routine checks run without asking, risky changes still wait). Passwords, keys, and tokens are masked before any output reaches the AI.

**Are my passwords and private keys safe?**
Passwords, passphrases, and tokens are encrypted by the operating system (DPAPI on Windows, Keychain on macOS) and never shown again. During a run the key is unlocked on your computer, and the temporary copy is deleted afterwards. Passphrases are never sent to servers.

**Is the AI assistant required?**
No. Every other feature works without AI. The assistant turns on when you connect Claude Code, Codex, or an OpenAI-compatible API in Settings.

**Is the interface available in English?**
Yes. Click **ID/EN** in the title bar (or Settings › General) to switch. Menus, pages, dialogs, and app messages are translated; some step titles in AI assistant approvals and history still show in Indonesian. The AI assistant answers in the language you write in.

**How do updates work?**
Seasible checks for a new version on start and every 6 hours, notifies you, and installs it after you agree. Your data is backed up automatically before updating.

## For developers

The rest of this README explains how Seasible works and how the code is organized.

### Publishing a new version

1. Bump `version` in `package.json`, for example `0.3.0`.
2. Commit, then create and push the matching tag: `git tag v0.3.0 && git push origin main --tags`.
3. GitHub Actions (`.github/workflows/release.yml`) builds the installer and publishes it on Releases with `setup.exe` and `portable.exe`. Installed apps pick up the update from this repository's Releases.

## How execution works

Ansible cannot run on Windows directly. Seasible runs it through one of these executors:

| Mode          | How it works                                                                                                                                  | Requirement                                     |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| SSH (default) | Connects to one Linux control node, uploads the inventory and playbook to a temporary folder, runs `ansible-playbook`, then removes the folder. | A Linux server with the `ansible` package.      |
| WSL           | The same, but runs in a WSL distro on this computer.                                                                                          | WSL with Ansible installed.                     |

### Using SSH files from Windows

- **Import SSH config.** The `Import SSH config` button on the Inventory page reads `~/.ssh/config` on this computer. Wildcards, `!negation`, and `Include` are supported. The file is never modified. `ProxyJump` is not imported yet.
- **Private key per host.** Each host can use a key from the Windows `.ssh` folder or any other folder, in OpenSSH, PEM, or PuTTY `.ppk` format. During a run the key is uploaded to `<run-folder>/keys/` on the control node with mode 600, referenced through `ansible_ssh_private_key_file`, and removed with the run folder. CRLF line endings are converted to LF.
- **Sudo password per host.** For non-root users whose sudo asks for a password. Stored encrypted like a passphrase and never shown again. During a run it is written to `<run-folder>/host_vars/<host>.yml` (mode 600, removed with the run folder) as `ansible_become_password` tagged `!unsafe`, so it never appears in the inventory, command line, or logs.
- **Passphrase-protected keys.** Fill in _Key passphrase_ in the host form. The passphrase is verified on save, stored encrypted in `data/secrets.json`, and can only be replaced or removed, never displayed. During a run the key is unlocked on this computer and an unencrypted copy is uploaded like a normal key, so the passphrase never reaches the control node. OpenSSH (AES ciphers), legacy PEM, and PuTTY `.ppk` v2/v3 are supported. When importing SSH config, locked keys are marked with a padlock and each passphrase only needs to be entered once for all hosts using that key.
- **Test connection.** The host form can try the SSH login with the unsaved values and reports the server name, OS, latency, and whether root access via sudo is ready.

### Getting started

The Dashboard shows a **Getting started** guide until every step is done. Each step has a button that does it:

1. **Add servers**: import the Windows `~/.ssh/config` or add them manually.
2. **Unlock private keys**: keys with an unsaved passphrase are marked _Enter passphrase_. The button opens the host form at the passphrase field. A passphrase entered for one host is reused by other hosts with the same key file.
3. **Reach the servers**: Seasible tries SSH to every host. On failure there is a fix button matching the cause (enter passphrase, check user and key, forget the old fingerprint, or retry).
4. **Prepare root access**: Monitoring checks once per connection whether the user can become root (`sudo -n true`, which never prompts). If sudo needs a password, _Enter sudo password_ opens the host form at that field.
5. **Choose a control node**: pick a server and click **Use as control node**. Its address, user, key, and passphrase are copied and the connection is tested.
6. **Make sure Ansible is installed**: if not, click **Install Ansible** (apt, dnf, yum, apk, pacman, or zypper). It uses root, passwordless sudo, or the sudo password of the inventory host used as control node.
7. **Run the first playbook**: ping all hosts.

Every finished run shows a per-host result from PLAY RECAP. Failed hosts get a cause and a hint: unreachable from the control node, login refused, sudo needs a password, or Python missing, with a fix button where possible.

While the control node is not ready, runs are refused with a clear message and are not added to the history. Runs that fail because of settings show a button leading to where to fix them. Manual settings remain available in Settings (_Use a host from inventory_).

Server host keys are checked on every SSH connection, both to the control node and during monitoring: they are matched against the Windows `~/.ssh/known_hosts` (including hashed names), then remembered in `data/known-hosts.json` on first connection. If a host key changes, the connection is refused. Turn off _Host key checking_ in Settings only for labs.

The Packages & Firewall recipes use the `community.general` and `community.postgresql` collections. Install the full `ansible` package on the control node, not only `ansible-core`.

```bash
# Ubuntu/Debian on the control node
sudo apt update && sudo apt install -y ansible
```

## Workflows

A workflow is a set of steps that run in order on a server. Build it once, use it again and again.

1. **Choose the steps.** Open a saved workflow, take a ready-made example, build your own, or ask AI. Steps come from every Packages & Firewall recipe plus _Actions_ (Command, Write file, Git clone/pull, Service, apt package, Reboot).
2. **Fill in what is marked yellow**, such as a domain name. The rest is already filled in.
3. **Click _Run_, then tick the servers**: one, several, a group, or all of them. Turn on _Simulate first_ to see what would change without changing the server.

_Target servers_ can be left empty; Seasible then asks every time you run it. Only the servers you tick are contacted.

The same workflow has two views:

- **Steps** (default): a list from top to bottom. Click a step to edit it, use the arrows to move it, and the `…` menu to insert, duplicate, or remove it.
- **Canvas**: an n8n-style node editor for flows with branches. Click or drag steps from the left panel. New steps connect automatically from the selected one. `Delete` removes a node or connection, and the steps before and after a removed node are reconnected.

While running, each step shows its status: running, success, failed, or skipped. The `…` menu at the top right has the guide, the compiled playbook (YAML), and delete.

**Compilation rules** (`src/main/workflow/compiler.ts`):

1. Each Server node becomes one play with `hosts` set to the chosen servers, and `--limit` is the union of all of them.
2. Nodes reachable from that Server become tasks, ordered topologically. Parallel branches are ordered by their position on the canvas.
3. Cycles and connections into a Server node are rejected with a clear message. Steps that are not connected do not run and are listed in the Run dialog; the YAML preview rejects them. A workflow cannot run while its server is not chosen, and the YAML preview writes `pilih-server` in its place.
4. Play and task names are prefixed with `[node-id]`. The renderer reads that prefix from Ansible output to set each node's status.

## Monitoring

The Monitoring page connects from this computer to each host over SSH, using the host's user and private key (or the Windows ssh-agent and the default `id_ed25519`/`id_rsa` keys when the host has no key). Seasible runs an `sh` script that only reads `/proc`, `df`, `ps`, and `systemctl --failed`, without changing anything.

- Each host refreshes on its own (every 5 seconds by default, adjustable or pausable), so a dead host never blocks the others. Offline hosts are retried every 30 seconds.
- Connections stay open between refreshes and close automatically one minute after you leave the page.
- CPU percent comes from `/proc/stat` deltas; network rates from `/proc/net/dev`, excluding virtual interfaces (docker, veth, bridge).
- Color thresholds: yellow from 75%, red from 90%. Hosts with disk or RAM above 90% or a failed service are marked _Needs attention_.
- The Dashboard shows a status summary of all hosts.

## Databases

The Database page manages users and databases of **PostgreSQL** and **MySQL/MariaDB** already installed on your servers.

1. Pick a target (host, group, or all hosts), then click _Load from server_. Seasible runs a read-only playbook that lists users and databases on each host. Nothing is changed.
2. From the table you can create users (with their own database), create databases, grant full or read-only access, change passwords, and drop users or databases.
3. Each operation runs as an Ansible run. Progress and logs appear in a side panel, and data reloads automatically on success.

Security notes:

- Passwords are not stored by Seasible. They are only written to `vars/database.yml` in the temporary run folder (mode 600, tagged `!unsafe`), used with `no_log: true`, and removed with the run folder.
- Built-in system users and databases (`postgres`, `root`, `mysql`, `template0`, and others) are marked _system_ and cannot be changed or dropped from the app.
- PostgreSQL is accessed as the `postgres` user through `become`. MySQL/MariaDB is accessed as root over the unix socket (`/run/mysqld/mysqld.sock`), the Ubuntu/Debian default.
- When a target contains more than one host, the operation runs on **all** hosts in the target.

## Interface

- Styled after shadcn/ui: a neutral zinc palette with accessible primitives from [bits-ui](https://bits-ui.com) (dialog, select, dropdown, tooltip, command).
- Open/close animations use `tw-animate-css` and toasts use `svelte-sonner`. Animations are disabled when Windows is set to reduce motion.
- The sidebar collapses to icons when the window is narrower than 1180 px. `Ctrl+B` toggles it and `Ctrl+K` opens the command palette.
- In the Workflow page's Canvas view, the steps panel and settings panel float over the canvas. On narrow screens only one panel is shown.

## Running locally

```bash
npm install
npm run dev          # development mode with hot reload
npm run typecheck    # type-check main and renderer
npm run lint
npm test             # unit tests (Vitest)
npm run build:win    # build the Windows installer
```

## Folder structure

```
src/
├── shared/                  # Used by main, preload, and renderer. No Electron/Node.
│   ├── types.ts             # Domain model
│   ├── ipc.ts               # Channel names + SeasibleApi contract
│   ├── validation.ts        # Shared naming rules
│   └── errors.ts
├── main/                    # Electron main process (Node.js)
│   ├── index.ts             # Entry point
│   ├── app/                 # Dependency wiring, window, paths, event bus
│   ├── ipc/                 # IPC handlers per domain. Thin, they only call services
│   ├── services/            # Business logic: inventory, playbooks, runs, settings, provisioning
│   ├── ansible/             # Executors (SSH, WSL), command builder, inventory rendering
│   ├── provisioning/        # Recipe catalog and playbook composer
│   │   └── recipes/         # One file per recipe category
│   ├── workflow/            # Compiles the canvas graph into a playbook
│   ├── database/            # Validation, playbooks, and parsers for users/databases
│   ├── monitoring/          # Metrics collector script and its parser
│   ├── ai/                  # AI assistant: prompts, tools (server, SQL, upload, Cloudflare)
│   ├── files/               # Server file operations, resumable upload/download engine, folder archives
│   ├── ssh/                 # ~/.ssh/config, private keys (incl. PuTTY .ppk), SSH connections, host keys
│   ├── storage/             # JsonStore: JSON files with atomic writes
│   └── security/            # Encrypted secret storage (safeStorage)
├── preload/                 # Exposes window.api per the SeasibleApi contract
└── renderer/src/            # Svelte UI
    ├── App.svelte
    ├── pages/               # One file per page. Composition only
    └── lib/
        ├── api/             # Single access point to window.api
        ├── stores/          # Global state (Svelte 5 runes)
        ├── utils/           # Formatting, ANSI parser, workflow status tracker, recipe visuals
        └── components/
            ├── ui/          # Generic shadcn/ui-style components (bits-ui), reusable
            ├── layout/      # App shell, sidebar, command palette, page frame
            └── features/    # Components per domain
```

## Architecture rules

1. **`ui/` components are generic.** Only props, events, and snippets. They must not import domain stores or `api`.
2. **`features/` components connect UI and data.** They may use stores and `ui/` components.
3. **Pages only compose.** Heavy logic lives in stores or feature components.
4. **The renderer never calls `window.api` directly.** Always through a store, which uses `lib/api/client.ts`.
5. **Send state over IPC with `$state.snapshot`.** Svelte proxies cannot cross IPC.
6. **IPC channel names are only written in `shared/ipc.ts`.**
7. **IPC handlers are thin.** Validation and logic live in services.
8. **Services depend on interfaces,** such as `Executor`, `SecretStore`, and `EventBus`. Everything is wired in `main/app/container.ts`.
9. **Validation happens in the main process.** Form validation is only for convenience.

## How to extend

**A new package in the catalog.** Create a `Recipe` object in the matching category file under `src/main/provisioning/recipes/`, then register it in `recipes/index.ts`. Its form is generated from `meta.options`.

**A new workflow node.** Every recipe appears in the Workflow panel automatically. For a general action, add a recipe with category `actions` in `recipes/actions.ts`. Its icon and color are set in `renderer/src/lib/utils/recipe-visuals.ts`.

**A new executor,** for example Docker. Create a class extending `ShellExecutor` in `src/main/ansible/`, then add its branch to `executor-factory.ts` and the `ExecutorKind` type.

**A new IPC endpoint.**

1. Add the channel name and method in `shared/ipc.ts`.
2. Add a handler in `main/ipc/`.
3. Add the caller in `preload/index.ts`.
4. Use it from a store in the renderer.

## Data location

All data is stored in the app data folder: `%APPDATA%\Seasible` on Windows, `~/Library/Application Support/Seasible` on macOS. On first start, data from the old name (`%APPDATA%\gosible`) is copied here automatically. The old folder is not deleted.

| Path                    | Contents                                       |
| ----------------------- | ---------------------------------------------- |
| `data/inventory.json`   | Hosts and groups                               |
| `data/settings.json`    | Executor and app settings                      |
| `data/secrets.json`     | SSH passwords and passphrases, encrypted       |
| `data/known-hosts.json` | Known SSH host fingerprints                    |
| `data/workflows.json`   | Canvas workflows: nodes, connections, options  |
| `data/runs.json`        | Run history, up to 200                         |
| `logs/runs/*.log`       | Output of each run                             |
| `workspace/playbooks/`  | Playbook files                                 |

## Roadmap

- Ansible Vault for passwords in database recipes.
- Scheduled runs.
