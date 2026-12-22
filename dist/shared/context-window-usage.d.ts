import type { PluginInput } from "@opencode-ai/plugin";
import { type ContextLimitModelCacheState } from "./context-limit-resolver";
import type { ContextWindowUsage } from "./dynamic-truncator-types";
export declare function _setContextWindowUsageFetchTimeoutMsForTesting(ms: number | undefined): void;
export declare function invalidateContextWindowUsageCache(ctx: PluginInput, sessionID?: string): void;
export declare function getContextWindowUsage(ctx: PluginInput, sessionID: string, modelCacheState?: ContextLimitModelCacheState): Promise<ContextWindowUsage | null>;
