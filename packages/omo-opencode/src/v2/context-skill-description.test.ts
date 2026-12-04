import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { Plugin } from "@opencode/plugin"
import type { Info } from "@opencode/plugin/promise/tool"
import { describe, expect, test } from "bun:test"

import { unsafeTestValue } from "../../../../test-support/unsafe-test-value"
import { createSkillTool } from "../tools/skill/tools"
import type { SkillLoadOptions } from "../tools/skill/types"
import { registerV1Hooks } from "./hook-bridge"
import { projectV1Surface } from "./project-config"

class ContextHost {
  readonly hooks = new Map<string, unknown>()
  readonly tools = new Map<string, Info & { id: string }>()
  readonly ctx = unsafeTestValue<Plugin.Context>({
    session: {
      hook: async (name: string, callback: unknown) => {
        this.hooks.set(name, callback)
        return { dispose: async () => { this.hooks.delete(name) } }
      },
    },
    tool: {
      transform: async (callback: Parameters<Plugin.Context["tool"]["transform"]>[0]) => {
        callback({
          list: () => [...this.tools.values()],
          get: (id) => this.tools.get(id),
          namespace() { throw new TypeError("Unexpected namespace operation") },
          add: (value) => { this.tools.set(value.name, { ...value, id: value.name }) },
          update: (id, update) => {
            const value = this.tools.get(id)
            if (value) update(value)
          },
          remove: (id) => { this.tools.delete(id) },
        })
        return { dispose: async () => { this.tools.clear() } }
      },
    },
    agent: { transform: async () => ({ dispose: async () => {} }) },
    command: { transform: async () => ({ dispose: async () => {} }) },
    mcp: { transform: async () => ({ dispose: async () => {} }) },
  })
}

function offeredNames(description: string): readonly string[] {
  return description.split("<name>").slice(1).map((part) => part.split("</name>")[0] ?? "").sort()
}

const guidance = `<available_skills>
  <skill>
    <id>project-review</id>
    <name>project-review</name>
    <description>Review the project</description>
  </skill>
</available_skills>`
const allNames = ["/manual-review", "/project-review", "/ship-command"]

describe("OpenCode V2 context skill visibility", () => {
  test.each([
    { scenario: "confirmed core guidance excludes the same-path skill despite user inventory noise", coreRoot: ".agents/skills", text: guidance, delta: false, names: ["/manual-review", "/ship-command"] },
    { scenario: "confirmed core guidance excludes the different-path skill despite user inventory noise", coreRoot: "host-copy", text: guidance, delta: false, names: ["/manual-review", "/ship-command"] },
    { scenario: "absent core guidance preserves the listing", coreRoot: "host-copy", text: undefined, delta: false, names: allNames },
    { scenario: "empty core guidance preserves the listing", coreRoot: "host-copy", text: "", delta: false, names: allNames },
    { scenario: "empty core inventory preserves the listing", coreRoot: "host-copy", text: "<available_skills></available_skills>", delta: false, names: allNames },
    { scenario: "a metadata-free system delta makes the baseline stale and preserves the listing", coreRoot: "host-copy", text: guidance, delta: true, names: allNames },
    { scenario: "a system transform drops core guidance and preserves the listing", coreRoot: "host-copy", text: guidance, delta: false, clearSystem: true, names: allNames },
  ])("$scenario", async ({ coreRoot, text, delta, names, clearSystem }) => {
    // given: startup has no core entries; request-time catalog membership includes a manual-only skill.
    const directory = mkdtempSync(join(tmpdir(), "omo-v2-skill-context-"))
    const host = new ContextHost()
    let nativeRows: ReturnType<NonNullable<SkillLoadOptions["nativeSkills"]>["all"]> = []
    const skill = createSkillTool({
      directory,
      includeSkillsInDescription: true,
      skills: ["project-review", "manual-review"].map((name) => ({
        name, scope: "project",
        path: join(directory, ".agents", "skills", name, "SKILL.md"),
        definition: { name, description: `Use ${name}`, template: `Execute ${name}` },
      })),
      commands: [{ name: "ship-command", scope: "project", metadata: { name: "ship-command", description: "Ship" }, content: "Ship" }],
      nativeSkills: { all: () => nativeRows, get: () => undefined, dirs: () => [] },
    })
    const hooks = {
      tool: { skill },
      "experimental.chat.system.transform": async (_input: unknown, output: { system: string[] }) => {
        if (clearSystem) output.system.length = 0
      },
      "experimental.chat.messages.transform": async () => {},
    }
    const stop = await registerV1Hooks(host.ctx, hooks)
    try {
      await projectV1Surface({ ctx: host.ctx, directory, agentDirectory: directory, config: {}, tools: hooks.tool })
      const registered = host.tools.get("skill")
      if (!registered) throw new TypeError("Skill was not registered")
      expect(offeredNames(registered.description)).toEqual(allNames)
      nativeRows = ["project-review", "manual-review"].map((name) => ({
        name, description: `Use ${name}`, content: `Execute ${name}`,
        location: join(directory, coreRoot, name, "SKILL.md"),
        autoinvoke: name !== "manual-review",
      }))
      const event = {
        sessionID: "ses_skill_context", agent: "sisyphus",
        model: { id: "gpt", providerID: "openai" }, options: {},
        system: [{
          type: "text", text: text ?? "",
          metadata: { experimental: { instructions: text === undefined ? [] : [{ key: "core/skill-guidance", text }] } },
        }],
        messages: delta ? [{
          role: "system", content: [{ type: "text", text: "Skill guidance changed" }],
        }] : [{
          role: "user", content: [{ type: "text", text: guidance.replaceAll("project-review", "manual-review") }],
        }],
        tools: { skill: { description: registered.description, input: registered.input } },
      }
      const context = host.hooks.get("context")
      if (typeof context !== "function") throw new TypeError("Context callback was not registered")

      // when: the real registered callback receives the registry snapshot and V2.4 instruction metadata.
      await context(event)

      // then: only confirmed rendered names disappear, without changing the shared registry.
      expect(offeredNames(event.tools.skill.description)).toEqual(names)
      expect(offeredNames(registered.description)).toEqual(allNames)
    } finally {
      stop()
      host.hooks.clear()
      host.tools.clear()
      rmSync(directory, { recursive: true, force: true })
    }
  })
})
