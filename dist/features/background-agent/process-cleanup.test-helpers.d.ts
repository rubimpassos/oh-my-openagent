import { __getProcessCleanupSignalListenerForTesting } from "./process-cleanup";
type ProcessCleanupSignal = Parameters<typeof __getProcessCleanupSignalListenerForTesting>[0];
export declare function getRegisteredProcessCleanupSignalListener(signal: ProcessCleanupSignal): () => void;
export declare function flushMicrotasks(): Promise<void>;
export {};
