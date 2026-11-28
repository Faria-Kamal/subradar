const STORAGE_KEY = 'subradar:v2';

export function emptyState() {
  return {
    version: 2,
    transactions: [],
    alerts: [],
    alertKeys: [],
    settings: {
      connectorUrl: '',
      notifications: false,
      demo: false
    }
  };
}

export function loadState() {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.transactions)) return null;
    const base = emptyState();
    return {
      ...base,
      ...parsed,
      alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
      alertKeys: Array.isArray(parsed.alertKeys) ? parsed.alertKeys : [],
      settings: { ...base.settings, ...(parsed.settings || {}) }
    };
  } catch {
    return null;
  }
}

export function saveState(state) {
  globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function wipe() {
  globalThis.localStorage.removeItem(STORAGE_KEY);
}
