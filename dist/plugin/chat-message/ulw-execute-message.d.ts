import type { ChatMessageHooks, ChatMessageInput, ChatMessageHandlerOutput } from "./types";
export declare function runUlwExecuteHookIfApplicable(hooks: ChatMessageHooks, input: ChatMessageInput, output: ChatMessageHandlerOutput): Promise<void>;
