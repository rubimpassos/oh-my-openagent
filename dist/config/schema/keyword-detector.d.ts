import { type KeywordType, type OmoKeywordDetectorSettings } from "@oh-my-opencode/omo-config-core";
export declare const KeywordDetectorConfigSchema: import("zod").ZodObject<{
    enabled_expansions: import("zod").ZodOptional<import("zod").ZodArray<import("zod").ZodEnum<{
        hyperplan: "hyperplan";
        "hyperplan-ultrawork": "hyperplan-ultrawork";
        team: "team";
        ultrawork: "ultrawork";
    }>>>;
    disabled_keywords: import("zod").ZodOptional<import("zod").ZodArray<import("zod").ZodEnum<{
        hyperplan: "hyperplan";
        "hyperplan-ultrawork": "hyperplan-ultrawork";
        team: "team";
        ultrawork: "ultrawork";
    }>>>;
}, import("zod/v4/core").$strip>;
export type { KeywordType };
export type KeywordDetectorConfig = OmoKeywordDetectorSettings;
