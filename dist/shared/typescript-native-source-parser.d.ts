import type { SourceFile } from "typescript/ast";
export declare class TypeScriptSourceParser {
    #private;
    constructor(cwd: string);
    parse(filePaths: readonly string[]): Promise<ReadonlyMap<string, SourceFile>>;
    close(): Promise<void>;
}
