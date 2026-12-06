import type { PluginInput } from "@opencode-ai/plugin"
import { normalizeSDKResponse } from "../../shared"
import { log } from "../../shared/logger"
import {
  extractSessionErrorInfo,
  getAbortWindowElapsedMs,
  getTranscriptContinuationSkipReason,
  isAbortSessionErrorName,
  type TranscriptContinuationSkipReason,
} from "../shared/idle-continuation-guards"
import { dispatchInternalPrompt, isInternalPromptDispatchAccepted } from "../shared/prompt-async-gate"
import type { MessageWithInfo } from "../todo-continuation-enforcer/types"
import { createGoalController, type GoalController } from "./controller"
import { hasActiveBackgroundTaskFor } from "../../features/background-agent/task-registry"
import { buildContinuationPrompt, buildResumePrompt } from "./prompt"
import { registerGoalWake, syncGoalFromClient } from "./sync-bridge"
import { goalUsageFromMessages } from "./usage"
import type { Goal } from "./types"

export type GoalHookOptions = {
  readonly projectDir: string
  readonly autoStart?: boolean
  readonly ultrawork?: boolean
  readonly getSessionExists?: (sessionID: string) => Promise<boolean>
  /** Continuations allowed before the goal stops as `blocked` (config `goal.default_max_iterations`). */
  readonly maxTurns?: number
  /** Whether a background task launched from the session still runs; its result wakes the session. */
  readonly hasActiveBackgroundTasks?: (sessionID: string) => boolean
  /** Delay before looking again when the prompt gate still held the session. */
  readonly retryDelayMs?: number
}

const DEFAULT_MAX_TURNS = 100

export type GoalHook = {
  readonly setGoal: (sessionID: string, objective: string) => Goal
  readonly getGoal: (sessionID: string) => Goal | null
  readonly pauseGoal: (sessionID: string) => Goal | null
  readonly resumeGoal: (sessionID: string) => Goal | null
  readonly clearGoal: (sessionID: string) => boolean
  readonly markComplete: (sessionID: string) => Goal | null
  readonly event: (input: { event: { type: string; properties?: unknown } }) => Promise<void>
}

const HOOK_NAME = "goal"

type IdleContinuationSkip =
  | { readonly reason: "abort-window"; readonly abortElapsedMs: number }
  | { readonly reason: "messages-fetch-failed"; readonly error: string }
  | { readonly reason: TranscriptContinuationSkipReason }

function getSessionIDFromEvent(properties: unknown): string | undefined {
  if (typeof properties === "object" && properties !== null) {
    const maybe = (properties as { sessionID?: string }).sessionID
    if (typeof maybe === "string") return maybe
    const maybeId = (properties as { id?: string }).id
    if (typeof maybeId === "string") return maybeId
  }
  return undefined
}

