import { join } from 'node:path'
import type { Settings } from '@shared/types'
import { ExecutorFactory } from '../ansible/executor-factory'
import { SafeSecretStore } from '../security/secret-store'
import { DatabaseService } from '../services/database.service'
import {
  emptyEnvironments,
  EnvironmentService,
  type EnvironmentData
} from '../services/environment.service'
import { emptyInventory, InventoryService, type InventoryData } from '../services/inventory.service'
import { PlaybookService } from '../services/playbook.service'
import { CommandService } from '../services/command.service'
import { ProvisioningService } from '../services/provisioning.service'
import { emptyRuns, RunService, type RunData } from '../services/run.service'
import { CloneService } from '../services/clone.service'
import { HostFixService } from '../services/host-fix.service'
import { MonitoringService } from '../services/monitoring.service'
import { SettingsService } from '../services/settings.service'
import { SshService } from '../services/ssh.service'
import { TerminalService } from '../services/terminal.service'
import { FileService } from '../services/file.service'
import { AiService } from '../services/ai.service'
import { ChatHistoryService } from '../services/chat-history.service'
import {
  ActionLogService,
  emptyActionLog,
  type ActionLogData
} from '../services/action-log.service'
import { emptyMemory, MemoryService, type MemoryData } from '../services/memory.service'
import { SkillService } from '../services/skill.service'
import { BUILTIN_SKILLS } from '../ai/skills/library'
import {
  CloudflareService,
  emptyCloudflare,
  type CloudflareData
} from '../services/cloudflare.service'
import { HostConnector } from '../ssh/host-connector'
import { emptyWorkflows, WorkflowService, type WorkflowData } from '../services/workflow.service'
import { emptyKnownHosts, HostKeyVerifier, type KnownHostsData } from '../ssh/known-hosts'
import { JsonStore } from '../storage/json-store'
import { windowEventBus } from './event-bus'
import { keepAwake } from './keep-awake'
import { focusMainWindow } from './single-instance'
import { AlertService } from '../services/alert.service'
import { DocumentService } from '../services/document.service'
import { electronDocumentPlatform } from '../documents/platform'
import { resolveAppPaths } from './paths'

export interface Container {
  inventory: InventoryService
  connector: HostConnector
  playbooks: PlaybookService
  environments: EnvironmentService
  runs: RunService
  provisioning: ProvisioningService
  commands: CommandService
  settings: SettingsService
  ssh: SshService
  workflows: WorkflowService
  database: DatabaseService
  monitoring: MonitoringService
  fixes: HostFixService
  alerts: AlertService
  terminal: TerminalService
  files: FileService
  ai: AiService
  chats: ChatHistoryService
  skills: SkillService
  memory: MemoryService
  actions: ActionLogService
  cloudflare: CloudflareService
  clone: CloneService
  documents: DocumentService
  executors: ExecutorFactory
}

/** Satu-satunya tempat semua dependency dirakit. */
export async function createContainer(): Promise<Container> {
  const paths = resolveAppPaths()

  // Satu instance untuk satu file, supaya tulisan dari beberapa service tidak saling menimpa.
  const secrets = new SafeSecretStore(join(paths.data, 'secrets.json'))
  const inventory = new InventoryService(
    new JsonStore<InventoryData>(join(paths.data, 'inventory.json'), emptyInventory),
    secrets
  )
  const settings = new SettingsService(
    new JsonStore<Partial<Settings>>(join(paths.data, 'settings.json'), () => ({})),
    secrets,
    (hostId) => inventory.passphraseFor(hostId)
  )
  const verifier = new HostKeyVerifier(
    new JsonStore<KnownHostsData>(join(paths.data, 'known-hosts.json'), emptyKnownHosts)
  )
  const connector = new HostConnector(inventory, settings, verifier)
  const playbooks = new PlaybookService(paths.playbooks)
  const environments = new EnvironmentService(
    new JsonStore<EnvironmentData>(join(paths.data, 'environments.json'), emptyEnvironments),
    secrets
  )
  const executors = new ExecutorFactory(settings, verifier, { connector, inventory })
  const runs = new RunService({
    knownHosts: verifier,
    store: new JsonStore<RunData>(join(paths.data, 'runs.json'), emptyRuns),
    logsDir: paths.runLogs,
    inventory,
    playbooks,
    settings,
    executors,
    environments,
    events: windowEventBus
  })

  const provisioning = new ProvisioningService(runs, playbooks)
  const workflows = new WorkflowService(
    new JsonStore<WorkflowData>(join(paths.data, 'workflows.json'), emptyWorkflows),
    runs
  )

  const commands = new CommandService(runs)
  const monitoring = new MonitoringService({ connector, verifier, inventory })
  const skills = new SkillService(join(paths.data, 'skills'), BUILTIN_SKILLS, async () =>
    (await inventory.listHosts()).flatMap((h) => [h.name, h.address])
  )
  const actions = new ActionLogService(
    new JsonStore<ActionLogData>(join(paths.data, 'ai-actions.json'), emptyActionLog)
  )
  const memory = new MemoryService(
    new JsonStore<MemoryData>(join(paths.data, 'memory.json'), emptyMemory)
  )
  const cloudflare = new CloudflareService(
    new JsonStore<CloudflareData>(join(paths.data, 'cloudflare.json'), emptyCloudflare),
    secrets,
    runs,
    fetch,
    process.env.SEASIBLE_CLOUDFLARE_API || undefined
  )

  // Dokumen buatan asisten: sementara, dihapus otomatis setelah dibagikan atau setelah sehari.
  const documents = new DocumentService(paths.documents, electronDocumentPlatform, windowEventBus)
  void documents.cleanup().catch(() => undefined)

  await playbooks.ensureWorkspace()
  await runs.recoverInterrupted()

  return {
    inventory,
    connector,
    playbooks,
    environments,
    runs,
    provisioning,
    commands,
    settings,
    ssh: new SshService(),
    workflows,
    database: new DatabaseService(runs),
    monitoring,
    fixes: new HostFixService({ connector, inventory, events: windowEventBus }),
    terminal: new TerminalService({ connector, inventory, events: windowEventBus }),
    files: new FileService({
      connector,
      inventory,
      events: windowEventBus,
      onBusy: keepAwake
    }),
    clone: new CloneService({ connector, inventory, settings, events: windowEventBus }),
    ai: new AiService({
      workflows,
      settings,
      inventory,
      monitoring,
      runs,
      commands,
      playbooks,
      environments,
      skills,
      cloudflare,
      memory,
      actions,
      connector,
      documents,
      // Data rahasia Seasible (settings, secrets) tidak boleh diunggah asisten ke server.
      privateDirs: [paths.data],
      events: windowEventBus
    }),
    skills,
    memory,
    actions,
    alerts: new AlertService({
      settings,
      inventory,
      monitoring,
      events: windowEventBus,
      focus: focusMainWindow
    }),
    chats: new ChatHistoryService(join(paths.data, 'chats')),
    cloudflare,
    documents,
    executors
  }
}
