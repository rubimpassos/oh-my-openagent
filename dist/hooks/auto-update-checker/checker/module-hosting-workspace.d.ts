/**
 * The workspace whose `node_modules` holds the plugin the module at `moduleUrl`
 * was loaded from, or null when it does not run from an install layout (a
 * source tree or linked checkout).
 *
 * The bundle runs from the `oh-my-opencode` payload. Installed through the
 * `oh-my-openagent` wrapper, the payload sits in `<workspace>/node_modules/`
 * when the package manager hoists it, and in
 * `<workspace>/node_modules/oh-my-openagent/node_modules/` when it keeps it
 * nested; both layouts name the same workspace.
 */
export declare function findModuleHostingWorkspace(moduleUrl: string): string | null;
