import { type OmoConfigEnv } from "@oh-my-opencode/omo-config-core";
import { type OhMyOpenCodeConfig } from "./schema";
export type PluginConfigValidation = {
    readonly valid: boolean;
    readonly messages: readonly string[];
    /** One line per value that was ignored while the rest of its file still loaded. */
    readonly warnings: readonly string[];
    readonly path: string | null;
    readonly config: OhMyOpenCodeConfig;
    /** A config file that exists could not be read or parsed, so its settings are missing from `config`. */
    readonly unreadable: boolean;
};
export declare function _setDeprecationWarningSinkForTesting(sink: (message: string) => void): void;
export declare function _resetDeprecationWarningSinkForTesting(): void;
export declare function validatePluginConfig(directory: string, environment?: OmoConfigEnv): PluginConfigValidation;
