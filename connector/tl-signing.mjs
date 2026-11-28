import { createPublicKey, sign, verify } from 'node:crypto';

const encoder = new TextEncoder();

export function base64urlEncode(input) {
  return Buffer.from(input).toString('base64url');
}

export function base64urlDecode(value) {
  return Buffer.from(String(value || ''), 'base64url');
}

export function parseTlSignature(signature) {
  const parts = String(signature || '').split('.');
  if (parts.length !== 3 || parts[1] !== '') {
    throw new Error('Malformed Tl-Signature header.');
  }

  let header;
  try {
    header = JSON.parse(base64urlDecode(parts[0]).toString('utf8'));
  } catch {
    throw new Error('Tl-Signature header is not valid JSON.');
  }

  const rawSignature = base64urlDecode(parts[2]);
  if (!rawSignature.length) throw new Error('Tl-Signature has no signature bytes.');

  return { header, headerB64: parts[0], signature: rawSignature };
}

export function rawHeadersToMap(rawHeaders = []) {
  const headers = new Map();
  for (let index = 0; index + 1 < rawHeaders.length; index += 2) {
    const name = String(rawHeaders[index] || '');
    const lower = name.toLowerCase();
    if (!headers.has(lower)) {
      headers.set(lower, { name, value: String(rawHeaders[index + 1] ?? '') });
    }
  }
  return headers;
}

export function buildSigningPayload({ method = 'POST', path = '/', headers = [], body = '', trailingSlash = false }) {
  let normalizedPath = String(path || '/');
  if (!normalizedPath.startsWith('/')) normalizedPath = `/${normalizedPath}`;
  if (trailingSlash && !normalizedPath.endsWith('/')) normalizedPath += '/';

  const lines = [`${String(method).toUpperCase()} ${normalizedPath}`];
  for (const [name, value] of headers) lines.push(`${name}: ${value}`);

  const rawBody = Buffer.isBuffer(body) ? body.toString('utf8') : String(body ?? '');
  return `${lines.join('\n')}\n${rawBody}`;
}

function getHeader(headers, name) {
  return headers.get(name.toLowerCase())?.value ?? null;
}

function signingVersions(header, headers) {
  const version = header.tl_version || getHeader(headers, 'Tl-Signature-Version');
  const names = header.tl_headers || getHeader(headers, 'Tl-Signature-Headers');
  return { version, names };
}

function orderedHeaders(namesCsv, headers) {
  return String(namesCsv || '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => {
      const found = headers.get(name.toLowerCase());
      if (!found) throw new Error(`Signature is missing request header ${name}.`);
      return [name, found.value];
    });
}

async function loadJwks(jku, fetchImpl, cache, force = false) {
  const cached = cache.get(jku);
  if (!force && cached && Date.now() - cached.fetchedAt < 3600000) return cached.jwks;

  const response = await fetchImpl(jku, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`Could not fetch TrueLayer JWKS (${response.status}).`);
  const jwks = await response.json();
  if (!Array.isArray(jwks?.keys) || !jwks.keys.length) throw new Error('TrueLayer JWKS is empty.');
  cache.set(jku, { jwks, fetchedAt: Date.now() });
  return jwks;
}

function publicKeyFor(jwks, kid) {
  const jwk = jwks.keys.find((key) => key.kid === kid && key.kty === 'EC' && key.crv === 'P-521');
  if (!jwk) throw new Error('No signing key matches the signature kid.');
  return createPublicKey({ key: jwk, format: 'jwk' });
}

function verifySignature({ header, headerB64, signature }, input, key) {
  return verify('sha512', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' }, signature);
}

export async function verifyTlWebhook({
  signature,
  method = 'POST',
  path = '/',
  rawHeaders = [],
  body = '',
  allowedJwks = [],
  fetchImpl = fetch,
  jwksCache = new Map()
}) {
  const parsed = parseTlSignature(signature);
  const { header, headerB64 } = parsed;
  if (header.alg !== 'ES512') throw new Error('Unsupported signature algorithm.');

  const headers = rawHeadersToMap(rawHeaders);
  const { version, names } = signingVersions(header, headers);
  if (String(version) !== '2') throw new Error('Unsupported signature version.');
  if (!names) throw new Error('Signature does not declare signed headers.');

  const jku = header.jku;
  if (!jku || !allowedJwks.includes(jku)) throw new Error('Untrusted signature key URL.');
  if (!header.kid) throw new Error('Signature has no key id.');

  const included = orderedHeaders(names, headers);
  const signatureInput = (trailingSlash) => {
    const payload = buildSigningPayload({ method, path, headers: included, body, trailingSlash });
    return `${headerB64}.${base64urlEncode(payload)}`;
  };

  let jwks = await loadJwks(jku, fetchImpl, jwksCache);
  let verified = false;
  try {
    let key;
    try {
      key = publicKeyFor(jwks, header.kid);
    } catch {
      jwks = await loadJwks(jku, fetchImpl, jwksCache, true);
      key = publicKeyFor(jwks, header.kid);
    }
    verified = verifySignature(parsed, signatureInput(false), key) ||
      verifySignature(parsed, signatureInput(true), key);
  } catch {
    jwks = await loadJwks(jku, fetchImpl, jwksCache, true);
    const key = publicKeyFor(jwks, header.kid);
    verified = verifySignature(parsed, signatureInput(false), key) ||
      verifySignature(parsed, signatureInput(true), key);
  }

  if (!verified) throw new Error('Webhook signature did not verify.');
  return { header, event: JSON.parse(Buffer.isBuffer(body) ? body.toString('utf8') : String(body)) };
}

export function signTlWebhook({ privateKey, kid, path = '/', headers = [], body = '', jku = '' }) {
  const pairs = [...headers];
  const header = {
    alg: 'ES512',
    kid,
    tl_version: '2',
    tl_headers: pairs.map(([name]) => name).join(','),
    jku
  };
  const headerB64 = base64urlEncode(encoder.encode(JSON.stringify(header)));
  const payload = buildSigningPayload({ method: 'POST', path, headers: pairs, body });
  const input = `${headerB64}.${base64urlEncode(payload)}`;
  const signature = sign('sha512', Buffer.from(input), { key: privateKey, dsaEncoding: 'ieee-p1363' });
  return `${headerB64}..${base64urlEncode(signature)}`;
}
