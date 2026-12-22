/**
 * Ultrawork message module - routes to appropriate message based on agent/model.
 *
 * Routing:
 * 1. Planner agents (prometheus, plan) → planner.ts
 * 2. GPT models → gpt.ts
 * 3. Gemini models → gemini.ts
 * 4. GLM models → glm.ts
 * 5. Default (Claude, etc.) → default.ts (optimized for Claude series)
 */
export { isPlannerAgent, isNonOmoAgent, isGptModel, isGeminiModel, isGlmModel, getUltraworkSource, } from "./source-detector";
export type { UltraworkSource } from "./source-detector";
import { type UltraworkSource } from "./source-detector";
export declare function getUltraworkMessageForSource(source: UltraworkSource): string;
/**
 * Gets the appropriate ultrawork message based on agent and model context.
 */
export declare function getUltraworkMessage(agentName?: string, modelID?: string): string;
