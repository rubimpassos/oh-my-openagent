import { createHash } from "node:crypto"
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { getOpenCodeConfigDir } from "../shared/opencode-config-dir"

export type AgentPermissionEffect = "allow" | "deny" | "ask"

export type AgentPermissionRule = {
  action: string
  resource: string
  effect: AgentPermissionEffect
}

const ACTION_ALIASES: Record<string, string> = {
  bash: "shell",
}

export function agentMarkdownDirectory(override?: string): string {
  if (override) return override
  // Flat directory: OpenCode V2 turns a subdirectory into an ID prefix
  // ("oh-my-openagent/explore"), but the V1 pipeline delegates by bare agent
  // name ("explore", "Sisyphus-Junior"), which then fails with Agent not found.
  return join(getOpenCodeConfigDir({ binary: "opencode" }), "agents")
}

export function agentFileName(name: string): string {
  const cleaned = name.replace(/[\\/]/g, "-").replace(/^\.+/, "").trim()
  return `${cleaned.length > 0 ? cleaned : "agent"}.md`
}

export function nestedAgentID(name: string): string {
  return name
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function permissionEffect(value: unknown): AgentPermissionEffect | undefined {
  if (value === "allow" || value === "deny" || value === "ask") return value
  return undefined
}

export function permissionsFromV1(permission: unknown): AgentPermissionRule[] {
  if (!isRecord(permission)) return []
  const rules: AgentPermissionRule[] = []
  for (const [rawAction, value] of Object.entries(permission)) {
    const action = ACTION_ALIASES[rawAction] ?? rawAction
    const effect = permissionEffect(value)
    if (effect) {
      rules.push({ action, resource: "*", effect })
      continue
    }
    if (!isRecord(value)) continue
    for (const [resource, nested] of Object.entries(value)) {
      const nestedEffect = permissionEffect(nested)
      if (!nestedEffect) continue
      rules.push({ action, resource, effect: nestedEffect })
    }
  }
  return rules
}

function yamlString(value: string): string {
  return JSON.stringify(value)
}

function agentMode(value: unknown): "primary" | "subagent" | "all" | undefined {
  if (value === "primary" || value === "subagent" || value === "all") return value
  return undefined
}

export function renderAgentMarkdown(name: string, config: Record<string, unknown>): string | undefined {
  const prompt = typeof config.prompt === "string"
    ? config.prompt
    : typeof config.system === "string"
      ? config.system
      : undefined
  if (prompt === undefined && typeof config.description !== "string") return undefined

  const lines = ["---"]
  if (typeof config.description === "string") lines.push(`description: ${yamlString(config.description)}`)
  const mode = agentMode(config.mode)
  if (mode) lines.push(`mode: ${mode}`)
  if (typeof config.model === "string" && config.model.length > 0) lines.push(`model: ${yamlString(config.model)}`)
  if (typeof config.color === "string") lines.push(`color: ${yamlString(config.color)}`)
  if (config.hidden === true) lines.push("hidden: true")
  if (typeof config.steps === "number" && Number.isInteger(config.steps) && config.steps > 0) {
    lines.push(`steps: ${config.steps}`)
  }
  const permissions = permissionsFromV1(config.permission ?? config.permissions)
  if (permissions.length > 0) {
    lines.push("permissions:")
    for (const rule of permissions) {
      lines.push(`  - action: ${yamlString(rule.action)}`)
      lines.push(`    resource: ${yamlString(rule.resource)}`)
      lines.push(`    effect: ${rule.effect}`)
    }
  }
  lines.push("---", "", prompt ?? "")
  if (!lines[lines.length - 1]?.endsWith("\n")) lines.push("")
  return `${lines.join("\n")}`
}

export type WrittenAgent = {
  name: string
  id: string
  path: string
  changed: boolean
}

export function writeAgentMarkdown(input: {
  directory: string
  agents: Record<string, unknown>
}): WrittenAgent[] {
  mkdirSync(input.directory, { recursive: true })
  const written: WrittenAgent[] = []
  for (const [name, value] of Object.entries(input.agents)) {
    if (!isRecord(value) || value.disable === true || value.disabled === true) continue
    const rendered = renderAgentMarkdown(name, value)
    if (!rendered) continue
    const digest = createHash("sha256").update(rendered).digest("hex")
    const markdown = `---\n# omo-agent-sha256: ${digest}\n${rendered.slice(4)}`
    const path = join(input.directory, agentFileName(name))
    const entry = lstatSync(path, { throwIfNoEntry: false })
    let changed = true
    if (entry) {
      if (!entry.isFile()) continue
      const current = readFileSync(path)
      const marker = /^---\n# omo-agent-sha256: ([a-f0-9]{64})\n/.exec(current.toString("utf8"))
      if (!marker) continue
      const currentDigest = createHash("sha256")
        .update(current.subarray(0, 4))
        .update(current.subarray(marker[0].length))
        .digest("hex")
      if (currentDigest !== marker[1]) continue
      changed = !current.equals(Buffer.from(markdown))
    }
    if (changed) {
      try {
        writeFileSync(path, markdown, { flag: entry ? "w" : "wx" })
      } catch (error) {
        if (!entry && error instanceof Error && "code" in error && error.code === "EEXIST") continue
        throw error
      }
    }
    written.push({ name, id: nestedAgentID(name), path, changed })
  }
  return written
}
