import { sweepOrphanedLspDaemonProxies, sweepStaleLspDaemonVersions } from "@oh-my-opencode/utils/process-sweep";
export interface OmoFamilySweepOptions {
    readonly log?: (message: string) => void;
}
export interface OmoFamilySweeps {
    readonly sweepLspProxies: typeof sweepOrphanedLspDaemonProxies;
    readonly sweepStaleLspDaemons: typeof sweepStaleLspDaemonVersions;
}
/**
 * Runs every omo sweep family concurrently. NEVER rejects: each family
 * is wrapped best-effort so a sweep failure can only produce a log line, not
 * a startup failure. Callers fire-and-forget the returned promise.
 */
export declare function sweepOmoFamiliesBestEffort(options?: OmoFamilySweepOptions, sweeps?: OmoFamilySweeps): Promise<void>;
