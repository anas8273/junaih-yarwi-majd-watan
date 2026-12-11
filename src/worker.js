import * as workerViews from './worker-views.js';

const {
  initiativeTemplate,
  initiativeV1Template,
  initiativeV2GateTemplate,
  responsesTemplate,
  quizTemplate,
  notFoundTemplate,
  adminTemplate,
} = workerViews;

const SESSION_COOKIE_NAME = 'junaih_admin_session';
const SCHOOL_SESSION_COOKIE_NAME = 'junaih_school_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const MAX_PASSWORD_LENGTH = 128;
const MAX_JSON_BODY_BYTES = 64 * 1024; // 64KB
const MAX_REPLY_JSON_BODY_BYTES = 512 * 1024; // 512KB
const DEFAULT_DEV_ADMIN_PASSWORD = 'Upgrade@Junaih#2026!';
const LEGACY_DEV_ADMIN_PASSWORD = 'Admin@Junaih2026!';
const DEFAULT_OWNER_EMAIL = 'upgrade.sa.academic@gmail.com';
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_JWKS_TTL_MS = 60 * 60 * 1000; // 1 hour
const GOOGLE_VALID_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);

let googleJwksCache = { keys: null, fetchedAt: 0 };

const SHOWCASE_SLUG = '__showcase__';

const SHOWCASE_PREVIEW_IDENTITY = Object.freeze({
  school_name: 'نموذج معاينة — اسم مدرستكِ هنا',
  teacher_title: 'المعلمة / الوكيلة',
  teacher_name: 'اسم المعلمة',
  principal_title: 'مديرة المدرسة',
  principal_name: 'اسم مديرة المدرسة',
});

function toShowcasePreviewSchool(defaultSchool) {
  return {
    ...defaultSchool,
    ...SHOWCASE_PREVIEW_IDENTITY,
  };
}

const PBKDF2_ITERATIONS = 100_000;
const PBKDF2_KEY_BITS = 256;
const DUMMY_PASSWORD_HASH =
  'pbkdf2$100000$00112233445566778899aabbccddeeff$00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff';

const ALLOWED_ROLES = Object.freeze([
  'مديرة',
  'معلمة',
  'طالبة',
  'ولي أمر',
  'ولية أمر',
]);

const RESERVED_SLUGS = new Set([
  'admin',
  'api',
  's',
  'responses',
  'quiz',
  'health',
  'index',
  'login',
  'logout',
  'static',
  'public',
  'assets',
  'favicon',
]);

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const DEFAULT_PLATFORM_SETTINGS = Object.freeze({
  id: 1,
  brand_name: 'منصة الترقية الإلكترونية',
  brand_subtitle: 'Upgrade',
  whatsapp_1_label: 'طلب عبر واتساب ١',
  whatsapp_1_number: '966547597535',
  whatsapp_2_label: 'طلب عبر واتساب ٢',
  whatsapp_2_number: '966533234429',
  whatsapp_message: 'السلام عليكم، أرغب بطلب نسخة خاصة من مبادرة جنيه يروي مجد وطن باسم مدرستي',
  instagram_url: 'https://www.instagram.com/upgrade.sa_academic/',
  twitter_url: 'https://t.me/upgrade_sa_academic',
  tiktok_url: 'https://www.tiktok.com/@upgrade.sa_academic',
  snapchat_url: 'https://youtube.com/@upgradingeducationplatform',
  website_url: 'https://sites.google.com/view/upgrade-ex',
  updated_at: null,
});

const PUBLIC_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data:; media-src 'self'; connect-src 'self' https://cloudflareinsights.com; frame-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";

const ADMIN_CSP =
  "default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data:; frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'";

const SCHOOL_MANAGE_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'";

const READABLE_UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const READABLE_LOWER = 'abcdefghjkmnpqrstuvwxyz';
const READABLE_DIGITS = '23456789';
const READABLE_ALL = READABLE_UPPER + READABLE_LOWER + READABLE_DIGITS;
const MANAGER_USERNAME_REGEX = /^[a-z0-9._-]{3,32}$/;

function randomIntCrypto(max) {
  if (!Number.isInteger(max) || max <= 1) return 0;
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % max;
  }
}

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
  if (candidate.length < 3 || !MANAGER_USERNAME_REGEX.test(candidate)) {
    return 'school';
  }
  return candidate;
}

function generateReadablePassword() {
  const chars = [
    READABLE_UPPER[randomIntCrypto(READABLE_UPPER.length)],
    READABLE_LOWER[randomIntCrypto(READABLE_LOWER.length)],
    READABLE_DIGITS[randomIntCrypto(READABLE_DIGITS.length)],
  ];
  while (chars.length < 8) {
    chars.push(READABLE_ALL[randomIntCrypto(READABLE_ALL.length)]);
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomIntCrypto(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return `Jn-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}`;
}

// --- Web Crypto & Security Helpers ---

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex) {
  if (typeof hex !== 'string' || hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqualBytes(a, b) {
  if (!(a instanceof Uint8Array) || !(b instanceof Uint8Array)) return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function safeEqualString(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  return constantTimeEqualBytes(textEncoder.encode(a), textEncoder.encode(b));
}

function generateToken(bytes = 32) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(String(value)));
  return bytesToHex(new Uint8Array(digest));
}

async function derivePbkdf2Bits(password, saltBytes, iterations, bitLength) {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(String(password)),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derivedBuffer = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    bitLength
  );
  return new Uint8Array(derivedBuffer);
}

async function hashPassword(password) {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const derivedBytes = await derivePbkdf2Bits(password, saltBytes, PBKDF2_ITERATIONS, PBKDF2_KEY_BITS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToHex(saltBytes)}$${bytesToHex(derivedBytes)}`;
}

async function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > 100_000) return false;
  const saltBytes = hexToBytes(parts[2]);
  const expectedBytes = hexToBytes(parts[3]);
  if (!saltBytes || !expectedBytes || expectedBytes.length === 0) return false;
  const derivedBytes = await derivePbkdf2Bits(password, saltBytes, iterations, expectedBytes.length * 8);
  return constantTimeEqualBytes(derivedBytes, expectedBytes);
}

function base64UrlToUint8Array(str) {
  if (typeof str !== 'string' || !str || !/^[A-Za-z0-9_-]+$/.test(str)) return null;
  let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4;
  if (pad === 1) return null;
  if (pad > 0) b64 += '='.repeat(4 - pad);
  try {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function decodeJwtJsonPart(part) {
  const bytes = base64UrlToUint8Array(part);
  if (!bytes) return null;
  try {
    return JSON.parse(textDecoder.decode(bytes));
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
    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const signingInput = textEncoder.encode(`${headerB64}.${payloadB64}`);
    const valid = await crypto.subtle.verify(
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

function buildCookieHeader(
  name,
  value,
  { maxAgeSec, secure, httpOnly = true, sameSite = 'Strict', path = '/' }
) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${path}`, `SameSite=${sameSite}`];
  if (typeof maxAgeSec === 'number') parts.push(`Max-Age=${maxAgeSec}`);
  if (httpOnly) parts.push('HttpOnly');
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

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
  };
}

const replyLimiter = createRateLimiter({ max: 30, windowMs: 10 * 60 * 1000 });
const loginLimiter = createRateLimiter({ max: 10, windowMs: 15 * 60 * 1000 });
const passwordChangeLimiter = createRateLimiter({ max: 10, windowMs: 15 * 60 * 1000 });
const schoolLoginLimiter = createRateLimiter({ max: 10, windowMs: 15 * 60 * 1000 });
const schoolPasswordChangeLimiter = createRateLimiter({ max: 10, windowMs: 15 * 60 * 1000 });

// --- Validation Helpers (exact parity with src/validation.js) ---

const MAX_REPLY_IMAGE_LENGTH = 420_000;
const MAX_SCHOOL_LOGO_LENGTH = 280_000;
const REPLY_IMAGE_REGEX = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

const CUSTOM_CONFIG_BOOLEAN_KEYS = Object.freeze([
  'show_ticker',
  'show_journey_nav',
  'show_leadership',
  'show_theater',
  'show_film_1',
  'show_film_2',
  'show_film_3',
  'show_coin_museum',
  'show_balance_lab',
  'show_stories',
  'show_station_1',
  'show_station_2',
  'show_impact',
  'show_share',
  'show_responses_link',
  'allow_photo_upload',
  'allow_audio',
  'mute_videos',
  'show_version_switcher',
  'require_reply_approval',
]);

const ALLOWED_MODERATION_STATUSES = Object.freeze(['approved', 'pending', 'rejected']);

const ALLOWED_AUDIO_MODES = Object.freeze(['full', 'welcome_only', 'off']);
const ALLOWED_SECTION_POSITIONS = Object.freeze(['top', 'bottom']);
const ALLOWED_THEME_VERSIONS = Object.freeze([
  'v3_creative',
  'v2_diriyah_gate',
  'v1_original',
  'cinematic_v2',
  'classic_v1',
  'editorial_calm',
  'v4_luxury',
  'v2_redesign',
]);

const CANONICAL_THEME_VERSIONS = Object.freeze(['v3_creative', 'v2_diriyah_gate', 'v1_original']);

function normalizeThemeVersion(raw) {
  if (raw === 'v1_original' || raw === 'classic_v1') return 'v1_original';
  if (raw === 'v2_diriyah_gate') return 'v2_diriyah_gate';
  return 'v3_creative';
}

const THEME_VERSION_CATALOG = Object.freeze([
  Object.freeze({
    id: 'v3_creative',
    name: 'النسخة النهائية الإبداعية (المعتمدة ✦)',
    shortName: 'النهائية الإبداعية',
    badge: 'المعتمدة ✦',
    summary: 'افتتاحية سينمائية مبسّطة بعملتين 3D متحركتين، قسم فكرة المبادرة والقيادة، عرض مرئي حديث بقائمة جانبية، متحف تفاعلي موحّد بـ ٣ أنماط، وواحة ألعاب ومشاركات حيّة.',
    highlights: ['افتتاحية سينمائية مبسّطة بعملتين 3D', 'متحف موحّد بـ ٣ أنماط + مركز ألعاب', 'قسم مشاركات حيّ وشعار دائري متحرك'],
  }),
  Object.freeze({
    id: 'v2_diriyah_gate',
    name: 'النسخة ٢ — بوابة الدرعية الفاخرة',
    shortName: 'النسخة ٢ (بوابة الدرعية)',
    badge: 'إصدار سابق',
    summary: 'الافتتاحية النجدية المستقلة بالبوابات البرونزية الشفافة، ساحة الدرعية الفوتوغرافية، غبار الذهب التفاعلي، عدسة النقش ومختبر الوزن والعيار.',
    highlights: ['بوابة الدرعية النجدية الشفافة بملء الشاشة', 'غبار ذهب تفاعلي وخلفيات فوتوغرافية فاخرة', 'عدسة النقش ومختبر الوزن والعيار'],
  }),
  Object.freeze({
    id: 'v1_original',
    name: 'النسخة ١ — الإصدار الأصلي الأول',
    shortName: 'النسخة ١ (الأصلية)',
    badge: 'الإصدار الأول',
    summary: 'النسخة الأصلية الأولى للمبادرة بشاشة الافتتاحية المسرحية (opening-view) والتصميم البنفسجي الذهبي الكلاسيكي الأصلي كاملًا.',
    highlights: ['شاشة الافتتاحية المسرحية الأصلية', 'التصميم البنفسجي الذهبي الأول كاملًا', 'استعادة كاملة لقالب النسخة الأولى'],
  }),
]);
const ALLOWED_GALLERY_MODES = Object.freeze(['choice', 'public_only', 'private_only']);
const MAX_CUSTOM_SECTIONS = 6;

const DEFAULT_CUSTOM_CONFIG = Object.freeze({
  hero_title: '',
  event_subtitle: '',
  ticker_text: '',
  welcome_note: '',
  cert_title: '',
  cert_text: '',
  footer_note: '',
  theme_version: 'v3_creative',
  gallery_mode: 'choice',
  audio_mode: 'full',
  mute_videos: false,
  show_ticker: true,
  show_journey_nav: true,
  show_leadership: true,
  show_theater: true,
  show_film_1: true,
  show_film_2: true,
  show_film_3: true,
  show_coin_museum: true,
  show_balance_lab: true,
  show_stories: true,
  show_station_1: true,
  show_station_2: true,
  show_impact: true,
  show_share: true,
  show_responses_link: true,
  allow_photo_upload: true,
  allow_audio: true,
  show_version_switcher: true,
  require_reply_approval: false,
  visible_theme_versions: CANONICAL_THEME_VERSIONS,
  custom_sections: Object.freeze([]),
});

function createDefaultCustomConfig() {
  return {
    ...DEFAULT_CUSTOM_CONFIG,
    visible_theme_versions: [...CANONICAL_THEME_VERSIONS],
    custom_sections: [],
  };
}

function validateCustomConfig(raw) {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: createDefaultCustomConfig() };
  }

  let obj = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) {
      return { ok: true, value: createDefaultCustomConfig() };
    }
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return { ok: false, error: 'صيغة تخصيصات المدرسة (custom_config) غير صالحة.' };
    }
  }

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, error: 'صيغة تخصيصات المدرسة (custom_config) غير صالحة.' };
  }

  const textSpecs = [
    ['hero_title', 100, 'العنوان الرئيسي للمبادرة طويل جدًا (الحد الأقصى 100 حرف).'],
    ['event_subtitle', 140, 'العنوان الفرعي للمناسبة طويل جدًا (الحد الأقصى 140 حرفًا).'],
    ['ticker_text', 240, 'نص الشريط المتحرك طويل جدًا (الحد الأقصى 240 حرفًا).'],
    ['welcome_note', 280, 'الرسالة الترحيبية طويلة جدًا (الحد الأقصى 280 حرفًا).'],
    ['cert_title', 100, 'عنوان الشهادة طويل جدًا (الحد الأقصى 100 حرف).'],
    ['cert_text', 180, 'نص التقدير في الشهادة طويل جدًا (الحد الأقصى 180 حرفًا).'],
    ['footer_note', 160, 'نص التذييل طويل جدًا (الحد الأقصى 160 حرفًا).'],
  ];

  const out = createDefaultCustomConfig();
  for (const [key, maxLen, tooLongErr] of textSpecs) {
    if (obj[key] !== undefined && obj[key] !== null) {
      if (typeof obj[key] !== 'string') {
        return { ok: false, error: 'صيغة النصوص المخصصة للمدرسة غير صالحة.' };
      }
      const val = obj[key].trim();
      if (val.length > maxLen) {
        return { ok: false, error: tooLongErr };
      }
      out[key] = val;
    }
  }

  for (const key of CUSTOM_CONFIG_BOOLEAN_KEYS) {
    if (obj[key] !== undefined && obj[key] !== null) {
      if (typeof obj[key] !== 'boolean') {
        return { ok: false, error: 'قيم خيارات إظهار الأقسام يجب أن تكون منطقية (true أو false).' };
      }
      out[key] = obj[key];
    }
  }

  if (obj.audio_mode !== undefined && obj.audio_mode !== null && obj.audio_mode !== '') {
    if (typeof obj.audio_mode !== 'string' || !ALLOWED_AUDIO_MODES.includes(obj.audio_mode)) {
      return { ok: false, error: 'خيار وضع الصوت (audio_mode) غير صالح.' };
    }
    out.audio_mode = obj.audio_mode;
    out.allow_audio = out.audio_mode !== 'off';
  } else if (out.allow_audio === false) {
    out.audio_mode = 'off';
  }

  if (obj.gallery_mode !== undefined && obj.gallery_mode !== null && obj.gallery_mode !== '') {
    if (typeof obj.gallery_mode !== 'string' || !ALLOWED_GALLERY_MODES.includes(obj.gallery_mode)) {
      return { ok: false, error: 'خيار إعداد عرض المعرض (gallery_mode) غير صالح.' };
    }
    out.gallery_mode = obj.gallery_mode;
  }

  if (obj.theme_version !== undefined && obj.theme_version !== null && obj.theme_version !== '') {
    if (typeof obj.theme_version !== 'string' || !ALLOWED_THEME_VERSIONS.includes(obj.theme_version)) {
      return { ok: false, error: 'إصدار التصميم المختار (theme_version) غير صالح.' };
    }
    out.theme_version = obj.theme_version;
  }

  if (obj.visible_theme_versions !== undefined && obj.visible_theme_versions !== null) {
    if (!Array.isArray(obj.visible_theme_versions)) {
      return { ok: false, error: 'قائمة الإصدارات الظاهرة (visible_theme_versions) يجب أن تكون مصفوفة.' };
    }
    const seen = new Set();
    for (const item of obj.visible_theme_versions) {
      if (typeof item !== 'string' || !ALLOWED_THEME_VERSIONS.includes(item.trim())) {
        return { ok: false, error: 'أحد الإصدارات المختارة للعرض غير صالح.' };
      }
      seen.add(normalizeThemeVersion(item.trim()));
    }
    out.visible_theme_versions = CANONICAL_THEME_VERSIONS.filter((id) => seen.has(id));
  }

  if (obj.custom_sections !== undefined && obj.custom_sections !== null) {
    if (!Array.isArray(obj.custom_sections)) {
      return { ok: false, error: 'صيغة الأقسام المخصصة (custom_sections) غير صالحة.' };
    }
    if (obj.custom_sections.length > MAX_CUSTOM_SECTIONS) {
      return { ok: false, error: 'الحد الأقصى للأقسام المخصصة هو 6 أقسام.' };
    }
    const cleanSections = [];
    for (const item of obj.custom_sections) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return { ok: false, error: 'صيغة أحد الأقسام المخصصة غير صالحة.' };
      }
      let badge = '';
      if (item.badge !== undefined && item.badge !== null) {
        if (typeof item.badge !== 'string') {
          return { ok: false, error: 'شارة القسم المخصص يجب أن تكون نصًا.' };
        }
        badge = item.badge.trim();
        if (badge.length > 60) {
          return { ok: false, error: 'شارة القسم المخصص طويلة جدًا (الحد الأقصى 60 حرفًا).' };
        }
      }
      if (typeof item.title !== 'string') {
        return { ok: false, error: 'عنوان القسم المخصص مطلوب.' };
      }
      const title = item.title.trim();
      if (!title) {
        return { ok: false, error: 'عنوان القسم المخصص مطلوب.' };
      }
      if (title.length > 120) {
        return { ok: false, error: 'عنوان القسم المخصص طويل جدًا (الحد الأقصى 120 حرفًا).' };
      }
      if (typeof item.body !== 'string') {
        return { ok: false, error: 'محتوى القسم المخصص مطلوب.' };
      }
      const body = item.body.trim();
      if (!body) {
        return { ok: false, error: 'محتوى القسم المخصص مطلوب.' };
      }
      if (body.length > 1200) {
        return { ok: false, error: 'محتوى القسم المخصص طويل جدًا (الحد الأقصى 1200 حرف).' };
      }
      let position = 'top';
      if (item.position !== undefined && item.position !== null && item.position !== '') {
        if (typeof item.position !== 'string' || !ALLOWED_SECTION_POSITIONS.includes(item.position)) {
          return { ok: false, error: 'موضع القسم المخصص يجب أن يكون top أو bottom.' };
        }
        position = item.position;
      }
      cleanSections.push({ badge, title, body, position });
    }
    out.custom_sections = cleanSections;
  }

  return { ok: true, value: out };
}

function parseCustomConfig(raw) {
  const check = validateCustomConfig(raw);
  return check.ok ? check.value : createDefaultCustomConfig();
}

function hydrateSchool(row) {
  if (!row) return null;
  const plain = { ...row };
  const managerUsername = typeof plain.manager_username === 'string' ? plain.manager_username : '';
  const managerPasswordHash = typeof plain.manager_password_hash === 'string' ? plain.manager_password_hash : '';
  const managerEnabled =
    plain.manager_enabled === undefined || plain.manager_enabled === null
      ? true
      : Number(plain.manager_enabled) !== 0;
  const managerUpdatedAt = typeof plain.manager_updated_at === 'string' ? plain.manager_updated_at : '';
  const visitsCount = Number(plain.visits_count || 0);
  delete plain.manager_password_hash;
  return {
    ...plain,
    custom_config: parseCustomConfig(plain.custom_config),
    manager_username: managerUsername,
    manager_enabled: managerEnabled,
    has_manager_credentials: Boolean(managerUsername && managerPasswordHash),
    manager_updated_at: managerUpdatedAt,
    visits_count: visitsCount,
  };
}

function hydrateSchoolAuth(row) {
  if (!row) return null;
  const manager_password_hash = typeof row.manager_password_hash === 'string' ? row.manager_password_hash : '';
  return {
    school: hydrateSchool(row),
    manager_password_hash,
  };
}

function validateSchoolLogo(rawLogo) {
  if (rawLogo === undefined || rawLogo === null || rawLogo === '') {
    return { ok: true, value: null };
  }
  if (typeof rawLogo !== 'string') {
    return { ok: false, error: 'صيغة شعار المدرسة غير صالحة؛ يُسمح فقط بصور JPG أو PNG أو WebP.' };
  }
  const trimmed = rawLogo.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  if (trimmed.length > MAX_SCHOOL_LOGO_LENGTH) {
    return {
      ok: false,
      error: 'حجم شعار المدرسة كبير جدًا، يرجى اختيار صورة أصغر (بحد أقصى 200 كيلوبايت بعد الضغط).',
    };
  }
  if (!REPLY_IMAGE_REGEX.test(trimmed)) {
    return { ok: false, error: 'صيغة شعار المدرسة غير صالحة؛ يُسمح فقط بصور JPG أو PNG أو WebP.' };
  }
  return { ok: true, value: trimmed };
}

function validateImpactInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'بيانات قياس الأثر غير صالحة.' };
  }

  const event_type = typeof body.event_type === 'string' ? body.event_type.trim() : '';
  if (event_type !== 'quiz' && event_type !== 'survey') {
    return { ok: false, error: 'نوع الحدث غير صالح (يجب أن يكون quiz أو survey).' };
  }

  let role = '';
  if (body.role !== undefined && body.role !== null && body.role !== '') {
    if (typeof body.role !== 'string') {
      return { ok: false, error: 'يرجى اختيار المسمى الصحيح.' };
    }
    const trimmedRole = body.role.trim();
    if (trimmedRole) {
      if (!ALLOWED_ROLES.includes(trimmedRole)) {
        return { ok: false, error: 'يرجى اختيار المسمى الصحيح.' };
      }
      role = trimmedRole;
    }
  }

  if (event_type === 'quiz') {
    const rawScore = body.quiz_score;
    const rawTotal = body.quiz_total;
    if (
      rawScore === null ||
      rawScore === undefined ||
      rawScore === '' ||
      typeof rawScore === 'boolean' ||
      rawTotal === null ||
      rawTotal === undefined ||
      rawTotal === '' ||
      typeof rawTotal === 'boolean'
    ) {
      return { ok: false, error: 'نتيجة الاختبار غير صالحة.' };
    }
    const quiz_score = Number(rawScore);
    const quiz_total = Number(rawTotal);
    if (
      !Number.isInteger(quiz_total) ||
      quiz_total < 1 ||
      quiz_total > 100 ||
      !Number.isInteger(quiz_score) ||
      quiz_score < 0 ||
      quiz_score > quiz_total
    ) {
      return { ok: false, error: 'نتيجة الاختبار غير صالحة.' };
    }
    let completed_count = quiz_total;
    if (body.completed_count !== undefined && body.completed_count !== null && body.completed_count !== '') {
      if (typeof body.completed_count === 'boolean') {
        return { ok: false, error: 'عدد الأسئلة المُتمّة غير صالح.' };
      }
      const parsedCompleted = Number(body.completed_count);
      if (!Number.isInteger(parsedCompleted) || parsedCompleted < 0 || parsedCompleted > quiz_total) {
        return { ok: false, error: 'عدد الأسئلة المُتمّة غير صالح.' };
      }
      completed_count = parsedCompleted;
    }
    const session_key = typeof body.session_key === 'string' ? body.session_key.trim().slice(0, 64) : '';
    return {
      ok: true,
      data: {
        event_type: 'quiz',
        quiz_score,
        quiz_total,
        completed_count,
        pre_rating: null,
        post_rating: null,
        pride_rating: null,
        satisfaction: null,
        measurement_type: 'quiz_v2',
        session_key,
        role,
      },
    };
  }

  const rawPre = body.pre_rating;
  const rawPost = body.post_rating;
  if (
    rawPre === null ||
    rawPre === undefined ||
    rawPre === '' ||
    typeof rawPre === 'boolean' ||
    rawPost === null ||
    rawPost === undefined ||
    rawPost === '' ||
    typeof rawPost === 'boolean'
  ) {
    return { ok: false, error: 'تقييم المعرفة القبلي والبعدي يجب أن يكون بين 1 و5.' };
  }
  const pre_rating = Number(rawPre);
  const post_rating = Number(rawPost);
  if (
    !Number.isInteger(pre_rating) ||
    pre_rating < 1 ||
    pre_rating > 5 ||
    !Number.isInteger(post_rating) ||
    post_rating < 1 ||
    post_rating > 5
  ) {
    return { ok: false, error: 'تقييم المعرفة القبلي والبعدي يجب أن يكون بين 1 و5.' };
  }

  let pride_rating = null;
  if (body.pride_rating !== undefined && body.pride_rating !== null && body.pride_rating !== '') {
    if (typeof body.pride_rating === 'boolean') {
      return { ok: false, error: 'تقييم الفخر والاعتزاز يجب أن يكون بين 1 و5.' };
    }
    const parsedPride = Number(body.pride_rating);
    if (!Number.isInteger(parsedPride) || parsedPride < 1 || parsedPride > 5) {
      return { ok: false, error: 'تقييم الفخر والاعتزاز يجب أن يكون بين 1 و5.' };
    }
    pride_rating = parsedPride;
  }

  let satisfaction = null;
  if (body.satisfaction !== undefined && body.satisfaction !== null && body.satisfaction !== '') {
    if (typeof body.satisfaction === 'boolean') {
      return { ok: false, error: 'تقييم الرضا يجب أن يكون بين 1 و5.' };
    }
    const parsedSat = Number(body.satisfaction);
    if (!Number.isInteger(parsedSat) || parsedSat < 1 || parsedSat > 5) {
      return { ok: false, error: 'تقييم الرضا يجب أن يكون بين 1 و5.' };
    }
    satisfaction = parsedSat;
  }

  const allowedTypes = ['paired_pre_post', 'retrospective', 'legacy'];
  let measurement_type = 'retrospective';
  if (body.measurement_type !== undefined && body.measurement_type !== null && body.measurement_type !== '') {
    if (typeof body.measurement_type !== 'string' || !allowedTypes.includes(body.measurement_type.trim())) {
      return { ok: false, error: 'نوع قياس الأثر غير صالح.' };
    }
    measurement_type = body.measurement_type.trim();
  }
  const session_key = typeof body.session_key === 'string' ? body.session_key.trim().slice(0, 64) : '';

  return {
    ok: true,
    data: {
      event_type: 'survey',
      quiz_score: null,
      quiz_total: null,
      completed_count: null,
      pre_rating,
      post_rating,
      pride_rating,
      satisfaction,
      measurement_type,
      session_key,
      role,
    },
  };
}

function validateReplyImage(rawImage) {
  if (rawImage === undefined || rawImage === null || rawImage === '') {
    return { ok: true, value: null };
  }
  if (typeof rawImage !== 'string') {
    return { ok: false, error: 'صيغة الصورة غير صالحة؛ يُسمح فقط بصور JPG أو PNG أو WebP.' };
  }
  const trimmed = rawImage.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  if (trimmed.length > MAX_REPLY_IMAGE_LENGTH) {
    return {
      ok: false,
      error: 'حجم الصورة بعد الضغط كبير جدًا، يرجى اختيار صورة أصغر (بحد أقصى 2 ميجابايت).',
    };
  }
  if (!REPLY_IMAGE_REGEX.test(trimmed)) {
    return { ok: false, error: 'صيغة الصورة غير صالحة؛ يُسمح فقط بصور JPG أو PNG أو WebP.' };
  }
  return { ok: true, value: trimmed };
}

function validateReplyInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'بيانات المشاركة غير صالحة.' };
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const role = typeof body.role === 'string' ? body.role.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (!name) return { ok: false, error: 'يرجى كتابة الاسم.' };
  if (name.length > 80) return { ok: false, error: 'الاسم طويل جدًا (الحد الأقصى 80 حرفًا).' };
  if (!ALLOWED_ROLES.includes(role)) return { ok: false, error: 'يرجى اختيار المسمى الصحيح.' };
  if (!message) return { ok: false, error: 'يرجى كتابة المشاركة.' };
  if (message.length > 1000) return { ok: false, error: 'المشاركة طويلة جدًا (الحد الأقصى 1000 حرف).' };

  const imageCheck = validateReplyImage(body.image_data);
  if (!imageCheck.ok) return { ok: false, error: imageCheck.error };

  const is_public = body.is_public === true || body.is_public === 1 ? 1 : 0;
  let public_name = '';
  if (body.public_name !== undefined && body.public_name !== null) {
    if (typeof body.public_name !== 'string') {
      return { ok: false, error: 'الاسم الظاهر في المعرض غير صالح.' };
    }
    public_name = body.public_name.trim();
    if (public_name.length > 80) {
      return { ok: false, error: 'الاسم الظاهر في المعرض طويل جدًا (الحد الأقصى 80 حرفًا).' };
    }
  }

  return { ok: true, data: { name, role, message, image_data: imageCheck.value, is_public, public_name } };
}

