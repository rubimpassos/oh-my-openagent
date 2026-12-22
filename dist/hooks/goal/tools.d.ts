import { type ToolDefinition } from "@opencode-ai/plugin/tool";
import type { GoalController } from "./controller";
export type GoalToolsDeps = {
    readonly controller: GoalController;
    readonly getSessionID: () => string | undefined;
};
export declare function createGoalTools(deps: GoalToolsDeps): Record<string, ToolDefinition>;
