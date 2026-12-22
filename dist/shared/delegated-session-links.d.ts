type SessionLookupClient = {
    readonly session: {
        get(input: {
            path: {
                id: string;
            };
        }): Promise<unknown>;
    };
};
export declare function recordSessionLink(info: unknown): void;
export declare function forgetSessionLink(sessionID: string): void;
export declare function isKnownDelegatedChild(sessionID: string): boolean;
/** The session's delegating parent, read from OpenCode when not recorded yet. A session it cannot read throws. */
export declare function resolveDelegatingParent(client: SessionLookupClient, sessionID: string): Promise<string | null>;
export declare function resetDelegatedSessionLinksForTesting(): void;
export {};
