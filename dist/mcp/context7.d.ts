type RemoteMcpConfig = {
    readonly type: "remote";
    readonly url: string;
    readonly enabled: boolean;
    readonly headers?: Record<string, string>;
    readonly oauth: false;
};
export declare const context7: RemoteMcpConfig;
export {};
