export interface AppConfig {
    apiKey: string;
    bearerToken: string;
}

/**
 * Saves a piece of state to localStorage. Used by various views for UI state persistence.
 * @param key The key to store the state under.
 * @param state The state to save.
 */
export const saveState = (key: string, state: any): void => {
    try {
        const stateString = JSON.stringify(state);
        localStorage.setItem(key, stateString);
    } catch (error) {
        console.error(`Failed to save state for key "${key}" to localStorage`, error);
    }
}

/**
 * Loads a piece of state from localStorage. Used by various views for UI state persistence.
 * @param key The key of the state to load.
 * @param defaultState The default state to return if nothing is found.
 * @returns The loaded state or the default state.
 */
export const loadState = <T>(key: string, defaultState: T): T => {
    try {
        const storedState = localStorage.getItem(key);
        if (storedState) {
            return JSON.parse(storedState) as T;
        }
    } catch (error) {
        console.error(`Failed to load state for key "${key}" from localStorage`, error);
    }
    return defaultState;
}

// --- Centralized App Configuration Management ---

// The single source of truth for the app's config, loaded from storage.
let appConfig: AppConfig = loadState<AppConfig>('renderMovaConfig', { apiKey: '', bearerToken: '' });

// A set of callbacks to notify when the config changes.
const subscribers = new Set<() => void>();

const notify = () => {
    subscribers.forEach(callback => callback());
};

/**
 * Gets the current application configuration from the central in-memory store.
 * @returns The AppConfig object.
 */
export const getConfig = (): AppConfig => {
    return appConfig;
};

/**
 * Updates the application configuration.
 * This updates the in-memory store, persists it to localStorage,
 * and notifies any subscribed components of the change.
 * @param newConfig The new configuration values.
 */
export const setConfig = (newConfig: AppConfig): void => {
    appConfig = newConfig;
    saveState('renderMovaConfig', appConfig);
    notify();
};

/**
 * Subscribes a component to configuration changes.
 * @param callback The function to call when the config is updated.
 * @returns An unsubscribe function to prevent memory leaks.
 */
export const subscribeToConfig = (callback: () => void): (() => void) => {
    subscribers.add(callback);
    // Return an unsubscribe function
    return () => subscribers.delete(callback);
};
