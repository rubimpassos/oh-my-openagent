import { normalizeSkillsConfig } from "../features/opencode-skill-loader/merger/skills-config-normalizer";
import type { SkillLoadOptions } from "../tools/skill/types";
import type { PluginContext } from "./types";
type NativeSkills = NonNullable<SkillLoadOptions["nativeSkills"]>;
export declare function getPluginInputNativeSkills(ctx: PluginContext): NativeSkills | undefined;
export declare function applySkillsEnableToNativeSkills(nativeSkills: NativeSkills, skillsConfig: Parameters<typeof normalizeSkillsConfig>[0]): NativeSkills;
export declare function createNativeSkills(input: {
    readonly client: PluginContext["client"];
    readonly directory: string;
}): NativeSkills;
export {};
