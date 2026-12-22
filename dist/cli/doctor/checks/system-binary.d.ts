export interface OpenCodeBinaryInfo {
    binary: string;
    path: string;
}
export declare function findOpenCodeBinary(platform?: NodeJS.Platform, checkExists?: (path: string) => boolean): Promise<OpenCodeBinaryInfo | null>;
export declare function getOpenCodeVersion(binaryPath: string, platform?: NodeJS.Platform): Promise<string | null>;
export declare function compareVersions(current: string, minimum: string): boolean;
