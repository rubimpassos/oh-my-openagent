import { Command } from "commander";
import { DEFAULT_ACCOUNTS_ORIGIN } from "@oh-my-opencode/account-core/calls/sign-in";
import { beginLogin } from "@oh-my-opencode/account-core/login-prelude";
import { type ListedDevice } from "@oh-my-opencode/account-core/protocol";
import { type DeviceServiceHandoff } from "@oh-my-opencode/account-core/session";
type Options = {
    readonly api?: string;
    readonly accounts?: string;
    readonly device?: boolean;
    readonly browser?: boolean;
    readonly replace?: boolean;
    readonly help?: boolean;
};
/** What the host adds to the account commands: its device service for an API origin (design D r9 sections 4-5). */
export type ServiceAuthHooks = {
    readonly deviceService?: (api: string) => DeviceServiceHandoff;
};
export { beginLogin };
export declare function deviceChoices(devices: readonly ListedDevice[]): {
    value: string;
    label: string;
}[];
export { DEFAULT_ACCOUNTS_ORIGIN };
/** The sign-in origin: the `--accounts` flag, then `OMO_SERVICE_ACCOUNTS_URL`, then the default. */
export declare function accountsOrigin(options: Pick<Options, "accounts">, env: Record<string, string | undefined>): string;
type ServiceAuthAction = "login" | "logout" | "whoami";
/**
 * #11065: a logout whose credential-store read failed is store-unavailable (exit 9, like omo account's native storage
 * failures): the store was waited on exactly once, nothing was cleared, and the stored credentials were left as they
 * were. Other actions and other errors exit 1. The SDK's exit projection for these verbs is checked against this.
 */
export declare const serviceAuthExit: (action: ServiceAuthAction, error: unknown) => 1 | 9;
export { SERVICE_ACCOUNTS_OPEN } from "@oh-my-opencode/account-core/accounts-gate";
/** #13265: the forms of omo login that still refuse while accounts are closed hear a refusal that names the route. */
export declare const CLOSED_LOGIN_MESSAGE = "This form of omo login isn't available while OmO accounts are closed. Run plain omo login to sign in by device code (the route for a computer without the OmO desktop app's sign-in), or omo login --device.";
export declare function configureServiceAuthCommands(program: Command, open?: boolean, hooks?: ServiceAuthHooks): void;
/** The root program the service-auth bundle parses `omo login|logout|whoami` with. */
export declare function serviceAuthProgram(open?: boolean, hooks?: ServiceAuthHooks): Command;
export declare function runServiceAuthCommand(args: readonly string[], hooks?: ServiceAuthHooks): Promise<void>;
