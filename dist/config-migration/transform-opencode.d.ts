import type { TransformOpenCodeSourcesInput, ConfigMigrationTransformResult } from "./transform-types";
/**
 * Legacy top-level keys deliberately left unimported: `agents` and `categories` overrides moved to
 * the shared base and `[native]` blocks with different shapes (#10139), so they have no
 * unambiguous current equivalent and are reported as not imported instead.
 */
export declare const OMITTED_LEGACY_OPENCODE_KEYS: ReadonlySet<string>;
/**
 * Legacy top-level keys the current `[opencode]` view still accepts under the same name
 * (`assets/omo.schema.json` `#/definitions/opencode`), plus `models`, which predates the view
 * schema and has always been carried by this transform. Every other legacy key has no current
 * equivalent and is reported as `not imported: <key>` so no value is dropped silently (#10957).
 */
export declare const IMPORTABLE_OPENCODE_KEYS: ReadonlySet<string>;
export declare function transformOpenCodeSources(input: TransformOpenCodeSourcesInput): ConfigMigrationTransformResult;