export function createGoalHook(ctx: PluginInput, options: GoalHookOptions): GoalHook {
  const controller: GoalController = createGoalController({ projectDir: options.projectDir })
  const inFlightContinuations = new Set<string>()
  const abortDetectedAt = new Map<string, number>()

  // Same skip predicates as todo-continuation-enforcer: an idle that follows a
  // user abort, an unanswered question, or a still-open assistant turn must not
  // receive an internal prompt. The goal stays active, so the user's next turn
  // resumes continuation.
  function abortWindowSkip(sessionID: string): IdleContinuationSkip | undefined {
    const abortElapsedMs = getAbortWindowElapsedMs(abortDetectedAt.get(sessionID), Date.now())
    abortDetectedAt.delete(sessionID)
    return abortElapsedMs === undefined ? undefined : { reason: "abort-window", abortElapsedMs }
  }

  function logSkippedContinuation(sessionID: string, skip: IdleContinuationSkip): void {
    log(`[${HOOK_NAME}] Skipped idle continuation`, { sessionID, ...skip })
  }

  // One transcript read serves the skip predicates and the usage accounting, so
  // an idle never reads the whole session history twice.
  async function readTranscript(sessionID: string): Promise<MessageWithInfo[]> {
    const response = await ctx.client.session.messages({
      path: { id: sessionID },
      query: { directory: ctx.directory },
    })
    return normalizeSDKResponse(response, [] as MessageWithInfo[])
  }

  const hasActiveBackgroundTasks = options.hasActiveBackgroundTasks ?? hasActiveBackgroundTaskFor
  const maxTurns = options.maxTurns ?? DEFAULT_MAX_TURNS

  const retryTimers = new Map<string, ReturnType<typeof setTimeout>>()
  const retryDelayMs = options.retryDelayMs ?? 3_000
  function scheduleRetry(sessionID: string, resumed = false): void {
    if (retryTimers.has(sessionID)) return
    const timer = setTimeout(() => {
      retryTimers.delete(sessionID)
      void handleSessionIdle(sessionID, resumed)
    }, retryDelayMs)
    timer.unref?.()
    retryTimers.set(sessionID, timer)
  }

  async function handleSessionIdle(sessionID: string, resumed = false): Promise<void> {
    const observed = controller.getGoal(sessionID)
    if (observed?.status !== "active") {
      return
    }
    let clientCurrent: () => boolean
    try {
      clientCurrent = await syncGoalFromClient(options.projectDir, sessionID, observed.id)
    } catch (error) {
      log("[goal] client synchronization blocked continuation", {
        sessionID,
        error: error instanceof Error ? error.message : String(error),
      })
      return
    }
    const initial = controller.getGoal(sessionID)
    if (!clientCurrent() || initial === null || initial.id !== observed.id || initial.status !== "active") {
      return
    }
    // Background work launched from this session reports back by waking it;
    // a continuation now would talk over that result.
    if (hasActiveBackgroundTasks(sessionID)) {
      return
    }
    if (inFlightContinuations.has(sessionID)) {
      return
    }
    inFlightContinuations.add(sessionID)
    try {
      const abortSkip = abortWindowSkip(sessionID)
      if (abortSkip !== undefined) {
        logSkippedContinuation(sessionID, abortSkip)
        return
      }
      let messages: MessageWithInfo[]
      try {
        messages = await readTranscript(sessionID)
      } catch (error) {
        logSkippedContinuation(sessionID, {
          reason: "messages-fetch-failed",
          error: error instanceof Error ? error.message : String(error),
        })
        return
      }
      if (!clientCurrent()) return
      // Usage and limits are settled on every idle, including one the transcript predicates below skip.
      controller.recordUsage(sessionID, goalUsageFromMessages(messages, initial.createdAt))
      const goal = controller.getGoal(sessionID)
      if (goal === null || goal.id !== initial.id || goal.status !== "active") return
      if (goal.tokenBudget !== undefined && goal.tokensUsed >= goal.tokenBudget) {
        controller.settle(sessionID, "budgetLimited")
        return
      }
      if (goal.turnsUsed >= maxTurns) {
        controller.settle(sessionID, "blocked")
        return
      }
      const transcriptReason = getTranscriptContinuationSkipReason(messages)
      if (transcriptReason !== undefined) {
        logSkippedContinuation(sessionID, { reason: transcriptReason })
        return
      }
      const promptText = resumed ? buildResumePrompt(goal) : buildContinuationPrompt(goal)
      const promptResult = await dispatchInternalPrompt({
        mode: "async",
        client: ctx.client,
        sessionID,
        source: `${HOOK_NAME}:idle-continuation`,
        settleMs: 150,
        queueBehavior: "defer",
        shouldDispatch: () => clientCurrent()
          && controller.getGoal(sessionID)?.id === goal.id
          && controller.getGoal(sessionID)?.status === "active",
        // Every continuation reads alike, so the gate's semantic dedupe would
        // swallow the next one when a turn takes under its hold window. One
        // key per goal turn keeps duplicates of the same turn out and lets
        // the next turn through.
        // A resume resets turnsUsed, so its key would repeat the first turn's
        // and the gate would swallow it: a resume gets a key of its own.
        dedupeKey: resumed ? `goal:${goal.id}:resume:${goal.updatedAt}` : `goal:${goal.id}:${goal.turnsUsed}`,
        input: {
          path: { id: sessionID },
          body: {
            parts: [{ type: "text", text: promptText }],
          },
          query: { directory: options.projectDir },
        },
      })
      if (promptResult.status === "dispatched" || (promptResult.status === "failed" && isInternalPromptDispatchAccepted(promptResult))) {
        if (controller.getGoal(sessionID)?.id === goal.id) controller.noteContinuation(sessionID)
      } else if (promptResult.status === "reserved") {
        // The gate still holds the previous dispatch (a short turn finished
        // inside its hold window). No idle will come again on its own, so look
        // once more shortly instead of leaving the goal stalled.
        scheduleRetry(sessionID, resumed)
      }
      if (promptResult.status === "failed" && !isInternalPromptDispatchAccepted(promptResult)) {
        // Log only; the dispatch may still have been accepted by another route.
        // eslint-disable-next-line no-console
        console.warn(`[${HOOK_NAME}] Idle continuation dispatch failed`, promptResult.error)
      }
    } finally {
      inFlightContinuations.delete(sessionID)
    }
  }

  // A goal resumed by a client continues now; if the session is busy, the
  // prompt gate holds the continuation and the next idle picks it up.
  registerGoalWake(options.projectDir, (sessionID) => { void handleSessionIdle(sessionID, true) })

  function handleSessionError(sessionID: string, error: unknown): void {
    const errorName = extractSessionErrorInfo(error)?.name
    if (!isAbortSessionErrorName(errorName)) {
      return
    }
    abortDetectedAt.set(sessionID, Date.now())
    log(`[${HOOK_NAME}] Abort detected via session.error`, { sessionID, errorName })
  }

  async function handleSessionDeleted(sessionID: string): Promise<void> {
    abortDetectedAt.delete(sessionID)
    controller.clearGoal(sessionID)
  }

  return {
    setGoal: controller.setGoal,
    getGoal: controller.getGoal,
    pauseGoal: controller.pauseGoal,
    resumeGoal: controller.resumeGoal,
    clearGoal: controller.clearGoal,
    markComplete: controller.markComplete,

    event: async (input) => {
      const { event } = input
      const sessionID = getSessionIDFromEvent(event.properties)
      if (sessionID === undefined) {
        return
      }
      switch (event.type) {
        case "session.idle":
          await handleSessionIdle(sessionID)
          break
        case "session.error":
          handleSessionError(sessionID, (event.properties as { error?: unknown }).error)
          break
        case "session.deleted":
          await handleSessionDeleted(sessionID)
          break
        default:
          break
      }
    },
  }
}
