import { z } from "zod";
import type { AgentOverrides, CategoriesConfig } from "../../../config/schema";
import { normalizeTeamSpecInput } from "@oh-my-opencode/team-core/team-registry/loader";
import { type TeamSpec } from "@oh-my-opencode/team-core/types";
declare const TeamCreateArgsSchema: z.ZodPreprocess<z.ZodObject<{
    teamName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    inline_spec: z.ZodOptional<z.ZodNullable<z.ZodUnknown>>;
    leadSessionId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>, unknown>;
export type TeamCreateArgs = z.infer<typeof TeamCreateArgsSchema>;
export type TeamCreateExecutorConfig = {
    userCategories?: CategoriesConfig;
    sisyphusJuniorModel?: string;
    agentOverrides?: AgentOverrides;
    claudeCodeAgentsEnabled?: boolean;
};
export declare function resolveDefaultInlineCategory(userCategories?: CategoriesConfig): string | undefined;
export declare function parseTeamCreateArgs(rawArgs: unknown): TeamCreateArgs;
export declare function parseInlineTeamSpec(rawSpec: unknown, options?: Parameters<typeof normalizeTeamSpecInput>[1]): TeamSpec;
export {};
