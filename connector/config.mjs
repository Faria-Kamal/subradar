const DEFAULT_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://faria-kamal.github.io'
];

const MODES = {
  sandbox: {
    api: 'https://api.truelayer-sandbox.com',
    auth: 'https://auth.truelayer-sandbox.com/connect/token',
    jwks: 'https://webhooks.truelayer-sandbox.com/.well-known/jwks'
  },
  production: {
    api: 'https://api.truelayer.com',
    auth: 'https://auth.truelayer.com/connect/token',
    jwks: 'https://webhooks.truelayer.com/.well-known/jwks'
  }
};

function list(value, fallback = []) {
  const items = String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return items.length ? items : fallback;
}

function number(value, fallback, min = 1) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min ? parsed : fallback;
}

export function loadConfig(env = process.env) {
  const mode = env.SUBRADAR_TL_MODE === 'production' ? 'production' : 'sandbox';
  const endpoints = MODES[mode];
  const extraJwks = list(env.SUBRADAR_TEST_JWKS_URL);

  return {
    mode,
    port: number(env.SUBRADAR_CONNECTOR_PORT, 5174),
    clientId: env.SUBRADAR_TL_CLIENT_ID || '',
    clientSecret: env.SUBRADAR_TL_CLIENT_SECRET || '',
    userId: env.SUBRADAR_TL_USER_ID || '',
    returnUri: env.SUBRADAR_RETURN_URI || 'http://localhost:5173/?subradar_return=1',
    webhookPath: env.SUBRADAR_WEBHOOK_PATH || '/webhook/truelayer',
    userIp: env.SUBRADAR_USER_IP || '',
    dataAccessType: env.SUBRADAR_DATA_ACCESS_TYPE === 'one_time' ? 'one_time' : 'recurring',
    lookbackDays: number(env.SUBRADAR_LIVE_LOOKBACK_DAYS, 90, 1),
    maxPages: number(env.SUBRADAR_LIVE_MAX_PAGES, 1, 1),
    eventLimit: number(env.SUBRADAR_EVENT_LIMIT, 500, 10),
    maxPolls: number(env.SUBRADAR_POLL_LIMIT, 12, 1),
    pollDelayMs: number(env.SUBRADAR_POLL_DELAY_MS, 4000, 250),
    refreshCooldownMs: number(env.SUBRADAR_REFRESH_COOLDOWN_MS, 60000, 0),
    statePath: env.SUBRADAR_CONNECTOR_STATE || 'connector/data/state.json',
    allowedOrigins: list(env.SUBRADAR_APP_ORIGINS, DEFAULT_ORIGINS),
    allowedJwks: [endpoints.jwks, ...extraJwks],
    endpoints
  };
}

export function dateOffset(days, now = new Date()) {
  const date = new Date(now.getTime() - days * 86400000);
  return date.toISOString().slice(0, 10);
}
