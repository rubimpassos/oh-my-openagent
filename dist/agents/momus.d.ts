import type { AgentConfig } from "@opencode-ai/sdk";
import type { AgentMode, AgentPromptMetadata } from "./types";
declare const MODE: AgentMode;
export declare function createMomusAgent(model: string): AgentConfig;
export declare namespace createMomusAgent {
    export { MODE as mode };
}
export declare const momusPromptMetadata: AgentPromptMetadata;
export {};
