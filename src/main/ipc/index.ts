import type { Container } from '../app/container'
import { registerAiIpc } from './ai.ipc'
import { registerAppIpc } from './app.ipc'
import { registerCloneIpc } from './clone.ipc'
import { registerCloudflareIpc } from './cloudflare.ipc'
import { registerCommandIpc } from './commands.ipc'
import { registerDatabaseIpc } from './database.ipc'
import { registerDocumentIpc } from './documents.ipc'
import { registerFilesIpc } from './files.ipc'
import { registerInventoryIpc } from './inventory.ipc'
import { registerMonitoringIpc } from './monitoring.ipc'
import { registerPlaybookIpc } from './playbooks.ipc'
import { registerProvisioningIpc } from './provisioning.ipc'
import { registerRunIpc } from './runs.ipc'
import { registerSettingsIpc } from './settings.ipc'
import { registerSshIpc } from './ssh.ipc'
import { registerTerminalIpc } from './terminal.ipc'
import { registerWorkflowIpc } from './workflows.ipc'

export function registerIpc(container: Container): void {
  registerInventoryIpc(container.inventory, container.connector)
  registerPlaybookIpc(container.playbooks, container.environments)
  registerRunIpc(container.runs)
  registerProvisioningIpc(container.provisioning)
  registerSettingsIpc(container.settings, container.executors, container.inventory)
  registerSshIpc(container.ssh)
  registerWorkflowIpc(container.workflows)
  registerDatabaseIpc(container.database)
  registerMonitoringIpc(container.monitoring, container.alerts, container.fixes)
  registerCommandIpc(container.commands)
  registerTerminalIpc(container.terminal)
  registerFilesIpc(container.files)
  registerAiIpc(
    container.ai,
    container.chats,
    container.skills,
    container.memory,
    container.actions
  )
  registerCloudflareIpc(container.cloudflare)
  registerCloneIpc(container.clone)
  registerDocumentIpc(container.documents)
  registerAppIpc(container.alerts, container.settings)
}
