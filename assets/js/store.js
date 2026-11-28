const STORAGE_KEY = 'subradar:v1';
let memoryKey = null;
let currentSalt = null;

export function emptyState() {
  return {
    version: 1,
    subscriptions: [],
    transactions: [],
    dismissed: [],
    settings: {
      currency: 'GBP',
      demo: false,
      notifications: false,
      connectorUrl: ''
    }
  };
}

export function hasWebCrypto() {
  return Boolean(globalThis.crypto?.subtle && globalThis.crypto?.randomUUID);
}

function readEnvelope() {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function isLocked() {
  return readEnvelope()?.locked === true;
}

export function loadState() {
  if (isLocked()) return null;
  const envelope = readEnvelope();
  if (!envelope?.version) return null;
  const base = emptyState();
  return {
    ...base,
    ...envelope,
    settings: { ...base.settings, ...(envelope.settings || {}) }
  };
}

export function saveState(state) {
  if (isLocked()) {
    if (!memoryKey) throw new Error('Unlock the app before saving.');
    return encryptAndStore(state, memoryKey);
  }
  globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  return Promise.resolve();
}

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function deriveKey(passphrase, salt) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptAndStore(state, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const payload = new TextEncoder().encode(JSON.stringify(state));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, payload);
  globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify({
    locked: true,
    salt: toBase64(currentSalt),
    iv: toBase64(iv),
    data: toBase64(encrypted)
  }));
}

export async function enableLock(state, passphrase) {
  if (!hasWebCrypto()) throw new Error('This browser cannot encrypt locally. Use a secure context (localhost or HTTPS).');
  if (!passphrase || passphrase.length < 8) throw new Error('Use a passphrase of at least 8 characters.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(passphrase, salt);
  currentSalt = salt;
  await encryptAndStore(state, key);
  memoryKey = key;
}

export async function unlock(passphrase) {
  const envelope = readEnvelope();
  if (!envelope?.locked) throw new Error('This vault is not locked.');
  const key = await deriveKey(passphrase, fromBase64(envelope.salt));
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(envelope.iv) },
      key,
      fromBase64(envelope.data)
    );
    const state = JSON.parse(new TextDecoder().decode(plain));
    memoryKey = key;
    currentSalt = fromBase64(envelope.salt);
    return state;
  } catch {
    throw new Error('Incorrect passphrase, or the stored data is damaged.');
  }
}

export async function disableLock(state) {
  if (!memoryKey) throw new Error('Unlock the app first.');
  globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  memoryKey = null;
  currentSalt = null;
}

export function wipe() {
  globalThis.localStorage.removeItem(STORAGE_KEY);
  memoryKey = null;
  currentSalt = null;
}

export function exportJSON(state) {
  return JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2);
}

export function parseImportedJSON(text) {
  const parsed = JSON.parse(text);
  if (!parsed || !Array.isArray(parsed.subscriptions) || !Array.isArray(parsed.transactions)) {
    throw new Error('This does not look like a SubRadar export.');
  }
  const base = emptyState();
  return {
    ...base,
    ...parsed,
    settings: { ...base.settings, ...(parsed.settings || {}) }
  };
}
