import { type InternalPromptDispatchArgs, type InternalPromptDispatchResult } from "@oh-my-opencode/utils/prompt-async-gate";
export * from "@oh-my-opencode/utils/prompt-async-gate";
export declare function dispatchInternalPrompt<TInput>(args: InternalPromptDispatchArgs<TInput>): Promise<InternalPromptDispatchResult>;
