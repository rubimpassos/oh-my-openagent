import type { SessionMessage } from "./executor-types";
/**
 * The newest assistant text a child wrote, reasoning excluded. A child stopped at its turn cap is
 * usually mid tool call, so its last message may carry no text; the newest message that does is
 * the only report the caller can still receive (#9981).
 */
export declare function latestAssistantText(messages: readonly SessionMessage[]): string | undefined;