function normalizeSlug(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

function generateAutoSlug(schoolName) {
  const fromAscii = normalizeSlug(schoolName).slice(0, 36).replace(/-+$/g, '');
  const suffix = generateToken(3);
  if (fromAscii && fromAscii.length >= 2 && !RESERVED_SLUGS.has(fromAscii)) {
    return `${fromAscii}-${suffix}`;
  }
  return `school-${suffix}`;
}

function validateSlug(rawSlug) {
  const slug = String(rawSlug || '').trim().toLowerCase();
  if (!slug) return { ok: false, error: 'الرابط المختصر (slug) مطلوب.' };
  if (slug.length < 2 || slug.length > 60) {
    return { ok: false, error: 'الرابط المختصر يجب أن يكون بين حرفين و60 حرفًا.' };
  }
  if (!SLUG_REGEX.test(slug)) {
    return {
      ok: false,
      error: 'الرابط المختصر يجب أن يحتوي على أحرف إنجليزية صغيرة وأرقام وشرطة (-) فقط.',
    };
  }
  if (RESERVED_SLUGS.has(slug)) {
    return { ok: false, error: 'هذا الرابط المختصر محجوز للنظام، يرجى اختيار اسم آخر.' };
  }
  return { ok: true, slug };
}

function validateSchoolInput(body, { allowAutoSlug = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'بيانات المدرسة غير صالحة.' };
  }

  const school_name = typeof body.school_name === 'string' ? body.school_name.trim() : '';
  const teacher_name = typeof body.teacher_name === 'string' ? body.teacher_name.trim() : '';
  const principal_name = typeof body.principal_name === 'string' ? body.principal_name.trim() : '';

  if (!school_name || school_name.length > 150) {
    return { ok: false, error: 'اسم المدرسة مطلوب (الحد الأقصى 150 حرفًا).' };
  }
  if (!teacher_name || teacher_name.length > 100) {
    return { ok: false, error: 'اسم المعلمة مطلوب (الحد الأقصى 100 حرف).' };
  }
  if (!principal_name || principal_name.length > 100) {
    return { ok: false, error: 'اسم مديرة المدرسة مطلوب (الحد الأقصى 100 حرف).' };
  }

  if (body.teacher_title !== undefined && body.teacher_title !== null && typeof body.teacher_title !== 'string') {
    return { ok: false, error: 'مسمى المنفّذة / المعلمة غير صالح.' };
  }
  const rawTeacherTitle = typeof body.teacher_title === 'string' ? body.teacher_title.trim() : '';
  if (rawTeacherTitle.length > 60) {
    return { ok: false, error: 'مسمى المنفّذة / المعلمة طويل جدًا (الحد الأقصى 60 حرفًا).' };
  }
  const teacher_title = rawTeacherTitle || 'المعلمة';

  if (body.principal_title !== undefined && body.principal_title !== null && typeof body.principal_title !== 'string') {
    return { ok: false, error: 'مسمى القيادة المدرسية غير صالح.' };
  }
  const rawPrincipalTitle = typeof body.principal_title === 'string' ? body.principal_title.trim() : '';
  if (rawPrincipalTitle.length > 60) {
    return { ok: false, error: 'مسمى القيادة المدرسية طويل جدًا (الحد الأقصى 60 حرفًا).' };
  }
  const principal_title = rawPrincipalTitle || 'مديرة المدرسة';

  let slugInput = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
  if (!slugInput && allowAutoSlug) {
    slugInput = generateAutoSlug(school_name);
  }
  const slugCheck = validateSlug(slugInput);
  if (!slugCheck.ok) return { ok: false, error: slugCheck.error };

  const is_active = body.is_active === undefined ? 1 : (body.is_active ? 1 : 0);
  const is_default = body.is_default === undefined ? 0 : (body.is_default ? 1 : 0);

  const logoCheck = validateSchoolLogo(body.logo_data);
  if (!logoCheck.ok) return { ok: false, error: logoCheck.error };

  const customConfigCheck = validateCustomConfig(body.custom_config);
  if (!customConfigCheck.ok) return { ok: false, error: customConfigCheck.error };

  return {
    ok: true,
    data: {
      school_name,
      teacher_title,
      teacher_name,
      principal_title,
      principal_name,
      slug: slugCheck.slug,
      logo_data: logoCheck.value,
      custom_config: customConfigCheck.value,
      is_active,
      is_default,
    },
  };
}

function validateSchoolManagerCredentialsInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'بيانات الدخول غير صالحة.' };
  }

  let mode = 'random';
  if (body.mode !== undefined && body.mode !== null && body.mode !== '') {
    if (typeof body.mode !== 'string') {
      return { ok: false, error: 'وضع تحديث بيانات الدخول غير صالح.' };
    }
    mode = body.mode.trim().toLowerCase();
  }
  if (!['random', 'custom', 'toggle'].includes(mode)) {
    return { ok: false, error: 'وضع تحديث بيانات الدخول يجب أن يكون random أو custom أو toggle.' };
  }

  let username = '';
  if (body.username !== undefined && body.username !== null && body.username !== '') {
    if (typeof body.username !== 'string') {
      return { ok: false, error: 'اسم المستخدم غير صالح.' };
    }
    username = body.username.trim().toLowerCase();
    if (!MANAGER_USERNAME_REGEX.test(username)) {
      return {
        ok: false,
        error: 'اسم المستخدم يجب أن يكون بين 3 و32 حرفًا (أحرف إنجليزية، أرقام، أو . _ - فقط).',
      };
    }
  }

  let password = '';
  if (body.password !== undefined && body.password !== null && body.password !== '') {
    if (typeof body.password !== 'string') {
      return { ok: false, error: 'كلمة المرور غير صالحة.' };
    }
    password = body.password;
    if (mode === 'custom' && (password.length < 6 || password.length > MAX_PASSWORD_LENGTH)) {
      return { ok: false, error: 'كلمة المرور يجب أن تكون بين 6 و128 حرفًا.' };
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      return { ok: false, error: 'كلمة المرور طويلة جدًا.' };
    }
  }

  let enabled;
  if (body.enabled !== undefined && body.enabled !== null) {
    if (typeof body.enabled !== 'boolean') {
      return { ok: false, error: 'حالة تفعيل لوحة المدرسة يجب أن تكون قيمة منطقية (true أو false).' };
    }
    enabled = body.enabled;
  }

  if (mode === 'toggle' && enabled === undefined) {
    return { ok: false, error: 'يرجى تحديد حالة تفعيل لوحة المدرسة (enabled).' };
  }

  return {
    ok: true,
    data: { mode, username, password, enabled },
  };
}

function validateSchoolSelfUpdateInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'بيانات المدرسة غير صالحة.' };
  }

  const school_name = typeof body.school_name === 'string' ? body.school_name.trim() : '';
  const teacher_name = typeof body.teacher_name === 'string' ? body.teacher_name.trim() : '';
  const principal_name = typeof body.principal_name === 'string' ? body.principal_name.trim() : '';

  if (!school_name || school_name.length > 150) {
    return { ok: false, error: 'اسم المدرسة مطلوب (الحد الأقصى 150 حرفًا).' };
  }
  if (!teacher_name || teacher_name.length > 100) {
    return { ok: false, error: 'اسم المعلمة مطلوب (الحد الأقصى 100 حرف).' };
  }
  if (!principal_name || principal_name.length > 100) {
    return { ok: false, error: 'اسم مديرة المدرسة مطلوب (الحد الأقصى 100 حرف).' };
  }

  if (body.teacher_title !== undefined && body.teacher_title !== null && typeof body.teacher_title !== 'string') {
    return { ok: false, error: 'مسمى المنفّذة / المعلمة غير صالح.' };
  }
  const rawTeacherTitle = typeof body.teacher_title === 'string' ? body.teacher_title.trim() : '';
  if (rawTeacherTitle.length > 60) {
    return { ok: false, error: 'مسمى المنفّذة / المعلمة طويل جدًا (الحد الأقصى 60 حرفًا).' };
  }
  const teacher_title = rawTeacherTitle || 'المعلمة';

  if (body.principal_title !== undefined && body.principal_title !== null && typeof body.principal_title !== 'string') {
    return { ok: false, error: 'مسمى القيادة المدرسية غير صالح.' };
  }
  const rawPrincipalTitle = typeof body.principal_title === 'string' ? body.principal_title.trim() : '';
  if (rawPrincipalTitle.length > 60) {
    return { ok: false, error: 'مسمى القيادة المدرسية طويل جدًا (الحد الأقصى 60 حرفًا).' };
  }
  const principal_title = rawPrincipalTitle || 'مديرة المدرسة';

  const logoCheck = validateSchoolLogo(body.logo_data);
  if (!logoCheck.ok) return { ok: false, error: logoCheck.error };

  const customConfigCheck = validateCustomConfig(body.custom_config);
  if (!customConfigCheck.ok) return { ok: false, error: customConfigCheck.error };

  return {
    ok: true,
    data: {
      school_name,
      teacher_title,
      teacher_name,
      principal_title,
      principal_name,
      logo_data: logoCheck.value,
      custom_config: customConfigCheck.value,
    },
  };
}

function validateNewPassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    return { ok: false, error: 'كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل.' };
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return { ok: false, error: 'كلمة المرور الجديدة طويلة جدًا.' };
  }
  return { ok: true };
}

function normalizeArabicDigits(str) {
  return String(str ?? '')
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0));
}

function isSafeHttpUrl(raw) {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || /[\s\u0000-\u001F\u007F]/.test(trimmed) || !/^https?:\/\//i.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function sanitizeWhatsAppNumber(raw) {
  return normalizeArabicDigits(raw).replace(/\D/g, '');
}

function validateWhatsAppField(raw, fieldLabel) {
  if (raw !== undefined && raw !== null && typeof raw !== 'string') {
    return { ok: false, error: `${fieldLabel} غير صالح.` };
  }
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) return { ok: true, value: '' };
  const normalized = normalizeArabicDigits(trimmed);
  if (/[^0-9+\-\s()]/.test(normalized)) {
    return {
      ok: false,
      error: `${fieldLabel} غير صالح؛ يجب أن يحتوي على أرقام فقط مع رمز الدولة.`,
    };
  }
  const digits = normalized.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 20) {
    return {
      ok: false,
      error: `${fieldLabel} غير صالح (يجب أن يكون بين 7 و20 رقمًا مع رمز الدولة).`,
    };
  }
  return { ok: true, value: digits };
}

function validatePlatformSettingsInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'بيانات إعدادات المنصة غير صالحة.' };
  }

  const textFields = [
    'brand_name',
    'brand_subtitle',
    'whatsapp_1_label',
    'whatsapp_2_label',
    'whatsapp_message',
    'instagram_url',
    'twitter_url',
    'tiktok_url',
    'snapchat_url',
    'website_url',
  ];
  for (const key of textFields) {
    if (body[key] !== undefined && body[key] !== null && typeof body[key] !== 'string') {
      return { ok: false, error: 'بيانات إعدادات المنصة غير صالحة.' };
    }
  }

  const brand_name = typeof body.brand_name === 'string' ? body.brand_name.trim() : '';
  const brand_subtitle = typeof body.brand_subtitle === 'string' ? body.brand_subtitle.trim() : '';
  const whatsapp_1_label = typeof body.whatsapp_1_label === 'string' ? body.whatsapp_1_label.trim() : '';
  const whatsapp_2_label = typeof body.whatsapp_2_label === 'string' ? body.whatsapp_2_label.trim() : '';
  const whatsapp_message = typeof body.whatsapp_message === 'string' ? body.whatsapp_message.trim() : '';

  if (!brand_name || brand_name.length > 100) {
    return { ok: false, error: 'اسم المنصة مطلوب (الحد الأقصى 100 حرف).' };
  }
  if (brand_subtitle.length > 60) {
    return { ok: false, error: 'الاسم المختصر للمنصة طويل جدًا (الحد الأقصى 60 حرفًا).' };
  }
  if (whatsapp_1_label.length > 80 || whatsapp_2_label.length > 80) {
    return { ok: false, error: 'عنوان زر الواتساب طويل جدًا (الحد الأقصى 80 حرفًا).' };
  }

  const wa1Check = validateWhatsAppField(body.whatsapp_1_number, 'رقم واتساب ١');
  if (!wa1Check.ok) return { ok: false, error: wa1Check.error };

  const wa2Check = validateWhatsAppField(body.whatsapp_2_number, 'رقم واتساب ٢');
  if (!wa2Check.ok) return { ok: false, error: wa2Check.error };

  if (whatsapp_message.length > 500) {
    return { ok: false, error: 'رسالة الواتساب طويلة جدًا (الحد الأقصى 500 حرف).' };
  }

  const socialFields = [
    ['instagram_url', 'رابط إنستغرام'],
    ['twitter_url', 'رابط منصة X'],
    ['tiktok_url', 'رابط تيك توك'],
    ['snapchat_url', 'رابط سناب شات'],
    ['website_url', 'رابط الموقع الإلكتروني'],
  ];

  const socialData = {};
  for (const [key, label] of socialFields) {
    const val = typeof body[key] === 'string' ? body[key].trim() : '';
    if (val) {
      if (val.length > 300 || !isSafeHttpUrl(val)) {
        return {
          ok: false,
          error: `${label} غير صالح؛ يجب أن يبدأ بـ https:// أو http:// فقط.`,
        };
      }
    }
    socialData[key] = val;
  }

  return {
    ok: true,
    data: {
      brand_name,
      brand_subtitle,
      whatsapp_1_label,
      whatsapp_1_number: wa1Check.value,
      whatsapp_2_label,
      whatsapp_2_number: wa2Check.value,
      whatsapp_message,
      ...socialData,
    },
  };
}

// --- HTML Rendering (exact parity with src/render.js) ---

const WHATSAPP_SVG =
  '<svg class="upgrade-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
  '<path d="M20.5 11.8A8.5 8.5 0 0 1 7.9 19.3L3.5 20.5L4.7 16.2A8.5 8.5 0 1 1 20.5 11.8Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' +
  '<path d="M9.3 8.8C9.1 8.4 8.9 8.4 8.6 8.4H8.1C7.9 8.4 7.5 8.5 7.2 8.9C6.9 9.2 6.2 9.9 6.2 11.3C6.2 12.7 7.2 14.1 7.4 14.3C7.6 14.5 9.4 17.4 12.2 18.5C14.5 19.4 15 19.2 15.5 19.1C16 19 17.2 18.4 17.4 17.7C17.6 17 17.6 16.5 17.5 16.3C17.4 16.1 17.2 16 16.8 15.8C16.4 15.6 14.9 14.9 14.6 14.8C14.3 14.7 14.1 14.6 13.9 15C13.7 15.3 13.1 16 12.9 16.2C12.7 16.4 12.5 16.4 12.1 16.2C11.7 16 10.6 15.6 9.3 14.4C8.3 13.5 7.6 12.4 7.4 12C7.2 11.6 7.4 11.4 7.6 11.2C7.8 11 8 10.7 8.2 10.5C8.4 10.3 8.4 10.1 8.5 9.9C8.6 9.7 8.6 9.5 8.5 9.3C8.4 9.1 9.5 9.2 9.3 8.8Z" fill="currentColor"/>' +
  '</svg>';

const OWNER_LOCK_SVG =
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
  '<rect x="5" y="11" width="14" height="10" rx="2.2" stroke="currentColor" stroke-width="1.9"/>' +
  '<path d="M8 11V7.5A4 4 0 0 1 16 7.5V11" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' +
  '</svg>';

const VERSIONS_ICON_SVG =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
  '<path d="M12 3.5L20.5 8.2L12 12.9L3.5 8.2L12 3.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>' +
  '<path d="M3.5 12.6L12 17.3L20.5 12.6M3.5 16.6L12 21.3L20.5 16.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>' +
  '</svg>';

const STAT_ICONS = Object.freeze({
  visits:
    '<svg class="upgrade-stat-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<path d="M2.5 12C4.8 7.6 8.2 5.5 12 5.5C15.8 5.5 19.2 7.6 21.5 12C19.2 16.4 15.8 18.5 12 18.5C8.2 18.5 4.8 16.4 2.5 12Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>' +
    '<circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.4"/>' +
    '</svg>',
  schools:
    '<svg class="upgrade-stat-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<path d="M3.5 19.5H20.5M5.5 19.5V10L12 5L18.5 10V19.5M9.5 19.5V14.5H14.5V19.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M12 2.5V5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>' +
    '</svg>',
  replies:
    '<svg class="upgrade-stat-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<path d="M4.5 6.5H19.5V16.5H10.5L6.5 20V16.5H4.5V6.5Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>' +
    '<path d="M8.5 10.5H15.5M8.5 13.5H13" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>' +
    '</svg>',
  quizzes:
    '<svg class="upgrade-stat-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<circle cx="12" cy="9.5" r="5" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M9.5 14L8 20.5L12 18.5L16 20.5L14.5 14" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>' +
    '<path d="M12 7L12.8 8.7L14.6 8.9L13.3 10.1L13.6 11.9L12 11L10.4 11.9L10.7 10.1L9.4 8.9L11.2 8.7L12 7Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>' +
    '</svg>',
});

const SOCIAL_ICONS = Object.freeze({
  instagram:
    '<svg class="upgrade-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" stroke-width="1.8"/>' +
    '<circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="1.8"/>' +
    '<circle cx="17.4" cy="6.6" r="1.1" fill="currentColor"/>' +
    '</svg>',
  twitter:
    '<svg class="upgrade-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<path d="M4 4L10.7 12.9L4.2 20H6.4L11.7 14.2L16.1 20H20L13 10.7L19.1 4H16.9L12 9.4L7.9 4H4Z" fill="currentColor"/>' +
    '</svg>',
  telegram:
    '<svg class="upgrade-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<path d="M21.2 4.3L2.9 11.4C1.7 11.9 1.7 12.6 2.7 12.9L7.4 14.4L18.2 7.6C18.7 7.3 19.2 7.5 18.8 7.8L10 15.8L9.7 20.4C10.2 20.4 10.4 20.2 10.7 19.9L13 17.7L17.8 21.2C18.7 21.7 19.3 21.4 19.5 20.4L22.5 6.1C22.8 4.8 22 4 21.2 4.3Z" fill="currentColor"/>' +
    '</svg>',
  tiktok:
    '<svg class="upgrade-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<path d="M14.5 4V14.2A3.6 3.6 0 1 1 11.5 10.7V13.1A1.4 1.4 0 1 0 12.4 14.4V4H14.5ZM14.5 4C15.2 6.2 17 7.7 19.3 8V10.2C17.4 10.1 15.8 9.4 14.5 8.3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>',
  youtube:
    '<svg class="upgrade-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<rect x="2.5" y="5.5" width="19" height="13" rx="4" stroke="currentColor" stroke-width="1.8"/>' +
    '<path d="M10 9.2L15.6 12L10 14.8V9.2Z" fill="currentColor"/>' +
    '</svg>',
  snapchat:
    '<svg class="upgrade-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<path d="M12 3.5C8.9 3.5 7 5.7 7 8.8V10.5C6.4 10.5 5.8 10.8 5.8 11.4C5.8 12 6.5 12.2 7 12.4C6.8 14.2 5.4 15.6 3.8 16.1C4.5 16.9 5.9 17.2 6.9 17.4C7.2 18.2 7.5 18.8 8.3 18.8C9.2 18.8 10.2 19.6 12 19.6C13.8 19.6 14.8 18.8 15.7 18.8C16.5 18.8 16.8 18.2 17.1 17.4C18.1 17.2 19.5 16.9 20.2 16.1C18.6 15.6 17.2 14.2 17 12.4C17.5 12.2 18.2 12 18.2 11.4C18.2 10.8 17.6 10.5 17 10.5V8.8C17 5.7 15.1 3.5 12 3.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>' +
    '</svg>',
  website:
    '<svg class="upgrade-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.7"/>' +
    '<path d="M3.8 12H20.2M12 3.5C14.3 5.8 15.5 8.8 15.5 12C15.5 15.2 14.3 18.2 12 20.5C9.7 18.2 8.5 15.2 8.5 12C8.5 8.8 9.7 5.8 12 3.5Z" stroke="currentColor" stroke-width="1.5"/>' +
    '</svg>',
});

function buildWhatsAppHref(rawNumber, rawMessage) {
  const digits = sanitizeWhatsAppNumber(rawNumber);
  if (!digits) return '';
  const msg = typeof rawMessage === 'string' ? rawMessage.trim() : '';
  const base = `https://wa.me/${digits}`;
  return msg ? `${base}?text=${encodeURIComponent(msg)}` : base;
}

function buildPlatformBrandingTop(settings) {
  if (!settings) return '';
  return '';
}

function buildEntranceSchoolPlaqueHtml(school, { isRoot = false } = {}) {
  if (isRoot || !school) return '';
  const logoHtml = buildSchoolLogoHtml(school);
  const schoolName = escapeHtml(school.school_name);
  const teacherTitle = escapeHtml(school.teacher_title || 'المعلمة');
  const teacherName = escapeHtml(school.teacher_name);
  const principalTitle = escapeHtml(school.principal_title || 'مديرة المدرسة');
  const principalName = escapeHtml(school.principal_name);
  return (
    '<div class="entrance-school-plaque" aria-label="هوية المدرسة وفريق العمل">' +
    (logoHtml ? `<div class="entrance-school-logo">${logoHtml}</div>` : '') +
    `<div class="entrance-school-name">${schoolName}</div>` +
    '<div class="entrance-school-credits">' +
    `<span class="entrance-credit-item"><small>${teacherTitle}</small><b>${teacherName}</b></span>` +
    '<span class="entrance-credit-sep" aria-hidden="true">✦</span>' +
    `<span class="entrance-credit-item"><small>${principalTitle}</small><b>${principalName}</b></span>` +
    '</div>' +
    '</div>'
  );
}

function buildIdentityHeaderHtml(
  school,
  { isRoot = false, includeBranding = false, platformSettings = null, compact = false } = {}
) {
  const logoHtml = buildSchoolLogoHtml(school);
  const schoolName = escapeHtml(school.school_name);
  const teacherTitle = escapeHtml(school.teacher_title || 'المعلمة');
  const teacherName = escapeHtml(school.teacher_name);
  const principalTitle = escapeHtml(school.principal_title || 'مديرة المدرسة');
  const principalName = escapeHtml(school.principal_name);

  if (isRoot && includeBranding && platformSettings) {
    const brandName = escapeHtml(platformSettings.brand_name || 'منصة الترقية الإلكترونية');
    return (
      '<header class="top-identity-bar is-preview-bar" role="banner" aria-label="نسخة استعراضية">' +
      '<div class="top-identity-inner is-centered-preview">' +
      '<div class="preview-pill-group">' +
      '<span class="preview-mode-chip">نسخة استعراضية</span>' +
      '<div class="preview-brand-inline">' +
      `<div class="upgrade-logo-wrap is-sm" title="${brandName}">` +
      '<div class="upgrade-logo-inner">' +
      '<img class="upgrade-logo-img" src="/upgrade-logo.png" alt="شعار منصة الترقية الإلكترونية Upgrade">' +
      '</div></div>' +
      `<span>${brandName}</span>` +
      '</div>' +
      '</div>' +
      '</div>' +
      '</header>'
    );
  }

  if (compact) {
    return (
      '<header class="top-identity-bar is-school-compact" role="banner" aria-label="هوية المدرسة">' +
      '<div class="top-identity-inner is-centered-compact">' +
      '<div class="school-compact-info">' +
      logoHtml +
      '<div class="school-compact-text">' +
      `<strong class="school-title">${schoolName}</strong>` +
      `<span class="school-compact-credits">${teacherTitle}: ${teacherName} • ${principalTitle}: ${principalName}</span>` +
      '</div>' +
      '</div>' +
      '</div>' +
      '</header>'
    );
  }

  return (
    '<header class="school-header is-centered-crest" role="banner" aria-label="هوية المدرسة وفريق العمل">' +
    '<div class="school-crest-ornament" aria-hidden="true"><span>✦</span><em>مبادرة وطنية تفاعلية — الدرعية ١٤٤٨هـ</em><span>✦</span></div>' +
    '<div class="school-header-main">' +
    logoHtml +
    `<div class="school-title">${schoolName}</div>` +
    '</div>' +
    '<div class="school-crest-divider" aria-hidden="true"><span>◆</span></div>' +
    '<div class="school-people">' +
    `<div class="person"><small>${teacherTitle}</small><strong>${teacherName}</strong></div>` +
    `<div class="person"><small>${principalTitle}</small><strong>${principalName}</strong></div>` +
    '</div>' +
    '</header>'
  );
}

function buildPlatformBrandingFooter(settings, { showOwnerLink = false } = {}) {
  if (!settings) return '';
  const brandName = escapeHtml(settings.brand_name || 'منصة الترقية الإلكترونية');
  const brandSubtitle = typeof settings.brand_subtitle === 'string' ? settings.brand_subtitle.trim() : '';
  const copyrightSubtitle = escapeHtml(brandSubtitle || 'Upgrade');

  const waButtons = [];
  const wa1Href = buildWhatsAppHref(settings.whatsapp_1_number, settings.whatsapp_message);
  if (wa1Href) {
    const label1 = escapeHtml(settings.whatsapp_1_label || 'طلب عبر واتساب ١');
    waButtons.push(
      `<a class="upgrade-wa-btn" href="${escapeHtml(wa1Href)}" target="_blank" rel="noopener noreferrer">${WHATSAPP_SVG}<span>${label1}</span></a>`
    );
  }
  const wa2Href = buildWhatsAppHref(settings.whatsapp_2_number, settings.whatsapp_message);
  if (wa2Href) {
    const label2 = escapeHtml(settings.whatsapp_2_label || 'طلب عبر واتساب ٢');
    waButtons.push(
      `<a class="upgrade-wa-btn upgrade-wa-btn-alt" href="${escapeHtml(wa2Href)}" target="_blank" rel="noopener noreferrer">${WHATSAPP_SVG}<span>${label2}</span></a>`
    );
  }

  const isTelegram = (settings.twitter_url || '').includes('t.me');
  const isYouTube = (settings.snapchat_url || '').includes('youtu');
  const socialItems = [
    ['instagram_url', 'إنستغرام', SOCIAL_ICONS.instagram],
    ['tiktok_url', 'تيك توك', SOCIAL_ICONS.tiktok],
    ['twitter_url', isTelegram ? 'تيليجرام' : 'إكس (X)', isTelegram ? SOCIAL_ICONS.telegram : SOCIAL_ICONS.twitter],
    ['snapchat_url', isYouTube ? 'يوتيوب' : 'سناب شات', isYouTube ? SOCIAL_ICONS.youtube : SOCIAL_ICONS.snapchat],
    ['website_url', 'الموقع الرسمي', SOCIAL_ICONS.website],
  ];

  const socialLinks = [];
  for (const [key, label, icon] of socialItems) {
    const rawUrl = typeof settings[key] === 'string' ? settings[key].trim() : '';
    if (rawUrl && isSafeHttpUrl(rawUrl)) {
      socialLinks.push(
        `<a class="upgrade-social-pill" href="${escapeHtml(rawUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${icon}</a>`
      );
    }
  }

  const waSection = waButtons.length
    ? `<div class="upgrade-wa-actions">${waButtons.join('')}</div>`
    : '';
  const socialSection = socialLinks.length
    ? `<div class="upgrade-social-links">${socialLinks.join('')}</div>`
    : '';

  const ownerDotHtml = showOwnerLink
    ? `<a class="upgrade-owner-dot" href="/admin" aria-label="إدارة المالك" title="دخول المالك">${OWNER_LOCK_SVG}</a>`
    : '';

  const launchStatsHtml =
    '<div id="upgrade-launch-stats" class="upgrade-launch-stats" aria-label="إحصائيات المنصة العامة منذ الإطلاق">' +
    '<div class="upgrade-stats-title">✦ إحصائيات المنصة العامة منذ الإطلاق (إجمالي جميع النسخ) ✦</div>' +
    '<div class="upgrade-stats-grid">' +
    `<div class="upgrade-stat-item"><span class="upgrade-stat-icon" aria-hidden="true">${STAT_ICONS.visits}</span><strong class="upgrade-stat-val" id="stat-launch-visits">—</strong><span class="upgrade-stat-lbl">إجمالي الزوار منذ الإطلاق</span></div>` +
    `<div class="upgrade-stat-item"><span class="upgrade-stat-icon" aria-hidden="true">${STAT_ICONS.schools}</span><strong class="upgrade-stat-val" id="stat-launch-schools">—</strong><span class="upgrade-stat-lbl">المدارس والجهات المنضمّة</span></div>` +
    `<div class="upgrade-stat-item"><span class="upgrade-stat-icon" aria-hidden="true">${STAT_ICONS.replies}</span><strong class="upgrade-stat-val" id="stat-launch-replies">—</strong><span class="upgrade-stat-lbl">إجمالي المشاركات والبصمات</span></div>` +
    `<div class="upgrade-stat-item"><span class="upgrade-stat-icon" aria-hidden="true">${STAT_ICONS.quizzes}</span><strong class="upgrade-stat-val" id="stat-launch-quizzes">—</strong><span class="upgrade-stat-lbl">إتمامات التحدّي الوطني</span></div>` +
    '</div></div>';

  return (
    '<section class="upgrade-branding-footer" aria-label="طلب نسخة خاصة من المبادرة">' +
    '<div class="upgrade-order-card">' +
    '<div class="upgrade-card-eyebrow">' +
    `<span class="upgrade-logo-wrap" title="${brandName}">` +
    '<span class="upgrade-logo-inner">' +
    '<img class="upgrade-logo-img" src="/upgrade-logo.png" alt="شعار منصة الترقية الإلكترونية Upgrade">' +
    '</span></span>' +
    `<span class="upgrade-brand-name">${brandName}</span>` +
    '</div>' +
    '<h2>هل أعجبتكِ المبادرة؟ اطلبي نسختكِ الخاصة باسم مدرستكِ</h2>' +
    launchStatsHtml +
    waSection +
    socialSection +
    '<p class="upgrade-whitelabel-note">تُخصَّص النسخة برابط مستقل باسم مدرستكِ وشعارها وأسماء فريقها، وبإعدادات عرض مخصّصة دون ظهور شريط العرض الاستعراضي.</p>' +
    '<div class="upgrade-copyright-row">' +
    `<p class="upgrade-copyright">© منصة الترقية الإلكترونية — ${copyrightSubtitle} • جميع الحقوق محفوظة</p>` +
    ownerDotHtml +
    '</div>' +
    '</div>' +
    '</section>' +
    '<script>(function(){var box=document.getElementById(\'upgrade-launch-stats\');if(!box||box.dataset.loaded)return;box.dataset.loaded=\'1\';function ar(n){return String(n).replace(/\\d/g,function(d){return \'٠١٢٣٤٥٦٧٨٩\'[Number(d)]})}fetch(\'/api/public-stats\',{cache:\'no-store\'}).then(function(r){return r.ok?r.json():null}).then(function(d){if(!d)return;var map={\'stat-launch-visits\':d.totalVisits,\'stat-launch-schools\':d.totalSchools,\'stat-launch-replies\':d.totalReplies,\'stat-launch-quizzes\':d.totalQuizCompletions};Object.keys(map).forEach(function(id){var el=document.getElementById(id);if(el&&typeof map[id]===\'number\')el.textContent=ar(map[id])})}).catch(function(){})})();</script>'
  );
}

