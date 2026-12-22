import type { ToolContextWithMetadata, OpencodeClient } from "./types";
export { isSessionComplete } from "./sync-session-turns";
export declare function pollSyncSession(ctx: ToolContextWithMetadata, client: OpencodeClient, input: {
    sessionID: string;
    agentToUse: string;
    toastManager: {
        removeTask: (id: string) => void;
    } | null | undefined;
    taskId: string | undefined;
    anchorMessageCount?: number;
    anchorMessageID?: string;
    maxAssistantTurns?: number;
    hasActiveChildBackgroundTasks?: (sessionID: string) => boolean;
    hasPendingParentWake?: (sessionID: string) => boolean;
    childWakeGraceMs?: number;
    /** Injectable clock (default Date.now). Tests drive a virtual clock so no poll result depends on wall time. */
    now?: () => number;
    /** Injectable poll delay (default real timer wait). Tests advance the virtual clock here instead of sleeping. */
    sleep?: (ms: number) => Promise<void>;
}, timeoutMs?: number): Promise<string | null>;
