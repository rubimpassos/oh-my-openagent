import type { FallbackModelObject } from "../config/schema/fallback-models";
import { resolveDelegatingParent } from "./delegated-session-links";
import type { DelegatedModelConfig } from "./model-resolution-types";
import type { FallbackEntry } from "./model-requirements";
export declare function setAllowedProvidersReader(reader: () => readonly string[] | undefined): void;
export type AllowedProvidersLoad = {
    readonly allowed: readonly string[] | undefined;
    /** A config file could not be read or parsed, so a list it holds is missing from `allowed`. */
    readonly unreadable: boolean;
};
/**
 * A reader that keeps the last list that loaded while a config file is unreadable (a half-saved file contributes
 * nothing, which would drop an allowlist it holds). The startup load counts as the first good load when it read every
 * file, so a list it held survives a file broken before the first child request. Before any good load the current read
 * stands, so a config broken from the start does not refuse every delegation of a user who never set the list.
 */
export declare function lastGoodAllowedProviders(startup: AllowedProvidersLoad, load: () => AllowedProvidersLoad): () => readonly string[] | undefined;
/** With the allowlist set, a model request that names no session cannot be proven a root's, so it is refused. */
export declare function assertSessionlessDispatchAllowed(): void;
export declare function liveAllowedProviders(): readonly string[] | undefined;
/** The live allowlist when the session is a known delegated child, so a fallback is chosen among listed providers. */
export declare function allowedProvidersForSession(sessionID: string): readonly string[] | undefined;
/**
 * The one enforcement point (omo#10378): OpenCode runs `chat.params` before every model request of every session, so a
 * delegated child's first prompt, `task_id` continuation, runtime-fallback retry, model-fallback switch and background
 * retry all pass here, and each is held to the list read now. A refusal throws, which fails the request before it is
 * sent. A session whose parent cannot be read is refused too while the allowlist is set. The list is read only for a
 * delegated child (or a session whose parent cannot be read).
 */
export declare function assertDispatchAllowed(client: Parameters<typeof resolveDelegatingParent>[0], dispatch: {
    readonly sessionID: string;
    readonly providerID: string;
    readonly modelID: string;
}): Promise<void>;
export type DelegatedRouteGate = {
    readonly ok: true;
    readonly fallbackChain: FallbackEntry[] | undefined;
} | {
    readonly ok: false;
    readonly error: string;
};
/**
 * omo.json `task.allowedProviders` (omo#10378) for a delegated child, fail closed: with the allowlist set, the child's
 * resolved model must name a listed provider - a child with no resolved model would ride an inherited or default
 * route this code cannot prove, so it is refused too - and its fallback chain keeps only listed providers.
 */
export declare function gateDelegatedRoute(model: DelegatedModelConfig | undefined, fallbackChain: FallbackEntry[] | undefined, allowed: readonly string[] | undefined): DelegatedRouteGate;
export declare function allowedFallbackChain(fallbackChain: FallbackEntry[] | undefined, allowed: readonly string[] | undefined): FallbackEntry[] | undefined;
/** Runtime fallback entries (`provider/model` strings or objects) whose provider is listed. */
export declare function allowedFallbackModels(models: (string | FallbackModelObject)[], allowed: readonly string[] | undefined): (string | FallbackModelObject)[];
