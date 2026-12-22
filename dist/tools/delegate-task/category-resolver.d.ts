import type { DelegateTaskArgs } from "./types";
import type { ExecutorContext } from "./executor-types";
import { type CategoryResolutionResult } from "./category-resolution-result";
export declare function resolveCategoryExecution(args: DelegateTaskArgs | {
    category: string;
}, executorCtx: ExecutorContext | Partial<Pick<ExecutorContext, "client" | "userCategories" | "sisyphusJuniorModel">>, inheritedModel: string | undefined, systemDefaultModel: string | undefined): Promise<CategoryResolutionResult>;
