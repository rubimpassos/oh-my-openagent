import type { ConfigMergeResult, InstallConfig } from "../types";
export type WriteOmoConfigOptions = {
    /** Line sink for the migration report; defaults to console.log. Tests inject a collector. */
    readonly output?: (line: string) => void;
};
export declare function writeOmoConfig(installConfig: InstallConfig, options?: WriteOmoConfigOptions): ConfigMergeResult;