const PLATFORM_BRANDING_STYLES =
  '<style>' +
  '@keyframes upgradeHaloSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}' +
  'html.is-embedded .upgrade-branding-top,html.is-embedded .upgrade-branding-footer{display:none!important}' +
  '.top-identity-bar.is-preview-bar{overflow:visible!important}' +
  '.preview-bar-actions{display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end;flex-shrink:0}' +
  '.upgrade-branding-top{max-width:1200px;margin:10px auto 0;padding:0 12px;display:flex;justify-content:center}' +
  '.upgrade-top-badge{display:inline-flex;align-items:center;gap:10px;padding:7px 18px;border-radius:999px;background:linear-gradient(120deg,rgba(54,27,68,.9),rgba(30,14,42,.92));border:1px solid rgba(243,216,151,.55);box-shadow:0 8px 24px rgba(10,4,18,.42),inset 0 1px 0 rgba(255,239,198,.24);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:#fff5dc;font-size:14px;font-weight:700}' +
  '.upgrade-emblem{color:#f3d897;flex-shrink:0;filter:drop-shadow(0 0 6px rgba(243,216,151,.45))}' +
  '.upgrade-logo-wrap{position:relative;display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;padding:3px;border-radius:50%;overflow:hidden;isolation:isolate;flex-shrink:0;box-shadow:0 6px 20px rgba(10,4,18,.44),0 0 16px rgba(202,142,244,.34);transition:transform .3s cubic-bezier(.22,1,.36,1),box-shadow .3s ease}' +
  '.upgrade-logo-wrap::before{content:"";position:absolute;inset:-35%;background:conic-gradient(from 0deg,#f3d897,#c98be0,#7c4dff,#5de0e6,#ffd98e,#f3d897);z-index:-1}' +
  '@media(prefers-reduced-motion:no-preference){.upgrade-logo-wrap::before{animation:upgradeHaloSpin 4.5s linear infinite}}' +
  '.upgrade-logo-wrap:hover{transform:scale(1.1) rotate(-4deg);box-shadow:0 8px 26px rgba(10,4,18,.54),0 0 24px rgba(202,142,244,.62),0 0 14px rgba(243,216,151,.48)}' +
  '.upgrade-logo-wrap.is-sm{width:34px;height:34px;padding:2.5px;box-shadow:0 3px 12px rgba(10,4,18,.38),0 0 10px rgba(202,142,244,.28)}' +
  '.upgrade-logo-inner{position:relative;z-index:1;width:100%;height:100%;border-radius:50%;background:#fffaf2;display:flex;align-items:center;justify-content:center;overflow:hidden;padding:4px}' +
  '.upgrade-logo-wrap.is-sm .upgrade-logo-inner{padding:3px}' +
  '.upgrade-logo-img,.preview-brand-inline .upgrade-logo-wrap .upgrade-logo-img{width:100%!important;height:100%!important;display:block;object-fit:contain!important;background:transparent!important;padding:0!important;border-radius:0!important}' +
  '.upgrade-brand-name{letter-spacing:.2px;font-size:15px;font-weight:800;color:#fff4d8}' +
  '.upgrade-branding-footer{max-width:960px;margin:18px auto 12px;padding:0 16px}' +
  '.upgrade-order-card{position:relative;overflow:hidden;text-align:center;padding:34px 26px;border-radius:28px;border:1px solid rgba(243,216,151,.55);background:linear-gradient(145deg,rgba(68,36,84,.88),rgba(30,15,43,.94));backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:0 20px 50px rgba(10,4,18,.55),inset 0 1px 0 rgba(255,239,198,.22)}' +
  '.upgrade-order-card::before{content:"";position:absolute;top:0;inset-inline:0;height:2px;background:linear-gradient(90deg,transparent,rgba(243,216,151,.9),rgba(202,142,244,.7),rgba(243,216,151,.9),transparent);pointer-events:none}' +
  '.upgrade-card-eyebrow{display:inline-flex;align-items:center;gap:12px;padding:6px 10px 6px 18px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid rgba(243,216,151,.38);color:#f3d897;font-size:14px;font-weight:700;margin-bottom:16px}' +
  '.upgrade-order-card h2{margin:0 0 22px;font-family:\'Amiri\',Georgia,"Times New Roman",serif;font-size:clamp(24px,4vw,34px);line-height:1.5;color:#fff4d8}' +
  '.upgrade-launch-stats{margin:0 auto 24px;padding:18px 16px;border-radius:20px;border:1px solid rgba(243,216,151,.36);background:rgba(20,9,30,.58);box-shadow:inset 0 1px 0 rgba(255,239,198,.14)}' +
  '.upgrade-stats-title{font-size:13.5px;font-weight:800;color:#f3d897;letter-spacing:.3px;margin-bottom:14px}' +
  '.upgrade-stats-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}' +
  '.upgrade-stat-item{padding:12px 8px;border-radius:14px;border:1px solid rgba(232,199,134,.28);background:rgba(255,255,255,.04);display:flex;flex-direction:column;align-items:center;gap:4px}' +
  '.upgrade-stat-icon{display:inline-flex;align-items:center;justify-content:center;color:#f3d897;line-height:1}' +
  '.upgrade-stat-val{font-family:\'Amiri\',Georgia,"Times New Roman",serif;font-size:clamp(22px,3.2vw,30px);font-weight:700;color:#fff4d8;line-height:1.15}' +
  '.upgrade-stat-lbl{font-size:12px;color:#dfd0e6;line-height:1.45}' +
  '.upgrade-wa-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:12px;margin-bottom:18px}' +
  '.upgrade-wa-btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:44px;padding:13px 26px;border-radius:999px;text-decoration:none;font-weight:800;font-size:16px;background:linear-gradient(120deg,#f3d897,#c99a54);color:#251329;border:1px solid rgba(255,240,198,.6);box-shadow:0 8px 24px rgba(12,5,20,.45);transition:transform .24s cubic-bezier(.22,1,.36,1),box-shadow .24s ease}' +
  '.upgrade-wa-btn:hover{transform:translateY(-3px);box-shadow:0 12px 28px rgba(12,5,20,.58),0 0 20px rgba(243,216,151,.36)}' +
  '.upgrade-wa-btn-alt{background:linear-gradient(120deg,#5b3374,#3a1e4d);color:#fff4d8;border:1px solid rgba(243,216,151,.65)}' +
  '.upgrade-wa-btn-alt:hover{box-shadow:0 12px 28px rgba(12,5,20,.58),0 0 20px rgba(202,142,244,.32)}' +
  '.upgrade-icon{flex-shrink:0}' +
  '.upgrade-social-links{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin:8px 0 18px}' +
  '.upgrade-social-pill{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;padding:0;border-radius:50%;text-decoration:none;color:#f7e2b0;background:rgba(255,255,255,.06);border:1px solid rgba(232,199,134,.42);transition:transform .22s ease,border-color .22s ease,background .22s ease}' +
  '.upgrade-social-pill:hover{transform:translateY(-2px);border-color:#f3d897;background:rgba(243,216,151,.14)}' +
  '.upgrade-whitelabel-note{margin:10px auto 0;max-width:560px;font-size:14px;color:#decce6;padding-top:14px;border-top:1px solid rgba(216,186,118,.24)}' +
  '.upgrade-copyright{margin:8px auto 0;font-size:12.5px;color:#c9b4d4;opacity:.88}' +
  '.upgrade-owner-dot{position:absolute;bottom:12px;left:14px;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;opacity:.22;color:#f3d897;text-decoration:none;transition:opacity .2s}' +
  '.upgrade-owner-dot:hover,.upgrade-owner-dot:focus-visible{opacity:.75;outline:none}' +
  '.upgrade-owner-top{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;opacity:.42;color:#f3d897;text-decoration:none;border:1px solid rgba(243,216,151,.25);background:rgba(255,255,255,.04);transition:opacity .2s,background .2s,border-color .2s;flex-shrink:0}' +
  '.upgrade-owner-top:hover,.upgrade-owner-top:focus-visible{opacity:1;background:rgba(243,216,151,.16);border-color:rgba(243,216,151,.65);outline:none}' +
  '@media(max-width:650px){.upgrade-stats-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
  '@media(max-width:640px){.top-identity-bar.is-preview-bar .top-identity-inner{justify-content:center;gap:8px;padding:7px 12px}.top-identity-bar.is-preview-bar .preview-pill-group{justify-content:center;flex:0 1 auto}}' +
  '@media(max-width:600px){.upgrade-order-card{padding:26px 16px;border-radius:22px}.upgrade-wa-btn{width:100%}}' +
  '@media(prefers-reduced-motion:reduce){.upgrade-logo-wrap,.upgrade-logo-wrap::before,.upgrade-wa-btn,.upgrade-social-pill,.upgrade-owner-dot{animation:none!important;transition:none!important}.upgrade-logo-wrap:hover{transform:none!important}}' +
  '@media print{.upgrade-branding-top,.upgrade-branding-footer{display:none!important}}@media print{.upgrade-owner-dot{display:none!important}}' +
  'body[data-theme-version="v3_creative"] .top-identity-bar.is-preview-bar{background:rgba(26,12,50,.88)!important;backdrop-filter:blur(16px) saturate(1.2)!important;-webkit-backdrop-filter:blur(16px) saturate(1.2)!important;border-bottom:1px solid rgba(245,216,142,.24)!important;box-shadow:0 8px 28px rgba(18,8,38,.36)!important;color:#FFF8E9!important}' +
  'body[data-theme-version="v3_creative"] .top-identity-bar.is-preview-bar .preview-mode-chip{background:linear-gradient(120deg,#F5D88E,#D9A43B)!important;color:#1E0F38!important;border:1px solid rgba(255,244,214,.5)!important;border-radius:999px!important;font-weight:800}' +
  'body[data-theme-version="v3_creative"] .top-identity-bar.is-preview-bar .preview-brand-inline,body[data-theme-version="v3_creative"] .top-identity-bar.is-preview-bar .preview-brand-inline span{color:#FFF8E9!important}' +
  'body[data-theme-version="v3_creative"] .upgrade-logo-wrap{box-shadow:0 4px 16px rgba(30,15,56,.16),0 0 12px rgba(217,164,59,.24)}' +
  'body[data-theme-version="v3_creative"] .upgrade-branding-footer{position:relative;z-index:2;margin:28px auto 18px}' +
  'body[data-theme-version="v3_creative"] .upgrade-order-card{background:linear-gradient(135deg,rgba(45,22,82,.92),rgba(24,11,46,.95));backdrop-filter:blur(20px) saturate(1.2);-webkit-backdrop-filter:blur(20px) saturate(1.2);border:1px solid rgba(245,216,142,.46);border-radius:26px;box-shadow:0 28px 64px rgba(18,8,38,.48),inset 0 1px 0 rgba(255,244,214,.18);padding-top:40px}' +
  '@media(max-width:600px){body[data-theme-version="v3_creative"] .upgrade-order-card{padding-top:32px;border-radius:22px}}' +
  'body[data-theme-version="v3_creative"] .upgrade-order-card::before{height:1.5px;background:linear-gradient(90deg,transparent,rgba(245,216,142,.88),rgba(155,107,242,.55),rgba(245,216,142,.88),transparent)}' +
  'body[data-theme-version="v3_creative"] .upgrade-card-eyebrow{display:inline-flex;align-items:center;justify-content:center;gap:12px;padding:7px 18px;margin:4px auto 20px;border-radius:999px;background:rgba(255,255,255,.07);border-color:rgba(245,216,142,.42);color:#F5D88E}' +
  'body[data-theme-version="v3_creative"] .upgrade-brand-name{color:#FFFFFF;line-height:1.25}' +
  'body[data-theme-version="v3_creative"] .upgrade-order-card h2{color:#FFFFFF;text-shadow:0 2px 18px rgba(245,216,142,.2)}' +
  'body[data-theme-version="v3_creative"] .upgrade-launch-stats{background:rgba(21,10,40,.58);border:1px solid rgba(245,216,142,.3);border-radius:22px;box-shadow:inset 0 1px 0 rgba(255,244,214,.12)}' +
  'body[data-theme-version="v3_creative"] .upgrade-stats-title{color:#F5D88E}' +
  'body[data-theme-version="v3_creative"] .upgrade-stat-item{background:rgba(255,255,255,.06);border:1px solid rgba(245,216,142,.28);border-radius:18px;box-shadow:0 8px 22px rgba(18,8,38,.26)}' +
  'body[data-theme-version="v3_creative"] .upgrade-stat-icon{color:#F5D88E}' +
  'body[data-theme-version="v3_creative"] .upgrade-stat-val{color:#F5D88E}' +
  'body[data-theme-version="v3_creative"] .upgrade-stat-lbl{color:#EFEAF8}' +
  'body[data-theme-version="v3_creative"] .upgrade-wa-btn{background:linear-gradient(120deg,#F5D88E,#D9A43B);color:#1E0F38;border-color:rgba(255,244,214,.62);border-radius:999px;box-shadow:0 12px 28px rgba(18,8,38,.42),0 0 20px rgba(245,216,142,.26)}' +
  'body[data-theme-version="v3_creative"] .upgrade-wa-btn:hover{box-shadow:0 16px 34px rgba(18,8,38,.52),0 0 26px rgba(245,216,142,.42)}' +
  'body[data-theme-version="v3_creative"] .upgrade-wa-btn-alt{background:rgba(45,22,82,.72);color:#F5D88E;border:1px solid rgba(245,216,142,.56);border-radius:999px;box-shadow:0 10px 26px rgba(18,8,38,.36)}' +
  'body[data-theme-version="v3_creative"] .upgrade-wa-btn-alt:hover{background:rgba(245,216,142,.15);color:#FFFFFF;border-color:#F5D88E;box-shadow:0 14px 32px rgba(18,8,38,.46)}' +
  'body[data-theme-version="v3_creative"] .upgrade-social-pill{background:rgba(255,255,255,.07);color:#F5D88E;border-color:rgba(245,216,142,.36);border-radius:50%;box-shadow:0 6px 16px rgba(18,8,38,.28)}' +
  'body[data-theme-version="v3_creative"] .upgrade-social-pill:hover{background:linear-gradient(120deg,#F5D88E,#D9A43B);color:#1E0F38;border-color:#F5D88E}' +
  'body[data-theme-version="v3_creative"] .upgrade-whitelabel-note{color:#E5DCF2;border-top-color:rgba(245,216,142,.24)}' +
  'body[data-theme-version="v3_creative"] .upgrade-copyright-row{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px;margin:10px auto 0}' +
  'body[data-theme-version="v3_creative"] .upgrade-copyright{margin:0;color:#CFC3E2;opacity:.92}' +
  'body[data-theme-version="v3_creative"] .upgrade-owner-dot{position:static;bottom:auto;left:auto;width:22px;height:22px;border-radius:999px;color:rgba(245,216,142,.68);opacity:.45;border:1px solid transparent;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);flex-shrink:0;transition:opacity .2s ease,color .2s ease,background .2s ease,border-color .2s ease}' +
  'body[data-theme-version="v3_creative"] .upgrade-owner-dot:hover,body[data-theme-version="v3_creative"] .upgrade-owner-dot:focus-visible{opacity:.96;color:#F5D88E;background:rgba(245,216,142,.15);border-color:rgba(245,216,142,.52)}' +
  '</style>';

const DEFAULT_HERO_TITLE_HTML = 'جنيه يروي <br>مجد وطن';
const DEFAULT_HERO_SUBTITLE = 'سرُّ الذهب البنفسجي.. وحكاية ثلاثة قرون';
const DEFAULT_TICKER_TEXT = '✦ ١١٣٩هـ تأسيس الدولة السعودية ✦ ١٤٤٨هـ سُكّ في الدرعية ✦ جنيهان ذهبيان بوزن ٨ غرامات ✦ ٣٠٠ عام من المجد ✦';
const DEFAULT_CERT_TITLE = 'شهادة فخر واعتزاز';
const DEFAULT_CERT_APPRECIATION = 'تقديرًا لمشاركتها الجميلة واعتزازها بوطنها الغالي';
const DEFAULT_FOOTER_NOTE = 'صُنع بحب لوطنٍ نفخر به';

function buildWelcomeNoteHtml(cfg) {
  if (!cfg.welcome_note) return '';
  return `<div class="school-welcome-note"><span>✦</span><p>${escapeHtml(cfg.welcome_note)}</p></div>`;
}

function buildCustomSectionsHtml(cfg, position) {
  const list = Array.isArray(cfg.custom_sections)
    ? cfg.custom_sections.filter((s) => (s.position || 'top') === position)
    : [];
  if (!list.length) return '';
  return list
    .map((sec) => {
      const badgeHtml = sec.badge
        ? `<div class="custom-school-badge">${escapeHtml(sec.badge)}</div>`
        : '';
      const bodyHtml = escapeHtml(sec.body).replace(/\r?\n/g, '<br>');
      return (
        '<section class="wrap custom-school-section">' +
        '<div class="custom-school-card">' +
        badgeHtml +
        `<h2>${escapeHtml(sec.title)}</h2>` +
        `<p>${bodyHtml}</p>` +
        '</div></section>'
      );
    })
    .join('');
}

function buildCustomVisibilityStyles(cfg) {
  const rules = [];
  if (!cfg.show_ticker) {
    rules.push('.ticker{display:none!important}');
  }
  if (!cfg.show_journey_nav) {
    rules.push('.journey-nav{display:none!important}');
  }
  if (!cfg.show_leadership) {
    rules.push('#leadership,.journey-nav-pill[href="#leadership"],.world-landmarks a[href="#leadership"]{display:none!important}');
  }
  if (!cfg.show_theater || (!cfg.show_film_1 && !cfg.show_film_2 && !cfg.show_film_3)) {
    rules.push('#theater,.journey-nav-pill[href="#theater"],.world-landmarks a[href="#theater"]{display:none!important}');
  }
  if (!cfg.show_film_1) {
    rules.push('.film-slide[data-film-index="0"],.film-dot[data-slide="0"]{display:none!important}');
  }
  if (!cfg.show_film_2) {
    rules.push('.film-slide[data-film-index="1"],.film-dot[data-slide="1"]{display:none!important}');
  }
  if (!cfg.show_film_3) {
    rules.push('.film-slide[data-film-index="2"],.film-dot[data-slide="2"]{display:none!important}');
  }
  if (!cfg.show_coin_museum) {
    rules.push('#coin-museum,#coin-museum+.section-jewel,.journey-nav-pill[href="#coin-museum"],.world-landmarks a[href="#coin-museum"]{display:none!important}');
  }
  if (!cfg.show_balance_lab) {
    rules.push('.balance-lab{display:none!important}');
  }
  if (!cfg.show_stories) {
    rules.push('#stories,#stories+.section-jewel,.journey-nav-pill[href="#stories"],.world-landmarks a[href="#stories"]{display:none!important}');
  }
  if (!cfg.show_station_1) {
    rules.push('.station-discover{display:none!important}');
  }
  if (!cfg.show_station_2) {
    rules.push('.station-link{display:none!important}');
  }
  if (!cfg.show_station_1 && !cfg.show_station_2) {
    rules.push('#stations,#stations+.section-jewel,.journey-nav-pill[href="#stations"],.world-landmarks a[href="#stations"]{display:none!important}');
  }
  if (!cfg.show_impact) {
    rules.push('#impact,#impact+.section-jewel,.journey-nav-pill[href="#impact"]{display:none!important}');
  }
  if (!cfg.show_share) {
    rules.push('#share,.share-intro,.journey-nav-pill[href="#share"]{display:none!important}');
  }
  if (!cfg.show_responses_link) {
    rules.push('.responses-link{display:none!important}');
  }
  if (!cfg.show_share && !cfg.show_responses_link) {
    rules.push('.participation-section,#participation,.journey-nav-pill[href="#participation"],.world-landmarks a[href="#participation"]{display:none!important}');
  }
  if (!cfg.allow_photo_upload) {
    rules.push('.photo-upload-box{display:none!important}');
  }
  if (!cfg.allow_audio || cfg.audio_mode === 'off') {
    rules.push('.audio-toggle{display:none!important}');
  }
  return rules.length ? `<style id="school-custom-visibility">${rules.join('')}</style>` : '';
}

function buildSchoolLogoHtml(school) {
  const logo = typeof school?.logo_data === 'string' ? school.logo_data.trim() : '';
  if (!logo || !REPLY_IMAGE_REGEX.test(logo)) return '';
  return `<div class="school-logo-medallion"><img src="${escapeHtml(logo)}" alt="شعار المدرسة"></div>`;
}

function buildSchoolManageDotHtml(school) {
  if (!school || !school.slug || school.slug === SHOWCASE_SLUG) return '';
  if (school.manager_enabled === false || Number(school.manager_enabled) === 0) return '';
  const manageHref = `/s/${encodeURIComponent(school.slug)}/manage`;
  return (
    '<style>' +
    'footer,footer.footer{position:relative}' +
    '.school-manage-dot{position:absolute;top:10px;inset-inline-end:14px;width:28px;height:28px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;color:rgba(243,216,151,.82);background:transparent;border:1px solid transparent;text-decoration:none;opacity:.24;transition:opacity .2s ease,background .2s ease,border-color .2s ease,color .2s ease;z-index:5}' +
    '.school-manage-dot:hover,.school-manage-dot:focus-visible{opacity:.85;background:rgba(243,216,151,.14);border-color:rgba(243,216,151,.36);color:#fff2cc;outline:none}' +
    'body[data-theme-version="v3_creative"] .school-manage-dot{color:rgba(245,216,142,.52);background:rgba(30,15,56,.48);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-color:rgba(245,216,142,.24);border-radius:999px;opacity:.78}' +
    'body[data-theme-version="v3_creative"] .school-manage-dot:hover,body[data-theme-version="v3_creative"] .school-manage-dot:focus-visible{opacity:1;color:#F5D88E;background:rgba(245,216,142,.16);border-color:rgba(245,216,142,.6)}' +
    '@media print{.school-manage-dot{display:none!important}}' +
    '</style>' +
    `<a class="school-manage-dot" href="${escapeHtml(manageHref)}" aria-label="دخول إدارة المدرسة" title="لوحة إدارة المدرسة">${OWNER_LOCK_SVG}</a>`
  );
}

function buildFloatingVersionSwitcherHtml(
  activeVersion,
  basePath,
  { showSwitcher = true, visibleVersions = null } = {}
) {
  if (!showSwitcher) return '';
  const allItems = [
    ['v3_creative', 'النسخة ٣ — الإصدار الإبداعي الملكي (المعتمد)'],
    ['v2_diriyah_gate', 'النسخة ٢ — بوابة الدرعية الفاخرة'],
    ['v1_original', 'النسخة ١ — الإصدار الأصلي الأول'],
  ];
  const allowedSet = Array.isArray(visibleVersions) ? new Set(visibleVersions) : null;
  const items = allowedSet ? allItems.filter(([id]) => allowedSet.has(id)) : allItems;
  if (!items.length) return '';
  const linksHtml = items
    .map(([id, label]) => {
      const isCurrent = activeVersion === id;
      const href = `${basePath}?preview_version=${id}`;
      return `<a class="fv-opt${isCurrent ? ' is-cur' : ''}" href="${escapeHtml(href)}"><span>${label}</span>${isCurrent ? '<b>✓</b>' : ''}</a>`;
    })
    .join('');
  return (
    '<style>' +
    'html.is-embedded .fv-switcher{display:none!important}' +
    '@media print{.fv-switcher{display:none!important}}' +
    '.fv-switcher{position:fixed;bottom:max(16px,env(safe-area-inset-bottom));inset-inline-end:16px;display:inline-flex;align-items:center;z-index:12500;font-family:\'Alexandria\',\'Tajawal\',Tahoma,sans-serif;direction:rtl}' +
    '.fv-fab{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:8px 15px;border-radius:999px;border:1px solid rgba(243,216,151,.56);background:rgba(32,14,48,.92);color:#fae8be;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-shadow:0 10px 28px rgba(8,3,16,.58),0 0 18px rgba(243,216,151,.16);transition:transform .24s cubic-bezier(.22,1,.36,1),border-color .2s ease,background .2s ease,box-shadow .24s ease}' +
    '.fv-fab:hover,.fv-fab:focus-visible{transform:translateY(-2px);border-color:#fff0c6;background:rgba(52,24,74,.96);box-shadow:0 0 0 3px rgba(243,216,151,.34),0 14px 32px rgba(8,3,16,.66),0 0 22px rgba(243,216,151,.28);outline:none}' +
    '.fv-fab:active{transform:scale(.97)}' +
    '.fv-pop{position:absolute;bottom:calc(100% + 10px);top:auto;inset-inline-end:0;width:272px;max-width:calc(100vw - 28px);padding:10px;border-radius:18px;border:1px solid rgba(243,216,151,.54);background:rgba(24,11,36,.97);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 18px 44px rgba(8,3,15,.76);display:flex;flex-direction:column;gap:6px;z-index:12510;opacity:1;transform:translateY(0) scale(1);transform-origin:bottom left;transition:opacity .2s cubic-bezier(.22,1,.36,1),transform .24s cubic-bezier(.22,1,.36,1)}' +
    '@starting-style{.fv-pop:not([hidden]){opacity:0;transform:translateY(8px) scale(.97)}}' +
    '.fv-pop[hidden]{display:none!important}' +
    '.fv-head{font-size:11.5px;font-weight:700;color:#e6cb8e;padding:2px 6px 5px;border-bottom:1px solid rgba(243,216,151,.22)}' +
    '.fv-opt{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px;padding:7px 10px;border-radius:10px;text-decoration:none;color:#f4e9fa;font-size:12.5px;font-weight:600;border:1px solid transparent;transition:background .16s ease,border-color .16s ease}' +
    '.fv-opt:hover,.fv-opt:focus-visible{background:rgba(243,216,151,.14);border-color:rgba(243,216,151,.48);outline:none}' +
    '.fv-opt.is-cur{background:linear-gradient(120deg,rgba(243,216,151,.24),rgba(187,144,81,.16));border-color:rgba(243,216,151,.65);color:#fff6df;font-weight:800}' +
    '.fv-opt b{color:#f3d897;font-size:13px}' +
    '@media(max-width:640px){.fv-switcher{bottom:max(12px,env(safe-area-inset-bottom));inset-inline-end:12px}.fv-fab{min-height:44px;padding:7px 14px;font-size:12px}}' +
    'body[data-theme-version="v3_creative"] .fv-fab{height:36px;min-height:36px;padding:0 13px;font-size:12px;background:rgba(24,11,44,.76);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid rgba(245,216,142,.42);border-radius:999px;color:#F5D88E;box-shadow:0 10px 26px rgba(10,4,24,.38),inset 0 1px 0 rgba(255,244,214,.14)}' +
    'body[data-theme-version="v3_creative"] .fv-fab:hover,body[data-theme-version="v3_creative"] .fv-fab:focus-visible{background:linear-gradient(120deg,#F5D88E,#D9A43B);border-color:#F5D88E;color:#1E0F38;box-shadow:0 0 0 3px rgba(245,216,142,.34),0 14px 32px rgba(18,8,38,.48)}' +
    'body[data-theme-version="v3_creative"] .fv-pop{background:rgba(29,14,54,.96);backdrop-filter:blur(18px) saturate(1.2);-webkit-backdrop-filter:blur(18px) saturate(1.2);border:1px solid rgba(245,216,142,.46);border-radius:20px;box-shadow:0 24px 54px rgba(18,8,38,.56)}' +
    'body[data-theme-version="v3_creative"] .fv-head{color:#F5D88E;border-bottom-color:rgba(245,216,142,.24)}' +
    'body[data-theme-version="v3_creative"] .fv-opt{border-radius:12px;color:#EFEAF8}' +
    'body[data-theme-version="v3_creative"] .fv-opt:hover,body[data-theme-version="v3_creative"] .fv-opt:focus-visible{background:rgba(245,216,142,.14);border-color:rgba(245,216,142,.44);color:#FFFFFF}' +
    'body[data-theme-version="v3_creative"] .fv-opt.is-cur{background:linear-gradient(120deg,rgba(245,216,142,.22),rgba(155,107,242,.18));border-color:#F5D88E;color:#FFFFFF;font-weight:800}' +
    'body[data-theme-version="v3_creative"] .fv-opt b{color:#F5D88E}' +
    '@media(max-width:768px){body[data-theme-version="v3_creative"] .fv-switcher{bottom:max(10px,env(safe-area-inset-bottom));inset-inline-end:10px}body[data-theme-version="v3_creative"] .fv-fab{height:36px;min-height:36px;padding:0 11px;font-size:11.5px;gap:5px}}' +
    '@media(prefers-reduced-motion:reduce){.fv-fab,.fv-pop,.fv-opt{transition:none}.fv-fab:hover,.fv-fab:active{transform:none}}' +
    '</style>' +
    '<div class="fv-switcher is-floating-bottom" id="floatingVersionSwitcher">' +
    `<button type="button" class="fv-fab" id="fvFab" aria-expanded="false" aria-controls="fvPop">${VERSIONS_ICON_SVG}<span>الإصدارات</span></button>` +
    '<div class="fv-pop" id="fvPop" hidden role="menu" aria-label="اختيار إصدار العرض">' +
    '<div class="fv-head">✦ جرّبي عرض الإصدارات</div>' +
    linksHtml +
    '</div>' +
    '</div>' +
    '<script>(function(){var b=document.getElementById(\'fvFab\'),p=document.getElementById(\'fvPop\');if(!b||!p)return;b.addEventListener(\'click\',function(e){e.stopPropagation();var o=p.hidden;p.hidden=!o;b.setAttribute(\'aria-expanded\',String(o))});document.addEventListener(\'click\',function(e){if(!p.hidden&&!p.contains(e.target)&&e.target!==b){p.hidden=true;b.setAttribute(\'aria-expanded\',\'false\')}});document.addEventListener(\'keydown\',function(e){if(e.key===\'Escape\'&&!p.hidden){p.hidden=true;b.setAttribute(\'aria-expanded\',\'false\')}})})();</script>'
  );
}

