import { randomUUID } from "node:crypto"
import type { z } from "zod"
import { log } from "../shared/logger"
import { clientRpc, continuationRpc, type ClientAttachment } from "./client-api-contract"

type Callbacks = ReturnType<typeof continuationRpc>["methods"]
type CallbackCall<Method extends keyof Callbacks> = (
  input: z.input<Callbacks[Method]["input"]>,
  options: { readonly signal: AbortSignal },
) => Promise<z.output<Callbacks[Method]["output"]>>
export type ClientCallbackRpc = (definition: ReturnType<typeof continuationRpc>) => {
  readonly [Method in keyof Callbacks]: CallbackCall<Method>
}

type AttachedClient = z.infer<typeof clientRpc.methods.describe.output>["client"]
type AttachmentRequest = z.infer<typeof clientRpc.methods.attach.input>
type AttachmentResult = z.infer<typeof clientRpc.methods.attach.output>

export function createClientAttachment(rpc: ClientCallbackRpc) {
  const instanceID = randomUUID()
  let client: (NonNullable<AttachedClient> & { readonly callbackRPCID: string }) | null = null
  let disposed = false
  let failureLogged: ClientAttachment | null = null
  const matches = (attachment: ClientAttachment): boolean => (
    !disposed && client !== null &&
    attachment.instanceID === instanceID && attachment.generation === client.attachment.generation
  )
  const allowCompactionContinuation = async (sessionID: string): Promise<boolean> => {
    const captured = client
    if (!captured) return !disposed
    let answer: boolean
    try {
      const result = await rpc(continuationRpc(captured.callbackRPCID)).beforeCompactionContinuation({
        attachment: { ...captured.attachment }, sessionID,
      }, { signal: AbortSignal.timeout(5000) })
      answer = result.continue
    } catch (error) {
      if (failureLogged !== captured.attachment) {
        failureLogged = captured.attachment
        log("[oh-my-openagent] compaction continuation callback failed; continuing", {
          clientID: captured.clientID,
          error: error instanceof Error ? error.message : String(error),
        })
      }
      answer = true
    }
    if (disposed) return false
    // The answer belongs to the attachment that gave it: ask the client that owns the location now.
    return client === captured ? answer : allowCompactionContinuation(sessionID)
  }
  return {
    instanceID,
    describe(): AttachedClient {
      return client ? { clientID: client.clientID, attachment: { ...client.attachment }, presentation: { ...client.presentation } } : null
    },
    surface(): "terminal" | "chat" {
      return client?.presentation.surface ?? "terminal"
    },
    guard(attachment?: ClientAttachment): () => boolean {
      return () => !disposed && (attachment === undefined || matches(attachment))
    },
    attach(request: AttachmentRequest): AttachmentResult {
      if (disposed || request.instanceID !== instanceID) {
        return { ok: false, error: { code: "stale_attachment", message: "Client instance changed." } }
      }
      if (client && client.clientID !== request.clientID) {
        return { ok: false, error: { code: "client_conflict", message: "Another client owns this location." } }
      }
      const attachment = { instanceID, generation: randomUUID() }
      client = { clientID: request.clientID, callbackRPCID: request.callbackRPCID, presentation: { ...request.presentation }, attachment }
      return { ok: true, attachment: { ...attachment } }
    },
    detach(attachment: ClientAttachment): boolean {
      if (!matches(attachment)) return false
      client = null
      return true
    },
    async sync(sessionID: string, expectedGoalID: string): Promise<() => boolean> {
      const captured = client
      if (captured) {
        await rpc(continuationRpc(captured.callbackRPCID)).beforeGoalContinuation({
          attachment: { ...captured.attachment }, sessionID, expectedGoalID,
        }, { signal: AbortSignal.timeout(5000) })
      }
      return () => !disposed && client === captured
    },
    allowCompactionContinuation,
    dispose(): void {
      disposed = true
      client = null
    },
  }
}
