import type { Plugin } from "@opencode/plugin"
import { reconcileNativeModelPrompts } from "../agents/native-model-prompt"
import type { SkillDescriptionRenderer } from "../tools/skill"
import { hookMessagesToV1, writeHookMessagesBack } from "./message-shape"
import { safeCall, type V1Handler } from "./hook-invocation"

export type ClientPresentation = {
  readonly surface: () => "terminal" | "chat"
}

function hasSkillDescriptionRenderer(value: unknown): value is SkillDescriptionRenderer {
  return typeof value === "object" && value !== null
    && "renderDescription" in value && typeof value.renderDescription === "function"
}

export async function registerContextHook(ctx: Plugin.Context, input: {
  readonly systemTransform?: V1Handler
  readonly messagesTransform?: V1Handler
  readonly chatParams?: V1Handler
  readonly presentation?: ClientPresentation
  readonly skill?: unknown
}): Promise<void> {
  const renderer = hasSkillDescriptionRenderer(input.skill) ? input.skill : undefined
  if (!input.systemTransform && !input.messagesTransform && !input.chatParams && !renderer) return

  await ctx.session.hook("context", (event) => safeCall("context", async () => {
    const skillTool = renderer && event.tools.skill
    const systemWithMetadata = skillTool ? [...event.system] : []
    if (input.systemTransform) {
      const output = { system: event.system.map((part) => part.text) }
      await input.systemTransform({
        sessionID: event.sessionID,
        model: { id: event.model.id, providerID: event.model.providerID },
      }, output)
      const model = event.model.id.startsWith(`${event.model.providerID}/`)
        ? event.model.id
        : `${event.model.providerID}/${event.model.id}`
      reconcileNativeModelPrompts(
        output.system, model, undefined, undefined, undefined,
        input.presentation?.surface() ?? "terminal",
      )
      event.system.splice(0, event.system.length, ...output.system.map((text) => ({ type: "text" as const, text })))
    }
    if (input.messagesTransform) {
      const output = { messages: hookMessagesToV1(event.messages, event.sessionID) }
      await input.messagesTransform({}, output)
      const next = writeHookMessagesBack(event.messages, output.messages)
      event.messages.splice(0, event.messages.length, ...next)
    }
    if (input.chatParams) {
      const output: {
        temperature?: number
        topP?: number
        topK?: number
        maxOutputTokens?: number
        options: Record<string, unknown>
      } = { options: {} }
      await input.chatParams({
        sessionID: event.sessionID,
        agent: { name: String(event.agent) },
        model: { providerID: event.model.providerID, modelID: event.model.id },
        provider: { id: event.model.providerID },
        message: { variant: event.model.variant },
      }, output)
      if (output.temperature !== undefined) event.options.temperature = output.temperature
      if (output.topP !== undefined) event.options.topP = output.topP
      if (output.topK !== undefined) event.options.topK = output.topK
      if (output.maxOutputTokens !== undefined) event.options.maxTokens = output.maxOutputTokens
      Object.assign(event.options, output.options)
    }
    // Historical system deltas have lost their instruction metadata, so the
    // epoch baseline cannot prove which skills remain visible in this request.
    if (skillTool && renderer && !event.messages.some((message) => message.role === "system")) {
      const advertisedNames = new Set<string>()
      for (const part of systemWithMetadata) {
        const experimental = part.metadata?.experimental
        if (typeof experimental !== "object" || experimental === null || !("instructions" in experimental)) continue
        if (!Array.isArray(experimental.instructions)) continue
        const instructions: readonly unknown[] = experimental.instructions
        for (const entry of instructions) {
          if (typeof entry !== "object" || entry === null
            || !("key" in entry) || entry.key !== "core/skill-guidance"
            || !("text" in entry) || typeof entry.text !== "string" || entry.text.length === 0) continue
          const text = entry.text
          if (!event.system.some((part) => part.text.includes(text))) continue
          const inventory = /<available_skills>([\s\S]*?)<\/available_skills>/.exec(text)?.[1] ?? ""
          for (const [, heading] of inventory.matchAll(/<skill>\s*<id>[^<]+<\/id>\s*<name>([^<]+)<\/name>/g)) {
            const name = heading?.trim()
            if (name) advertisedNames.add(name.toLowerCase())
          }
        }
      }
      if (advertisedNames.size > 0) skillTool.description = renderer.renderDescription(advertisedNames)
    }
  }))
}
