import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import type { Plugin } from "@opencode/plugin"
import { expect, test } from "bun:test"
import { unsafeTestValue } from "../../../../test-support/unsafe-test-value"
import { applyAgentConfig } from "../plugin-handlers/agent-config-handler"
import { parseFrontmatter } from "../shared/frontmatter"
import { setupOpenCodeV2 } from "./host"

function writeFixture(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}

test("leaves native agent definitions to OpenCode on both V2 loads", async () => {
  // given
  const root = mkdtempSync(join(tmpdir(), "omo-v2-native-agents-"))
  const project = join(root, "project")
  const global = join(root, "config", "opencode")
  const output = join(global, "agents")
  const globalFile = join(output, "global-review.md")
  const projectFile = join(project, ".opencode", "agents", "project-review.md")
  const disabledFile = join(output, "general.md")
  const globalMarkdown = "---\ndescription: Global review\n---\nGlobal instructions.\n"
  const projectMarkdown = "---\ndescription: Project review\n---\nProject instructions.\n"
  const disabledMarkdown = "---\ndisabled: true\n---\n"
  process.env.XDG_CONFIG_HOME = dirname(global)
  process.env.OPENCODE_CONFIG_DIR = global
  const registration = { dispose: async () => undefined }
  const ctx = unsafeTestValue<Plugin.Context>({
    app: { version: "2.4.0" },
    location: { directory: project },
    agent: { transform: async () => registration },
    tool: { transform: async () => registration },
    command: { transform: async () => registration },
    mcp: { transform: async () => registration },
    rpc: { register: async () => ({ ...registration, events: { emit: async () => undefined } }) },
  })

  try {
    writeFixture(globalFile, globalMarkdown)
    writeFixture(projectFile, projectMarkdown)
    writeFixture(disabledFile, disabledMarkdown)
    writeFixture(join(project, ".claude", "agents", "compat-review.md"), projectMarkdown)
    writeFixture(join(project, "external-agent.md"), "---\ndescription: External review\n---\nExternal instructions.\n")
    writeFixture(join(global, "opencode.json"), JSON.stringify({
      agents: { "inline-review": { description: "Native inline review", disabled: true } },
      agent_definitions: [join(project, "external-agent.md")],
    }))

    // when
    const boots = []
    for (let load = 0; load < 2; load++) {
      const dispose = await setupOpenCodeV2(ctx, {
        server: async () => ({
          config: async (config: Record<string, unknown>) => {
            await applyAgentConfig({
              config,
              pluginConfig: {
                git_master: { commit_footer: true, include_co_authored_by: true, git_env_prefix: "GIT_MASTER=1" },
                sisyphus_agent: { planner_enabled: false },
              },
              ctx: { directory: project },
              pluginComponents: { agents: {}, commands: {}, skills: {}, mcpServers: {}, hooksConfigs: [], plugins: [], errors: [] },
            })
          },
        }),
      })
      await dispose?.()
      const globalBytes = readFileSync(globalFile, "utf8")
      const disabledBytes = readFileSync(disabledFile, "utf8")
      boots.push({
        description: parseFrontmatter(globalBytes).data.description,
        disabled: parseFrontmatter(disabledBytes).data.disabled,
        projectCopied: existsSync(join(output, "project-review.md")),
        inlineCopied: existsSync(join(output, "inline-review.md")),
        nativeBytesUnchanged: [globalBytes, readFileSync(projectFile, "utf8"), disabledBytes]
          .every((bytes, index) => bytes === [globalMarkdown, projectMarkdown, disabledMarkdown][index]),
      })
    }

    // then
    const unchanged = {
      description: "Global review",
      disabled: true,
      projectCopied: false,
      inlineCopied: false,
      nativeBytesUnchanged: true,
    }
    expect(boots).toEqual([unchanged, unchanged])
    expect(parseFrontmatter(readFileSync(join(output, "compat-review.md"), "utf8")).data.mode).toBe("subagent")
    expect(parseFrontmatter(readFileSync(join(output, "external-agent.md"), "utf8")).data.mode).toBe("subagent")
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
