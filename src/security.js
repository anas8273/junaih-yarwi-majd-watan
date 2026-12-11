'use strict';

const crypto = require('node:crypto');
const util = require('node:util');

const scryptAsync = util.promisify(crypto.scrypt);
const SCRYPT_KEYLEN = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 };

function hashPasswordSync(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(String(password), salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS)).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

async function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = await scryptAsync(password, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

const DUMMY_PASSWORD_HASH = hashPasswordSync('dummy-timing-equalization-password');

function generateToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function safeEqualString(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsvCell(value) {
  let str = String(value ?? '');
  // Neutralize CSV formula injection in Excel/Sheets (including leading whitespace, pipe, and control chars)
  if (/^[\s\t\r\n]*[=+\-@|]|^[\t\r\n]/.test(str)) {
    str = "'" + str;
  }
  if (/[",\r\n]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function parseCookies(cookieHeader) {
  const result = Object.create(null);
  if (!cookieHeader || typeof cookieHeader !== 'string') return result;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

/**
 * Simple in-memory sliding-window rate limiter keyed by IP.
 */
function createRateLimiter({ max, windowMs, maxKeys = 10_000 }) {
  const hits = new Map();
  let lastPruneAt = 0;
  const pruneIntervalMs = Math.min(windowMs, 30_000);

  function prune(now) {
    if (hits.size < 500 && hits.size < maxKeys) return;
    if (now - lastPruneAt < pruneIntervalMs) return;
    lastPruneAt = now;
    for (const [key, timestamps] of hits.entries()) {
      const fresh = timestamps.filter((ts) => now - ts < windowMs);
      if (fresh.length === 0) hits.delete(key);
      else hits.set(key, fresh);
    }
  }

  return {
    check(key) {
      const now = Date.now();
      const list = (hits.get(key) || []).filter((ts) => now - ts < windowMs);
      if (list.length === 0) hits.delete(key);
      else hits.set(key, list);
      const allowed = list.length < max;
      const retryAfterSec = allowed
        ? 0
        : Math.max(1, Math.ceil((windowMs - (now - list[0])) / 1000));
      return { allowed, remaining: Math.max(0, max - list.length), retryAfterSec };
    },
    hit(key) {
      const now = Date.now();
      prune(now);
      const list = (hits.get(key) || []).filter((ts) => now - ts < windowMs);
      list.push(now);
      if (hits.has(key)) {
        hits.delete(key);
      } else if (hits.size >= maxKeys) {
        const oldestKey = hits.keys().next().value;
        if (oldestKey !== undefined) hits.delete(oldestKey);
      }
      hits.set(key, list);
      return list.length;
    },
    consume(key) {
      const status = this.check(key);
      if (!status.allowed) return status;
      this.hit(key);
      return {
        allowed: true,
        remaining: Math.max(0, status.remaining - 1),
        retryAfterSec: 0,
      };
    },
    reset(key) {
      hits.delete(key);
    },
    clear() {
      hits.clear();
    },
  };
}

const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_JWKS_TTL_MS = 60 * 60 * 1000; // 1 hour
const GOOGLE_VALID_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);

let googleJwksCache = { keys: null, fetchedAt: 0 };

function base64UrlToUint8Array(str) {
  if (typeof str !== 'string' || !str || !/^[A-Za-z0-9_-]+$/.test(str)) return null;
  let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4;
  if (pad === 1) return null;
  if (pad > 0) b64 += '='.repeat(4 - pad);
  try {
    const raw = Buffer.from(b64, 'base64');
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  } catch {
    return null;
  }
}

function decodeJwtJsonPart(part) {
  const bytes = base64UrlToUint8Array(part);
  if (!bytes) return null;
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

async function fetchGoogleJwks(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && googleJwksCache.keys && now - googleJwksCache.fetchedAt < GOOGLE_JWKS_TTL_MS) {
    return googleJwksCache.keys;
  }
  const res = await fetch(GOOGLE_JWKS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Google JWKS: HTTP ${res.status}`);
  }
  const data = await res.json();
  if (!data || !Array.isArray(data.keys)) {
    throw new Error('Invalid Google JWKS payload');
  }
  googleJwksCache = { keys: data.keys, fetchedAt: now };
  return data.keys;
}

async function verifyGoogleIdToken(credential, expectedClientId) {
  if (typeof credential !== 'string' || !expectedClientId) {
    return { ok: false, error: 'رمز Google غير صالح.' };
  }
  const parts = credential.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return { ok: false, error: 'صيغة رمز Google غير صالحة.' };
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeJwtJsonPart(headerB64);
  const payload = decodeJwtJsonPart(payloadB64);
  const sigBytes = base64UrlToUint8Array(sigB64);

  if (
    !header ||
    typeof header !== 'object' ||
    Array.isArray(header) ||
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload) ||
    !sigBytes
  ) {
    return { ok: false, error: 'تعذّر فك تشفير رمز Google.' };
  }
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return { ok: false, error: 'خوارزمية توقيع رمز Google غير مدعومة.' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!GOOGLE_VALID_ISSUERS.has(payload.iss)) {
    return { ok: false, error: 'مصدر رمز Google غير موثوق.' };
  }
  if (payload.aud !== expectedClientId) {
    return { ok: false, error: 'معرّف تطبيق Google غير مطابق.' };
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    return { ok: false, error: 'انتهت صلاحية رمز Google، يرجى المحاولة مجددًا.' };
  }
  if (typeof payload.nbf === 'number' && payload.nbf > nowSec + 60) {
    return { ok: false, error: 'رمز Google غير صالح بعد.' };
  }
  if (payload.email_verified !== true || typeof payload.email !== 'string' || !payload.email.trim()) {
    return { ok: false, error: 'البريد الإلكتروني في حساب Google غير موثّق.' };
  }

  let keys;
  try {
    keys = await fetchGoogleJwks(false);
  } catch {
    return { ok: false, error: 'تعذّر التحقق من مفاتيح Google حاليًا.' };
  }

  let jwk = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');
  if (!jwk && Date.now() - googleJwksCache.fetchedAt > 60_000) {
    try {
      keys = await fetchGoogleJwks(true);
      jwk = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');
    } catch {
      return { ok: false, error: 'تعذّر تحديث مفاتيح Google حاليًا.' };
    }
  }
  if (!jwk) {
    return { ok: false, error: 'مفتاح توقيع Google غير معروف.' };
  }

  try {
    const cryptoKey = await globalThis.crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const valid = await globalThis.crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      cryptoKey,
      sigBytes,
      signingInput
    );
    if (!valid) {
      return { ok: false, error: 'توقيع رمز Google غير صالح.' };
    }
  } catch {
    return { ok: false, error: 'فشل التحقق التشفيري من رمز Google.' };
  }

  return {
    ok: true,
    payload: {
      email: payload.email.trim(),
      name: typeof payload.name === 'string' ? payload.name.trim() : '',
      sub: typeof payload.sub === 'string' ? payload.sub : '',
    },
  };
}

const READABLE_UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const READABLE_LOWER = 'abcdefghjkmnpqrstuvwxyz';
const READABLE_DIGITS = '23456789';
const READABLE_ALL = READABLE_UPPER + READABLE_LOWER + READABLE_DIGITS;

function deriveManagerUsername(slug) {
  const base = String(slug || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 26);
  let candidate = base || 'school';
  if (candidate.length < 4) {
    candidate = `sch-${candidate}`;
  }
  candidate = candidate.slice(0, 32).replace(/-+$/g, '');
  if (candidate.length < 3 || !/^[a-z0-9._-]{3,32}$/.test(candidate)) {
    return 'school';
  }
  return candidate;
}

function generateReadablePassword() {
  const chars = [
    READABLE_UPPER[crypto.randomInt(READABLE_UPPER.length)],
    READABLE_LOWER[crypto.randomInt(READABLE_LOWER.length)],
    READABLE_DIGITS[crypto.randomInt(READABLE_DIGITS.length)],
  ];
  while (chars.length < 8) {
    chars.push(READABLE_ALL[crypto.randomInt(READABLE_ALL.length)]);
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return `Jn-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}`;
}

module.exports = {
  hashPasswordSync,
  hashPassword,
  verifyPassword,
  DUMMY_PASSWORD_HASH,
  generateToken,
  deriveManagerUsername,
  generateReadablePassword,
  sha256,
  safeEqualString,
  escapeHtml,
  escapeCsvCell,
  parseCookies,
  createRateLimiter,
  verifyGoogleIdToken,
};
