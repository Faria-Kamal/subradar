import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

export function emptyConnectorState() {
  return {
    version: 1,
    connection: null,
    accounts: [],
    requests: [],
    events: [],
    lastRefresh: null,
    lastSync: null,
    lastError: null,
    updatedAt: null
  };
}

export async function loadConnectorState(filePath) {
  const target = resolve(filePath);
  try {
    const parsed = JSON.parse(await readFile(target, 'utf8'));
    return { ...emptyConnectorState(), ...parsed };
  } catch {
    return emptyConnectorState();
  }
}

export async function saveConnectorState(filePath, state) {
  const target = resolve(filePath);
  await mkdir(dirname(target), { recursive: true });
  const temporary = `${target}.${process.pid}.tmp`;
  const payload = JSON.stringify({ ...state, updatedAt: new Date().toISOString() }, null, 2);
  await writeFile(temporary, payload, { mode: 0o600 });
  await chmod(temporary, 0o600).catch(() => {});
  await rename(temporary, target);
  await chmod(target, 0o600).catch(() => {});
}
