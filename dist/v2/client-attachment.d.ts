import type { z } from "zod";
import { clientRpc, continuationRpc, type ClientAttachment } from "./client-api-contract";
type Callbacks = ReturnType<typeof continuationRpc>["methods"];
type CallbackCall<Method extends keyof Callbacks> = (input: z.input<Callbacks[Method]["input"]>, options: {
    readonly signal: AbortSignal;
}) => Promise<z.output<Callbacks[Method]["output"]>>;
export type ClientCallbackRpc = (definition: ReturnType<typeof continuationRpc>) => {
    readonly [Method in keyof Callbacks]: CallbackCall<Method>;
};
type AttachedClient = z.infer<typeof clientRpc.methods.describe.output>["client"];
type AttachmentRequest = z.infer<typeof clientRpc.methods.attach.input>;
type AttachmentResult = z.infer<typeof clientRpc.methods.attach.output>;
export declare function createClientAttachment(rpc: ClientCallbackRpc): {
    instanceID: `${string}-${string}-${string}-${string}-${string}`;
    describe(): AttachedClient;
    surface(): "terminal" | "chat";
    guard(attachment?: ClientAttachment): () => boolean;
    attach(request: AttachmentRequest): AttachmentResult;
    detach(attachment: ClientAttachment): boolean;
    sync(sessionID: string, expectedGoalID: string): Promise<() => boolean>;
    allowCompactionContinuation: (sessionID: string) => Promise<boolean>;
    dispose(): void;
};
export {};
