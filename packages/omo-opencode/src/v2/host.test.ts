import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import type { Plugin } from "@opencode/plugin"
import type { RpcHandlers } from "@opencode/plugin/promise/rpc"
import { afterEach, describe, expect, test } from "bun:test"
import { tool } from "@opencode-ai/plugin/tool"
import { z } from "zod"

import { createAdapterState } from "./adapter-state"
import { permissionsFromV1, renderAgentMarkdown } from "./agent-markdown"
import type { clientRpc } from "./client-api-contract"
import type { ClientCallbackRpc } from "./client-attachment"
import { createV1PluginInput } from "./context-facade"
import { setupOpenCodeV2 } from "./host"
import { mcpServerFromV1 } from "./project-config"
import { shapeToJsonSchema, toolInputSchema } from "./tool-schema"

type RegisteredHook = {
  domain: string
  name: string
  fn: (event: Record<string, unknown>) => Promise<void> | void
}

function createFakeContext(): {
  ctx: Plugin.Context
  hooks: RegisteredHook[]
  tools: Array<{ name: string; execute: (input: unknown, context: { sessionID: string; id: string; signal: AbortSignal }) => Promise<{ content: string }> }>
  commands: Array<{ name: string; execute: (input: { sessionID: string; prompt: { text: string }; delivery: "steer" }) => Promise<void> }>
  mcps: Array<[string, { type: string; url?: string; disabled?: boolean }]>
  prompts: Array<{ sessionID: string; text: string }>
  agents: Map<string, { description?: string; mode?: string; system?: string }>
  pushEvent: (event: unknown) => void
  calls: { agent: string[]; model: unknown[]; synthetic: string[]; create: unknown[] }
  client: { handlers?: RpcHandlers<typeof clientRpc>; callbacks?: ReturnType<ClientCallbackRpc> }
} {
  const hooks: RegisteredHook[] = []
  const tools: Array<{ name: string; execute: (input: unknown, context: { sessionID: string; id: string; signal: AbortSignal }) => Promise<{ content: string }> }> = []
  const commands: Array<{ name: string; execute: (input: { sessionID: string; prompt: { text: string }; delivery: "steer" }) => Promise<void> }> = []
  const mcps: Array<[string, { type: string; url?: string; disabled?: boolean }]> = []
  const prompts: Array<{ sessionID: string; text: string }> = []
  const calls = { agent: [] as string[], model: [] as unknown[], synthetic: [] as string[], create: [] as unknown[] }
  const pendingEvents: unknown[] = []
  const client: { handlers?: RpcHandlers<typeof clientRpc>; callbacks?: ReturnType<ClientCallbackRpc> } = {}
  let notifyEvent: (() => void) | undefined
  const agents = new Map<string, { description?: string; mode?: string; system?: string }>([
    ["sisyphus", { description: "stale" }],
  ])

  const ctx = {
    app: { name: "opencode", version: "2.0.16", channel: "stable" },
    location: {
      directory: "/tmp/project",
      project: { id: "proj", directory: "/tmp/project", canonical: "/tmp/project" },
    },
    options: {},
    session: {
      get: async (input: { sessionID: string }) => ({ id: input.sessionID, title: "demo" }),
      context: async () => [{ type: "user", id: "msg", text: "hi" }],
      prompt: async (input: { sessionID: string; text: string }) => {
        prompts.push(input)
        return { id: "inbox" }
      },
      create: async (input: unknown) => {
        calls.create.push(input)
        const body = typeof input === "object" && input !== null ? input as { metadata?: { omoParentID?: string } } : {}
        return { id: "created", metadata: body.metadata }
      },
      interrupt: async () => undefined,
      switchAgent: async (input: { agent: string }) => {
        calls.agent.push(input.agent)
      },
      switchModel: async (input: { model: unknown }) => {
        calls.model.push(input.model)
      },
      update: async () => undefined,
      move: async () => undefined,
      wait: async () => undefined,
      generate: async () => ({ text: "" }),
      command: async () => undefined,
      synthetic: async (input: { text: string }) => {
        calls.synthetic.push(input.text)
      },
      hook: async (name: string, fn: RegisteredHook["fn"]) => {
        hooks.push({ domain: "session", name, fn })
        return { async dispose() {} }
      },
    },
    event: {
      subscribe(options?: { signal?: AbortSignal }) {
        return (async function* events() {
          while (!options?.signal?.aborted) {
            if (pendingEvents.length === 0) {
              await new Promise<void>((resolve) => {
                notifyEvent = resolve
                options?.signal?.addEventListener("abort", () => resolve(), { once: true })
              })
            }
            if (options?.signal?.aborted) return
            const next = pendingEvents.shift()
            if (next) yield next
          }
        })()
      },
    },
    tool: {
      transform: async (fn: (editor: {
        list: () => Array<{ id: string; name: string }>
        get: (id: string) => undefined
        namespace: () => void
        add: (tool: { name: string }) => void
        update: () => void
        remove: (id: string) => void
      }) => void) => {
        const registered: Array<{ id: string; name: string }> = []
        fn({
          list: () => registered,
          get: () => undefined,
          namespace() {},
          add(tool) {
            registered.push({ id: tool.name, name: tool.name })
            tools.push(tool as (typeof tools)[number])
          },
          update() {},
          remove(id) {
            const index = registered.findIndex((tool) => tool.id === id)
            if (index >= 0) registered.splice(index, 1)
          },
        })
      },
      hook: async (name: string, fn: RegisteredHook["fn"]) => {
        hooks.push({ domain: "tool", name, fn })
        return { async dispose() {} }
      },
      list: async () => [],
      reload: async () => undefined,
    },
    command: {
      list: async () => [],
      reload: async () => undefined,
      transform: async (fn: (editor: { add: (command: (typeof commands)[number]) => void }) => void) => {
        fn({
          add(command) {
            commands.push(command)
          },
        })
      },
    },
    mcp: {
      list: async () => [],
      reload: async () => undefined,
      transform: async (fn: (editor: {
        list: () => typeof mcps
        get: (name: string) => unknown
        set: (name: string, config: (typeof mcps)[number][1]) => void
        update: () => void
        remove: () => void
      }) => void) => {
        fn({
          list: () => mcps,
          get: (name) => mcps.find(([id]) => id === name)?.[1],
          set(name, config) {
            mcps.push([name, config])
          },
          update() {},
          remove() {},
        })
      },
    },
    skill: {
      list: async () => [],
      get: async () => undefined,
      reload: async () => undefined,
      transform: async () => ({ async dispose() {} }),
    },
    provider: {
      list: async () => [],
      get: async () => undefined,
      reload: async () => undefined,
      transform: async (fn: (editor: { add: () => void; list: () => []; get: () => undefined; update: () => void; remove: () => void; models: { set: () => void; update: () => void; remove: () => void } }) => void) => {
        fn({
          list: () => [],
          get: () => undefined,
          add() {},
          update() {},
          remove() {},
          models: { set() {}, update() {}, remove() {} },
        })
      },
    },
    model: {
      list: async () => [],
      get: async () => undefined,
      reload: async () => undefined,
      transform: async (fn: (editor: { list: () => []; get: () => undefined; update: () => void; remove: () => void; default: { get: () => undefined; set: () => void }; provider: { list: () => []; get: () => undefined } }) => void) => {
        fn({
          list: () => [],
          get: () => undefined,
          update() {},
          remove() {},
          default: { get: () => undefined, set() {} },
          provider: { list: () => [], get: () => undefined },
        })
      },
    },
    agent: {
      list: async () => [],
      get: async () => undefined,
      reload: async () => undefined,
      transform: async (fn: (editor: {
        list: () => []
        get: (id: string) => { description?: string; mode?: string; system?: string } | undefined
        default: (id: string | undefined) => void
        update: (id: string, update: (agent: { description?: string; mode?: string; system?: string }) => void) => void
        remove: (id: string) => void
      }) => void) => {
        fn({
          list: () => [],
          get: (id) => agents.get(id),
          default() {},
          update(id, update) {
            const agent = agents.get(id)
            if (agent) update(agent)
          },
          remove(id) {
            agents.delete(id)
          },
        })
      },
    },
    shell: {
      hook: async () => ({ async dispose() {} }),
    },
    permission: {
      hook: async () => ({ async dispose() {} }),
    },
    rpc: Object.assign(() => {
      if (!client.callbacks) throw new TypeError("No callback RPC registered in this fixture")
      return client.callbacks
    }, {
      register: async (_definition: typeof clientRpc, handlers: RpcHandlers<typeof clientRpc>) => {
        client.handlers = handlers
        return {
          events: { emit: async () => undefined },
          dispose: async () => undefined,
        }
      },
    }),
  }

  return {
    ctx: ctx as unknown as Plugin.Context,
    hooks,
    tools,
    commands,
    mcps,
    prompts,
    agents,
    calls,
    client,
    pushEvent(event: unknown) {
      pendingEvents.push(event)
      notifyEvent?.()
      notifyEvent = undefined
    },
  }
}

