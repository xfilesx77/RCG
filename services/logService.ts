import { loadState, saveState } from './configService';

export type LogLevel = 'INFO' | 'ERROR' | 'WARN' | 'DEBUG';

export interface LogEntry {
    timestamp: string; // Store as ISO string for consistency
    level: LogLevel;
    message: string;
}

// Use a Set for subscribers to avoid duplicates and ensure efficient add/remove operations.
const subscribers = new Set<(logs: LogEntry[]) => void>();

// Load initial logs from localStorage to maintain state across sessions.
let logs: LogEntry[] = loadState<LogEntry[]>('appLogs', []);

/**
 * Notifies all subscribed components about log updates.
 * It passes a new array instance to ensure React components detect the change and re-render.
 */
const notifySubscribers = () => {
    subscribers.forEach(callback => callback([...logs]));
};

/**
 * Persists the current log state to localStorage.
 */
const persistLogs = () => {
    saveState('appLogs', logs);
};

/**
 * A singleton log service object to manage application-wide logging.
 */
const logService = {
    /**
     * Adds a new log entry.
     * @param level The severity level of the log entry.
     * @param message The log message.
     */
    add(level: LogLevel, message: string): void {
        const newLog: LogEntry = {
            timestamp: new Date().toISOString(),
            level,
            message,
        };
        logs.push(newLog);
        persistLogs();
        notifySubscribers();
    },

    /**
     * Retrieves a copy of all current log entries.
     * @returns An array of log entries.
     */
    getLogs(): LogEntry[] {
        return [...logs]; // Return a copy to prevent direct mutation of the internal state.
    },

    /**
     * Clears all log entries from memory and localStorage.
     */
    clearLogs(): void {
        logs = [];
        persistLogs();
        notifySubscribers();
    },

    /**
     * Subscribes a callback function to receive log updates.
     * @param callback The function to call when logs are updated.
     */
    subscribe(callback: (logs: LogEntry[]) => void): void {
        subscribers.add(callback);
    },

    /**
     * Unsubscribes a callback function from log updates.
     * @param callback The function to remove.
     */
    unsubscribe(callback: (logs: LogEntry[]) => void): void {
        subscribers.delete(callback);
    },
};

// Export the single instance to be used throughout the application.
export default logService;
