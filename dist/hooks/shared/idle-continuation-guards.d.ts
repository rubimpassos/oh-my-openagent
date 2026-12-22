import type { MessageWithInfo } from "../todo-continuation-enforcer/types";
/**
 * Skip predicates shared by every hook that injects an internal prompt on
 * `session.idle` (todo-continuation-enforcer, goal). Keep one list here so the
 * hooks cannot drift apart again (#12976).
 */
export type TranscriptContinuationSkipReason = "last-assistant-aborted" | "pending-question" | "pending-internal-response";
export declare function getTranscriptContinuationSkipReason(messages: MessageWithInfo[]): TranscriptContinuationSkipReason | undefined;
/** Milliseconds since the abort when it is still inside the abort window, otherwise undefined. */
export declare function getAbortWindowElapsedMs(abortDetectedAt: number | undefined, now: number): number | undefined;
export declare function extractSessionErrorInfo(error: unknown): {
    name?: string;
    message?: string;
} | undefined;
export declare function isAbortSessionErrorName(name: string | undefined): boolean;