function renderInitiative(school, { isRoot = false, includeBranding = false, platformSettings = null, origin = '', themeVersionOverride = '' } = {}) {
  const repliesUrl = isRoot ? '/responses' : `/s/${encodeURIComponent(school.slug)}/responses`;
  const quizUrl = isRoot ? '/quiz' : `/s/${encodeURIComponent(school.slug)}/quiz`;
  const apiRepliesUrl = isRoot ? '/api/replies' : `/api/s/${encodeURIComponent(school.slug)}/replies`;
  const apiImpactUrl = isRoot ? '/api/impact' : `/api/s/${encodeURIComponent(school.slug)}/impact`;
  const ogImageUrl = origin && origin.startsWith('https://') ? `${origin}/og-banner.jpg?v=3` : '/og-banner.jpg?v=3';
  const hasBranding = Boolean(includeBranding && platformSettings);
  const brandingStyles = hasBranding ? PLATFORM_BRANDING_STYLES : '';
  const brandingTop = hasBranding ? buildPlatformBrandingTop(platformSettings) : '';
  const brandingFooter = hasBranding
    ? buildPlatformBrandingFooter(platformSettings, { showOwnerLink: Boolean(isRoot) })
    : '';
  const schoolLogoHtml = buildSchoolLogoHtml(school);
  const cfg = parseCustomConfig(school && school.custom_config);
  const rawThemeVersion =
    typeof themeVersionOverride === 'string' && ALLOWED_THEME_VERSIONS.includes(themeVersionOverride)
      ? themeVersionOverride
      : (cfg.theme_version || 'v3_creative');
  const effectiveThemeVersion = normalizeThemeVersion(rawThemeVersion);
  const activeTemplate =
    effectiveThemeVersion === 'v1_original'
      ? initiativeV1Template
      : effectiveThemeVersion === 'v2_diriyah_gate'
        ? initiativeV2GateTemplate
        : initiativeTemplate;
  const effectiveAudioMode = cfg.allow_audio === false ? 'off' : (cfg.audio_mode || 'full');
  const switcherBasePath = isRoot ? '/' : `/s/${encodeURIComponent(school.slug)}`;
  const showVersionSwitcher = cfg.show_version_switcher !== false;
  const visibleThemeVersions = Array.isArray(cfg.visible_theme_versions) ? cfg.visible_theme_versions : null;
  const identityHeader = buildIdentityHeaderHtml(school, {
    isRoot,
    includeBranding: hasBranding,
    platformSettings,
    compact: false,
    versionSwitcherHtml: '',
  });

  const replacements = {
    '{{SCHOOL_NAME}}': escapeHtml(school.school_name),
    '{{SCHOOL_SLUG}}': escapeHtml(school.slug || (isRoot ? '__showcase__' : '')),
    '{{IS_DEMO}}': isRoot ? 'true' : 'false',
    '{{GALLERY_MODE}}': escapeHtml(cfg.gallery_mode || 'choice'),
    '{{THEME_VERSION}}': escapeHtml(effectiveThemeVersion),
    '{{IDENTITY_HEADER_HTML}}': identityHeader,
    '{{ENTRANCE_SCHOOL_PLAQUE_HTML}}': buildEntranceSchoolPlaqueHtml(school, { isRoot }),
    '{{TEACHER_TITLE}}': escapeHtml(school.teacher_title || 'المعلمة'),
    '{{TEACHER_NAME}}': escapeHtml(school.teacher_name),
    '{{PRINCIPAL_TITLE}}': escapeHtml(school.principal_title || 'مديرة المدرسة'),
    '{{PRINCIPAL_NAME}}': escapeHtml(school.principal_name),
    '{{SCHOOL_LOGO_HTML}}': schoolLogoHtml,
    '{{HERO_TITLE_HTML}}': cfg.hero_title ? escapeHtml(cfg.hero_title) : DEFAULT_HERO_TITLE_HTML,
    '{{HERO_SUBTITLE}}': escapeHtml(cfg.event_subtitle || (effectiveThemeVersion === 'v3_creative' ? 'كيف يصبح الذهب بنفسجيًا؟' : DEFAULT_HERO_SUBTITLE)),
    '{{TICKER_TEXT}}': escapeHtml(cfg.ticker_text || (effectiveThemeVersion === 'v3_creative' ? '' : DEFAULT_TICKER_TEXT)),
    '{{WELCOME_NOTE_HTML}}': buildWelcomeNoteHtml(cfg),
    '{{CUSTOM_SECTIONS_TOP}}': buildCustomSectionsHtml(cfg, 'top'),
    '{{CUSTOM_SECTIONS_BOTTOM}}': buildCustomSectionsHtml(cfg, 'bottom'),
    '{{CERT_TITLE}}': escapeHtml(cfg.cert_title || DEFAULT_CERT_TITLE),
    '{{CERT_APPRECIATION_TEXT}}': escapeHtml(cfg.cert_text || DEFAULT_CERT_APPRECIATION),
    '{{FOOTER_NOTE}}': escapeHtml(cfg.footer_note || DEFAULT_FOOTER_NOTE),
    '{{CUSTOM_VISIBILITY_STYLES}}': buildCustomVisibilityStyles(cfg),
    '{{ALLOW_AUDIO}}': effectiveAudioMode !== 'off' ? 'true' : 'false',
    '{{AUDIO_MODE}}': effectiveAudioMode,
    '{{MUTE_VIDEOS}}': cfg.mute_videos ? 'true' : 'false',
    '{{REPLIES_URL}}': repliesUrl,
    '{{QUIZ_URL}}': quizUrl,
    '{{API_REPLIES_URL}}': apiRepliesUrl,
    '{{API_IMPACT_URL}}': apiImpactUrl,
    '{{OG_IMAGE_URL}}': escapeHtml(ogImageUrl),
    '{{PLATFORM_BRANDING_STYLES}}': brandingStyles,
    '{{PLATFORM_BRANDING_TOP}}': brandingTop,
    '{{PLATFORM_BRANDING_FOOTER}}': brandingFooter,
  };

  let rendered = activeTemplate.replace(
    /\{\{(?:SCHOOL_NAME|SCHOOL_SLUG|IS_DEMO|GALLERY_MODE|THEME_VERSION|IDENTITY_HEADER_HTML|ENTRANCE_SCHOOL_PLAQUE_HTML|TEACHER_TITLE|TEACHER_NAME|PRINCIPAL_TITLE|PRINCIPAL_NAME|SCHOOL_LOGO_HTML|HERO_TITLE_HTML|HERO_SUBTITLE|TICKER_TEXT|WELCOME_NOTE_HTML|CUSTOM_SECTIONS_TOP|CUSTOM_SECTIONS_BOTTOM|CERT_TITLE|CERT_APPRECIATION_TEXT|FOOTER_NOTE|CUSTOM_VISIBILITY_STYLES|ALLOW_AUDIO|AUDIO_MODE|MUTE_VIDEOS|REPLIES_URL|QUIZ_URL|API_REPLIES_URL|API_IMPACT_URL|OG_IMAGE_URL|PLATFORM_BRANDING_STYLES|PLATFORM_BRANDING_TOP|PLATFORM_BRANDING_FOOTER)\}\}/g,
    (token) => replacements[token]
  );
  if (!isRoot) {
    const manageDotHtml = buildSchoolManageDotHtml(school);
    if (manageDotHtml) {
      const footerCloseIdx = rendered.lastIndexOf('</footer>');
      if (footerCloseIdx !== -1) {
        rendered = rendered.slice(0, footerCloseIdx) + manageDotHtml + rendered.slice(footerCloseIdx);
      }
    }
  }
  const floatingSwitcherHtml = buildFloatingVersionSwitcherHtml(effectiveThemeVersion, switcherBasePath, {
    showSwitcher: showVersionSwitcher,
    visibleVersions: visibleThemeVersions,
  });
  if (!floatingSwitcherHtml) return rendered;
  const bodyCloseIdx = rendered.lastIndexOf('</body>');
  return bodyCloseIdx === -1
    ? rendered + floatingSwitcherHtml
    : rendered.slice(0, bodyCloseIdx) + floatingSwitcherHtml + rendered.slice(bodyCloseIdx);
}

function renderResponses(school, { isRoot = false, includeBranding = false, platformSettings = null, origin = '' } = {}) {
  const backUrl = isRoot ? '/' : `/s/${encodeURIComponent(school.slug)}`;
  const apiRepliesUrl = isRoot ? '/api/replies' : `/api/s/${encodeURIComponent(school.slug)}/replies`;
  const ogImageUrl = origin && origin.startsWith('https://') ? `${origin}/og-banner.jpg?v=3` : '/og-banner.jpg?v=3';
  const hasBranding = Boolean(includeBranding && platformSettings);
  const brandingStyles = hasBranding ? PLATFORM_BRANDING_STYLES : '';
  const brandingTop = hasBranding ? buildPlatformBrandingTop(platformSettings) : '';
  const brandingFooter = hasBranding
    ? buildPlatformBrandingFooter(platformSettings, { showOwnerLink: false })
    : '';
  const cfg = parseCustomConfig(school && school.custom_config);
  const effectiveAudioMode = cfg.allow_audio === false ? 'off' : (cfg.audio_mode || 'full');
  const identityHeader = buildIdentityHeaderHtml(school, {
    isRoot,
    includeBranding: hasBranding,
    platformSettings,
    compact: true,
  });
  const replacements = {
    '{{SCHOOL_NAME}}': escapeHtml(school.school_name),
    '{{SCHOOL_SLUG}}': escapeHtml(school.slug || (isRoot ? '__showcase__' : '')),
    '{{IS_DEMO}}': isRoot ? 'true' : 'false',
    '{{IDENTITY_HEADER_HTML}}': identityHeader,
    '{{ALLOW_AUDIO}}': effectiveAudioMode !== 'off' ? 'true' : 'false',
    '{{AUDIO_MODE}}': effectiveAudioMode,
    '{{TEACHER_TITLE}}': escapeHtml(school.teacher_title || 'المعلمة'),
    '{{TEACHER_NAME}}': escapeHtml(school.teacher_name),
    '{{PRINCIPAL_TITLE}}': escapeHtml(school.principal_title || 'مديرة المدرسة'),
    '{{PRINCIPAL_NAME}}': escapeHtml(school.principal_name),
    '{{SCHOOL_LOGO_HTML}}': buildSchoolLogoHtml(school),
    '{{BACK_URL}}': backUrl,
    '{{API_REPLIES_URL}}': apiRepliesUrl,
    '{{OG_IMAGE_URL}}': escapeHtml(ogImageUrl),
    '{{PLATFORM_BRANDING_STYLES}}': brandingStyles,
    '{{PLATFORM_BRANDING_TOP}}': brandingTop,
    '{{PLATFORM_BRANDING_FOOTER}}': brandingFooter,
  };

  return responsesTemplate.replace(
    /\{\{(?:SCHOOL_NAME|SCHOOL_SLUG|IS_DEMO|IDENTITY_HEADER_HTML|ALLOW_AUDIO|AUDIO_MODE|TEACHER_TITLE|TEACHER_NAME|PRINCIPAL_TITLE|PRINCIPAL_NAME|SCHOOL_LOGO_HTML|BACK_URL|API_REPLIES_URL|OG_IMAGE_URL|PLATFORM_BRANDING_STYLES|PLATFORM_BRANDING_TOP|PLATFORM_BRANDING_FOOTER)\}\}/g,
    (token) => replacements[token]
  );
}

function renderQuizPage(school, { isRoot = false, includeBranding = false, platformSettings = null, origin = '' } = {}) {
  const backUrl = isRoot ? '/' : `/s/${encodeURIComponent(school.slug)}`;
  const apiImpactUrl = isRoot ? '/api/impact' : `/api/s/${encodeURIComponent(school.slug)}/impact`;
  const ogImageUrl = origin && origin.startsWith('https://') ? `${origin}/og-banner.jpg?v=3` : '/og-banner.jpg?v=3';
  const hasBranding = Boolean(includeBranding && platformSettings);
  const brandingStyles = hasBranding ? PLATFORM_BRANDING_STYLES : '';
  const brandingTop = hasBranding ? buildPlatformBrandingTop(platformSettings) : '';
  const brandingFooter = hasBranding
    ? buildPlatformBrandingFooter(platformSettings, { showOwnerLink: false })
    : '';
  const cfg = parseCustomConfig(school && school.custom_config);
  const effectiveAudioMode = cfg.allow_audio === false ? 'off' : (cfg.audio_mode || 'full');
  const identityHeader = buildIdentityHeaderHtml(school, {
    isRoot,
    includeBranding: hasBranding,
    platformSettings,
    compact: true,
  });

  const replacements = {
    '{{SCHOOL_NAME}}': escapeHtml(school.school_name),
    '{{SCHOOL_SLUG}}': escapeHtml(school.slug || (isRoot ? '__showcase__' : '')),
    '{{IS_DEMO}}': isRoot ? 'true' : 'false',
    '{{IDENTITY_HEADER_HTML}}': identityHeader,
    '{{ALLOW_AUDIO}}': effectiveAudioMode !== 'off' ? 'true' : 'false',
    '{{AUDIO_MODE}}': effectiveAudioMode,
    '{{TEACHER_TITLE}}': escapeHtml(school.teacher_title || 'المعلمة'),
    '{{TEACHER_NAME}}': escapeHtml(school.teacher_name),
    '{{PRINCIPAL_TITLE}}': escapeHtml(school.principal_title || 'مديرة المدرسة'),
    '{{PRINCIPAL_NAME}}': escapeHtml(school.principal_name),
    '{{SCHOOL_LOGO_HTML}}': buildSchoolLogoHtml(school),
    '{{BACK_URL}}': backUrl,
    '{{API_IMPACT_URL}}': apiImpactUrl,
    '{{OG_IMAGE_URL}}': escapeHtml(ogImageUrl),
    '{{PLATFORM_BRANDING_STYLES}}': brandingStyles,
    '{{PLATFORM_BRANDING_TOP}}': brandingTop,
    '{{PLATFORM_BRANDING_FOOTER}}': brandingFooter,
  };

  return quizTemplate.replace(
    /\{\{(?:SCHOOL_NAME|SCHOOL_SLUG|IS_DEMO|IDENTITY_HEADER_HTML|ALLOW_AUDIO|AUDIO_MODE|TEACHER_TITLE|TEACHER_NAME|PRINCIPAL_TITLE|PRINCIPAL_NAME|SCHOOL_LOGO_HTML|BACK_URL|API_IMPACT_URL|OG_IMAGE_URL|PLATFORM_BRANDING_STYLES|PLATFORM_BRANDING_TOP|PLATFORM_BRANDING_FOOTER)\}\}/g,
    (token) => replacements[token]
  );
}

function renderSchoolManage(school) {
  const backUrl = `/s/${encodeURIComponent(school.slug)}`;
  const managerEnabled =
    school.manager_enabled === false || Number(school.manager_enabled) === 0 ? 'false' : 'true';
  const hasCredentials = school.has_manager_credentials ? 'true' : 'false';
  const rawTemplate =
    typeof workerViews.schoolManageTemplate === 'string' && workerViews.schoolManageTemplate
      ? workerViews.schoolManageTemplate
      : '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>لوحة إدارة المدرسة — {{SCHOOL_NAME}}</title></head><body data-school-slug="{{SCHOOL_SLUG}}" data-back-url="{{BACK_URL}}" data-manager-enabled="{{MANAGER_ENABLED}}" data-has-credentials="{{HAS_CREDENTIALS}}"><main>{{SCHOOL_LOGO_HTML}}<h1>{{SCHOOL_NAME}}</h1><a href="{{BACK_URL}}">العودة لصفحة المبادرة</a></main></body></html>';

  const replacements = {
    '{{SCHOOL_NAME}}': escapeHtml(school.school_name),
    '{{SCHOOL_SLUG}}': escapeHtml(school.slug),
    '{{SCHOOL_LOGO_HTML}}': buildSchoolLogoHtml(school),
    '{{BACK_URL}}': backUrl,
    '{{MANAGER_ENABLED}}': managerEnabled,
    '{{HAS_CREDENTIALS}}': hasCredentials,
  };
  return rawTemplate.replace(
    /\{\{(?:SCHOOL_NAME|SCHOOL_SLUG|SCHOOL_LOGO_HTML|BACK_URL|MANAGER_ENABLED|HAS_CREDENTIALS)\}\}/g,
    (token) => replacements[token]
  );
}

function renderNotFound() {
  return notFoundTemplate;
}

// --- Response & Header Helpers ---

function isAdminPath(pathname) {
  return (
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname === '/api/admin' ||
    pathname.startsWith('/api/admin/')
  );
}

function isSchoolManagePath(pathname) {
  return /^\/s\/[^/]+\/manage(?:\/.*)?$/.test(pathname) || /^\/api\/s\/[^/]+\/manage(?:\/.*)?$/.test(pathname);
}

function isApiPath(pathname) {
  return pathname === '/api' || pathname.startsWith('/api/');
}

function isProductionEnv(env) {
  return (env?.NODE_ENV ?? 'production') === 'production';
}

function isSecureRequest(request, isProd) {
  if (isProd) return true;
  try {
    if (new URL(request.url).protocol === 'https:') return true;
  } catch {
    // ignore
  }
  const proto = request.headers.get('x-forwarded-proto');
  return typeof proto === 'string' && proto.split(',')[0].trim() === 'https';
}

function getClientIp(request) {
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp) return cfIp.trim();
  const xff = request.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return 'unknown';
}

function getAttemptMeta(request) {
  const ipAddress = getClientIp(request);
  const country = String(request.cf?.country || request.headers.get('cf-ipcountry') || '').trim().slice(0, 16);
  const userAgent = String(request.headers.get('user-agent') || '').slice(0, 220);
  return {
    ip_address: ipAddress,
    country,
    user_agent: userAgent,
  };
}

function applySecurityHeaders(headers, pathname, isProd) {
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'SAMEORIGIN');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (isProd) {
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  headers.set('Content-Security-Policy', PUBLIC_CSP);

  if (isAdminPath(pathname)) {
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    headers.set('X-Frame-Options', 'DENY');
    headers.set('Content-Security-Policy', ADMIN_CSP);
  } else if (isSchoolManagePath(pathname)) {
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    headers.set('X-Frame-Options', 'DENY');
    headers.set('Cache-Control', 'no-store');
    headers.set('Content-Security-Policy', SCHOOL_MANAGE_CSP);
  }
  if (isApiPath(pathname)) {
    headers.set('Cache-Control', 'no-store');
  }
}

function jsonResponse(data, { status = 200, pathname = '/api', isProd = true, extraHeaders = {} } = {}) {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  applySecurityHeaders(headers, pathname, isProd);
  for (const [k, v] of Object.entries(extraHeaders)) {
    headers.set(k, v);
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function htmlResponse(html, { status = 200, pathname = '/', isProd = true, cacheControl = 'no-cache' } = {}) {
  const headers = new Headers({ 'Content-Type': 'text/html; charset=utf-8' });
  applySecurityHeaders(headers, pathname, isProd);
  if (cacheControl) {
    headers.set('Cache-Control', cacheControl);
  }
  return new Response(html, { status, headers });
}

async function readJsonBody(request, maxBytes = MAX_JSON_BODY_BYTES) {
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null) {
    const parsedLen = Number(contentLength);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return { ok: false, status: 413, error: 'حجم الطلب يتجاوز الحد المسموح به.' };
    }
  }
  let buf;
  try {
    if (request.body && typeof request.body.getReader === 'function') {
      const reader = request.body.getReader();
      const chunks = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > maxBytes) {
            try {
              await reader.cancel();
            } catch {
              // ignore cancel error
            }
            return { ok: false, status: 413, error: 'حجم الطلب يتجاوز الحد المسموح به.' };
          }
          chunks.push(value);
        }
      }
      const combined = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        combined.set(chunk, offset);
        offset += chunk.byteLength;
      }
      buf = combined.buffer;
    } else {
      buf = await request.arrayBuffer();
      if (buf.byteLength > maxBytes) {
        return { ok: false, status: 413, error: 'حجم الطلب يتجاوز الحد المسموح به.' };
      }
    }
  } catch {
    return { ok: false, status: 400, error: 'صيغة JSON غير صالحة.' };
  }
  const text = textDecoder.decode(buf).trim();
  if (!text) {
    return { ok: true, data: {} };
  }
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400, error: 'صيغة JSON غير صالحة.' };
  }
}

// --- D1 Database Access Helpers ---

const ensuredPortalSchemaDbs = new WeakSet();

