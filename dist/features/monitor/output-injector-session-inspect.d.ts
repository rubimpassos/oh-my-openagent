import type { DispatchedMonitorOutput, MonitorPromptClient } from "./output-injector-types";
export declare function isUserMessageInProgress(client: MonitorPromptClient, directory: string, sessionID: string, now: number, userMessageInProgressWindowMs: number): Promise<boolean>;
export declare function hasAcceptedMessageAfterDispatchedMonitorOutput(client: MonitorPromptClient, directory: string, sessionID: string, output: DispatchedMonitorOutput, acceptedMessageSkewMs: number): Promise<boolean>;
export declare function latestAssistantTurnBlocksMonitorOutput(client: MonitorPromptClient, directory: string, sessionID: string): Promise<boolean>;
