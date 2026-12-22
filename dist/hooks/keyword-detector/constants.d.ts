export declare const CODE_BLOCK_PATTERN: RegExp;
export declare const INLINE_CODE_PATTERN: RegExp;
export declare const ULTRAWORK_PATTERN: RegExp;
import type { KeywordType } from "../../config/schema/keyword-detector";
import { isPlannerAgent, isNonOmoAgent } from "./ultrawork";
export { isPlannerAgent, isNonOmoAgent };
export type KeywordDetector = {
    type: KeywordType;
    pattern: RegExp;
    message: string | ((agentName?: string, modelID?: string) => string);
};
export declare const KEYWORD_DETECTORS: KeywordDetector[];
