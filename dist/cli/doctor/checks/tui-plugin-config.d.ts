import type { CheckResult } from "../framework/types";
export declare function tuiPluginSpecName(entry: unknown): string | null;
export declare function isOurFilePluginEntry(entry: unknown): boolean;
export declare function isServerPluginEntry(entry: unknown): entry is string;
/**
 * Every `tui.json` entry that belongs to this plugin, whatever spec it carries:
 * the bare package name, any tag or version spec, the legacy package name, the
 * `<pkg>/tui` subpath older installers wrote, our `file:` dev entries, and the
 * `file://.../(src|dist)/index.(ts|js)` source specs `addPluginToOpenCodeConfig`
 * already treats as ours — in string or `[name, options]` tuple form. The
 * installer replaces all of them with the single entry it writes.
 */
export declare function isOmoManagedTuiEntry(entry: unknown): boolean;
export declare function checkTuiPluginConfig(): Promise<CheckResult>;