async function ensureSchoolPortalSchema(db) {
  if (!db || ensuredPortalSchemaDbs.has(db)) return;
  try {
    const { results: cols } = await db.prepare('PRAGMA table_info(schools)').all();
    const names = new Set((cols || []).map((c) => c.name));
    if (!names.has('manager_username')) {
      await db.prepare("ALTER TABLE schools ADD COLUMN manager_username TEXT NOT NULL DEFAULT ''").run();
    }
    if (!names.has('manager_password_hash')) {
      await db.prepare("ALTER TABLE schools ADD COLUMN manager_password_hash TEXT NOT NULL DEFAULT ''").run();
    }
    if (!names.has('manager_enabled')) {
      await db.prepare('ALTER TABLE schools ADD COLUMN manager_enabled INTEGER NOT NULL DEFAULT 1').run();
    }
    if (!names.has('manager_updated_at')) {
      await db.prepare("ALTER TABLE schools ADD COLUMN manager_updated_at TEXT NOT NULL DEFAULT ''").run();
    }
    if (!names.has('visits_count')) {
      await db.prepare('ALTER TABLE schools ADD COLUMN visits_count INTEGER NOT NULL DEFAULT 0').run();
    }
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS school_sessions (
          token_hash TEXT PRIMARY KEY,
          school_id INTEGER NOT NULL,
          csrf_token TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          expires_at TEXT NOT NULL,
          FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
        )`
      )
      .run();
    await db.prepare('CREATE INDEX IF NOT EXISTS idx_school_sessions_school ON school_sessions(school_id)').run();
    await db.prepare('CREATE INDEX IF NOT EXISTS idx_school_sessions_expires ON school_sessions(expires_at)').run();
    const { results: replyCols } = await db.prepare('PRAGMA table_info(replies)').all();
    const replyColNames = new Set((replyCols || []).map((c) => c.name));
    if (!replyColNames.has('moderation_status')) {
      await db.prepare("ALTER TABLE replies ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'approved'").run();
    }
    await db
      .prepare('CREATE INDEX IF NOT EXISTS idx_replies_moderation ON replies(school_id, moderation_status, is_public, id DESC)')
      .run();
    ensuredPortalSchemaDbs.add(db);
  } catch (err) {
    console.warn('[school_portal_schema]', err?.message || err);
  }
}

async function ensureAdminSeeded(env) {
  const row = await env.DB.prepare('SELECT COUNT(*) AS count FROM admins').first();
  if (row && Number(row.count) > 0) {
    return { ok: true };
  }

  const rawPassword = typeof env.ADMIN_PASSWORD === 'string' ? env.ADMIN_PASSWORD : '';
  if (
    !rawPassword ||
    rawPassword.trim().length === 0 ||
    rawPassword.length < 12 ||
    rawPassword.length > MAX_PASSWORD_LENGTH ||
    rawPassword === LEGACY_DEV_ADMIN_PASSWORD ||
    (isProductionEnv(env) && rawPassword === DEFAULT_DEV_ADMIN_PASSWORD)
  ) {
    return {
      ok: false,
      error:
        'ADMIN_PASSWORD غير مهيّأ بشكل آمن في بيئة التشغيل (يجب أن يكون 12 حرفًا على الأقل).',
    };
  }

  const username =
    typeof env.ADMIN_USERNAME === 'string' && env.ADMIN_USERNAME.trim().length > 0
      ? env.ADMIN_USERNAME.trim()
      : 'Upgrade';

  const passwordHash = await hashPassword(rawPassword);
  await env.DB.prepare('INSERT OR IGNORE INTO admins (username, password_hash) VALUES (?, ?)')
    .bind(username, passwordHash)
    .run();

  return { ok: true };
}

async function getShowcaseSchool(db) {
  const row = await db
    .prepare('SELECT * FROM schools WHERE slug = ? AND is_active = 1 LIMIT 1')
    .bind(SHOWCASE_SLUG)
    .first();
  return hydrateSchool(row);
}

async function getDefaultActiveSchool(db) {
  const row = await db
    .prepare(
      'SELECT * FROM schools WHERE is_default = 1 AND is_active = 1 AND slug != ? ORDER BY id ASC LIMIT 1'
    )
    .bind(SHOWCASE_SLUG)
    .first();
  return hydrateSchool(row);
}

async function getActiveSchoolBySlug(db, slug) {
  if (slug === SHOWCASE_SLUG) return null;
  const row = await db
    .prepare('SELECT * FROM schools WHERE slug = ? AND slug != ? AND is_active = 1 LIMIT 1')
    .bind(slug, SHOWCASE_SLUG)
    .first();
  return hydrateSchool(row);
}

async function getSchoolById(db, id) {
  const row = await db.prepare('SELECT * FROM schools WHERE id = ? LIMIT 1').bind(id).first();
  return hydrateSchool(row);
}

async function getSchoolBySlug(db, slug) {
  const row = await db.prepare('SELECT * FROM schools WHERE slug = ? LIMIT 1').bind(slug).first();
  return hydrateSchool(row);
}

async function getSchoolAuthBySlug(db, slug) {
  if (slug === SHOWCASE_SLUG) return null;
  const row = await db
    .prepare('SELECT * FROM schools WHERE slug = ? AND slug != ? AND is_active = 1 LIMIT 1')
    .bind(slug, SHOWCASE_SLUG)
    .first();
  return hydrateSchoolAuth(row);
}

async function getSchoolAuthById(db, id) {
  const row = await db.prepare('SELECT * FROM schools WHERE id = ? LIMIT 1').bind(id).first();
  return hydrateSchoolAuth(row);
}

async function incrementSchoolVisits(db, id) {
  try {
    await db.prepare('UPDATE schools SET visits_count = visits_count + 1 WHERE id = ?').bind(id).run();
  } catch (err) {
    console.warn('[school_visits]', err?.message || err);
  }
}

async function listSchoolsWithCounts(db) {
  const { results } = await db
    .prepare(
      `SELECT s.*, COUNT(r.id) AS reply_count
       FROM schools s
       LEFT JOIN replies r ON r.school_id = s.id
       WHERE s.slug != ?
       GROUP BY s.id
       ORDER BY s.is_default DESC, s.id ASC`
    )
    .bind(SHOWCASE_SLUG)
    .all();
  return (results || []).map(hydrateSchool);
}

async function createSchool(
  db,
  {
    slug,
    school_name,
    teacher_title = 'المعلمة',
    teacher_name,
    principal_title = 'مديرة المدرسة',
    principal_name,
    logo_data = null,
    custom_config = null,
    manager_username = '',
    manager_password_hash = '',
    manager_enabled = 1,
    manager_updated_at = '',
    is_active = 1,
    is_default = 0,
  }
) {
  const effectiveDefault = is_default ? 1 : 0;
  const effectiveActive = effectiveDefault ? 1 : (is_active ? 1 : 0);
  const effectiveTeacherTitle = (typeof teacher_title === 'string' && teacher_title.trim()) || 'المعلمة';
  const effectivePrincipalTitle = (typeof principal_title === 'string' && principal_title.trim()) || 'مديرة المدرسة';
  const serializedConfig = JSON.stringify(parseCustomConfig(custom_config));
  const safeManagerUsername = typeof manager_username === 'string' ? manager_username.trim().toLowerCase() : '';
  const safeManagerHash = typeof manager_password_hash === 'string' ? manager_password_hash : '';
  const safeManagerEnabled = manager_enabled ? 1 : 0;
  const safeManagerUpdatedAt =
    typeof manager_updated_at === 'string' && manager_updated_at.trim()
      ? manager_updated_at.trim()
      : safeManagerHash
        ? new Date().toISOString()
        : '';

  const insertStmt = db
    .prepare(
      `INSERT INTO schools (
        slug, school_name, teacher_title, teacher_name, principal_title, principal_name,
        logo_data, custom_config, manager_username, manager_password_hash, manager_enabled, manager_updated_at,
        is_active, is_default
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      slug,
      school_name,
      effectiveTeacherTitle,
      teacher_name,
      effectivePrincipalTitle,
      principal_name,
      logo_data ?? null,
      serializedConfig,
      safeManagerUsername,
      safeManagerHash,
      safeManagerEnabled,
      safeManagerUpdatedAt,
      effectiveActive,
      effectiveDefault
    );

  let insertResult;
  if (effectiveDefault) {
    const batchResults = await db.batch([
      db.prepare("UPDATE schools SET is_default = 0, updated_at = datetime('now') WHERE is_default = 1"),
      insertStmt,
    ]);
    insertResult = batchResults[1];
  } else {
    insertResult = await insertStmt.run();
  }

  const newId = Number(insertResult.meta?.last_row_id);
  const created = await db.prepare('SELECT s.*, 0 AS reply_count FROM schools s WHERE s.id = ?').bind(newId).first();
  return hydrateSchool(created);
}

async function updateSchoolManagerCredentials(db, id, { manager_username, manager_password_hash, manager_enabled }) {
  const safeUsername = typeof manager_username === 'string' ? manager_username.trim().toLowerCase() : '';
  const safeHash = typeof manager_password_hash === 'string' ? manager_password_hash : '';
  const safeEnabled = manager_enabled ? 1 : 0;
  const info = await db
    .prepare(
      `UPDATE schools
       SET manager_username = ?,
           manager_password_hash = ?,
           manager_enabled = ?,
           manager_updated_at = datetime('now'),
           updated_at = datetime('now')
       WHERE id = ?`
    )
    .bind(safeUsername, safeHash, safeEnabled, id)
    .run();
  if (Number(info.meta?.changes || 0) === 0) return null;
  const updated = await db
    .prepare(
      `SELECT s.*, COUNT(r.id) AS reply_count
       FROM schools s
       LEFT JOIN replies r ON r.school_id = s.id
       WHERE s.id = ?
       GROUP BY s.id`
    )
    .bind(id)
    .first();
  return hydrateSchool(updated);
}

async function updateSchoolManagerEnabled(db, id, enabled) {
  const safeEnabled = enabled ? 1 : 0;
  const info = await db
    .prepare(
      `UPDATE schools
       SET manager_enabled = ?,
           manager_updated_at = datetime('now'),
           updated_at = datetime('now')
       WHERE id = ?`
    )
    .bind(safeEnabled, id)
    .run();
  if (Number(info.meta?.changes || 0) === 0) return null;
  const updated = await db
    .prepare(
      `SELECT s.*, COUNT(r.id) AS reply_count
       FROM schools s
       LEFT JOIN replies r ON r.school_id = s.id
       WHERE s.id = ?
       GROUP BY s.id`
    )
    .bind(id)
    .first();
  return hydrateSchool(updated);
}

async function updateSchoolSelf(
  db,
  id,
  {
    school_name,
    teacher_title = 'المعلمة',
    teacher_name,
    principal_title = 'مديرة المدرسة',
    principal_name,
    logo_data = null,
    custom_config = null,
  }
) {
  const effectiveTeacherTitle = (typeof teacher_title === 'string' && teacher_title.trim()) || 'المعلمة';
  const effectivePrincipalTitle = (typeof principal_title === 'string' && principal_title.trim()) || 'مديرة المدرسة';
  const serializedConfig = JSON.stringify(parseCustomConfig(custom_config));
  const info = await db
    .prepare(
      `UPDATE schools
       SET school_name = ?,
           teacher_title = ?,
           teacher_name = ?,
           principal_title = ?,
           principal_name = ?,
           logo_data = ?,
           custom_config = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    )
    .bind(
      school_name,
      effectiveTeacherTitle,
      teacher_name,
      effectivePrincipalTitle,
      principal_name,
      logo_data ?? null,
      serializedConfig,
      id
    )
    .run();
  if (Number(info.meta?.changes || 0) === 0) return null;
  const updated = await db
    .prepare(
      `SELECT s.*, COUNT(r.id) AS reply_count
       FROM schools s
       LEFT JOIN replies r ON r.school_id = s.id
       WHERE s.id = ?
       GROUP BY s.id`
    )
    .bind(id)
    .first();
  return hydrateSchool(updated);
}

async function updateSchool(
  db,
  id,
  {
    slug,
    school_name,
    teacher_title = 'المعلمة',
    teacher_name,
    principal_title = 'مديرة المدرسة',
    principal_name,
    logo_data = null,
    custom_config = null,
    is_active,
    is_default,
  }
) {
  const effectiveDefault = is_default ? 1 : 0;
  const effectiveActive = effectiveDefault ? 1 : (is_active ? 1 : 0);
  const effectiveTeacherTitle = (typeof teacher_title === 'string' && teacher_title.trim()) || 'المعلمة';
  const effectivePrincipalTitle = (typeof principal_title === 'string' && principal_title.trim()) || 'مديرة المدرسة';
  const serializedConfig = JSON.stringify(parseCustomConfig(custom_config));

  const updateStmt = db
    .prepare(
      `UPDATE schools
       SET slug = ?,
           school_name = ?,
           teacher_title = ?,
           teacher_name = ?,
           principal_title = ?,
           principal_name = ?,
           logo_data = ?,
           custom_config = ?,
           is_active = ?,
           is_default = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    )
    .bind(
      slug,
      school_name,
      effectiveTeacherTitle,
      teacher_name,
      effectivePrincipalTitle,
      principal_name,
      logo_data ?? null,
      serializedConfig,
      effectiveActive,
      effectiveDefault,
      id
    );

  if (effectiveDefault) {
    await db.batch([
      db
        .prepare("UPDATE schools SET is_default = 0, updated_at = datetime('now') WHERE is_default = 1 AND id != ?")
        .bind(id),
      updateStmt,
    ]);
  } else {
    await updateStmt.run();
  }

  const updated = await db
    .prepare(
      `SELECT s.*, COUNT(r.id) AS reply_count
       FROM schools s
       LEFT JOIN replies r ON r.school_id = s.id
       WHERE s.id = ?
       GROUP BY s.id`
    )
    .bind(id)
    .first();
  return hydrateSchool(updated);
}

async function deleteSchool(db, id) {
  const results = await db.batch([
    db.prepare('DELETE FROM school_sessions WHERE school_id = ?').bind(id),
    db.prepare('DELETE FROM impact_metrics WHERE school_id = ?').bind(id),
    db.prepare('DELETE FROM replies WHERE school_id = ?').bind(id),
    db.prepare('DELETE FROM schools WHERE id = ?').bind(id),
  ]);
  return Number(results[3]?.meta?.changes || 0) > 0;
}

async function createImpactMetric(
  db,
  {
    school_id,
    event_type,
    quiz_score = null,
    quiz_total = null,
    completed_count = null,
    pre_rating = null,
    post_rating = null,
    pride_rating = null,
    satisfaction = null,
    measurement_type = 'legacy',
    session_key = '',
    role = '',
  }
) {
  await db
    .prepare(
      'INSERT INTO impact_metrics (school_id, event_type, quiz_score, quiz_total, completed_count, pre_rating, post_rating, pride_rating, satisfaction, measurement_type, session_key, role) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(
      school_id,
      event_type,
      quiz_score ?? null,
      quiz_total ?? null,
      completed_count ?? null,
      pre_rating ?? null,
      post_rating ?? null,
      pride_rating ?? null,
      satisfaction ?? null,
      measurement_type || 'legacy',
      session_key || '',
      role || ''
    )
    .run();
}

async function getImpactSummaryBySchool(db, school) {
  const repliesAgg = await db
    .prepare(
      `SELECT
        COUNT(*) AS totalReplies,
        SUM(CASE WHEN is_public = 1 AND moderation_status = 'approved' THEN 1 ELSE 0 END) AS publicReplies,
        SUM(CASE WHEN moderation_status = 'pending' THEN 1 ELSE 0 END) AS pendingReplies,
        SUM(CASE WHEN image_data IS NOT NULL AND TRIM(image_data) != '' THEN 1 ELSE 0 END) AS repliesWithPhotos,
        MIN(created_at) AS firstReplyAt,
        MAX(created_at) AS latestReplyAt
       FROM replies
       WHERE school_id = ?`
    )
    .bind(school.id)
    .first();

  const { results: roleRows } = await db
    .prepare('SELECT role, COUNT(*) AS cnt FROM replies WHERE school_id = ? GROUP BY role')
    .bind(school.id)
    .all();

  const roleBreakdown = {
    'طالبة': 0,
    'معلمة': 0,
    'مديرة': 0,
    'ولي أمر': 0,
    'ولية أمر': 0,
  };
  for (const row of roleRows || []) {
    if (Object.prototype.hasOwnProperty.call(roleBreakdown, row.role)) {
      roleBreakdown[row.role] = Number(row.cnt || 0);
    }
  }

  const quizAgg = await db
    .prepare(
      `SELECT
        COUNT(*) AS quizCompletions,
        AVG(CASE WHEN quiz_total > 0 THEN (CAST(quiz_score AS REAL) * 100.0 / quiz_total) END) AS avgQuizPercent,
        AVG(CAST(quiz_score AS REAL)) AS avgFirstAttemptScore,
        AVG(CAST(COALESCE(completed_count, quiz_total) AS REAL)) AS avgCompletedCount,
        MIN(created_at) AS firstQuizAt,
        MAX(created_at) AS latestQuizAt
       FROM impact_metrics
       WHERE school_id = ? AND event_type = 'quiz' AND quiz_total > 0`
    )
    .bind(school.id)
    .first();

  const surveyAgg = await db
    .prepare(
      `SELECT
        COUNT(*) AS surveyCount,
        COUNT(CASE WHEN pre_rating IS NOT NULL AND post_rating IS NOT NULL THEN 1 END) AS eligibleKnowledgeCount,
        AVG(CASE WHEN pre_rating IS NOT NULL AND post_rating IS NOT NULL THEN pre_rating END) AS avgPreRating,
        AVG(CASE WHEN pre_rating IS NOT NULL AND post_rating IS NOT NULL THEN post_rating END) AS avgPostRating,
        AVG(CASE WHEN pre_rating IS NOT NULL AND post_rating IS NOT NULL THEN (post_rating - pre_rating) END) AS avgKnowledgeDeltaPoints,
        COUNT(CASE WHEN pride_rating IS NOT NULL THEN 1 END) AS prideSurveyCount,
        AVG(pride_rating) AS avgPrideRating,
        COUNT(CASE WHEN satisfaction IS NOT NULL THEN 1 END) AS satisfactionCount,
        AVG(satisfaction) AS avgSatisfaction,
        SUM(CASE WHEN measurement_type = 'paired_pre_post' AND pre_rating IS NOT NULL AND post_rating IS NOT NULL THEN 1 ELSE 0 END) AS pairedSurveyCount,
        AVG(CASE WHEN measurement_type = 'paired_pre_post' AND pre_rating IS NOT NULL AND post_rating IS NOT NULL THEN pre_rating END) AS pairedAvgPre,
        AVG(CASE WHEN measurement_type = 'paired_pre_post' AND pre_rating IS NOT NULL AND post_rating IS NOT NULL THEN post_rating END) AS pairedAvgPost,
        AVG(CASE WHEN measurement_type = 'paired_pre_post' AND pre_rating IS NOT NULL AND post_rating IS NOT NULL THEN (post_rating - pre_rating) END) AS pairedAvgDeltaPoints,
        SUM(CASE WHEN measurement_type = 'retrospective' AND pre_rating IS NOT NULL AND post_rating IS NOT NULL THEN 1 ELSE 0 END) AS retrospectiveSurveyCount,
        AVG(CASE WHEN measurement_type = 'retrospective' AND pre_rating IS NOT NULL AND post_rating IS NOT NULL THEN pre_rating END) AS retroAvgPre,
        AVG(CASE WHEN measurement_type = 'retrospective' AND pre_rating IS NOT NULL AND post_rating IS NOT NULL THEN post_rating END) AS retroAvgPost,
        AVG(CASE WHEN measurement_type = 'retrospective' AND pre_rating IS NOT NULL AND post_rating IS NOT NULL THEN (post_rating - pre_rating) END) AS retroAvgDeltaPoints,
        SUM(CASE WHEN measurement_type = 'legacy' OR measurement_type IS NULL OR measurement_type = '' THEN 1 ELSE 0 END) AS legacySurveyCount,
        MIN(created_at) AS firstSurveyAt,
        MAX(created_at) AS latestSurveyAt
       FROM impact_metrics
       WHERE school_id = ? AND event_type = 'survey'`
    )
    .bind(school.id)
    .first();

  const round1 = (val) => (val !== null && val !== undefined && Number.isFinite(Number(val)) ? Math.round(Number(val) * 10) / 10 : 0);

  const quizCompletions = Number(quizAgg?.quizCompletions || 0);
  const avgQuizPercent =
    quizCompletions > 0 && quizAgg?.avgQuizPercent !== null && quizAgg?.avgQuizPercent !== undefined
      ? Math.round(Number(quizAgg.avgQuizPercent))
      : 0;
  const avgFirstAttemptScore = quizCompletions > 0 ? round1(quizAgg.avgFirstAttemptScore) : 0;
  const avgCompletedCount = quizCompletions > 0 ? round1(quizAgg.avgCompletedCount) : 0;

  const surveyCount = Number(surveyAgg?.surveyCount || 0);
  const eligibleKnowledgeCount = Number(surveyAgg?.eligibleKnowledgeCount || 0);
  const rawAvgPre = eligibleKnowledgeCount > 0 ? Number(surveyAgg.avgPreRating || 0) : 0;
  const rawAvgPost = eligibleKnowledgeCount > 0 ? Number(surveyAgg.avgPostRating || 0) : 0;
  const avgPreRating = round1(rawAvgPre);
  const avgPostRating = round1(rawAvgPost);
  const avgKnowledgeDeltaPoints = eligibleKnowledgeCount > 0 ? round1(surveyAgg.avgKnowledgeDeltaPoints) : 0;
  const prideSurveyCount = Number(surveyAgg?.prideSurveyCount || 0);
  const avgPrideRating = prideSurveyCount > 0 ? round1(surveyAgg.avgPrideRating) : 0;
  const satisfactionCount = Number(surveyAgg?.satisfactionCount || 0);
  const avgSatisfaction = satisfactionCount > 0 ? round1(surveyAgg.avgSatisfaction) : 0;
  const pairedSurveyCount = Number(surveyAgg?.pairedSurveyCount || 0);
  const retrospectiveSurveyCount = Number(surveyAgg?.retrospectiveSurveyCount || 0);
  const legacySurveyCount = Number(surveyAgg?.legacySurveyCount || 0);

  const knowledgeGrowthPercent =
    eligibleKnowledgeCount > 0 && rawAvgPre > 0 && rawAvgPost > rawAvgPre
      ? Math.round(((rawAvgPost - rawAvgPre) / rawAvgPre) * 100)
      : 0;

  const timestamps = [
    repliesAgg?.firstReplyAt,
    repliesAgg?.latestReplyAt,
    quizAgg?.firstQuizAt,
    quizAgg?.latestQuizAt,
    surveyAgg?.firstSurveyAt,
    surveyAgg?.latestSurveyAt,
  ].filter(Boolean).sort();

  return {
    school: {
      school_name: school.school_name,
      teacher_title: school.teacher_title || 'المعلمة',
      teacher_name: school.teacher_name,
      principal_title: school.principal_title || 'مديرة المدرسة',
      principal_name: school.principal_name,
      logo_data: school.logo_data ?? null,
    },
    isDemoData: school.slug === SHOWCASE_SLUG,
    totalReplies: Number(repliesAgg?.totalReplies || 0),
    publicReplies: Number(repliesAgg?.publicReplies || 0),
    pendingReplies: Number(repliesAgg?.pendingReplies || 0),
    repliesWithPhotos: Number(repliesAgg?.repliesWithPhotos || 0),
    roleBreakdown,
    quizCompletions,
    avgQuizPercent,
    avgFirstAttemptScore,
    avgCompletedCount,
    quizTotalItems: 8,
    surveyCount,
    eligibleKnowledgeCount,
    avgPreRating,
    avgPostRating,
    avgKnowledgeDeltaPoints,
    knowledgeGrowthPercent,
    prideSurveyCount,
    avgPrideRating,
    satisfactionCount,
    avgSatisfaction,
    pairedSurveyCount,
    pairedAvgPre: pairedSurveyCount > 0 ? round1(surveyAgg.pairedAvgPre) : 0,
    pairedAvgPost: pairedSurveyCount > 0 ? round1(surveyAgg.pairedAvgPost) : 0,
    pairedAvgDeltaPoints: pairedSurveyCount > 0 ? round1(surveyAgg.pairedAvgDeltaPoints) : 0,
    retrospectiveSurveyCount,
    retroAvgPre: retrospectiveSurveyCount > 0 ? round1(surveyAgg.retroAvgPre) : 0,
    retroAvgPost: retrospectiveSurveyCount > 0 ? round1(surveyAgg.retroAvgPost) : 0,
    retroAvgDeltaPoints: retrospectiveSurveyCount > 0 ? round1(surveyAgg.retroAvgDeltaPoints) : 0,
    legacySurveyCount,
    firstRecordAt: timestamps.length ? timestamps[0] : null,
    latestRecordAt: timestamps.length ? timestamps[timestamps.length - 1] : null,
  };
}

async function listRepliesBySchoolId(db, schoolId) {
  const { results } = await db
    .prepare(
      "SELECT id, name, public_name, is_public, moderation_status, role, message, image_data, created_at FROM replies WHERE school_id = ? AND is_public = 1 AND moderation_status = 'approved' ORDER BY id DESC LIMIT 500"
    )
    .bind(schoolId)
    .all();
  return (results || []).map((row) => ({
    id: row.id,
    name: String(row.public_name || '').trim() || 'مشاركة مدرسية',
    role: row.role,
    message: row.message,
    image_data: row.image_data ?? null,
    is_public: Number(row.is_public ?? 1),
    moderation_status: row.moderation_status || 'approved',
    created_at: row.created_at,
  }));
}

async function createReply(
  db,
  { school_id, name, role, message, image_data = null, is_public = 1, public_name = '', moderation_status = 'approved' }
) {
  const safePublic = is_public ? 1 : 0;
  const safePublicName = typeof public_name === 'string' ? public_name.trim() : '';
  const safeStatus =
    moderation_status === 'pending' || moderation_status === 'rejected' ? moderation_status : 'approved';
  const info = await db
    .prepare(
      'INSERT INTO replies (school_id, name, role, message, image_data, is_public, public_name, moderation_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(school_id, name, role, message, image_data ?? null, safePublic, safePublicName, safeStatus)
    .run();
  const newId = Number(info.meta?.last_row_id);
  return db
    .prepare(
      'SELECT id, school_id, name, public_name, is_public, moderation_status, role, message, image_data, created_at FROM replies WHERE id = ?'
    )
    .bind(newId)
    .first();
}

async function countPendingReplies(db, { schoolId = null, showcaseOnly = false } = {}) {
  if (showcaseOnly) {
    const row = await db
      .prepare(
        `SELECT COUNT(*) AS count
         FROM replies r
         INNER JOIN schools s ON s.id = r.school_id
         WHERE s.slug = ? AND r.moderation_status = 'pending'`
      )
      .bind(SHOWCASE_SLUG)
      .first();
    return Number(row?.count || 0);
  }
  if (schoolId !== null && Number.isInteger(schoolId) && schoolId > 0) {
    const row = await db
      .prepare("SELECT COUNT(*) AS count FROM replies WHERE school_id = ? AND moderation_status = 'pending'")
      .bind(schoolId)
      .first();
    return Number(row?.count || 0);
  }
  const row = await db.prepare("SELECT COUNT(*) AS count FROM replies WHERE moderation_status = 'pending'").first();
  return Number(row?.count || 0);
}

async function listAdminReplies(
  db,
  { schoolId = null, showcaseOnly = false, search = '', role = '', status = '', limit = 200, offset = 0 } = {}
) {
  const where = [];
  const params = [];

  if (showcaseOnly) {
    where.push('s.slug = ?');
    params.push(SHOWCASE_SLUG);
  } else if (schoolId !== null && Number.isInteger(schoolId) && schoolId > 0) {
    where.push('r.school_id = ?');
    params.push(schoolId);
  }
  if (role) {
    where.push('r.role = ?');
    params.push(role);
  }
  if (status === 'pending' || status === 'approved' || status === 'rejected') {
    where.push('r.moderation_status = ?');
    params.push(status);
  }
  if (search) {
    const escaped = String(search).replace(/[\\%_]/g, '\\$&');
    where.push("(r.name LIKE ? ESCAPE '\\' OR r.message LIKE ? ESCAPE '\\' OR r.role LIKE ? ESCAPE '\\')");
    const like = `%${escaped}%`;
    params.push(like, like, like);
  }

  const safeLimit = Math.max(1, Math.trunc(Number(limit) || 200));
  const safeOffset = Math.max(0, Math.trunc(Number(offset) || 0));
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const totalRow = await db
    .prepare(`SELECT COUNT(*) AS count FROM replies r INNER JOIN schools s ON s.id = r.school_id ${whereSql}`)
    .bind(...params)
    .first();

  const pendingCount = await countPendingReplies(db, { schoolId, showcaseOnly });
  const totalPendingCount = await countPendingReplies(db);

  const { results } = await db
    .prepare(
      `SELECT
        r.id,
        r.school_id,
        s.school_name,
        s.slug AS school_slug,
        r.name,
        r.public_name,
        r.is_public,
        r.moderation_status,
        r.role,
        r.message,
        r.image_data,
        r.created_at
      FROM replies r
      INNER JOIN schools s ON s.id = r.school_id
      ${whereSql}
      ORDER BY r.id DESC
      LIMIT ? OFFSET ?`
    )
    .bind(...params, safeLimit, safeOffset)
    .all();

  return {
    total: Number(totalRow?.count || 0),
    pendingCount,
    totalPendingCount,
    replies: results || [],
  };
}

async function getReplyById(db, id) {
  return db
    .prepare(
      `SELECT
        r.id,
        r.school_id,
        s.school_name,
        s.slug AS school_slug,
        r.name,
        r.public_name,
        r.is_public,
        r.moderation_status,
        r.role,
        r.message,
        r.image_data,
        r.created_at
      FROM replies r
      INNER JOIN schools s ON s.id = r.school_id
      WHERE r.id = ?
      LIMIT 1`
    )
    .bind(id)
    .first();
}

async function updateReply(
  db,
  id,
  { name, role, message, remove_image = false, is_public, public_name, moderation_status }
) {
  const sets = ['name = ?', 'role = ?', 'message = ?'];
  const vals = [name, role, message];
  if (is_public !== undefined) {
    sets.push('is_public = ?');
    vals.push(is_public ? 1 : 0);
  }
  if (public_name !== undefined) {
    sets.push('public_name = ?');
    vals.push(typeof public_name === 'string' ? public_name.trim() : '');
  }
  if (moderation_status === 'approved' || moderation_status === 'pending' || moderation_status === 'rejected') {
    sets.push('moderation_status = ?');
    vals.push(moderation_status);
  }
  if (remove_image) {
    sets.push('image_data = NULL');
  }
  vals.push(id);
  const info = await db.prepare(`UPDATE replies SET ${sets.join(', ')} WHERE id = ?`).bind(...vals).run();
  if (Number(info.meta?.changes || 0) === 0) return null;
  return getReplyById(db, id);
}

async function moderateReply(db, id, status) {
  const safeStatus = status === 'pending' || status === 'rejected' ? status : 'approved';
  const info = await db.prepare('UPDATE replies SET moderation_status = ? WHERE id = ?').bind(safeStatus, id).run();
  if (Number(info.meta?.changes || 0) === 0) return null;
  return getReplyById(db, id);
}

async function approveAllPendingReplies(db, { schoolId = null, showcaseOnly = false } = {}) {
  let info;
  if (showcaseOnly) {
    info = await db
      .prepare(
        `UPDATE replies
         SET moderation_status = 'approved'
         WHERE moderation_status = 'pending'
           AND school_id IN (SELECT id FROM schools WHERE slug = ?)`
      )
      .bind(SHOWCASE_SLUG)
      .run();
  } else if (schoolId !== null && Number.isInteger(schoolId) && schoolId > 0) {
    info = await db
      .prepare("UPDATE replies SET moderation_status = 'approved' WHERE moderation_status = 'pending' AND school_id = ?")
      .bind(schoolId)
      .run();
  } else {
    info = await db.prepare("UPDATE replies SET moderation_status = 'approved' WHERE moderation_status = 'pending'").run();
  }
  return Number(info.meta?.changes || 0);
}

async function listSchoolManageReplies(db, schoolId, { search = '', role = '', status = '', limit = 200, offset = 0 } = {}) {
  const where = ['r.school_id = ?'];
  const params = [schoolId];
  if (role) {
    where.push('r.role = ?');
    params.push(role);
  }
  if (status === 'pending' || status === 'approved' || status === 'rejected') {
    where.push('r.moderation_status = ?');
    params.push(status);
  }
  if (search) {
    const escaped = String(search).replace(/[\\%_]/g, '\\$&');
    where.push(
      "(r.name LIKE ? ESCAPE '\\' OR r.public_name LIKE ? ESCAPE '\\' OR r.message LIKE ? ESCAPE '\\' OR r.role LIKE ? ESCAPE '\\')"
    );
    const like = `%${escaped}%`;
    params.push(like, like, like, like);
  }
  const safeLimit = Math.max(1, Math.trunc(Number(limit) || 200));
  const safeOffset = Math.max(0, Math.trunc(Number(offset) || 0));
  const whereSql = `WHERE ${where.join(' AND ')}`;

  const totalRow = await db.prepare(`SELECT COUNT(*) AS count FROM replies r ${whereSql}`).bind(...params).first();
  const pendingCount = await countPendingReplies(db, { schoolId });
  const { results } = await db
    .prepare(
      `SELECT
        r.id,
        r.school_id,
        r.name,
        r.public_name,
        r.is_public,
        r.moderation_status,
        r.role,
        r.message,
        r.image_data,
        r.created_at
      FROM replies r
      ${whereSql}
      ORDER BY r.id DESC
      LIMIT ? OFFSET ?`
    )
    .bind(...params, safeLimit, safeOffset)
    .all();

  return {
    total: Number(totalRow?.count || 0),
    pendingCount,
    replies: results || [],
  };
}

async function getSchoolReplyById(db, schoolId, replyId) {
  return db
    .prepare(
      'SELECT id, school_id, name, public_name, is_public, moderation_status, role, message, image_data, created_at FROM replies WHERE id = ? AND school_id = ? LIMIT 1'
    )
    .bind(replyId, schoolId)
    .first();
}

async function updateSchoolReply(
  db,
  schoolId,
  replyId,
  { name, role, message, is_public, public_name = '', moderation_status, remove_image = false, image_data }
) {
  const safePublic = is_public ? 1 : 0;
  const safePublicName = typeof public_name === 'string' ? public_name.trim() : '';
  const sets = ['name = ?', 'role = ?', 'message = ?', 'is_public = ?', 'public_name = ?'];
  const vals = [name, role, message, safePublic, safePublicName];
  if (moderation_status === 'approved' || moderation_status === 'pending' || moderation_status === 'rejected') {
    sets.push('moderation_status = ?');
    vals.push(moderation_status);
  }
  if (remove_image) {
    sets.push('image_data = NULL');
  } else if (image_data !== undefined) {
    sets.push('image_data = ?');
    vals.push(image_data ?? null);
  }
  vals.push(replyId, schoolId);
  const info = await db
    .prepare(`UPDATE replies SET ${sets.join(', ')} WHERE id = ? AND school_id = ?`)
    .bind(...vals)
    .run();
  if (Number(info.meta?.changes || 0) === 0) return null;
  return getSchoolReplyById(db, schoolId, replyId);
}

async function moderateSchoolReply(db, schoolId, replyId, status) {
  const safeStatus = status === 'pending' || status === 'rejected' ? status : 'approved';
  const info = await db
    .prepare('UPDATE replies SET moderation_status = ? WHERE id = ? AND school_id = ?')
    .bind(safeStatus, replyId, schoolId)
    .run();
  if (Number(info.meta?.changes || 0) === 0) return null;
  return getSchoolReplyById(db, schoolId, replyId);
}

async function deleteSchoolReply(db, schoolId, replyId) {
  const info = await db
    .prepare('DELETE FROM replies WHERE id = ? AND school_id = ?')
    .bind(replyId, schoolId)
    .run();
  return Number(info.meta?.changes || 0) > 0;
}

async function incrementSiteVisits(db) {
  try {
    await db
      .prepare("UPDATE site_stats SET total_visits = total_visits + 1, updated_at = datetime('now') WHERE id = 1")
      .run();
  } catch (err) {
    console.warn('[site_stats]', err?.message || err);
  }
}

async function getPublicLaunchStats(db) {
  const statsRow = await db
    .prepare('SELECT total_visits, launched_at FROM site_stats WHERE id = 1 LIMIT 1')
    .first();
  const schoolsRow = await db
    .prepare('SELECT COUNT(*) AS count FROM schools WHERE is_active = 1 AND slug != ?')
    .bind(SHOWCASE_SLUG)
    .first();
  const repliesRow = await db.prepare('SELECT COUNT(*) AS count FROM replies').first();
  const quizRow = await db
    .prepare("SELECT COUNT(*) AS count FROM impact_metrics WHERE event_type = 'quiz'")
    .first();

  return {
    totalVisits: Number(statsRow?.total_visits || 0),
    totalSchools: Number(schoolsRow?.count || 0),
    totalReplies: Number(repliesRow?.count || 0),
    totalQuizCompletions: Number(quizRow?.count || 0),
    launchedAt: statsRow?.launched_at || null,
  };
}

async function getStats(db) {
  const schoolsRow = await db
    .prepare(
      `SELECT
        COUNT(*) AS totalSchools,
        SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS activeSchools
      FROM schools
      WHERE slug != ?`
    )
    .bind(SHOWCASE_SLUG)
    .first();
  const repliesRow = await db
    .prepare(
      `SELECT
        COUNT(*) AS totalReplies,
        SUM(CASE WHEN moderation_status = 'pending' THEN 1 ELSE 0 END) AS pendingReplies,
        MAX(created_at) AS latestReplyAt
       FROM replies`
    )
    .first();

  return {
    totalSchools: Number(schoolsRow?.totalSchools || 0),
    activeSchools: Number(schoolsRow?.activeSchools || 0),
    totalReplies: Number(repliesRow?.totalReplies || 0),
    pendingReplies: Number(repliesRow?.pendingReplies || 0),
    latestReplyAt: repliesRow?.latestReplyAt || null,
  };
}

async function getPlatformSettings(db) {
  const row = await db.prepare('SELECT * FROM platform_settings WHERE id = 1 LIMIT 1').first();
  if (!row) {
    return { ...DEFAULT_PLATFORM_SETTINGS };
  }
  return row;
}

async function updatePlatformSettings(db, data) {
  await db
    .prepare(
      `INSERT INTO platform_settings (
        id,
        brand_name,
        brand_subtitle,
        whatsapp_1_label,
        whatsapp_1_number,
        whatsapp_2_label,
        whatsapp_2_number,
        whatsapp_message,
        instagram_url,
        twitter_url,
        tiktok_url,
        snapchat_url,
        website_url,
        updated_at
      )
      VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        brand_name = excluded.brand_name,
        brand_subtitle = excluded.brand_subtitle,
        whatsapp_1_label = excluded.whatsapp_1_label,
        whatsapp_1_number = excluded.whatsapp_1_number,
        whatsapp_2_label = excluded.whatsapp_2_label,
        whatsapp_2_number = excluded.whatsapp_2_number,
        whatsapp_message = excluded.whatsapp_message,
        instagram_url = excluded.instagram_url,
        twitter_url = excluded.twitter_url,
        tiktok_url = excluded.tiktok_url,
        snapchat_url = excluded.snapchat_url,
        website_url = excluded.website_url,
        updated_at = datetime('now')`
    )
    .bind(
      data.brand_name,
      data.brand_subtitle,
      data.whatsapp_1_label,
      data.whatsapp_1_number,
      data.whatsapp_2_label,
      data.whatsapp_2_number,
      data.whatsapp_message,
      data.instagram_url,
      data.twitter_url,
      data.tiktok_url,
      data.snapchat_url,
      data.website_url
    )
    .run();

  return getPlatformSettings(db);
}

async function recordLoginAttempt(
  db,
  {
    method = 'password',
    identifier = '',
    display_name = '',
    status = 'invalid_credentials',
    reason = '',
    ip_address = '',
    country = '',
    user_agent = '',
  } = {}
) {
  try {
    await db
      .prepare(
        `INSERT INTO login_attempts (
          method,
          identifier,
          display_name,
          status,
          reason,
          ip_address,
          country,
          user_agent
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        String(method || 'password').slice(0, 32),
        String(identifier || '').slice(0, 160),
        String(display_name || '').slice(0, 120),
        String(status || 'invalid_credentials').slice(0, 40),
        String(reason || '').slice(0, 200),
        String(ip_address || '').slice(0, 64),
        String(country || '').slice(0, 16),
        String(user_agent || '').slice(0, 220)
      )
      .run();
  } catch (err) {
    console.warn('[login_attempts]', err?.message || err);
  }
}

async function listLoginAttempts(db, limit = 100) {
  const safeLimit = Math.min(500, Math.max(1, Math.trunc(Number(limit) || 100)));
  const { results } = await db
    .prepare(
      `SELECT id, method, identifier, display_name, status, reason, ip_address, country, user_agent, created_at
       FROM login_attempts
       ORDER BY id DESC
       LIMIT ?`
    )
    .bind(safeLimit)
    .all();
  return results || [];
}

async function clearLoginAttempts(db) {
  const info = await db.prepare('DELETE FROM login_attempts').run();
  return Number(info.meta?.changes || 0);
}

// --- Session & Auth Helpers ---

async function issueSession(db, request, isProd, adminId) {
  const rawToken = generateToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const csrfToken = generateToken(16);
  const expiresAtIso = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  await db
    .prepare('INSERT INTO sessions (admin_id, token_hash, csrf_token, expires_at) VALUES (?, ?, ?, ?)')
    .bind(adminId, tokenHash, csrfToken, expiresAtIso)
    .run();

  const setCookie = buildCookieHeader(SESSION_COOKIE_NAME, rawToken, {
    maxAgeSec: Math.floor(SESSION_TTL_MS / 1000),
    secure: isSecureRequest(request, isProd),
    httpOnly: true,
    sameSite: 'Strict',
    path: '/',
  });

  return { csrfToken, setCookie };
}

function clearSessionCookieHeader(request, isProd) {
  return buildCookieHeader(SESSION_COOKIE_NAME, '', {
    maxAgeSec: 0,
    secure: isSecureRequest(request, isProd),
    httpOnly: true,
    sameSite: 'Strict',
    path: '/',
  });
}

async function authenticateAdmin(request, env, pathname, isProd) {
  const seedResult = await ensureAdminSeeded(env);
  if (!seedResult.ok) {
    return { ok: false, response: jsonResponse({ error: seedResult.error }, { status: 500, pathname, isProd }) };
  }

  const cookies = parseCookies(request.headers.get('cookie'));
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) {
    return {
      ok: false,
      response: jsonResponse({ error: 'يرجى تسجيل الدخول أولًا.' }, { status: 401, pathname, isProd }),
    };
  }

  const tokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();
  const session = await env.DB.prepare(
    `SELECT
      s.id AS session_id,
      s.admin_id,
      s.token_hash,
      s.csrf_token,
      s.expires_at,
      a.username
    FROM sessions s
    INNER JOIN admins a ON a.id = s.admin_id
    WHERE s.token_hash = ? AND s.expires_at > ?
    LIMIT 1`
  )
    .bind(tokenHash, nowIso)
    .first();

  if (!session) {
    return {
      ok: false,
      response: jsonResponse(
        { error: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجددًا.' },
        { status: 401, pathname, isProd }
      ),
    };
  }

  return { ok: true, session };
}

function verifyCsrf(request, session, pathname, isProd) {
  const headerToken = request.headers.get('x-csrf-token');
  if (!headerToken || !session || !safeEqualString(headerToken, session.csrf_token)) {
    return jsonResponse({ error: 'رمز الحماية (CSRF) غير صالح.' }, { status: 403, pathname, isProd });
  }
  return null;
}

async function issueSchoolSession(db, request, isProd, schoolId) {
  const rawToken = generateToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const csrfToken = generateToken(32);
  const expiresAtIso = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  await db
    .prepare('INSERT INTO school_sessions (token_hash, school_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)')
    .bind(tokenHash, schoolId, csrfToken, expiresAtIso)
    .run();

  const setCookie = buildCookieHeader(SCHOOL_SESSION_COOKIE_NAME, rawToken, {
    maxAgeSec: Math.floor(SESSION_TTL_MS / 1000),
    secure: isSecureRequest(request, isProd),
    httpOnly: true,
    sameSite: 'Strict',
    path: '/',
  });

  return { csrfToken, setCookie };
}

function clearSchoolSessionCookieHeader(request, isProd) {
  return buildCookieHeader(SCHOOL_SESSION_COOKIE_NAME, '', {
    maxAgeSec: 0,
    secure: isSecureRequest(request, isProd),
    httpOnly: true,
    sameSite: 'Strict',
    path: '/',
  });
}

async function getValidSchoolSessionByTokenHash(db, tokenHash) {
  const nowIso = new Date().toISOString();
  return db
    .prepare(
      `SELECT
        ss.token_hash,
        ss.school_id,
        ss.csrf_token,
        ss.expires_at,
        ss.created_at,
        s.slug AS school_slug
      FROM school_sessions ss
      INNER JOIN schools s ON s.id = ss.school_id
      WHERE ss.token_hash = ?
        AND ss.expires_at > ?
        AND s.is_active = 1
        AND s.manager_enabled = 1
        AND s.slug != ?
      LIMIT 1`
    )
    .bind(tokenHash, nowIso, SHOWCASE_SLUG)
    .first();
}

async function authenticateSchoolManager(request, env, school, pathname, isProd) {
  if (!school || !school.manager_enabled) {
    return {
      ok: false,
      response: jsonResponse({ error: 'لوحة إدارة هذه المدرسة موقوفة حاليًا.' }, { status: 401, pathname, isProd }),
    };
  }
  const cookies = parseCookies(request.headers.get('cookie'));
  const rawToken = cookies[SCHOOL_SESSION_COOKIE_NAME];
  if (!rawToken) {
    return {
      ok: false,
      response: jsonResponse({ error: 'يرجى تسجيل الدخول أولًا.' }, { status: 401, pathname, isProd }),
    };
  }
  const tokenHash = await sha256Hex(rawToken);
  const session = await getValidSchoolSessionByTokenHash(env.DB, tokenHash);
  if (!session || Number(session.school_id) !== Number(school.id)) {
    return {
      ok: false,
      response: jsonResponse(
        { error: 'انتهت صلاحية الجلسة أو أنها غير صالحة لهذه المدرسة، يرجى تسجيل الدخول مجددًا.' },
        { status: 401, pathname, isProd }
      ),
    };
  }
  return { ok: true, session };
}

function buildSchoolManageStats(school, impact) {
  return {
    visits: Number(school.visits_count || 0),
    totalReplies: impact.totalReplies,
    publicReplies: impact.publicReplies,
    pendingReplies: Number(impact.pendingReplies || 0),
    privateReplies: Math.max(0, impact.totalReplies - impact.publicReplies),
    repliesWithPhotos: impact.repliesWithPhotos,
    quizCompletions: impact.quizCompletions,
    avgQuizPercent: impact.avgQuizPercent,
    surveyCount: impact.surveyCount,
    avgSatisfaction: impact.avgSatisfaction,
    avgPrideRating: impact.avgPrideRating,
    knowledgeGrowthPercent: impact.knowledgeGrowthPercent,
  };
}

// --- Public Reply Handler ---

async function handleCreateReply(request, env, school, pathname, isProd) {
  const ip = getClientIp(request);
  const limitStatus = replyLimiter.consume(ip);
  if (!limitStatus.allowed) {
    return jsonResponse(
      { error: 'تم إرسال عدد كبير من المشاركات خلال فترة قصيرة، يرجى المحاولة لاحقًا.' },
      {
        status: 429,
        pathname,
        isProd,
        extraHeaders: { 'Retry-After': String(limitStatus.retryAfterSec) },
      }
    );
  }

  const parsed = await readJsonBody(request, MAX_REPLY_JSON_BODY_BYTES);
  if (!parsed.ok) {
    return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
  }

  const validation = validateReplyInput(parsed.data);
  if (!validation.ok) {
    return jsonResponse({ error: validation.error }, { status: 400, pathname, isProd });
  }

  const cfg = school && school.custom_config ? school.custom_config : {};
  let effectiveIsPublic = validation.data.is_public;
  if (cfg.gallery_mode === 'private_only') effectiveIsPublic = 0;
  else if (cfg.gallery_mode === 'public_only' && !effectiveIsPublic) {
    return jsonResponse({ error: 'تتطلب هذه المدرسة الموافقة على عرض المشاركة في المعرض.' }, { status: 400, pathname, isProd });
  }

  const requiresApproval = school.slug === SHOWCASE_SLUG ? true : Boolean(cfg.require_reply_approval);
  const moderationStatus = effectiveIsPublic === 1 && requiresApproval ? 'pending' : 'approved';

  const reply = await createReply(env.DB, {
    school_id: school.id,
    name: validation.data.name,
    role: validation.data.role,
    message: validation.data.message,
    image_data: validation.data.image_data,
    is_public: effectiveIsPublic,
    public_name: effectiveIsPublic ? validation.data.public_name || 'مشاركة مدرسية' : '',
    moderation_status: moderationStatus,
  });

  return jsonResponse(
    {
      ok: true,
      pendingApproval: moderationStatus === 'pending',
      reply: {
        id: reply.id,
        name: reply.name,
        public_name: reply.public_name || '',
        is_public: Number(reply.is_public ?? 1),
        moderation_status: reply.moderation_status || moderationStatus,
        role: reply.role,
        message: reply.message,
        image_data: reply.image_data ?? null,
        created_at: reply.created_at,
      },
    },
    { status: 201, pathname, isProd }
  );
}

async function handleCreateImpact(request, env, school, pathname, isProd) {
  const ip = getClientIp(request);
  const limitStatus = replyLimiter.consume(ip);
  if (!limitStatus.allowed) {
    return jsonResponse(
      { error: 'تم إرسال عدد كبير من الطلبات خلال فترة قصيرة، يرجى المحاولة لاحقًا.' },
      {
        status: 429,
        pathname,
        isProd,
        extraHeaders: { 'Retry-After': String(limitStatus.retryAfterSec) },
      }
    );
  }

  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
  }

  const validation = validateImpactInput(parsed.data);
  if (!validation.ok) {
    return jsonResponse({ error: validation.error }, { status: 400, pathname, isProd });
  }

  await createImpactMetric(env.DB, {
    school_id: school.id,
    ...validation.data,
  });

  return jsonResponse({ ok: true }, { status: 201, pathname, isProd });
}

// --- Main Worker Router ---

async function trackPageVisit(env, ctx) {
  const p = incrementSiteVisits(env.DB);
  if (ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(p);
  } else {
    await p;
  }
}

async function trackSchoolVisit(env, ctx, schoolId) {
  const p = incrementSchoolVisits(env.DB, schoolId);
  if (ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(p);
  } else {
    await p;
  }
}

async function handleRequest(request, env, ctx) {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const method = request.method.toUpperCase();
  const isProd = isProductionEnv(env);

  // --- Healthcheck ---
  if (pathname === '/health' && (method === 'GET' || method === 'HEAD')) {
    try {
      const row = await env.DB.prepare('SELECT 1 AS ok').first();
      if (!row || Number(row.ok) !== 1) {
        return jsonResponse({ ok: false, db: false }, { status: 503, pathname, isProd });
      }
      return jsonResponse({ ok: true, db: true }, { status: 200, pathname, isProd });
    } catch {
      return jsonResponse({ ok: false, db: false }, { status: 503, pathname, isProd });
    }
  }

  if (env && env.DB) {
    await ensureSchoolPortalSchema(env.DB);
  }

  // --- Public HTML Routes ---
  if ((pathname === '/' || pathname === '/index.html') && (method === 'GET' || method === 'HEAD')) {
    const school = await getShowcaseSchool(env.DB);
    if (!school) {
      return htmlResponse(renderNotFound(), { status: 404, pathname, isProd });
    }
    if (method === 'GET') {
      await trackPageVisit(env, ctx);
    }
    const platformSettings = await getPlatformSettings(env.DB);
    const previewVersionRaw = (url.searchParams.get('preview_version') || '').trim();
    const themeVersionOverride = ALLOWED_THEME_VERSIONS.includes(previewVersionRaw) ? previewVersionRaw : '';
    return htmlResponse(
      renderInitiative(toShowcasePreviewSchool(school), {
        isRoot: true,
        includeBranding: true,
        platformSettings,
        origin: url.origin,
        themeVersionOverride,
      }),
      { status: 200, pathname, isProd, cacheControl: 'no-cache' }
    );
  }

  if ((pathname === '/responses' || pathname === '/responses.html') && (method === 'GET' || method === 'HEAD')) {
    const school = await getShowcaseSchool(env.DB);
    if (!school) {
      return htmlResponse(renderNotFound(), { status: 404, pathname, isProd });
    }
    const platformSettings = await getPlatformSettings(env.DB);
    return htmlResponse(
      renderResponses(toShowcasePreviewSchool(school), {
        isRoot: true,
        includeBranding: true,
        platformSettings,
        origin: url.origin,
      }),
      {
        status: 200,
        pathname,
        isProd,
        cacheControl: 'no-cache',
      }
    );
  }

  if ((pathname === '/quiz' || pathname === '/quiz/') && (method === 'GET' || method === 'HEAD')) {
    const school = await getShowcaseSchool(env.DB);
    if (!school) {
      return htmlResponse(renderNotFound(), { status: 404, pathname, isProd });
    }
    const platformSettings = await getPlatformSettings(env.DB);
    return htmlResponse(
      renderQuizPage(toShowcasePreviewSchool(school), {
        isRoot: true,
        includeBranding: true,
        platformSettings,
        origin: url.origin,
      }),
      { status: 200, pathname, isProd, cacheControl: 'no-cache' }
    );
  }

  // White-label tenant responses: /s/:slug/responses
  const tenantRespMatch = pathname.match(/^\/s\/([^/]+)\/responses\/?$/);
  if (tenantRespMatch && (method === 'GET' || method === 'HEAD')) {
    let slug;
    try {
      slug = decodeURIComponent(tenantRespMatch[1]).trim().toLowerCase();
    } catch {
      return htmlResponse(renderNotFound(), { status: 404, pathname, isProd });
    }
    if (slug === SHOWCASE_SLUG) {
      return htmlResponse(renderNotFound(), { status: 404, pathname, isProd });
    }
    const school = await getActiveSchoolBySlug(env.DB, slug);
    if (!school) {
      return htmlResponse(renderNotFound(), { status: 404, pathname, isProd });
    }
    return htmlResponse(renderResponses(school, { isRoot: false, includeBranding: false, origin: url.origin }), {
      status: 200,
      pathname,
      isProd,
      cacheControl: 'no-cache',
    });
  }

  // White-label tenant quiz: /s/:slug/quiz
  const tenantQuizMatch = pathname.match(/^\/s\/([^/]+)\/quiz\/?$/);
  if (tenantQuizMatch && (method === 'GET' || method === 'HEAD')) {
    let slug;
    try {
      slug = decodeURIComponent(tenantQuizMatch[1]).trim().toLowerCase();
    } catch {
      return htmlResponse(renderNotFound(), { status: 404, pathname, isProd });
    }
    if (slug === SHOWCASE_SLUG) {
      return htmlResponse(renderNotFound(), { status: 404, pathname, isProd });
    }
    const school = await getActiveSchoolBySlug(env.DB, slug);
    if (!school) {
      return htmlResponse(renderNotFound(), { status: 404, pathname, isProd });
    }
    return htmlResponse(
      renderQuizPage(school, {
        isRoot: false,
        includeBranding: false,
        origin: url.origin,
      }),
      { status: 200, pathname, isProd, cacheControl: 'no-cache' }
    );
  }

  // White-label tenant management portal: /s/:slug/manage (zero Upgrade, zero /admin)
  const tenantManageMatch = pathname.match(/^\/s\/([^/]+)\/manage\/?$/);
  if (tenantManageMatch && (method === 'GET' || method === 'HEAD')) {
    let slug;
    try {
      slug = decodeURIComponent(tenantManageMatch[1]).trim().toLowerCase();
    } catch {
      return htmlResponse(renderNotFound(), { status: 404, pathname, isProd });
    }
    if (slug === SHOWCASE_SLUG) {
      return htmlResponse(renderNotFound(), { status: 404, pathname, isProd });
    }
    const school = await getActiveSchoolBySlug(env.DB, slug);
    if (!school) {
      return htmlResponse(renderNotFound(), { status: 404, pathname, isProd });
    }
    return htmlResponse(renderSchoolManage(school), {
      status: 200,
      pathname,
      isProd,
      cacheControl: 'no-store',
    });
  }

  // White-label tenant initiative: /s/:slug (100% pure white-label, zero Upgrade references)
  const tenantMatch = pathname.match(/^\/s\/([^/]+)\/?$/);
  if (tenantMatch && (method === 'GET' || method === 'HEAD')) {
    let slug;
    try {
      slug = decodeURIComponent(tenantMatch[1]).trim().toLowerCase();
    } catch {
      return htmlResponse(renderNotFound(), { status: 404, pathname, isProd });
    }
    if (slug === SHOWCASE_SLUG) {
      return htmlResponse(renderNotFound(), { status: 404, pathname, isProd });
    }
    const school = await getActiveSchoolBySlug(env.DB, slug);
    if (!school) {
      return htmlResponse(renderNotFound(), { status: 404, pathname, isProd });
    }
    if (method === 'GET') {
      await trackPageVisit(env, ctx);
      await trackSchoolVisit(env, ctx, school.id);
    }
    const previewVersionRaw = (url.searchParams.get('preview_version') || '').trim();
    const themeVersionOverride = ALLOWED_THEME_VERSIONS.includes(previewVersionRaw) ? previewVersionRaw : '';
    return htmlResponse(
      renderInitiative(school, {
        isRoot: false,
        includeBranding: false,
        origin: url.origin,
        themeVersionOverride,
      }),
      { status: 200, pathname, isProd, cacheControl: 'no-cache' }
    );
  }

  // --- Public Replies APIs ---
  if (pathname === '/api/replies') {
    if (method === 'GET') {
      const school = await getShowcaseSchool(env.DB);
      if (!school) return jsonResponse({ error: 'المدرسة غير متاحة.' }, { status: 404, pathname, isProd });
      const replies = await listRepliesBySchoolId(env.DB, school.id);
      return jsonResponse({ replies }, { status: 200, pathname, isProd });
    }
    if (method === 'POST') {
      const school = await getShowcaseSchool(env.DB);
      if (!school) return jsonResponse({ error: 'المدرسة غير متاحة.' }, { status: 404, pathname, isProd });
      return handleCreateReply(request, env, school, pathname, isProd);
    }
  }

  const tenantApiRepliesMatch = pathname.match(/^\/api\/s\/([^/]+)\/replies\/?$/);
  if (tenantApiRepliesMatch) {
    let slug;
    try {
      slug = decodeURIComponent(tenantApiRepliesMatch[1]).trim().toLowerCase();
    } catch {
      return jsonResponse({ error: 'المدرسة غير موجودة أو غير مفعّلة.' }, { status: 404, pathname, isProd });
    }
    if (slug === SHOWCASE_SLUG) {
      return jsonResponse({ error: 'المدرسة غير موجودة أو غير مفعّلة.' }, { status: 404, pathname, isProd });
    }
    if (method === 'GET') {
      const school = await getActiveSchoolBySlug(env.DB, slug);
      if (!school) {
        return jsonResponse({ error: 'المدرسة غير موجودة أو غير مفعّلة.' }, { status: 404, pathname, isProd });
      }
      const replies = await listRepliesBySchoolId(env.DB, school.id);
      return jsonResponse({ replies }, { status: 200, pathname, isProd });
    }
    if (method === 'POST') {
      const school = await getActiveSchoolBySlug(env.DB, slug);
      if (!school) {
        return jsonResponse({ error: 'المدرسة غير موجودة أو غير مفعّلة.' }, { status: 404, pathname, isProd });
      }
      return handleCreateReply(request, env, school, pathname, isProd);
    }
  }

  // --- Public Impact APIs ---
  if (pathname === '/api/impact') {
    if (method === 'GET') {
      const school = await getShowcaseSchool(env.DB);
      if (!school) return jsonResponse({ error: 'المدرسة غير متاحة.' }, { status: 404, pathname, isProd });
      const summary = await getImpactSummaryBySchool(env.DB, toShowcasePreviewSchool(school));
      return jsonResponse(summary, { status: 200, pathname, isProd });
    }
    if (method === 'POST') {
      const school = await getShowcaseSchool(env.DB);
      if (!school) return jsonResponse({ error: 'المدرسة غير متاحة.' }, { status: 404, pathname, isProd });
      return handleCreateImpact(request, env, school, pathname, isProd);
    }
  }

  const tenantApiImpactMatch = pathname.match(/^\/api\/s\/([^/]+)\/impact\/?$/);
  if (tenantApiImpactMatch) {
    let slug;
    try {
      slug = decodeURIComponent(tenantApiImpactMatch[1]).trim().toLowerCase();
    } catch {
      return jsonResponse({ error: 'المدرسة غير موجودة أو غير مفعّلة.' }, { status: 404, pathname, isProd });
    }
    if (slug === SHOWCASE_SLUG) {
      return jsonResponse({ error: 'المدرسة غير موجودة أو غير مفعّلة.' }, { status: 404, pathname, isProd });
    }
    if (method === 'GET') {
      const school = await getActiveSchoolBySlug(env.DB, slug);
      if (!school) {
        return jsonResponse({ error: 'المدرسة غير موجودة أو غير مفعّلة.' }, { status: 404, pathname, isProd });
      }
      const summary = await getImpactSummaryBySchool(env.DB, school);
      return jsonResponse(summary, { status: 200, pathname, isProd });
    }
    if (method === 'POST') {
      const school = await getActiveSchoolBySlug(env.DB, slug);
      if (!school) {
        return jsonResponse({ error: 'المدرسة غير موجودة أو غير مفعّلة.' }, { status: 404, pathname, isProd });
      }
      return handleCreateImpact(request, env, school, pathname, isProd);
    }
  }

  // --- Public Platform Launch Stats (used by / showcase ONLY) ---
  if (pathname === '/api/public-stats' && method === 'GET') {
    const stats = await getPublicLaunchStats(env.DB);
    return jsonResponse(stats, { status: 200, pathname, isProd });
  }

  // --- Per-School / Teacher Isolated Management Portal APIs ---
  const tenantManageApiMatch = pathname.match(/^\/api\/s\/([^/]+)\/manage(\/.*)?$/);
  if (tenantManageApiMatch) {
    let slug;
    try {
      slug = decodeURIComponent(tenantManageApiMatch[1]).trim().toLowerCase();
    } catch {
      return jsonResponse({ error: 'المدرسة غير موجودة أو غير مفعّلة.' }, { status: 404, pathname, isProd });
    }
    if (!slug || slug === SHOWCASE_SLUG) {
      return jsonResponse({ error: 'المدرسة غير موجودة أو غير مفعّلة.' }, { status: 404, pathname, isProd });
    }
    const authRecord = await getSchoolAuthBySlug(env.DB, slug);
    if (!authRecord) {
      return jsonResponse({ error: 'المدرسة غير موجودة أو غير مفعّلة.' }, { status: 404, pathname, isProd });
    }
    const school = authRecord.school;
    const tenantPasswordHash = authRecord.manager_password_hash;
    const sub = (tenantManageApiMatch[2] || '').replace(/\/+$/, '');

    if (sub === '/login' && method === 'POST') {
      const rateKey = `school:${school.slug}:${getClientIp(request)}`;
      const status = schoolLoginLimiter.check(rateKey);
      if (!status.allowed) {
        return jsonResponse(
          { error: 'تم تجاوز عدد محاولات تسجيل الدخول المسموح بها، يرجى الانتظار ثم المحاولة مجددًا.' },
          { status: 429, pathname, isProd, extraHeaders: { 'Retry-After': String(status.retryAfterSec) } }
        );
      }

      if (!school.manager_enabled) {
        return jsonResponse(
          { error: 'تم إيقاف الدخول إلى لوحة إدارة هذه المدرسة حاليًا.' },
          { status: 403, pathname, isProd }
        );
      }

      const parsed = await readJsonBody(request);
      if (!parsed.ok) {
        return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
      }
      const username = typeof parsed.data?.username === 'string' ? parsed.data.username.trim().toLowerCase() : '';
      const password = typeof parsed.data?.password === 'string' ? parsed.data.password : '';

      if (!username || !password) {
        schoolLoginLimiter.hit(rateKey);
        return jsonResponse({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور.' }, { status: 400, pathname, isProd });
      }
      if (password.length > MAX_PASSWORD_LENGTH) {
        schoolLoginLimiter.hit(rateKey);
        return jsonResponse({ error: 'كلمة المرور طويلة جدًا.' }, { status: 400, pathname, isProd });
      }

      const hasCreds = Boolean(school.manager_username && tenantPasswordHash);
      const passwordMatches = await verifyPassword(
        password,
        hasCreds ? tenantPasswordHash : DUMMY_PASSWORD_HASH
      );
      const usernameMatches =
        hasCreds && safeEqualString(username, school.manager_username.trim().toLowerCase());

      if (!hasCreds || !usernameMatches || !passwordMatches) {
        schoolLoginLimiter.hit(rateKey);
        return jsonResponse({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' }, { status: 401, pathname, isProd });
      }

      const existingCookies = parseCookies(request.headers.get('cookie'));
      const existingToken = existingCookies[SCHOOL_SESSION_COOKIE_NAME];
      if (existingToken) {
        const existingHash = await sha256Hex(existingToken);
        await env.DB.prepare('DELETE FROM school_sessions WHERE token_hash = ?').bind(existingHash).run();
      }

      schoolLoginLimiter.reset(rateKey);
      await env.DB.prepare('DELETE FROM school_sessions WHERE expires_at <= ?')
        .bind(new Date().toISOString())
        .run();

      const { csrfToken, setCookie } = await issueSchoolSession(env.DB, request, isProd, school.id);
      return jsonResponse(
        { ok: true, csrfToken, school },
        { status: 200, pathname, isProd, extraHeaders: { 'Set-Cookie': setCookie } }
      );
    }

    if (sub === '/me' && method === 'GET') {
      const publicSchoolInfo = {
        slug: school.slug,
        school_name: school.school_name,
        manager_enabled: school.manager_enabled,
        has_manager_credentials: school.has_manager_credentials,
      };
      const cookies = parseCookies(request.headers.get('cookie'));
      const rawToken = cookies[SCHOOL_SESSION_COOKIE_NAME];
      if (!rawToken) {
        return jsonResponse({ authenticated: false, school: publicSchoolInfo }, { status: 200, pathname, isProd });
      }
      const tokenHash = await sha256Hex(rawToken);
      const session = await getValidSchoolSessionByTokenHash(env.DB, tokenHash);
      if (!school.manager_enabled || !session || Number(session.school_id) !== Number(school.id)) {
        return jsonResponse(
          {
            authenticated: false,
            error: 'انتهت صلاحية الجلسة أو أنها غير صالحة لهذه المدرسة، يرجى تسجيل الدخول مجددًا.',
            school: publicSchoolInfo,
          },
          { status: 401, pathname, isProd }
        );
      }

      const impact = await getImpactSummaryBySchool(env.DB, school);
      const stats = buildSchoolManageStats(school, impact);
      return jsonResponse(
        {
          authenticated: true,
          csrfToken: session.csrf_token,
          school,
          stats,
          impact,
          versions: THEME_VERSION_CATALOG,
        },
        { status: 200, pathname, isProd }
      );
    }

    if (sub === '/logout' && method === 'POST') {
      const auth = await authenticateSchoolManager(request, env, school, pathname, isProd);
      if (!auth.ok) return auth.response;
      const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
      if (csrfErr) return csrfErr;

      await env.DB.prepare('DELETE FROM school_sessions WHERE token_hash = ?')
        .bind(auth.session.token_hash)
        .run();
      return jsonResponse(
        { ok: true },
        { status: 200, pathname, isProd, extraHeaders: { 'Set-Cookie': clearSchoolSessionCookieHeader(request, isProd) } }
      );
    }

    if (sub === '/change-password' && method === 'POST') {
      const auth = await authenticateSchoolManager(request, env, school, pathname, isProd);
      if (!auth.ok) return auth.response;
      const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
      if (csrfErr) return csrfErr;

      const rateKey = `school:${school.id}:${getClientIp(request)}`;
      const limitStatus = schoolPasswordChangeLimiter.check(rateKey);
      if (!limitStatus.allowed) {
        return jsonResponse(
          { error: 'تم تجاوز عدد محاولات تغيير كلمة المرور المسموح بها، يرجى الانتظار ثم المحاولة مجددًا.' },
          { status: 429, pathname, isProd, extraHeaders: { 'Retry-After': String(limitStatus.retryAfterSec) } }
        );
      }

      const parsed = await readJsonBody(request);
      if (!parsed.ok) {
        return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
      }
      const currentPassword = typeof parsed.data?.currentPassword === 'string' ? parsed.data.currentPassword : '';
      const newPassword = typeof parsed.data?.newPassword === 'string' ? parsed.data.newPassword : '';

      if (!currentPassword) {
        return jsonResponse({ error: 'يرجى إدخال كلمة المرور الحالية.' }, { status: 400, pathname, isProd });
      }
      if (currentPassword.length > MAX_PASSWORD_LENGTH) {
        schoolPasswordChangeLimiter.hit(rateKey);
        return jsonResponse({ error: 'كلمة المرور الحالية غير صالحة.' }, { status: 400, pathname, isProd });
      }

      const checkNew = validateNewPassword(newPassword);
      if (!checkNew.ok) {
        return jsonResponse({ error: checkNew.error }, { status: 400, pathname, isProd });
      }

      const currentMatches = await verifyPassword(
        currentPassword,
        tenantPasswordHash || DUMMY_PASSWORD_HASH
      );
      if (!tenantPasswordHash || !currentMatches) {
        schoolPasswordChangeLimiter.hit(rateKey);
        return jsonResponse({ error: 'كلمة المرور الحالية غير صحيحة.' }, { status: 400, pathname, isProd });
      }

      schoolPasswordChangeLimiter.reset(rateKey);
      const newHash = await hashPassword(newPassword);
      const rawToken = generateToken(32);
      const tokenHash = await sha256Hex(rawToken);
      const csrfToken = generateToken(32);
      const expiresAtIso = new Date(Date.now() + SESSION_TTL_MS).toISOString();

      await env.DB.batch([
        env.DB.prepare(
          "UPDATE schools SET manager_password_hash = ?, manager_updated_at = datetime('now'), updated_at = datetime('now') WHERE id = ?"
        ).bind(newHash, school.id),
        env.DB.prepare('DELETE FROM school_sessions WHERE school_id = ?').bind(school.id),
        env.DB.prepare(
          'INSERT INTO school_sessions (token_hash, school_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)'
        ).bind(tokenHash, school.id, csrfToken, expiresAtIso),
      ]);

      const setCookie = buildCookieHeader(SCHOOL_SESSION_COOKIE_NAME, rawToken, {
        maxAgeSec: Math.floor(SESSION_TTL_MS / 1000),
        secure: isSecureRequest(request, isProd),
        httpOnly: true,
        sameSite: 'Strict',
        path: '/',
      });

      return jsonResponse(
        { ok: true, csrfToken },
        { status: 200, pathname, isProd, extraHeaders: { 'Set-Cookie': setCookie } }
      );
    }

    if (sub === '/school' && method === 'PUT') {
      const auth = await authenticateSchoolManager(request, env, school, pathname, isProd);
      if (!auth.ok) return auth.response;
      const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
      if (csrfErr) return csrfErr;

      const parsed = await readJsonBody(request, MAX_REPLY_JSON_BODY_BYTES);
      if (!parsed.ok) {
        return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
      }
      const body = parsed.data;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return jsonResponse({ error: 'بيانات المدرسة غير صالحة.' }, { status: 400, pathname, isProd });
      }

      const merged = {
        school_name: body.school_name !== undefined ? body.school_name : school.school_name,
        teacher_title: body.teacher_title !== undefined ? body.teacher_title : school.teacher_title,
        teacher_name: body.teacher_name !== undefined ? body.teacher_name : school.teacher_name,
        principal_title: body.principal_title !== undefined ? body.principal_title : school.principal_title,
        principal_name: body.principal_name !== undefined ? body.principal_name : school.principal_name,
        logo_data: body.logo_data !== undefined ? body.logo_data : school.logo_data,
        custom_config: body.custom_config !== undefined ? body.custom_config : school.custom_config,
      };
      const check = validateSchoolSelfUpdateInput(merged);
      if (!check.ok) {
        return jsonResponse({ error: check.error }, { status: 400, pathname, isProd });
      }

      const updated = await updateSchoolSelf(env.DB, school.id, check.data);
      return jsonResponse({ ok: true, school: updated }, { status: 200, pathname, isProd });
    }

    if (sub === '/replies/export.csv' && method === 'GET') {
      const auth = await authenticateSchoolManager(request, env, school, pathname, isProd);
      if (!auth.ok) return auth.response;

      const search = (url.searchParams.get('search') || url.searchParams.get('q') || '').trim().slice(0, 120);
      const roleRaw = (url.searchParams.get('role') || '').trim();
      const role = roleRaw && ALLOWED_ROLES.includes(roleRaw) ? roleRaw : '';
      const statusRaw = (url.searchParams.get('status') || '').trim();
      const status = statusRaw && ALLOWED_MODERATION_STATUSES.includes(statusRaw) ? statusRaw : '';

      const { replies } = await listSchoolManageReplies(env.DB, school.id, {
        search,
        role,
        status,
        limit: 100_000,
        offset: 0,
      });

      const statusLabel = (s) => (s === 'pending' ? 'بانتظار الموافقة' : s === 'rejected' ? 'مرفوضة' : 'معتمدة');
      const headersList = ['الرقم', 'الاسم', 'الاسم في المعرض', 'المسمى', 'حالة العرض', 'حالة الموافقة', 'المشاركة', 'التاريخ'];
      const lines = [headersList.map(escapeCsvCell).join(',')];
      for (const r of replies) {
        lines.push(
          [
            r.id,
            r.name,
            r.public_name || '',
            r.role,
            Number(r.is_public ?? 1) === 1 ? 'عام في المعرض' : 'خاص بالشهادة فقط',
            statusLabel(r.moderation_status),
            r.message,
            r.created_at,
          ]
            .map(escapeCsvCell)
            .join(',')
        );
      }

      const safeFileSlug = school.slug.replace(/[^a-z0-9-]/gi, '') || 'school';
      const csvContent = '\uFEFF' + lines.join('\r\n');
      const headers = new Headers({
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="school-${safeFileSlug}-replies.csv"`,
      });
      applySecurityHeaders(headers, pathname, isProd);
      return new Response(csvContent, { status: 200, headers });
    }

    if (sub === '/replies/approve-all' && method === 'POST') {
      const auth = await authenticateSchoolManager(request, env, school, pathname, isProd);
      if (!auth.ok) return auth.response;
      const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
      if (csrfErr) return csrfErr;

      const approvedCount = await approveAllPendingReplies(env.DB, { schoolId: school.id });
      const pendingCount = await countPendingReplies(env.DB, { schoolId: school.id });
      return jsonResponse({ ok: true, approvedCount, pendingCount }, { status: 200, pathname, isProd });
    }

    const manageReplyModerateMatch = sub.match(/^\/replies\/([^/]+)\/moderate$/);
    if (manageReplyModerateMatch && method === 'POST') {
      const auth = await authenticateSchoolManager(request, env, school, pathname, isProd);
      if (!auth.ok) return auth.response;
      const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
      if (csrfErr) return csrfErr;

      const replyId = Number(manageReplyModerateMatch[1]);
      if (!Number.isInteger(replyId) || replyId <= 0) {
        return jsonResponse({ error: 'معرّف المشاركة غير صالح.' }, { status: 400, pathname, isProd });
      }
      const parsed = await readJsonBody(request);
      if (!parsed.ok) {
        return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
      }
      const status = typeof parsed.data?.status === 'string' ? parsed.data.status.trim() : '';
      if (!ALLOWED_MODERATION_STATUSES.includes(status)) {
        return jsonResponse({ error: 'حالة الموافقة غير صالحة (approved أو pending أو rejected).' }, { status: 400, pathname, isProd });
      }
      const updated = await moderateSchoolReply(env.DB, school.id, replyId, status);
      if (!updated) {
        return jsonResponse({ error: 'المشاركة غير موجودة.' }, { status: 404, pathname, isProd });
      }
      const pendingCount = await countPendingReplies(env.DB, { schoolId: school.id });
      return jsonResponse({ ok: true, reply: updated, pendingCount }, { status: 200, pathname, isProd });
    }

    if (sub === '/replies') {
      if (method === 'GET') {
        const auth = await authenticateSchoolManager(request, env, school, pathname, isProd);
        if (!auth.ok) return auth.response;

        const search = (url.searchParams.get('search') || url.searchParams.get('q') || '').trim().slice(0, 120);
        const roleRaw = (url.searchParams.get('role') || '').trim();
        const role = roleRaw && ALLOWED_ROLES.includes(roleRaw) ? roleRaw : '';
        const statusRaw = (url.searchParams.get('status') || '').trim();
        const status = statusRaw && ALLOWED_MODERATION_STATUSES.includes(statusRaw) ? statusRaw : '';
        const rawLimit = Number(url.searchParams.get('limit'));
        const rawOffset = Number(url.searchParams.get('offset'));
        const limit = Math.min(500, Math.max(1, Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : 200));
        const offset = Math.max(0, Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0);

        const data = await listSchoolManageReplies(env.DB, school.id, { search, role, status, limit, offset });
        return jsonResponse(data, { status: 200, pathname, isProd });
      }
      if (method === 'POST') {
        const auth = await authenticateSchoolManager(request, env, school, pathname, isProd);
        if (!auth.ok) return auth.response;
        const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
        if (csrfErr) return csrfErr;

        const parsed = await readJsonBody(request, MAX_REPLY_JSON_BODY_BYTES);
        if (!parsed.ok) {
          return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
        }
        const validation = validateReplyInput(parsed.data);
        if (!validation.ok) {
          return jsonResponse({ error: validation.error }, { status: 400, pathname, isProd });
        }

        const reply = await createReply(env.DB, {
          school_id: school.id,
          name: validation.data.name,
          role: validation.data.role,
          message: validation.data.message,
          image_data: validation.data.image_data,
          is_public: validation.data.is_public,
          public_name: validation.data.public_name,
        });
        return jsonResponse({ ok: true, reply }, { status: 201, pathname, isProd });
      }
    }

    const manageReplyIdMatch = sub.match(/^\/replies\/([^/]+)$/);
    if (manageReplyIdMatch) {
      const replyId = Number(manageReplyIdMatch[1]);
      if (method === 'PUT') {
        const auth = await authenticateSchoolManager(request, env, school, pathname, isProd);
        if (!auth.ok) return auth.response;
        const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
        if (csrfErr) return csrfErr;

        if (!Number.isInteger(replyId) || replyId <= 0) {
          return jsonResponse({ error: 'معرّف المشاركة غير صالح.' }, { status: 400, pathname, isProd });
        }

        const parsed = await readJsonBody(request, MAX_REPLY_JSON_BODY_BYTES);
        if (!parsed.ok) {
          return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
        }
        const body = parsed.data;
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          return jsonResponse({ error: 'بيانات المشاركة غير صالحة.' }, { status: 400, pathname, isProd });
        }

        const existing = await getSchoolReplyById(env.DB, school.id, replyId);
        if (!existing) {
          return jsonResponse({ error: 'المشاركة غير موجودة.' }, { status: 404, pathname, isProd });
        }

        const merged = {
          name: body.name !== undefined ? body.name : existing.name,
          role: body.role !== undefined ? body.role : existing.role,
          message: body.message !== undefined ? body.message : existing.message,
          is_public: body.is_public !== undefined ? body.is_public : Number(existing.is_public ?? 1) === 1,
          public_name: body.public_name !== undefined ? body.public_name : (existing.public_name || ''),
          image_data: body.remove_image === true ? null : (body.image_data !== undefined ? body.image_data : undefined),
        };
        const validation = validateReplyInput(merged);
        if (!validation.ok) {
          return jsonResponse({ error: validation.error }, { status: 400, pathname, isProd });
        }

        const updated = await updateSchoolReply(env.DB, school.id, replyId, {
          name: validation.data.name,
          role: validation.data.role,
          message: validation.data.message,
          is_public: validation.data.is_public,
          public_name: validation.data.public_name,
          remove_image: body.remove_image === true,
          image_data: body.image_data !== undefined ? validation.data.image_data : undefined,
        });
        if (!updated) {
          return jsonResponse({ error: 'المشاركة غير موجودة.' }, { status: 404, pathname, isProd });
        }
        return jsonResponse({ ok: true, reply: updated }, { status: 200, pathname, isProd });
      }

      if (method === 'DELETE') {
        const auth = await authenticateSchoolManager(request, env, school, pathname, isProd);
        if (!auth.ok) return auth.response;
        const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
        if (csrfErr) return csrfErr;

        if (!Number.isInteger(replyId) || replyId <= 0) {
          return jsonResponse({ error: 'معرّف المشاركة غير صالح.' }, { status: 400, pathname, isProd });
        }

        const deleted = await deleteSchoolReply(env.DB, school.id, replyId);
        if (!deleted) {
          return jsonResponse({ error: 'المشاركة غير موجودة.' }, { status: 404, pathname, isProd });
        }
        return jsonResponse({ ok: true }, { status: 200, pathname, isProd });
      }
    }

    if (sub === '/impact' && method === 'GET') {
      const auth = await authenticateSchoolManager(request, env, school, pathname, isProd);
      if (!auth.ok) return auth.response;

      const impact = await getImpactSummaryBySchool(env.DB, school);
      return jsonResponse(
        { ...impact, visits: Number(school.visits_count || 0) },
        { status: 200, pathname, isProd }
      );
    }

    return jsonResponse({ error: 'نقطة النهاية غير موجودة.' }, { status: 404, pathname, isProd });
  }

  // --- Private Admin Dashboard UI ---
  if ((pathname === '/admin' || pathname === '/admin/') && (method === 'GET' || method === 'HEAD')) {
    return htmlResponse(adminTemplate, {
      status: 200,
      pathname,
      isProd,
      cacheControl: 'no-store',
    });
  }

  // --- Admin Auth Endpoints ---
  if (pathname === '/api/admin/auth-config' && method === 'GET') {
    const googleClientId = typeof env.GOOGLE_CLIENT_ID === 'string' ? env.GOOGLE_CLIENT_ID.trim() : '';
    return jsonResponse(
      {
        googleEnabled: Boolean(googleClientId),
        googleClientId,
      },
      { status: 200, pathname, isProd }
    );
  }

  if (pathname === '/api/admin/login' && method === 'POST') {
    const seedResult = await ensureAdminSeeded(env);
    if (!seedResult.ok) {
      return jsonResponse({ error: seedResult.error }, { status: 500, pathname, isProd });
    }

    const ip = getClientIp(request);
    const meta = getAttemptMeta(request);
    const status = loginLimiter.check(ip);
    if (!status.allowed) {
      await recordLoginAttempt(env.DB, {
        method: 'password',
        identifier: '(غير محدد)',
        display_name: '',
        status: 'rate_limited',
        reason: 'تجاوز الحد المسموح لمحاولات الدخول',
        ...meta,
      });
      return jsonResponse(
        {
          error: 'تم تجاوز عدد محاولات تسجيل الدخول المسموح بها، يرجى الانتظار ثم المحاولة مجددًا.',
        },
        {
          status: 429,
          pathname,
          isProd,
          extraHeaders: { 'Retry-After': String(status.retryAfterSec) },
        }
      );
    }

    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
    }

    const username = typeof parsed.data?.username === 'string' ? parsed.data.username.trim() : '';
    const password = typeof parsed.data?.password === 'string' ? parsed.data.password : '';

    if (!username || !password) {
      loginLimiter.hit(ip);
      await recordLoginAttempt(env.DB, {
        method: 'password',
        identifier: username || '(فارغ)',
        display_name: '',
        status: 'invalid_credentials',
        reason: 'بيانات دخول ناقصة',
        ...meta,
      });
      return jsonResponse({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور.' }, { status: 400, pathname, isProd });
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      loginLimiter.hit(ip);
      await recordLoginAttempt(env.DB, {
        method: 'password',
        identifier: username,
        display_name: '',
        status: 'invalid_credentials',
        reason: 'كلمة المرور طويلة جدًا',
        ...meta,
      });
      return jsonResponse({ error: 'كلمة المرور طويلة جدًا.' }, { status: 400, pathname, isProd });
    }

    const admin = await env.DB.prepare('SELECT * FROM admins WHERE username = ? LIMIT 1')
      .bind(username)
      .first();

    const passwordMatches = await verifyPassword(
      password,
      admin ? admin.password_hash : DUMMY_PASSWORD_HASH
    );

    if (!admin || !passwordMatches) {
      loginLimiter.hit(ip);
      await recordLoginAttempt(env.DB, {
        method: 'password',
        identifier: username,
        display_name: '',
        status: 'invalid_credentials',
        reason: 'اسم المستخدم أو كلمة المرور غير صحيحة',
        ...meta,
      });
      return jsonResponse({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' }, { status: 401, pathname, isProd });
    }

    // Revoke any existing session cookie if caller was already logged in
    const existingCookies = parseCookies(request.headers.get('cookie'));
    const existingToken = existingCookies[SESSION_COOKIE_NAME];
    if (existingToken) {
      const existingHash = await sha256Hex(existingToken);
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(existingHash).run();
    }

    loginLimiter.reset(ip);
    await env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?')
      .bind(new Date().toISOString())
      .run();

    const { csrfToken, setCookie } = await issueSession(env.DB, request, isProd, admin.id);

    await recordLoginAttempt(env.DB, {
      method: 'password',
      identifier: admin.username,
      display_name: admin.username,
      status: 'success',
      reason: '',
      ...meta,
    });

    return jsonResponse(
      {
        ok: true,
        admin: { id: admin.id, username: admin.username },
        csrfToken,
      },
      {
        status: 200,
        pathname,
        isProd,
        extraHeaders: { 'Set-Cookie': setCookie },
      }
    );
  }

  if (pathname === '/api/admin/login/google' && method === 'POST') {
    const googleClientId = typeof env.GOOGLE_CLIENT_ID === 'string' ? env.GOOGLE_CLIENT_ID.trim() : '';
    if (!googleClientId) {
      return jsonResponse(
        { error: 'تسجيل الدخول عبر Google غير مفعّل حاليًا.' },
        { status: 503, pathname, isProd }
      );
    }

    const seedResult = await ensureAdminSeeded(env);
    if (!seedResult.ok) {
      return jsonResponse({ error: seedResult.error }, { status: 500, pathname, isProd });
    }

    const ip = getClientIp(request);
    const meta = getAttemptMeta(request);
    const status = loginLimiter.check(ip);
    if (!status.allowed) {
      await recordLoginAttempt(env.DB, {
        method: 'google',
        identifier: '(google)',
        display_name: '',
        status: 'rate_limited',
        reason: 'تجاوز الحد المسموح لمحاولات الدخول',
        ...meta,
      });
      return jsonResponse(
        {
          error: 'تم تجاوز عدد محاولات تسجيل الدخول المسموح بها، يرجى الانتظار ثم المحاولة مجددًا.',
        },
        {
          status: 429,
          pathname,
          isProd,
          extraHeaders: { 'Retry-After': String(status.retryAfterSec) },
        }
      );
    }

    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
    }

    const credential = typeof parsed.data?.credential === 'string' ? parsed.data.credential.trim() : '';
    if (!credential) {
      loginLimiter.hit(ip);
      await recordLoginAttempt(env.DB, {
        method: 'google',
        identifier: '(google)',
        display_name: '',
        status: 'invalid_token',
        reason: 'رمز Google مفقود',
        ...meta,
      });
      return jsonResponse({ error: 'رمز تسجيل الدخول عبر Google مطلوب.' }, { status: 400, pathname, isProd });
    }

    const verified = await verifyGoogleIdToken(credential, googleClientId);
    if (!verified || !verified.ok || !verified.payload?.email) {
      loginLimiter.hit(ip);
      await recordLoginAttempt(env.DB, {
        method: 'google',
        identifier: '(google)',
        display_name: '',
        status: 'invalid_token',
        reason: verified?.error || 'رمز Google غير صالح',
        ...meta,
      });
      return jsonResponse(
        { error: verified?.error || 'تعذّر التحقق من حساب Google.' },
        { status: 401, pathname, isProd }
      );
    }

    const ownerEmail =
      typeof env.OWNER_EMAIL === 'string' && env.OWNER_EMAIL.trim().length > 0
        ? env.OWNER_EMAIL.trim()
        : DEFAULT_OWNER_EMAIL;
    const email = String(verified.payload.email).trim();
    const displayName = typeof verified.payload.name === 'string' ? verified.payload.name.trim() : '';

    if (email.toLowerCase() !== ownerEmail.toLowerCase()) {
      loginLimiter.hit(ip);
      await recordLoginAttempt(env.DB, {
        method: 'google',
        identifier: email,
        display_name: displayName,
        status: 'denied_email',
        reason: 'بريد Google غير مصرح له',
        ...meta,
      });
      return jsonResponse(
        { error: 'عذرًا، هذا البريد غير مصرّح له بالدخول إلى لوحة الإدارة.' },
        { status: 403, pathname, isProd }
      );
    }

    const admin = await env.DB.prepare('SELECT * FROM admins ORDER BY id ASC LIMIT 1').first();
    if (!admin) {
      return jsonResponse({ error: 'حساب المالك غير مهيّأ في قاعدة البيانات.' }, { status: 500, pathname, isProd });
    }

    const existingCookies = parseCookies(request.headers.get('cookie'));
    const existingToken = existingCookies[SESSION_COOKIE_NAME];
    if (existingToken) {
      const existingHash = await sha256Hex(existingToken);
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(existingHash).run();
    }

    loginLimiter.reset(ip);
    await env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?')
      .bind(new Date().toISOString())
      .run();

    const { csrfToken, setCookie } = await issueSession(env.DB, request, isProd, admin.id);

    await recordLoginAttempt(env.DB, {
      method: 'google',
      identifier: email,
      display_name: displayName,
      status: 'success',
      reason: '',
      ...meta,
    });

    return jsonResponse(
      {
        ok: true,
        admin: { id: admin.id, username: admin.username },
        csrfToken,
      },
      {
        status: 200,
        pathname,
        isProd,
        extraHeaders: { 'Set-Cookie': setCookie },
      }
    );
  }

  if (pathname === '/api/admin/login-attempts') {
    if (method === 'GET') {
      const auth = await authenticateAdmin(request, env, pathname, isProd);
      if (!auth.ok) return auth.response;
      const rawLimit = Number(url.searchParams.get('limit'));
      const limit = Math.min(500, Math.max(1, Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : 100));
      const attempts = await listLoginAttempts(env.DB, limit);
      return jsonResponse({ attempts }, { status: 200, pathname, isProd });
    }
    if (method === 'DELETE') {
      const auth = await authenticateAdmin(request, env, pathname, isProd);
      if (!auth.ok) return auth.response;
      const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
      if (csrfErr) return csrfErr;
      await clearLoginAttempts(env.DB);
      return jsonResponse({ ok: true }, { status: 200, pathname, isProd });
    }
  }

  if (pathname === '/api/admin/me' && method === 'GET') {
    const auth = await authenticateAdmin(request, env, pathname, isProd);
    if (!auth.ok) return auth.response;
    return jsonResponse(
      {
        authenticated: true,
        admin: {
          id: auth.session.admin_id,
          username: auth.session.username,
        },
        csrfToken: auth.session.csrf_token,
      },
      { status: 200, pathname, isProd }
    );
  }

  if (pathname === '/api/admin/logout' && method === 'POST') {
    const auth = await authenticateAdmin(request, env, pathname, isProd);
    if (!auth.ok) return auth.response;
    const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
    if (csrfErr) return csrfErr;

    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?')
      .bind(auth.session.token_hash)
      .run();

    return jsonResponse(
      { ok: true },
      {
        status: 200,
        pathname,
        isProd,
        extraHeaders: { 'Set-Cookie': clearSessionCookieHeader(request, isProd) },
      }
    );
  }

  if (pathname === '/api/admin/change-password' && method === 'POST') {
    const auth = await authenticateAdmin(request, env, pathname, isProd);
    if (!auth.ok) return auth.response;
    const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
    if (csrfErr) return csrfErr;

    const rateKey = `${auth.session.admin_id}:${getClientIp(request)}`;
    const limitStatus = passwordChangeLimiter.check(rateKey);
    if (!limitStatus.allowed) {
      return jsonResponse(
        {
          error: 'تم تجاوز عدد محاولات تغيير كلمة المرور المسموح بها، يرجى الانتظار ثم المحاولة مجددًا.',
        },
        {
          status: 429,
          pathname,
          isProd,
          extraHeaders: { 'Retry-After': String(limitStatus.retryAfterSec) },
        }
      );
    }

    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
    }

    const currentPassword = typeof parsed.data?.currentPassword === 'string' ? parsed.data.currentPassword : '';
    const newPassword = typeof parsed.data?.newPassword === 'string' ? parsed.data.newPassword : '';

    if (!currentPassword) {
      return jsonResponse({ error: 'يرجى إدخال كلمة المرور الحالية.' }, { status: 400, pathname, isProd });
    }
    if (currentPassword.length > MAX_PASSWORD_LENGTH) {
      passwordChangeLimiter.hit(rateKey);
      return jsonResponse({ error: 'كلمة المرور الحالية غير صالحة.' }, { status: 400, pathname, isProd });
    }

    const checkNew = validateNewPassword(newPassword);
    if (!checkNew.ok) {
      return jsonResponse({ error: checkNew.error }, { status: 400, pathname, isProd });
    }

    const admin = await env.DB.prepare('SELECT * FROM admins WHERE id = ? LIMIT 1')
      .bind(auth.session.admin_id)
      .first();
    const currentMatches = await verifyPassword(
      currentPassword,
      admin ? admin.password_hash : DUMMY_PASSWORD_HASH
    );

    if (!admin || !currentMatches) {
      passwordChangeLimiter.hit(rateKey);
      return jsonResponse({ error: 'كلمة المرور الحالية غير صحيحة.' }, { status: 400, pathname, isProd });
    }

    passwordChangeLimiter.reset(rateKey);
    const newHash = await hashPassword(newPassword);
    const rawToken = generateToken(32);
    const tokenHash = await sha256Hex(rawToken);
    const csrfToken = generateToken(16);
    const expiresAtIso = new Date(Date.now() + SESSION_TTL_MS).toISOString();

    await env.DB.batch([
      env.DB.prepare("UPDATE admins SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").bind(
        newHash,
        admin.id
      ),
      env.DB.prepare('DELETE FROM sessions WHERE admin_id = ?').bind(admin.id),
      env.DB.prepare('INSERT INTO sessions (admin_id, token_hash, csrf_token, expires_at) VALUES (?, ?, ?, ?)').bind(
        admin.id,
        tokenHash,
        csrfToken,
        expiresAtIso
      ),
    ]);

    const setCookie = buildCookieHeader(SESSION_COOKIE_NAME, rawToken, {
      maxAgeSec: Math.floor(SESSION_TTL_MS / 1000),
      secure: isSecureRequest(request, isProd),
      httpOnly: true,
      sameSite: 'Strict',
      path: '/',
    });

    return jsonResponse(
      { ok: true, csrfToken },
      {
        status: 200,
        pathname,
        isProd,
        extraHeaders: { 'Set-Cookie': setCookie },
      }
    );
  }

  // --- Admin Stats ---
  if (pathname === '/api/admin/stats' && method === 'GET') {
    const auth = await authenticateAdmin(request, env, pathname, isProd);
    if (!auth.ok) return auth.response;
    const stats = await getStats(env.DB);
    return jsonResponse(stats, { status: 200, pathname, isProd });
  }

  // --- Admin Platform Settings ---
  if (pathname === '/api/admin/settings') {
    if (method === 'GET') {
      const auth = await authenticateAdmin(request, env, pathname, isProd);
      if (!auth.ok) return auth.response;
      const settings = await getPlatformSettings(env.DB);
      return jsonResponse({ settings }, { status: 200, pathname, isProd });
    }
    if (method === 'PUT') {
      const auth = await authenticateAdmin(request, env, pathname, isProd);
      if (!auth.ok) return auth.response;
      const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
      if (csrfErr) return csrfErr;

      const parsed = await readJsonBody(request);
      if (!parsed.ok) {
        return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
      }
      if (!parsed.data || typeof parsed.data !== 'object' || Array.isArray(parsed.data)) {
        return jsonResponse({ error: 'بيانات إعدادات المنصة غير صالحة.' }, { status: 400, pathname, isProd });
      }

      const current = await getPlatformSettings(env.DB);
      const body = parsed.data;
      const merged = {
        brand_name: body.brand_name !== undefined ? body.brand_name : current.brand_name,
        brand_subtitle: body.brand_subtitle !== undefined ? body.brand_subtitle : current.brand_subtitle,
        whatsapp_1_label: body.whatsapp_1_label !== undefined ? body.whatsapp_1_label : current.whatsapp_1_label,
        whatsapp_1_number: body.whatsapp_1_number !== undefined ? body.whatsapp_1_number : current.whatsapp_1_number,
        whatsapp_2_label: body.whatsapp_2_label !== undefined ? body.whatsapp_2_label : current.whatsapp_2_label,
        whatsapp_2_number: body.whatsapp_2_number !== undefined ? body.whatsapp_2_number : current.whatsapp_2_number,
        whatsapp_message: body.whatsapp_message !== undefined ? body.whatsapp_message : current.whatsapp_message,
        instagram_url: body.instagram_url !== undefined ? body.instagram_url : current.instagram_url,
        twitter_url: body.twitter_url !== undefined ? body.twitter_url : current.twitter_url,
        tiktok_url: body.tiktok_url !== undefined ? body.tiktok_url : current.tiktok_url,
        snapchat_url: body.snapchat_url !== undefined ? body.snapchat_url : current.snapchat_url,
        website_url: body.website_url !== undefined ? body.website_url : current.website_url,
      };

      const check = validatePlatformSettingsInput(merged);
      if (!check.ok) {
        return jsonResponse({ error: check.error }, { status: 400, pathname, isProd });
      }

      const settings = await updatePlatformSettings(env.DB, check.data);
      return jsonResponse({ ok: true, settings }, { status: 200, pathname, isProd });
    }
  }

  // --- Admin Versions Management (Site-Wide + Per-School) ---
  async function getVersionsOverviewD1(db) {
    const showcase = await getShowcaseSchool(db);
    const showcaseCfg = parseCustomConfig(showcase?.custom_config);
    const siteVersion = normalizeThemeVersion(showcaseCfg.theme_version);
    const switcherConfig = {
      show_version_switcher: showcaseCfg.show_version_switcher !== false,
      visible_theme_versions: Array.isArray(showcaseCfg.visible_theme_versions)
        ? showcaseCfg.visible_theme_versions
        : [...CANONICAL_THEME_VERSIONS],
    };
    const rawSchools = await listSchoolsWithCounts(db);
    const schools = rawSchools.map((s) => {
      const sCfg = parseCustomConfig(s.custom_config);
      const sVisible = Array.isArray(sCfg.visible_theme_versions)
        ? sCfg.visible_theme_versions
        : [...CANONICAL_THEME_VERSIONS];
      return {
        id: s.id,
        slug: s.slug,
        school_name: s.school_name,
        is_active: s.is_active,
        is_default: s.is_default,
        reply_count: Number(s.reply_count || 0),
        theme_version: normalizeThemeVersion(sCfg.theme_version),
        show_version_switcher: sCfg.show_version_switcher !== false,
        visible_theme_versions: sVisible,
      };
    });
    const counts = {
      v2_diriyah_gate: 0,
      v1_original: 0,
      v3_creative: 0,
      totalSchools: schools.length,
    };
    let schoolsShowingCount = 0;
    for (const s of schools) {
      if (Object.prototype.hasOwnProperty.call(counts, s.theme_version)) {
        counts[s.theme_version] += 1;
      }
      if (s.show_version_switcher && s.visible_theme_versions.length > 0) {
        schoolsShowingCount += 1;
      }
    }
    const switcherSummary = {
      siteVisible: Boolean(switcherConfig.show_version_switcher && switcherConfig.visible_theme_versions.length > 0),
      schoolsShowingCount,
      totalSchools: schools.length,
    };
    return { siteVersion, switcherConfig, switcherSummary, schools, counts };
  }

  if (pathname === '/api/admin/versions' && method === 'GET') {
    const auth = await authenticateAdmin(request, env, pathname, isProd);
    if (!auth.ok) return auth.response;
    const overview = await getVersionsOverviewD1(env.DB);
    return jsonResponse({ versions: THEME_VERSION_CATALOG, ...overview }, { status: 200, pathname, isProd });
  }

  if (pathname === '/api/admin/versions/switcher' && method === 'PUT') {
    const auth = await authenticateAdmin(request, env, pathname, isProd);
    if (!auth.ok) return auth.response;
    const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
    if (csrfErr) return csrfErr;

    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
    }
    const rawShow = parsed.data?.show_version_switcher;
    if (typeof rawShow !== 'boolean') {
      return jsonResponse({ error: 'خيار إظهار أيقونة الإصدارات يجب أن يكون true أو false.' }, { status: 400, pathname, isProd });
    }
    const rawVisible = parsed.data?.visible_theme_versions;
    if (!Array.isArray(rawVisible)) {
      return jsonResponse({ error: 'قائمة الإصدارات الظاهرة يجب أن تكون مصفوفة.' }, { status: 400, pathname, isProd });
    }
    const rawScope = typeof parsed.data?.scope === 'string' ? parsed.data.scope.trim() : 'site';
    const scope = rawScope === 'all' || rawScope === 'schools' ? rawScope : 'site';
    const seen = new Set();
    for (const item of rawVisible) {
      if (typeof item !== 'string' || !ALLOWED_THEME_VERSIONS.includes(item.trim())) {
        return jsonResponse({ error: 'أحد الإصدارات المختارة للعرض غير صالح.' }, { status: 400, pathname, isProd });
      }
      seen.add(normalizeThemeVersion(item.trim()));
    }
    const visibleThemeVersions = CANONICAL_THEME_VERSIONS.filter((id) => seen.has(id));
    const stmts = [];
    if (scope === 'site' || scope === 'all') {
      const showcase = await getShowcaseSchool(env.DB);
      if (showcase) {
        const nextShowcaseCfg = {
          ...parseCustomConfig(showcase.custom_config),
          show_version_switcher: rawShow,
          visible_theme_versions: visibleThemeVersions,
        };
        stmts.push(
          env.DB.prepare("UPDATE schools SET custom_config = ?, updated_at = datetime('now') WHERE id = ?").bind(
            JSON.stringify(nextShowcaseCfg),
            showcase.id
          )
        );
      }
    }
    let updatedSchoolsCount = 0;
    if (scope === 'all' || scope === 'schools') {
      const allSchools = await listSchoolsWithCounts(env.DB);
      for (const s of allSchools) {
        const nextCfg = {
          ...parseCustomConfig(s.custom_config),
          show_version_switcher: rawShow,
          visible_theme_versions: visibleThemeVersions,
        };
        stmts.push(
          env.DB.prepare("UPDATE schools SET custom_config = ?, updated_at = datetime('now') WHERE id = ?").bind(
            JSON.stringify(nextCfg),
            s.id
          )
        );
        updatedSchoolsCount += 1;
      }
    }
    if (stmts.length > 0) {
      await env.DB.batch(stmts);
    }
    const overview = await getVersionsOverviewD1(env.DB);
    return jsonResponse(
      { ok: true, scope, updatedSchoolsCount, versions: THEME_VERSION_CATALOG, ...overview },
      { status: 200, pathname, isProd }
    );
  }

  const versionSchoolSwitcherMatch = pathname.match(/^\/api\/admin\/versions\/schools\/(\d+)\/switcher$/);
  if (versionSchoolSwitcherMatch && method === 'PUT') {
    const auth = await authenticateAdmin(request, env, pathname, isProd);
    if (!auth.ok) return auth.response;
    const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
    if (csrfErr) return csrfErr;

    const id = Number(versionSchoolSwitcherMatch[1]);
    if (!Number.isInteger(id) || id <= 0) {
      return jsonResponse({ error: 'معرّف المدرسة غير صالح.' }, { status: 400, pathname, isProd });
    }
    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
    }
    const rawShow = parsed.data?.show_version_switcher;
    if (typeof rawShow !== 'boolean') {
      return jsonResponse({ error: 'خيار إظهار أيقونة الإصدارات يجب أن يكون true أو false.' }, { status: 400, pathname, isProd });
    }
    let visibleThemeVersions;
    if (parsed.data?.visible_theme_versions !== undefined) {
      if (!Array.isArray(parsed.data.visible_theme_versions)) {
        return jsonResponse({ error: 'قائمة الإصدارات الظاهرة يجب أن تكون مصفوفة.' }, { status: 400, pathname, isProd });
      }
      const seen = new Set();
      for (const item of parsed.data.visible_theme_versions) {
        if (typeof item !== 'string' || !ALLOWED_THEME_VERSIONS.includes(item.trim())) {
          return jsonResponse({ error: 'أحد الإصدارات المختارة للعرض غير صالح.' }, { status: 400, pathname, isProd });
        }
        seen.add(normalizeThemeVersion(item.trim()));
      }
      visibleThemeVersions = CANONICAL_THEME_VERSIONS.filter((verId) => seen.has(verId));
    }
    const current = await getSchoolById(env.DB, id);
    if (!current || current.slug === SHOWCASE_SLUG) {
      return jsonResponse({ error: 'المدرسة غير موجودة.' }, { status: 404, pathname, isProd });
    }
    const curCfg = parseCustomConfig(current.custom_config);
    const nextCfg = {
      ...curCfg,
      show_version_switcher: rawShow,
      visible_theme_versions: Array.isArray(visibleThemeVersions) ? visibleThemeVersions : curCfg.visible_theme_versions,
    };
    await env.DB.prepare("UPDATE schools SET custom_config = ?, updated_at = datetime('now') WHERE id = ?")
      .bind(JSON.stringify(nextCfg), id)
      .run();
    const updatedSchool = await getSchoolById(env.DB, id);
    const overview = await getVersionsOverviewD1(env.DB);
    return jsonResponse({ ok: true, school: updatedSchool, ...overview }, { status: 200, pathname, isProd });
  }

  if (pathname === '/api/admin/versions/site' && method === 'PUT') {
    const auth = await authenticateAdmin(request, env, pathname, isProd);
    if (!auth.ok) return auth.response;
    const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
    if (csrfErr) return csrfErr;

    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
    }
    const themeVersion = typeof parsed.data?.theme_version === 'string' ? parsed.data.theme_version.trim() : '';
    if (!ALLOWED_THEME_VERSIONS.includes(themeVersion)) {
      return jsonResponse({ error: 'إصدار التصميم المختار غير صالح.' }, { status: 400, pathname, isProd });
    }
    const applyToAllSchools = parsed.data?.apply_to_all_schools === true;
    const stmts = [];
    const showcase = await getShowcaseSchool(env.DB);
    if (showcase) {
      const nextShowcaseCfg = {
        ...parseCustomConfig(showcase.custom_config),
        theme_version: themeVersion,
      };
      stmts.push(
        env.DB.prepare("UPDATE schools SET custom_config = ?, updated_at = datetime('now') WHERE id = ?").bind(
          JSON.stringify(nextShowcaseCfg),
          showcase.id
        )
      );
    }
    let updatedSchoolsCount = 0;
    if (applyToAllSchools) {
      const allSchools = await listSchoolsWithCounts(env.DB);
      for (const s of allSchools) {
        const nextCfg = {
          ...parseCustomConfig(s.custom_config),
          theme_version: themeVersion,
        };
        stmts.push(
          env.DB.prepare("UPDATE schools SET custom_config = ?, updated_at = datetime('now') WHERE id = ?").bind(
            JSON.stringify(nextCfg),
            s.id
          )
        );
        updatedSchoolsCount += 1;
      }
    }
    if (stmts.length > 0) {
      await env.DB.batch(stmts);
    }
    const overview = await getVersionsOverviewD1(env.DB);
    return jsonResponse(
      { ok: true, versions: THEME_VERSION_CATALOG, updatedSchoolsCount, ...overview },
      { status: 200, pathname, isProd }
    );
  }

  const versionSchoolMatch = pathname.match(/^\/api\/admin\/versions\/schools\/(\d+)$/);
  if (versionSchoolMatch && method === 'PUT') {
    const auth = await authenticateAdmin(request, env, pathname, isProd);
    if (!auth.ok) return auth.response;
    const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
    if (csrfErr) return csrfErr;

    const id = Number(versionSchoolMatch[1]);
    if (!Number.isInteger(id) || id <= 0) {
      return jsonResponse({ error: 'معرّف المدرسة غير صالح.' }, { status: 400, pathname, isProd });
    }
    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
    }
    const themeVersion = typeof parsed.data?.theme_version === 'string' ? parsed.data.theme_version.trim() : '';
    if (!ALLOWED_THEME_VERSIONS.includes(themeVersion)) {
      return jsonResponse({ error: 'إصدار التصميم المختار غير صالح.' }, { status: 400, pathname, isProd });
    }
    const current = await getSchoolById(env.DB, id);
    if (!current || current.slug === SHOWCASE_SLUG) {
      return jsonResponse({ error: 'المدرسة غير موجودة.' }, { status: 404, pathname, isProd });
    }
    const nextCfg = {
      ...parseCustomConfig(current.custom_config),
      theme_version: themeVersion,
    };
    await env.DB.prepare("UPDATE schools SET custom_config = ?, updated_at = datetime('now') WHERE id = ?")
      .bind(JSON.stringify(nextCfg), id)
      .run();
    const updatedSchool = await getSchoolById(env.DB, id);
    const overview = await getVersionsOverviewD1(env.DB);
    return jsonResponse({ ok: true, school: updatedSchool, ...overview }, { status: 200, pathname, isProd });
  }

  // --- Admin Schools ---
  if (pathname === '/api/admin/schools') {
    if (method === 'GET') {
      const auth = await authenticateAdmin(request, env, pathname, isProd);
      if (!auth.ok) return auth.response;
      const schools = await listSchoolsWithCounts(env.DB);
      return jsonResponse({ schools }, { status: 200, pathname, isProd });
    }
    if (method === 'POST') {
      const auth = await authenticateAdmin(request, env, pathname, isProd);
      if (!auth.ok) return auth.response;
      const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
      if (csrfErr) return csrfErr;

      const parsed = await readJsonBody(request, MAX_REPLY_JSON_BODY_BYTES);
      if (!parsed.ok) {
        return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
      }

      const isAutoSlug = typeof parsed.data?.slug !== 'string' || parsed.data.slug.trim() === '';
      const check = validateSchoolInput(parsed.data, { allowAutoSlug: true });
      if (!check.ok) {
        return jsonResponse({ error: check.error }, { status: 400, pathname, isProd });
      }

      let managerUsername = '';
      if (
        parsed.data?.manager_username !== undefined &&
        parsed.data.manager_username !== null &&
        parsed.data.manager_username !== ''
      ) {
        if (typeof parsed.data.manager_username !== 'string') {
          return jsonResponse({ error: 'اسم مستخدم لوحة المدرسة غير صالح.' }, { status: 400, pathname, isProd });
        }
        managerUsername = parsed.data.manager_username.trim().toLowerCase();
        if (!MANAGER_USERNAME_REGEX.test(managerUsername)) {
          return jsonResponse(
            { error: 'اسم مستخدم لوحة المدرسة يجب أن يكون بين 3 و32 حرفًا (أحرف إنجليزية، أرقام، أو . _ - فقط).' },
            { status: 400, pathname, isProd }
          );
        }
      }

      let managerPassword = '';
      if (
        parsed.data?.manager_password !== undefined &&
        parsed.data.manager_password !== null &&
        parsed.data.manager_password !== ''
      ) {
        if (typeof parsed.data.manager_password !== 'string') {
          return jsonResponse({ error: 'كلمة مرور لوحة المدرسة غير صالحة.' }, { status: 400, pathname, isProd });
        }
        if (parsed.data.manager_password.length < 6 || parsed.data.manager_password.length > MAX_PASSWORD_LENGTH) {
          return jsonResponse(
            { error: 'كلمة مرور لوحة المدرسة يجب أن تكون بين 6 و128 حرفًا.' },
            { status: 400, pathname, isProd }
          );
        }
        managerPassword = parsed.data.manager_password;
      }

      if (isAutoSlug) {
        let attempts = 0;
        while ((await getSchoolBySlug(env.DB, check.data.slug)) && attempts < 5) {
          check.data.slug = generateAutoSlug(check.data.school_name);
          attempts += 1;
        }
      }

      const existing = await getSchoolBySlug(env.DB, check.data.slug);
      if (existing) {
        return jsonResponse(
          { error: 'هذا الرابط المختصر مستخدم بالفعل لمدرسة أخرى.' },
          { status: 409, pathname, isProd }
        );
      }

      const finalManagerUsername = managerUsername || deriveManagerUsername(check.data.slug);
      const finalManagerPassword = managerPassword || generateReadablePassword();
      const managerPasswordHash = await hashPassword(finalManagerPassword);

      try {
        const school = await createSchool(env.DB, {
          ...check.data,
          manager_username: finalManagerUsername,
          manager_password_hash: managerPasswordHash,
          manager_enabled: 1,
        });
        return jsonResponse(
          {
            ok: true,
            school,
            generatedCredentials: {
              username: finalManagerUsername,
              password: finalManagerPassword,
              managePath: `/s/${school.slug}/manage`,
            },
          },
          { status: 201, pathname, isProd }
        );
      } catch (err) {
        if (String(err?.message || '').includes('UNIQUE constraint')) {
          return jsonResponse(
            { error: 'هذا الرابط المختصر مستخدم بالفعل لمدرسة أخرى.' },
            { status: 409, pathname, isProd }
          );
        }
        throw err;
      }
    }
  }

  const adminSchoolCredentialsMatch = pathname.match(/^\/api\/admin\/schools\/([^/]+)\/credentials\/?$/);
  if (adminSchoolCredentialsMatch && method === 'POST') {
    const auth = await authenticateAdmin(request, env, pathname, isProd);
    if (!auth.ok) return auth.response;
    const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
    if (csrfErr) return csrfErr;

    const id = Number(adminSchoolCredentialsMatch[1]);
    if (!Number.isInteger(id) || id <= 0) {
      return jsonResponse({ error: 'معرّف المدرسة غير صالح.' }, { status: 400, pathname, isProd });
    }

    const authRecord = await getSchoolAuthById(env.DB, id);
    if (!authRecord) {
      return jsonResponse({ error: 'المدرسة غير موجودة.' }, { status: 404, pathname, isProd });
    }
    if (authRecord.school.slug === SHOWCASE_SLUG) {
      return jsonResponse(
        { error: 'لا يمكن إدارة بيانات دخول لصفحة المعاينة الافتراضية.' },
        { status: 400, pathname, isProd }
      );
    }

    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
    }

    const validation = validateSchoolManagerCredentialsInput(parsed.data);
    if (!validation.ok) {
      return jsonResponse({ error: validation.error }, { status: 400, pathname, isProd });
    }

    const { mode, username, password, enabled } = validation.data;
    const managePath = `/s/${authRecord.school.slug}/manage`;

    if (mode === 'toggle') {
      const updated = await updateSchoolManagerEnabled(env.DB, id, enabled);
      if (!enabled) {
        await env.DB.prepare('DELETE FROM school_sessions WHERE school_id = ?').bind(id).run();
      }
      return jsonResponse({ ok: true, school: updated }, { status: 200, pathname, isProd });
    }

    const effectiveUsername =
      username || authRecord.school.manager_username || deriveManagerUsername(authRecord.school.slug);

    if (mode === 'random') {
      const freshPassword = generateReadablePassword();
      const passwordHash = await hashPassword(freshPassword);
      const updated = await updateSchoolManagerCredentials(env.DB, id, {
        manager_username: effectiveUsername,
        manager_password_hash: passwordHash,
        manager_enabled: 1,
      });
      await env.DB.prepare('DELETE FROM school_sessions WHERE school_id = ?').bind(id).run();
      return jsonResponse(
        {
          ok: true,
          school: updated,
          credentials: {
            username: effectiveUsername,
            password: freshPassword,
            managePath,
          },
        },
        { status: 200, pathname, isProd }
      );
    }

    if (!password && !authRecord.manager_password_hash) {
      return jsonResponse(
        { error: 'يرجى إدخال كلمة مرور (6 أحرف على الأقل) عند إعداد بيانات الدخول لأول مرة.' },
        { status: 400, pathname, isProd }
      );
    }
    const nextHash = password ? await hashPassword(password) : authRecord.manager_password_hash;
    const effectiveEnabled = enabled !== undefined ? enabled : authRecord.school.manager_enabled;
    const updated = await updateSchoolManagerCredentials(env.DB, id, {
      manager_username: effectiveUsername,
      manager_password_hash: nextHash,
      manager_enabled: effectiveEnabled ? 1 : 0,
    });
    if (password || !effectiveEnabled) {
      await env.DB.prepare('DELETE FROM school_sessions WHERE school_id = ?').bind(id).run();
    }
    return jsonResponse(
      {
        ok: true,
        school: updated,
        credentials: {
          username: effectiveUsername,
          password: password || null,
          managePath,
        },
      },
      { status: 200, pathname, isProd }
    );
  }

  const adminSchoolImpactMatch = pathname.match(/^\/api\/admin\/schools\/([^/]+)\/impact\/?$/);
  if (adminSchoolImpactMatch && method === 'GET') {
    const auth = await authenticateAdmin(request, env, pathname, isProd);
    if (!auth.ok) return auth.response;

    const id = Number(adminSchoolImpactMatch[1]);
    if (!Number.isInteger(id) || id <= 0) {
      return jsonResponse({ error: 'معرّف المدرسة غير صالح.' }, { status: 400, pathname, isProd });
    }

    const school = await getSchoolById(env.DB, id);
    if (!school || school.slug === SHOWCASE_SLUG) {
      return jsonResponse({ error: 'المدرسة غير موجودة.' }, { status: 404, pathname, isProd });
    }

    const summary = await getImpactSummaryBySchool(env.DB, school);
    return jsonResponse(summary, { status: 200, pathname, isProd });
  }

  const adminSchoolIdMatch = pathname.match(/^\/api\/admin\/schools\/([^/]+)\/?$/);
  if (adminSchoolIdMatch) {
    const id = Number(adminSchoolIdMatch[1]);
    if (method === 'PUT') {
      const auth = await authenticateAdmin(request, env, pathname, isProd);
      if (!auth.ok) return auth.response;
      const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
      if (csrfErr) return csrfErr;

      if (!Number.isInteger(id) || id <= 0) {
        return jsonResponse({ error: 'معرّف المدرسة غير صالح.' }, { status: 400, pathname, isProd });
      }

      const current = await getSchoolById(env.DB, id);
      if (!current || current.slug === SHOWCASE_SLUG) {
        return jsonResponse({ error: 'المدرسة غير موجودة.' }, { status: 404, pathname, isProd });
      }

      const parsed = await readJsonBody(request, MAX_REPLY_JSON_BODY_BYTES);
      if (!parsed.ok) {
        return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
      }
      const body = parsed.data;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return jsonResponse({ error: 'بيانات المدرسة غير صالحة.' }, { status: 400, pathname, isProd });
      }

      const check = validateSchoolInput(
        {
          school_name: body?.school_name ?? current.school_name,
          teacher_title: body?.teacher_title !== undefined ? body.teacher_title : current.teacher_title,
          teacher_name: body?.teacher_name ?? current.teacher_name,
          principal_title: body?.principal_title !== undefined ? body.principal_title : current.principal_title,
          principal_name: body?.principal_name ?? current.principal_name,
          slug: body?.slug ?? current.slug,
          logo_data: body?.logo_data !== undefined ? body.logo_data : current.logo_data,
          custom_config: body?.custom_config !== undefined ? body.custom_config : current.custom_config,
          is_active: body?.is_active !== undefined ? body.is_active : current.is_active,
          is_default: body?.is_default !== undefined ? body.is_default : current.is_default,
        },
        { allowAutoSlug: false }
      );
      if (!check.ok) {
        return jsonResponse({ error: check.error }, { status: 400, pathname, isProd });
      }

      const slugOwner = await getSchoolBySlug(env.DB, check.data.slug);
      if (slugOwner && Number(slugOwner.id) !== id) {
        return jsonResponse(
          { error: 'هذا الرابط المختصر مستخدم بالفعل لمدرسة أخرى.' },
          { status: 409, pathname, isProd }
        );
      }

      if (Number(current.is_default) === 1 && check.data.is_default === 0) {
        return jsonResponse(
          {
            error: 'لا يمكن إلغاء المدرسة الافتراضية مباشرة. قم بتعيين مدرسة أخرى كافتراضية أولًا.',
          },
          { status: 400, pathname, isProd }
        );
      }

      if (Number(current.is_default) === 1 && check.data.is_active === 0) {
        return jsonResponse(
          {
            error: 'لا يمكن إيقاف المدرسة الافتراضية. قم بتعيين مدرسة أخرى كافتراضية أولًا.',
          },
          { status: 400, pathname, isProd }
        );
      }

      try {
        const school = await updateSchool(env.DB, id, check.data);
        return jsonResponse({ ok: true, school }, { status: 200, pathname, isProd });
      } catch (err) {
        if (String(err?.message || '').includes('UNIQUE constraint')) {
          return jsonResponse(
            { error: 'هذا الرابط المختصر مستخدم بالفعل لمدرسة أخرى.' },
            { status: 409, pathname, isProd }
          );
        }
        throw err;
      }
    }

    if (method === 'DELETE') {
      const auth = await authenticateAdmin(request, env, pathname, isProd);
      if (!auth.ok) return auth.response;
      const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
      if (csrfErr) return csrfErr;

      if (!Number.isInteger(id) || id <= 0) {
        return jsonResponse({ error: 'معرّف المدرسة غير صالح.' }, { status: 400, pathname, isProd });
      }

      const current = await getSchoolById(env.DB, id);
      if (!current || current.slug === SHOWCASE_SLUG) {
        return jsonResponse({ error: 'المدرسة غير موجودة.' }, { status: 404, pathname, isProd });
      }

      if (Number(current.is_default) === 1) {
        return jsonResponse(
          {
            error: 'لا يمكن حذف المدرسة الافتراضية قبل تعيين مدرسة أخرى كافتراضية.',
          },
          { status: 400, pathname, isProd }
        );
      }

      await deleteSchool(env.DB, id);
      return jsonResponse({ ok: true }, { status: 200, pathname, isProd });
    }
  }

  // --- Admin Replies & CSV Export ---
  if (pathname === '/api/admin/replies/export.csv' && method === 'GET') {
    const auth = await authenticateAdmin(request, env, pathname, isProd);
    if (!auth.ok) return auth.response;

    const schoolIdRaw = (url.searchParams.get('school_id') || '').trim();
    const showcaseOnly = schoolIdRaw === 'showcase' || schoolIdRaw === SHOWCASE_SLUG;
    const schoolId = !showcaseOnly && schoolIdRaw ? Number(schoolIdRaw) : null;
    if (!showcaseOnly && schoolIdRaw && (!Number.isInteger(schoolId) || schoolId <= 0)) {
      return jsonResponse({ error: 'معرّف المدرسة غير صالح.' }, { status: 400, pathname, isProd });
    }

    const search = (url.searchParams.get('q') || '').trim().slice(0, 120);
    const roleRaw = (url.searchParams.get('role') || '').trim();
    const role = roleRaw && ALLOWED_ROLES.includes(roleRaw) ? roleRaw : '';
    const statusRaw = (url.searchParams.get('status') || '').trim();
    const status = statusRaw && ALLOWED_MODERATION_STATUSES.includes(statusRaw) ? statusRaw : '';

    const { replies } = await listAdminReplies(env.DB, {
      schoolId,
      showcaseOnly,
      search,
      role,
      status,
      limit: 100_000,
      offset: 0,
    });

    const statusLabel = (s) => (s === 'pending' ? 'بانتظار الموافقة' : s === 'rejected' ? 'مرفوضة' : 'معتمدة');
    const headersList = ['الرقم', 'المدرسة', 'الرابط المختصر', 'الاسم', 'المسمى', 'حالة الموافقة', 'المشاركة', 'التاريخ'];
    const lines = [headersList.map(escapeCsvCell).join(',')];
    for (const r of replies) {
      lines.push(
        [
          r.id,
          r.school_slug === SHOWCASE_SLUG ? 'الموقع العام' : r.school_name,
          r.school_slug,
          r.name,
          r.role,
          statusLabel(r.moderation_status),
          r.message,
          r.created_at,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const headers = new Headers({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="junaih-replies.csv"',
    });
    applySecurityHeaders(headers, pathname, isProd);
    return new Response(csvContent, { status: 200, headers });
  }

  if (pathname === '/api/admin/replies/approve-all' && method === 'POST') {
    const auth = await authenticateAdmin(request, env, pathname, isProd);
    if (!auth.ok) return auth.response;
    const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
    if (csrfErr) return csrfErr;

    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
    }
    const rawSchoolId = parsed.data && parsed.data.school_id !== undefined && parsed.data.school_id !== null
      ? String(parsed.data.school_id).trim()
      : '';
    const showcaseOnly = rawSchoolId === 'showcase' || rawSchoolId === SHOWCASE_SLUG;
    const schoolId = !showcaseOnly && rawSchoolId ? Number(rawSchoolId) : null;
    if (!showcaseOnly && rawSchoolId && (!Number.isInteger(schoolId) || schoolId <= 0)) {
      return jsonResponse({ error: 'معرّف المدرسة غير صالح.' }, { status: 400, pathname, isProd });
    }
    const approvedCount = await approveAllPendingReplies(env.DB, { schoolId, showcaseOnly });
    const pendingCount = await countPendingReplies(env.DB, { schoolId, showcaseOnly });
    const totalPendingCount = await countPendingReplies(env.DB);
    return jsonResponse({ ok: true, approvedCount, pendingCount, totalPendingCount }, { status: 200, pathname, isProd });
  }

  const adminReplyModerateMatch = pathname.match(/^\/api\/admin\/replies\/([^/]+)\/moderate\/?$/);
  if (adminReplyModerateMatch && method === 'POST') {
    const auth = await authenticateAdmin(request, env, pathname, isProd);
    if (!auth.ok) return auth.response;
    const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
    if (csrfErr) return csrfErr;

    const id = Number(adminReplyModerateMatch[1]);
    if (!Number.isInteger(id) || id <= 0) {
      return jsonResponse({ error: 'معرّف المشاركة غير صالح.' }, { status: 400, pathname, isProd });
    }
    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
    }
    const status = typeof parsed.data?.status === 'string' ? parsed.data.status.trim() : '';
    if (!ALLOWED_MODERATION_STATUSES.includes(status)) {
      return jsonResponse({ error: 'حالة الموافقة غير صالحة (approved أو pending أو rejected).' }, { status: 400, pathname, isProd });
    }
    const updated = await moderateReply(env.DB, id, status);
    if (!updated) {
      return jsonResponse({ error: 'المشاركة غير موجودة.' }, { status: 404, pathname, isProd });
    }
    const totalPendingCount = await countPendingReplies(env.DB);
    return jsonResponse({ ok: true, reply: updated, totalPendingCount }, { status: 200, pathname, isProd });
  }

  if (pathname === '/api/admin/replies') {
    if (method === 'GET') {
      const auth = await authenticateAdmin(request, env, pathname, isProd);
      if (!auth.ok) return auth.response;

      const schoolIdRaw = (url.searchParams.get('school_id') || '').trim();
      const showcaseOnly = schoolIdRaw === 'showcase' || schoolIdRaw === SHOWCASE_SLUG;
      const schoolId = !showcaseOnly && schoolIdRaw ? Number(schoolIdRaw) : null;
      if (!showcaseOnly && schoolIdRaw && (!Number.isInteger(schoolId) || schoolId <= 0)) {
        return jsonResponse({ error: 'معرّف المدرسة غير صالح.' }, { status: 400, pathname, isProd });
      }

      const search = (url.searchParams.get('q') || '').trim().slice(0, 120);
      const roleRaw = (url.searchParams.get('role') || '').trim();
      const role = roleRaw && ALLOWED_ROLES.includes(roleRaw) ? roleRaw : '';
      const statusRaw = (url.searchParams.get('status') || '').trim();
      const status = statusRaw && ALLOWED_MODERATION_STATUSES.includes(statusRaw) ? statusRaw : '';
      const rawLimit = Number(url.searchParams.get('limit'));
      const rawOffset = Number(url.searchParams.get('offset'));
      const limit = Math.min(500, Math.max(1, Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : 200));
      const offset = Math.max(0, Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0);

      const data = await listAdminReplies(env.DB, { schoolId, showcaseOnly, search, role, status, limit, offset });
      return jsonResponse(data, { status: 200, pathname, isProd });
    }
    if (method === 'POST') {
      const auth = await authenticateAdmin(request, env, pathname, isProd);
      if (!auth.ok) return auth.response;
      const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
      if (csrfErr) return csrfErr;

      const parsed = await readJsonBody(request, MAX_REPLY_JSON_BODY_BYTES);
      if (!parsed.ok) {
        return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
      }
      const body = parsed.data;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return jsonResponse({ error: 'بيانات المشاركة غير صالحة.' }, { status: 400, pathname, isProd });
      }

      const schoolId = Number(body.school_id);
      if (!Number.isInteger(schoolId) || schoolId <= 0) {
        return jsonResponse({ error: 'يرجى اختيار المدرسة بشكل صحيح.' }, { status: 400, pathname, isProd });
      }
      const school = await getSchoolById(env.DB, schoolId);
      if (!school || school.slug === SHOWCASE_SLUG || Number(school.is_active) !== 1) {
        return jsonResponse({ error: 'المدرسة غير موجودة أو غير مفعّلة.' }, { status: 404, pathname, isProd });
      }

      const validation = validateReplyInput(body);
      if (!validation.ok) {
        return jsonResponse({ error: validation.error }, { status: 400, pathname, isProd });
      }

      const created = await createReply(env.DB, {
        school_id: school.id,
        name: validation.data.name,
        role: validation.data.role,
        message: validation.data.message,
        image_data: validation.data.image_data,
        is_public: validation.data.is_public,
        public_name: validation.data.public_name,
      });
      const fullReply = (await getReplyById(env.DB, created.id)) || created;
      return jsonResponse({ ok: true, reply: fullReply }, { status: 201, pathname, isProd });
    }
  }

  const adminReplyIdMatch = pathname.match(/^\/api\/admin\/replies\/([^/]+)\/?$/);
  if (adminReplyIdMatch) {
    if (method === 'PUT') {
      const auth = await authenticateAdmin(request, env, pathname, isProd);
      if (!auth.ok) return auth.response;
      const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
      if (csrfErr) return csrfErr;

      const id = Number(adminReplyIdMatch[1]);
      if (!Number.isInteger(id) || id <= 0) {
        return jsonResponse({ error: 'معرّف المشاركة غير صالح.' }, { status: 400, pathname, isProd });
      }

      const parsed = await readJsonBody(request);
      if (!parsed.ok) {
        return jsonResponse({ error: parsed.error }, { status: parsed.status, pathname, isProd });
      }
      const body = parsed.data;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return jsonResponse({ error: 'بيانات المشاركة غير صالحة.' }, { status: 400, pathname, isProd });
      }

      const validation = validateReplyInput({
        name: body.name,
        role: body.role,
        message: body.message,
        is_public: body.is_public,
        public_name: body.public_name,
      });
      if (!validation.ok) {
        return jsonResponse({ error: validation.error }, { status: 400, pathname, isProd });
      }

      const moderationStatusRaw = typeof body.moderation_status === 'string' ? body.moderation_status.trim() : '';
      const moderationStatus =
        moderationStatusRaw && ALLOWED_MODERATION_STATUSES.includes(moderationStatusRaw) ? moderationStatusRaw : undefined;

      const updated = await updateReply(env.DB, id, {
        name: validation.data.name,
        role: validation.data.role,
        message: validation.data.message,
        remove_image: body.remove_image === true,
        is_public: body.is_public !== undefined ? validation.data.is_public : undefined,
        public_name: body.public_name !== undefined ? validation.data.public_name : undefined,
        moderation_status: moderationStatus,
      });
      if (!updated) {
        return jsonResponse({ error: 'المشاركة غير موجودة.' }, { status: 404, pathname, isProd });
      }
      return jsonResponse({ ok: true, reply: updated }, { status: 200, pathname, isProd });
    }

    if (method === 'DELETE') {
      const auth = await authenticateAdmin(request, env, pathname, isProd);
      if (!auth.ok) return auth.response;
      const csrfErr = verifyCsrf(request, auth.session, pathname, isProd);
      if (csrfErr) return csrfErr;

      const id = Number(adminReplyIdMatch[1]);
      if (!Number.isInteger(id) || id <= 0) {
        return jsonResponse({ error: 'معرّف المشاركة غير صالح.' }, { status: 400, pathname, isProd });
      }

      const info = await env.DB.prepare('DELETE FROM replies WHERE id = ?').bind(id).run();
      if (Number(info.meta?.changes || 0) === 0) {
        return jsonResponse({ error: 'المشاركة غير موجودة.' }, { status: 404, pathname, isProd });
      }
      return jsonResponse({ ok: true }, { status: 200, pathname, isProd });
    }
  }

  // --- API 404 ---
  if (isApiPath(pathname)) {
    return jsonResponse({ error: 'نقطة النهاية غير موجودة.' }, { status: 404, pathname, isProd });
  }

  // --- Static Assets Fallback (for non-matched GET/HEAD requests, including /admin/admin.css & /admin/admin.js) ---
  if ((method === 'GET' || method === 'HEAD') && env.ASSETS) {
    const assetResponse = await env.ASSETS.fetch(request);
    if (assetResponse.status !== 404) {
      const headers = new Headers(assetResponse.headers);
      applySecurityHeaders(headers, pathname, isProd);
      const body =
        assetResponse.status === 204 || assetResponse.status === 304 || method === 'HEAD'
          ? null
          : assetResponse.body;
      return new Response(body, {
        status: assetResponse.status,
        statusText: assetResponse.statusText,
        headers,
      });
    }
  }

  // --- Fallback 404 HTML ---
  return htmlResponse(renderNotFound(), { status: 404, pathname, isProd });
}

export default {
  async fetch(request, env, ctx) {
    const pathname = new URL(request.url).pathname;
    const isProd = isProductionEnv(env);
    try {
      return await handleRequest(request, env, ctx);
    } catch (err) {
      console.error('[500]', request.method, pathname, err);
      if (isApiPath(pathname)) {
        return jsonResponse({ error: 'حدث خطأ داخلي في الخادم.' }, { status: 500, pathname, isProd });
      }
      const headers = new Headers({ 'Content-Type': 'text/plain; charset=utf-8' });
      applySecurityHeaders(headers, pathname, isProd);
      return new Response('حدث خطأ داخلي في الخادم.', { status: 500, headers });
    }
  },
};
