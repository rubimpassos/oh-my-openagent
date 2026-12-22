import type { DelegateTaskArgs } from "./types";
/** Prefix-only on purpose: existing short fixtures such as `ses_cont` must stay valid. */
export declare function isValidSessionID(value: unknown): value is string;
export declare function getTaskID(args: Pick<DelegateTaskArgs, "task_id">): string | undefined;
