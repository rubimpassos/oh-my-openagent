/**
 * The files an apply_patch call left in place: added and updated files and move
 * targets, never deleted ones. The tool's own metadata wins over the patch headers.
 */
export declare function getApplyPatchTargetPaths(metadata: unknown, args: unknown): string[];
