import type { Plugin } from "@opencode/plugin";
import type { AdapterState } from "./adapter-state";
import { type ClientPresentation } from "./context-hook";
type V2Context = Plugin.Context;
/** What the attached client decides for this location; absent decisions keep standalone behavior. */
export type ClientBridge = ClientPresentation & {
    readonly allowCompactionContinuation?: (sessionID: string) => Promise<boolean>;
};
export type V1HookMap = Record<string, unknown>;
export declare function registerV1Hooks(ctx: V2Context, hooks: V1HookMap, state?: AdapterState, client?: ClientBridge): Promise<() => void>;
export {};
