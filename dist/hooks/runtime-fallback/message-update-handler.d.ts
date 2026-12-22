import type { HookDeps } from "./types";
import type { AutoRetryHelpers } from "./auto-retry";
export declare function createMessageUpdateHandler(deps: HookDeps, helpers: AutoRetryHelpers): (props: Record<string, unknown> | undefined) => Promise<void>;
