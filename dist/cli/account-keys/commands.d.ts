import type { Command } from "commander";
import { type KeyStore } from "@oh-my-opencode/account-core/keyring/keystore";
export interface AccountKeysDependencies {
    readonly store: () => KeyStore;
    readonly output: (line: string) => void;
}
export declare function configureAccountKeysCommands(program: Command, dependencies?: AccountKeysDependencies): void;
