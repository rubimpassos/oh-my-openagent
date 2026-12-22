import { type MigrationBoundary, type MigrationClock, type MigrationEnvironment, type MigrationFileSystem, type MigrationRunResult } from "@oh-my-opencode/omo-config-core";
import { type ConfigMigrationDiscoveryFileSystem, type ConfigMigrationPathOperations } from "./config-migration";
export type OpenCodeStartupMigrationOptions = {
    readonly afterMigrations?: (results: readonly MigrationRunResult[]) => void;
    readonly backupTimestamp?: string;
    readonly clock?: MigrationClock;
    readonly cwd: string;
    readonly discoveryFileSystem?: ConfigMigrationDiscoveryFileSystem;
    readonly dryRun?: boolean;
    readonly environment?: Readonly<Record<string, string | undefined>>;
    readonly env?: MigrationEnvironment;
    readonly fileSystem?: MigrationFileSystem;
    readonly homeDir?: string;
    readonly isProcessAlive?: (pid: number) => boolean;
    readonly onBoundary?: (boundary: MigrationBoundary) => void;
    readonly pathOperations?: ConfigMigrationPathOperations;
    readonly pid?: number;
    readonly platform?: NodeJS.Platform;
};
export type OpenCodeStartupMigrationResult = {
    readonly error?: string;
    readonly journalResumed: boolean;
    /** Where each migrated legacy source was backed up, so dropped keys can point somewhere. */
    readonly legacyBackupPaths: readonly string[];
    readonly migratedFrom: readonly string[];
    /** Legacy top-level keys the transform could not map into the unified config (#10957). */
    readonly notImportedKeys: readonly string[];
    readonly reloadRequired: boolean;
    readonly results: readonly MigrationRunResult[];
    readonly skippedConflictCount: number;
    /** Every pre-write copy of an existing target this run kept, including one a resumed journal kept. */
    readonly targetBackupPaths: readonly string[];
    readonly resumedTargetBackupPath?: string;
};
export declare function runOpenCodeStartupMigration(options: OpenCodeStartupMigrationOptions): OpenCodeStartupMigrationResult;
