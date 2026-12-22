import type { AvailableCategory, AvailableSkill } from "../../agents/dynamic-agent-prompt-builder";
export { builtinCategoryGateModels, categoryGateServedModels, CATEGORY_DESCRIPTIONS, CATEGORY_PROMPT_APPENDS, CATEGORY_PROMPT_APPEND_RESOLVERS, DEFAULT_CATEGORIES, } from "./builtin-categories";
export declare function buildPlanAgentSystemPrepend(categories?: AvailableCategory[], skills?: AvailableSkill[]): string;
/**
 * List of agent names that should be treated as plan agents (receive plan system prompt).
 * Case-insensitive matching is used.
 */
export declare const PLAN_AGENT_NAMES: string[];
/**
 * Check if the given agent name is a plan agent (receives plan system prompt).
 */
export declare function isPlanAgent(agentName: string | undefined): boolean;
/**
 * Resolve the deliverable envelope tag an agent is expected to emit, or undefined
 * if it has none. Gated on the same predicate that injects the envelope
 * instruction, so extraction only expects a tag when the prompt asked for one.
 */
export declare function getDeliverableTag(agentName: string | undefined): string | undefined;
/**
 * Plan family: plan + prometheus. Shares mutual delegation blocking and task tool permission.
 * Does NOT share system prompt (only isPlanAgent controls that).
 */
export declare const PLAN_FAMILY_NAMES: string[];
/**
 * Check if the given agent belongs to the plan family (blocking + task permission).
 */
export declare function isPlanFamily(category: string): boolean;
export declare function isPlanFamily(category: string | undefined): boolean;
/**
 * Coordinator/meta agents that own the orchestration loop and must not be used as
 * arbitrary subagent targets via task(). Delegating to these creates duplicate
 * orchestration and conflicting team state (issue #4027).
 *
 * Scoped to AGENT_ELIGIBILITY_REGISTRY hard-reject entries only — sisyphus and atlas
 * are explicitly marked `verdict: "eligible"` for team membership in the registry
 * (src/features/team-mode/types.ts), so they are NOT included here. Adding them would
 * conflict with the team-mode resolver's intentional `allowPrimaryAgentDelegation: true`
 * opt-in.
 *
 * Symmetric guard to the caller-eligibility check added by PR #4065 for team_create.
 */
export declare const COORDINATOR_AGENT_NAMES: string[];
/**
 * Returns true when the given agent name refers to a coordinator/meta agent that
 * should not be reachable as a subagent_type target via task().
 */
export declare function isCoordinatorAgent(agentName: string | undefined): boolean;