describe("OpenCode V2 adapter", () => {
  const directories: string[] = []

  afterEach(() => {
    for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
  })

  test("renders agent markdown and maps V1 permissions", () => {
    const markdown = renderAgentMarkdown("sisyphus", {
      description: "Orchestrates work",
      mode: "primary",
      model: "openai/gpt-5.4",
      prompt: "Do the work.",
      permission: { edit: "allow", bash: { "*": "ask", "git push": "deny" } },
    })

    expect(markdown).toContain('description: "Orchestrates work"')
    expect(markdown).toContain("mode: primary")
    expect(markdown).toContain("Do the work.")
    expect(permissionsFromV1({ edit: "allow", bash: { "*": "ask" } })).toEqual([
      { action: "edit", resource: "*", effect: "allow" },
      { action: "shell", resource: "*", effect: "ask" },
    ])
  })

  test("maps V1 MCP entries onto V2 server config", () => {
    expect(mcpServerFromV1({ type: "remote", url: "https://mcp.example.com", enabled: false, oauth: false })).toEqual({
      type: "remote",
      url: "https://mcp.example.com",
      disabled: true,
      oauth: false,
    })
    expect(mcpServerFromV1({ type: "local", command: ["bun", "mcp"], cwd: "/tmp" })).toEqual({
      type: "local",
      command: ["bun", "mcp"],
      cwd: "/tmp",
    })
  })

  test("converts a zod tool schema to JSON schema", () => {
    const schema = toolInputSchema({
      args: z.object({ name: z.string() }),
    })
    expect(schema.type).toBe("object")
    expect(schema.properties).toBeDefined()
  })

  test("converts raw args built with the plugin package's own zod copy", () => {
    const schema = toolInputSchema(tool({
      description: "Delegate",
      args: { prompt: tool.schema.string(), run_in_background: tool.schema.boolean().optional() },
      execute: async () => "",
    })) as { properties?: Record<string, { type?: string }>; $schema?: string }
    expect(schema.properties?.run_in_background?.type).toBe("boolean")
    expect(schema.$schema).toBeUndefined()
  })

  test("reads a zod args shape from its definition when zod cannot convert it", () => {
    expect(shapeToJsonSchema({
      prompt: z.string().describe("Full prompt"),
      run_in_background: z.boolean().optional().describe("Spawn in background"),
      load_skills: z.array(z.string()).default([]),
      mode: z.enum(["a", "b"]),
      timeout: z.number().int().optional(),
    })).toEqual({
      type: "object",
      properties: {
        prompt: { description: "Full prompt", type: "string" },
        run_in_background: { description: "Spawn in background", type: "boolean" },
        load_skills: { type: "array", items: { type: "string" } },
        mode: { type: "string", enum: ["a", "b"] },
        timeout: { type: "number" },
      },
      required: ["prompt", "mode"],
      additionalProperties: false,
    })
  })

  test("converts a V1 tool's raw zod args shape, keeping types and required keys", () => {
    const schema = toolInputSchema({
      args: { prompt: z.string(), run_in_background: z.boolean().optional(), load_skills: z.array(z.string()).optional() },
    }) as { properties?: Record<string, { type?: string }>; required?: string[] }
    expect(schema.properties?.run_in_background?.type).toBe("boolean")
    expect(schema.properties?.load_skills?.type).toBe("array")
    expect(schema.required).toEqual(["prompt"])
  })

  test("sidebar reads current agent metadata through the facade without loading context", async () => {
    // given
    const fake = createFakeContext()
    const requests: string[] = []
    let agent = "Atlas"
    fake.ctx.session.get = async ({ sessionID }) => {
      requests.push(sessionID)
      return { id: sessionID, agent }
    }
    fake.ctx.session.context = async () => { throw new Error("sidebar must not hydrate image history") }
    const v1 = createV1PluginInput(fake.ctx)
    const sidebar = await import("../features/tui-sidebar/snapshot-builder")
    const projectDir = mkdtempSync(join(tmpdir(), "omo-v2-current-agent-"))
    directories.push(projectDir)
    const input = {
      client: v1.client,
      projectDir,
      backgroundManager: { getTasksSnapshot: () => [] },
      getStatuses: async () => ({ ses_1: { type: "running" }, ses_2: { type: "busy" } }),
    }
    // when
    const before = await sidebar.buildTuiRuntimeSnapshot(input)
    agent = "Hephaestus"
    const after = await sidebar.buildTuiRuntimeSnapshot(input)
    // then
    expect(before.activeAgents.map((row) => row.name)).toEqual(["atlas", "atlas"])
    expect(after.activeAgents.map((row) => row.name)).toEqual(["hephaestus", "hephaestus"])
    expect(requests).toEqual(["ses_1", "ses_2", "ses_1", "ses_2"])
  })

  test("facade maps session reads and logs toasts", async () => {
    const fake = createFakeContext()
    const v1 = createV1PluginInput(fake.ctx)
    const got = await (v1.client.session.get as (input: unknown) => Promise<{ data: { id: string } }>)({ path: { id: "ses_1" } })
    const messages = await (v1.client.session.messages as (input: unknown) => Promise<{ data: Array<{ info: { role: string } }> }>)({ path: { id: "ses_1" } })
    const stateDirectory = mkdtempSync(join(tmpdir(), "omo-v2-toast-"))
    directories.push(stateDirectory)
    const state = createAdapterState(stateDirectory)
    const toasted = createV1PluginInput(fake.ctx, { state })
    await toasted.client.tui.showToast({ body: { title: "Hi", message: "there", variant: "info", duration: 100 } })
    await toasted.client.tui.showToast({ body: { title: "Hi", message: "there", variant: "info", duration: 3000 } })

    expect(v1.directory).toBe("/tmp/project")
    expect(got.data.id).toBe("ses_1")
    expect(messages.data[0]?.info.role).toBe("user")
    expect(state.readToasts()).toEqual([{ title: "Hi", message: "there", variant: "info" }])
  })

  test("setup registers V2 hooks and projects agents, tools, commands, and MCP", async () => {
    const directory = mkdtempSync(join(tmpdir(), "omo-v2-"))
    directories.push(directory)
    const fake = createFakeContext()
    let disposed = false

    const cleanup = await setupOpenCodeV2(fake.ctx, {
      agentDirectory: directory,
      server: async () => ({
        "chat.message": async (_input: unknown, output: unknown) => {
          const message = output as { parts: Array<{ type: string; text?: string }> }
          const text = message.parts[0]
          if (text) text.text = `${text.text ?? ""}!`
        },
        "experimental.compaction.autocontinue": async () => {},
        config: async (config: Record<string, unknown>) => {
          config.agent = { sisyphus: { description: "Orchestrates work", mode: "primary", prompt: "Do the work." } }
          config.default_agent = "sisyphus"
          config.command = { goal: { description: "Set a goal", template: "Goal: $ARGUMENTS", agent: "sisyphus" } }
          config.mcp = { context7: { type: "remote", url: "https://mcp.context7.com/mcp", enabled: true, oauth: false } }
          config.tools = { todowrite: false }
        },
        tool: {
          greeting: {
            description: "Say hello",
            args: z.object({ name: z.string() }),
            execute: async (args: { name: string }) => `Hello ${args.name}`,
          },
        },
        "tool.definition": async () => {},
        dispose: async () => {
          disposed = true
        },
      }),
    })

    const promptHook = fake.hooks.find((hook) => hook.domain === "session" && hook.name === "prompt")
    const event = { sessionID: "ses_1", prompt: { text: "ulw build" } }
    await promptHook?.fn(event as never)
    expect(event.prompt.text).toBe("ulw build!")

    expect(readFileSync(join(directory, "sisyphus.md"), "utf8")).toContain("Do the work.")
    expect(fake.agents.get("sisyphus")?.description).toBe("Orchestrates work")
    expect(fake.tools.map((tool) => tool.name)).toEqual(["greeting", "todowrite", "todoread"])
    const result = await fake.tools[0]?.execute({ name: "Ada" }, { sessionID: "ses_1", id: "call_1", signal: new AbortController().signal })
    expect(result?.content).toBe("Hello Ada")

    await fake.commands[0]?.execute({ sessionID: "ses_1", prompt: { text: "ship it" }, delivery: "steer" })
    expect(fake.prompts[0]?.text).toContain("Goal: ship it")
    expect(fake.mcps[0]).toEqual(["context7", { type: "remote", url: "https://mcp.context7.com/mcp", oauth: false }])

    await cleanup?.()
    expect(disposed).toBe(true)
  })

  test("context messages expose info and write text edits back", async () => {
    const fake = createFakeContext()
    let seen: { sessionID?: string; role?: string } | undefined
    await setupOpenCodeV2(fake.ctx, {
      server: async () => ({
        "experimental.chat.messages.transform": async (_input: unknown, output: unknown) => {
          const messages = output as { messages: Array<{ info: { sessionID?: string; role?: string }; parts: Array<{ type?: string; text?: string }> }> }
          seen = messages.messages.at(-1)?.info
          const text = messages.messages[0]?.parts.find((part) => part.type === "text")
          if (text) text.text = "edited"
        },
      }),
    })
    const hook = fake.hooks.find((entry) => entry.name === "context")
    const message = { role: "user", content: [{ type: "text", text: "original" }] }
    await hook?.fn({
      sessionID: "ses_ctx",
      messages: [message],
      system: [],
      model: { id: "m", providerID: "p" },
      agent: "sisyphus",
      options: {},
    })
    expect(seen).toMatchObject({ sessionID: "ses_ctx", role: "user" })
    expect(message.content[0]?.text).toBe("edited")
  })

  test("idle events reach the V1 handler with properties.sessionID", async () => {
    const fake = createFakeContext()
    const seen: Array<{ type?: string; properties?: { sessionID?: string } }> = []
    const cleanup = await setupOpenCodeV2(fake.ctx, {
      server: async () => ({
        event: async (input: { event: { type?: string; properties?: { sessionID?: string } } }) => {
          seen.push(input.event)
        },
      }),
    })
    fake.pushEvent({ type: "session.idle", data: { sessionID: "ses_idle" } })
    await waitFor(() => seen.length > 0)
    expect(seen[0]?.properties?.sessionID).toBe("ses_idle")
    await cleanup?.()
  })

  test("agents, providers, and models use the V1 data shape", async () => {
    const fake = createFakeContext()
    const catalog = fake.ctx as unknown as {
      agent: { list: () => Promise<unknown> }
      provider: { list: () => Promise<unknown> }
      model: { list: () => Promise<unknown> }
    }
    catalog.agent.list = async () => ({ data: [{ name: "oh-my-openagent/oracle", mode: "subagent", hidden: false }] })
    catalog.provider.list = async () => ({ data: [{ id: "openai", activation: "enabled" }] })
    catalog.model.list = async () => ({ data: [{ providerID: "openai", modelID: "gpt" }] })
    const v1 = createV1PluginInput(fake.ctx)
    const agents = await v1.client.app.agents()
    const providers = await v1.client.provider.list()
    const models = await v1.client.model.list()
    expect(agents.data).toEqual([{ name: "oh-my-openagent/oracle", mode: "subagent", hidden: false }])
    expect(providers.data).toEqual({ connected: ["openai"], all: [{ id: "openai", models: { gpt: { id: "gpt" } } }] })
    expect(models.data).toEqual([{ provider: "openai", id: "gpt" }])
  })

  test("session status prefers the active list and falls back when HTTP fails", async () => {
    const directory = mkdtempSync(join(tmpdir(), "omo-v2-status-"))
    directories.push(directory)
    const state = createAdapterState(directory)
    const fake = createFakeContext()
    const requested: string[] = []
    const v1 = createV1PluginInput(fake.ctx, {
      state,
      argv: ["opencode", "serve", "--hostname", "127.0.0.1", "--port", "9"],
      fetchImpl: async (url) => {
        requested.push(String(url))
        if (String(url).endsWith("/active")) return jsonResponse({ data: { ses_busy: { type: "running" } } })
        return jsonResponse({ data: [{ id: "ses_busy" }, { id: "ses_old" }], cursor: {} })
      },
    })
    const status = await (v1.client.session.status as () => Promise<{ data: Record<string, { type: string }> }>)()
    expect(status.data.ses_busy).toEqual({ type: "busy" })
    expect(status.data.ses_old).toEqual({ type: "idle" })

    const failed = createV1PluginInput(fake.ctx, {
      state,
      argv: ["opencode", "serve", "--port", "9"],
      fetchImpl: async () => {
        throw new Error("offline")
      },
    })
    state.noteStatus("ses_retry", "retry")
    const fallback = await (failed.client.session.status as () => Promise<{ data: Record<string, { type: string }> }>)()
    expect(fallback.data.ses_retry).toEqual({ type: "retry" })
    expect(requested.some((url) => url.includes(":9/"))).toBe(true)

    const unauthorized = createV1PluginInput(fake.ctx, {
      state,
      argv: ["opencode", "serve", "--port", "9"],
      fetchImpl: async () => new Response("no", { status: 401 }),
    })
    await expect((unauthorized.client.session.status as () => Promise<unknown>)()).rejects.toThrow("unauthorized")
  })

  test("create remembers parentID and prompt applies agent, model, and system", async () => {
    const directory = mkdtempSync(join(tmpdir(), "omo-v2-parent-"))
    directories.push(directory)
    const fake = createFakeContext()
    Object.assign(fake.ctx.location, { directory })
    const v1 = createV1PluginInput(fake.ctx, {
      state: createAdapterState(`${directory}/.omo/v2-state`),
      fetchImpl: async () => jsonResponse({ data: [], cursor: {} }),
      argv: ["opencode", "serve", "--port", "9"],
    })
    await (v1.client.session.create as (input: unknown) => Promise<unknown>)({
      body: { title: "child", parentID: "ses_parent", permission: [{ permission: "question", action: "deny", pattern: "*" }] },
    })
    const created = fake.calls.create[0] as { metadata?: { omoParentID?: string }; permissions?: unknown[] }
    expect(created.metadata?.omoParentID).toBe("ses_parent")
    expect(created.permissions).toEqual([{ action: "question", resource: "*", effect: "deny" }])
    const children = await (v1.client.session.children as (input: unknown) => Promise<{ data: Array<{ id: string; parentID?: string }> }>)({ path: { id: "ses_parent" } })
    expect(children.data[0]?.parentID).toBe("ses_parent")
    await (v1.client.session.promptAsync as (input: unknown) => Promise<unknown>)({
      path: { id: "created" },
      body: { agent: "oracle", model: { providerID: "openai", modelID: "gpt" }, system: "be brief", parts: [{ type: "text", text: "go" }] },
    })
    expect(fake.calls.agent).toEqual(["oracle"])
    expect(fake.calls.model).toEqual([{ id: "gpt", providerID: "openai" }])
    expect(fake.calls.synthetic).toEqual(["be brief"])
    expect(fake.prompts[0]?.text).toBe("go")
  })

  test("stored tool, synthetic, and idle messages keep the V1 roles", async () => {
    const fake = createFakeContext()
    const session = fake.ctx.session as unknown as { context: () => Promise<unknown> }
    session.context = async () => [
      { type: "synthetic", id: "syn", text: "marker" },
      { type: "assistant", id: "asst", agent: "oracle", model: { id: "gpt", providerID: "openai" }, finish: "stop", content: [{ type: "tool", id: "call_1", name: "edit", state: { status: "completed" } }] },
      { type: "idle", id: "idle", outcome: "succeeded" },
    ]
    const v1 = createV1PluginInput(fake.ctx)
    const messages = await (v1.client.session.messages as (input: unknown) => Promise<{ data: Array<{ info: { role: string }; parts: Array<{ type?: string; id?: string; state?: { status?: string } }> }> }>)({ path: { id: "ses_1" } })
    expect(messages.data.map((message) => message.info.role)).toEqual(["user", "assistant"])
    expect(messages.data[1]?.parts[0]).toMatchObject({ type: "tool", id: "call_1", name: "edit", state: { status: "completed" } })
  })

  test("manual compaction prompts once on the following idle and auto compaction does not", async () => {
    const fake = createFakeContext()
    const restored: string[] = []
    const cleanup = await setupOpenCodeV2(fake.ctx, {
      server: async () => ({
        "experimental.compaction.autocontinue": async (input: { sessionID: string }, output: { enabled: boolean }) => {
          restored.push(input.sessionID)
          output.enabled = true
        },
      }),
    })
    fake.pushEvent({ type: "session.compaction.ended", data: { sessionID: "ses_auto", reason: "auto" } })
    fake.pushEvent({ type: "session.idle", data: { sessionID: "ses_auto" } })
    fake.pushEvent({ type: "session.compaction.ended", data: { sessionID: "ses_manual", reason: "manual" } })
    fake.pushEvent({ type: "session.idle", data: { sessionID: "ses_manual" } })
    await waitFor(() => fake.prompts.some((prompt) => prompt.sessionID === "ses_manual"))
    expect(restored).toEqual(["ses_auto", "ses_manual"])
    expect(fake.prompts.map((prompt) => prompt.sessionID)).toEqual(["ses_manual"])
    expect(fake.prompts[0]?.text).toBe("Continue.")
    await cleanup?.()
  })

  const veto = [
    { client: "none", answer: async () => ({ continue: false }), prompted: true },
    { client: "allowing", answer: async () => ({ continue: true }), prompted: true },
    { client: "vetoing", answer: async () => ({ continue: false }), prompted: false },
    { client: "failing", answer: async (): Promise<{ continue: boolean }> => { throw new Error("Client unavailable") }, prompted: true },
  ] as const
  test.each(veto)("manual compaction with a $client client prompts: $prompted", async ({ client, answer, prompted }) => {
    // given
    const fake = createFakeContext()
    const asked: string[] = []
    const seen: string[] = []
    fake.client.callbacks = {
      beforeGoalContinuation: async () => ({ synchronized: true }),
      beforeCompactionContinuation: async (request) => { asked.push(request.sessionID); return answer() },
    }
    const cleanup = await setupOpenCodeV2(fake.ctx, {
      server: async () => ({
        event: async (input: { event: { type: string; properties: { sessionID?: string } } }) => {
          if (input.event.type === "session.idle" && input.event.properties.sessionID) seen.push(input.event.properties.sessionID)
        },
        "experimental.compaction.autocontinue": async () => {},
      }),
    })
    const context = { signal: new AbortController().signal, error: () => { throw new Error("Unexpected RPC error") } }
    const info = await fake.client.handlers?.describe({}, context)
    if (client !== "none" && info) {
      await fake.client.handlers?.attach({
        instanceID: info.instanceID, clientID: "consumer", callbackRPCID: "consumer.v1", presentation: { surface: "chat" },
      }, context)
    }
    // when
    fake.pushEvent({ type: "session.compaction.ended", data: { sessionID: "ses_manual", reason: "manual" } })
    fake.pushEvent({ type: "session.idle", data: { sessionID: "ses_manual" } })
    fake.pushEvent({ type: "session.idle", data: { sessionID: "ses_sentinel" } })
    await waitFor(() => seen.includes("ses_sentinel"))
    // then
    expect(asked).toEqual(client === "none" ? [] : ["ses_manual"])
    expect(fake.prompts.map((prompt) => prompt.text)).toEqual(prompted ? ["Continue."] : [])
    await cleanup?.()
  })

  test("session list follows the cursor, fails on 401, and resolves port 0", async () => {
    const fake = createFakeContext()
    const urls: string[] = []
    const listed = createV1PluginInput(fake.ctx, {
      argv: ["opencode", "serve", "--hostname", "127.0.0.1", "--port", "0"],
      listenPort: async () => 4242,
      fetchImpl: async (url) => {
        urls.push(String(url))
        if (!String(url).includes("cursor=page-2")) return jsonResponse({ data: [{ id: "ses_page_1" }], cursor: { next: "page-2" } })
        return jsonResponse({ data: [{ id: "ses_page_2" }], cursor: {} })
      },
    })
    const sessions = await (listed.client.session.list as () => Promise<{ data: Array<{ id: string }> }>)()
    expect(sessions.data.map((session) => session.id)).toEqual(["ses_page_1", "ses_page_2"])
    expect(urls[0]).toContain("127.0.0.1:4242")

    const unauthorized = createV1PluginInput(fake.ctx, {
      argv: ["opencode", "serve", "--port", "9"],
      fetchImpl: async () => new Response("no", { status: 401 }),
    })
    await expect((unauthorized.client.session.list as () => Promise<unknown>)()).rejects.toThrow("unauthorized")
  })

  test("OMO tools are offered to the model directly, outside Code Mode", async () => {
    const directory = mkdtempSync(join(tmpdir(), "omo-v2-direct-"))
    directories.push(directory)
    const fake = createFakeContext()
    await setupOpenCodeV2(fake.ctx, {
      agentDirectory: directory,
      server: async () => ({
        tool: {
          skill: { description: "Load a skill", args: z.object({ name: z.string() }), execute: async () => "skill text" },
        },
      }),
    })
    const options = Object.fromEntries(fake.tools.map((tool) => [tool.name, (tool as { options?: unknown }).options]))
    expect(options).toEqual({
      skill: { codemode: false },
      todowrite: { codemode: false },
      todoread: { codemode: false },
    })
  })

  test("tool.execute.after sees the text of a content array and leaves an untouched result as it was", async () => {
    const directory = mkdtempSync(join(tmpdir(), "omo-v2-after-"))
    directories.push(directory)
    const fake = createFakeContext()
    Object.assign(fake.ctx.location, { directory })
    const seen: string[] = []
    await setupOpenCodeV2(fake.ctx, {
      agentDirectory: directory,
      server: async () => ({
        "tool.execute.after": async (input: { tool: string }, output: { output: string }) => {
          seen.push(output.output)
          if (input.tool === "edited") output.output = `${output.output}!`
        },
      }),
    })
    const after = fake.hooks.find((hook) => hook.domain === "tool" && hook.name === "execute.after")
    const untouched = { tool: "skill", sessionID: "ses_1", id: "call_1", input: {}, status: "completed", result: { content: [{ type: "text", text: "## Skill: git-master" }] } }
    await after?.fn(untouched as never)
    expect(untouched.result.content).toEqual([{ type: "text", text: "## Skill: git-master" }])
    const edited = { tool: "edited", sessionID: "ses_1", id: "call_2", input: {}, status: "completed", result: { content: [{ type: "text", text: "hello" }] } }
    await after?.fn(edited as never)
    expect(edited.result.content).toEqual("hello!" as never)
    expect(seen).toEqual(["## Skill: git-master", "hello"])
  })

  test("tool metadata reaches OpenCode as plain JSON, without undefined fields", async () => {
    const directory = mkdtempSync(join(tmpdir(), "omo-v2-metadata-"))
    directories.push(directory)
    const fake = createFakeContext()
    Object.assign(fake.ctx.location, { directory })
    await setupOpenCodeV2(fake.ctx, {
      agentDirectory: directory,
      server: async () => ({
        tool: {
          task: {
            description: "Delegate",
            args: z.object({ prompt: z.string() }),
            execute: async () => ({ output: "launched", metadata: { backgroundTaskId: "bg_1", command: undefined } }),
          },
        },
        "tool.execute.after": async (_input: unknown, output: { metadata: Record<string, unknown> }) => {
          output.metadata = { ...output.metadata, model: { providerID: "zai", variant: undefined } }
        },
      }),
    })
    const task = fake.tools.find((tool) => tool.name === "task")
    const result = await task?.execute({ prompt: "go" }, { sessionID: "ses_1", id: "call_1", signal: new AbortController().signal }) as
      | { metadata?: Record<string, unknown> }
      | undefined
    expect(result?.metadata).toEqual({ backgroundTaskId: "bg_1" })
    expect(Object.keys(result?.metadata ?? {})).toEqual(["backgroundTaskId"])

    const after = fake.hooks.find((hook) => hook.domain === "tool" && hook.name === "execute.after")
    const event = { tool: "task", sessionID: "ses_1", id: "call_1", input: {}, status: "completed", result: { content: [{ type: "text", text: "launched" }], metadata: result?.metadata } }
    await after?.fn(event as never)
    expect(event.result.metadata).toEqual({ backgroundTaskId: "bg_1", sessionID: "ses_1", model: { providerID: "zai" } })
    expect(Object.keys((event.result.metadata as { model: object }).model)).toEqual(["providerID"])
  })

  test("todowrite answers with the saved list and its count for clients to render", async () => {
    const directory = mkdtempSync(join(tmpdir(), "omo-v2-todo-result-"))
    directories.push(directory)
    const fake = createFakeContext()
    Object.assign(fake.ctx.location, { directory })
    await setupOpenCodeV2(fake.ctx, { agentDirectory: directory, server: async () => ({ tool: {} }) })
    const todowrite = fake.tools.find((tool) => tool.name === "todowrite")
    const result = await todowrite?.execute(
      { todos: [{ content: "ship it", status: "in_progress", priority: "high" }, { content: "test it", status: "pending" }] },
      { sessionID: "ses_list", id: "call_1", signal: new AbortController().signal },
    ) as { content: string; metadata?: Record<string, unknown> } | undefined
    expect(JSON.parse(result?.content ?? "null")).toEqual([
      { content: "ship it", status: "in_progress", priority: "high" },
      { content: "test it", status: "pending" },
    ])
    expect(result?.metadata?.count).toBe(2)
    const todoread = fake.tools.find((tool) => tool.name === "todoread")
    const read = await todoread?.execute({}, { sessionID: "ses_list", id: "call_2", signal: new AbortController().signal })
    expect(JSON.parse(read?.content ?? "null")).toHaveLength(2)
  })

  test("todowrite arguments come back from session.todo", async () => {
    const directory = mkdtempSync(join(tmpdir(), "omo-v2-todo-"))
    directories.push(directory)
    const fake = createFakeContext()
    Object.assign(fake.ctx.location, { directory })
    const cleanup = await setupOpenCodeV2(fake.ctx, {
      server: async () => ({
        "tool.execute.before": async () => {},
      }),
    })
    const before = fake.hooks.find((hook) => hook.name === "execute.before")
    await before?.fn({
      tool: "todowrite",
      sessionID: "ses_todo",
      id: "call_todo",
      input: { todos: [{ content: "ship the adapter", status: "pending", priority: "high" }] },
    })
    const v1 = createV1PluginInput(fake.ctx, { state: createAdapterState(`${directory}/.omo/v2-state`) })
    const todos = await (v1.client.session.todo as (input: unknown) => Promise<{ data: Array<{ content: string }> }>)({ path: { id: "ses_todo" } })
    expect(todos.data[0]?.content).toBe("ship the adapter")
    await cleanup?.()
  })
})

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } })
}

async function waitFor(ready: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    if (ready()) return
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error("timed out waiting for adapter event")
}
