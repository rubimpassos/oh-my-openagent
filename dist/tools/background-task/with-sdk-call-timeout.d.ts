export declare function _setBackgroundOutputFetchTimeoutMsForTesting(value: number | undefined): void;
export declare function getBackgroundOutputFetchTimeoutMs(): number;
export declare function withSdkCallTimeout<T>(operation: Promise<T>, timeoutMs: number): Promise<T>;
