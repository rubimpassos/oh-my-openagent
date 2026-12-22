export interface SessionPollingController {
    startPolling: () => void;
    stopPolling: () => void;
    closeSessionById: (sessionId: string) => Promise<void>;
    waitForSessionReady: (sessionId: string) => Promise<boolean>;
    pollSessions: () => Promise<void>;
}
