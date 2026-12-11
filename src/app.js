'use strict';

const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { createDatabase, SHOWCASE_SLUG } = require('./db');
const {
  hashPassword,
  verifyPassword,
  DUMMY_PASSWORD_HASH,
  generateToken,
  deriveManagerUsername,
  generateReadablePassword,
  sha256,
  safeEqualString,
  escapeCsvCell,
  parseCookies,
  createRateLimiter,
  verifyGoogleIdToken,
} = require('./security');
const {
  ALLOWED_ROLES,
  ALLOWED_MODERATION_STATUSES,
  ALLOWED_THEME_VERSIONS,
  CANONICAL_THEME_VERSIONS,
  THEME_VERSION_CATALOG,
  normalizeThemeVersion,
  MANAGER_USERNAME_REGEX,
  validateReplyInput,
  validateImpactInput,
  validateSchoolInput,
  validateSchoolManagerCredentialsInput,
  validateSchoolSelfUpdateInput,
  validateNewPassword,
  validatePlatformSettingsInput,
  generateAutoSlug,
} = require('./validation');
const { renderInitiative, renderResponses, renderQuizPage, renderSchoolManage, renderNotFound } = require('./render');

const SESSION_COOKIE_NAME = 'junaih_admin_session';
const SCHOOL_SESSION_COOKIE_NAME = 'junaih_school_session';
const SCHOOL_MANAGE_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const MAX_PASSWORD_LENGTH = 128;
const DEFAULT_OWNER_EMAIL = 'upgrade.sa.academic@gmail.com';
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
const adminHtml = fs.readFileSync(path.join(__dirname, '..', 'views', 'admin.html'), 'utf8');

function getClientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function getAttemptMeta(req) {
  const cfIp = req.get('cf-connecting-ip');
  const ipAddress = typeof cfIp === 'string' && cfIp.trim() ? cfIp.trim() : getClientIp(req);
  const country = (req.get('cf-ipcountry') || '').trim().slice(0, 16);
  const userAgent = (req.get('user-agent') || '').slice(0, 220);
  return {
    ip_address: ipAddress,
    country,
    user_agent: userAgent,
  };
}

function buildCookieHeader(name, value, { maxAgeSec, secure, httpOnly = true, sameSite = 'Strict', path: cookiePath = '/' }) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${cookiePath}`, `SameSite=${sameSite}`];
  if (typeof maxAgeSec === 'number') parts.push(`Max-Age=${maxAgeSec}`);
  if (httpOnly) parts.push('HttpOnly');
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function isSecureRequest(req, isProd) {
  if (isProd) return true;
  if (req.secure) return true;
  const proto = req.get('x-forwarded-proto');
  return typeof proto === 'string' && proto.split(',')[0].trim() === 'https';
}

function parsePositiveInt(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.floor(n);
}

function nonEmptyString(value, fallback) {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function parseTrustProxy(raw, isProd) {
  if (raw === undefined || raw === null || raw === '') {
    return isProd ? 1 : false;
  }
  if (typeof raw === 'boolean' || typeof raw === 'number') {
    return raw;
  }
  const str = String(raw).trim();
  if (str === '') return isProd ? 1 : false;
  if (str.toLowerCase() === 'true') return true;
  if (str.toLowerCase() === 'false') return false;
  if (/^\d+$/.test(str)) return Number(str);
  return str;
}

function createApp(options = {}) {
  const isProd = (options.nodeEnv ?? process.env.NODE_ENV) === 'production';
  const rawAdminPassword = options.adminPassword !== undefined
    ? options.adminPassword
    : process.env.ADMIN_PASSWORD;

  const db = options.db || createDatabase({
    databasePath: nonEmptyString(options.databasePath ?? process.env.DATABASE_PATH, './data/junaih.db'),
    adminUsername: nonEmptyString(options.adminUsername ?? process.env.ADMIN_USERNAME, 'Upgrade'),
    adminPassword: rawAdminPassword,
    isProd,
  });

  const replyRateLimitMax = parsePositiveInt(options.replyRateLimitMax ?? process.env.REPLY_RATE_LIMIT_MAX, 30);
  const replyRateLimitWindowMs = parsePositiveInt(options.replyRateLimitWindowMs ?? process.env.REPLY_RATE_LIMIT_WINDOW_MS, 10 * 60 * 1000);
  const loginRateLimitMax = parsePositiveInt(options.loginRateLimitMax ?? process.env.LOGIN_RATE_LIMIT_MAX, 10);
  const loginRateLimitWindowMs = parsePositiveInt(options.loginRateLimitWindowMs ?? process.env.LOGIN_RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000);
  const ownerEmail = nonEmptyString(options.ownerEmail ?? process.env.OWNER_EMAIL, DEFAULT_OWNER_EMAIL);
  const googleClientId = nonEmptyString(options.googleClientId ?? process.env.GOOGLE_CLIENT_ID, '');
  const verifyGoogleToken = typeof options.verifyGoogleIdToken === 'function'
    ? options.verifyGoogleIdToken
    : verifyGoogleIdToken;

  const replyLimiter = createRateLimiter({ max: replyRateLimitMax, windowMs: replyRateLimitWindowMs });
  const loginLimiter = createRateLimiter({ max: loginRateLimitMax, windowMs: loginRateLimitWindowMs });
  const passwordChangeLimiter = createRateLimiter({ max: loginRateLimitMax, windowMs: loginRateLimitWindowMs });
  const schoolLoginLimiter = createRateLimiter({ max: loginRateLimitMax, windowMs: loginRateLimitWindowMs });
  const schoolPasswordChangeLimiter = createRateLimiter({ max: loginRateLimitMax, windowMs: loginRateLimitWindowMs });

  const publicDir = path.join(__dirname, '..', 'public');

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', parseTrustProxy(options.trustProxy ?? process.env.TRUST_PROXY, isProd));

  // Global HTTP security headers
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (isProd) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data:; media-src 'self'; connect-src 'self' https://cloudflareinsights.com; frame-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'"
    );
    next();
  });

  // Prevent search engines from indexing admin routes & enforce stricter CSP on admin
  app.use(['/admin', '/api/admin'], (req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data:; frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'"
    );
    next();
  });

  // Prevent search engines from indexing per-school management portal & enforce strict CSP
  app.use(['/s/:slug/manage', '/api/s/:slug/manage'], (req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', SCHOOL_MANAGE_CSP);
    next();
  });

  // No-store on all API responses
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  const largeJsonParser = express.json({ limit: '512kb' });
  const defaultJsonParser = express.json({ limit: '64kb' });
  app.post(
    ['/api/replies', '/api/s/:slug/replies', '/api/admin/schools', '/api/admin/replies', '/api/s/:slug/manage/replies'],
    largeJsonParser
  );
  app.put(
    ['/api/admin/schools/:id', '/api/s/:slug/manage/school', '/api/s/:slug/manage/replies/:id'],
    largeJsonParser
  );
  app.use(defaultJsonParser);

  // Static media & assets (supports ETag, Cache-Control, HTTP Range requests for video/audio)
  app.use(
    express.static(publicDir, {
      index: false,
      etag: true,
      lastModified: true,
      maxAge: isProd ? '7d' : 0,
    })
  );

  // --- Healthcheck ---
  app.get('/health', (req, res) => {
    try {
      const ok = db.healthCheck();
      if (!ok) return res.status(503).json({ ok: false, db: false });
      return res.status(200).json({ ok: true, db: true });
    } catch {
      return res.status(503).json({ ok: false, db: false });
    }
  });

  // --- Public HTML Routes ---
  app.get(['/', '/index.html'], (req, res) => {
    const school = db.getShowcaseSchool();
    if (!school) {
      return res.status(404).type('html').send(renderNotFound());
    }
    if (req.method === 'GET') {
      db.incrementSiteVisits();
      db.incrementSchoolVisits(school.id);
    }
    const platformSettings = db.getPlatformSettings();
    const previewVersionRaw = typeof req.query.preview_version === 'string' ? req.query.preview_version.trim() : '';
    const themeVersionOverride = ALLOWED_THEME_VERSIONS.includes(previewVersionRaw) ? previewVersionRaw : '';
    res.setHeader('Cache-Control', 'no-cache');
    return res.type('html').send(
      renderInitiative(toShowcasePreviewSchool(school), {
        isRoot: true,
        includeBranding: true,
        platformSettings,
        themeVersionOverride,
      })
    );
  });

  app.get(['/responses', '/responses.html'], (req, res) => {
    const school = db.getShowcaseSchool();
    if (!school) {
      return res.status(404).type('html').send(renderNotFound());
    }
    const platformSettings = db.getPlatformSettings();
    res.setHeader('Cache-Control', 'no-cache');
    return res.type('html').send(
      renderResponses(toShowcasePreviewSchool(school), {
        isRoot: true,
        includeBranding: true,
        platformSettings,
      })
    );
  });

  app.get('/quiz', (req, res) => {
    const school = db.getShowcaseSchool();
    if (!school) {
      return res.status(404).type('html').send(renderNotFound());
    }
    const platformSettings = db.getPlatformSettings();
    res.setHeader('Cache-Control', 'no-cache');
    return res.type('html').send(
      renderQuizPage(toShowcasePreviewSchool(school), {
        isRoot: true,
        includeBranding: true,
        platformSettings,
      })
    );
  });

  app.get('/s/:slug', (req, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    if (slug === SHOWCASE_SLUG) {
      return res.status(404).type('html').send(renderNotFound());
    }
    const school = db.getActiveSchoolBySlug(slug);
    if (!school) {
      return res.status(404).type('html').send(renderNotFound());
    }
    if (req.method === 'GET') {
      db.incrementSiteVisits();
      db.incrementSchoolVisits(school.id);
    }
    const previewVersionRaw = typeof req.query.preview_version === 'string' ? req.query.preview_version.trim() : '';
    const themeVersionOverride = ALLOWED_THEME_VERSIONS.includes(previewVersionRaw) ? previewVersionRaw : '';
    res.setHeader('Cache-Control', 'no-cache');
    return res.type('html').send(
      renderInitiative(school, {
        isRoot: false,
        includeBranding: false,
        themeVersionOverride,
      })
    );
  });

  app.get('/s/:slug/responses', (req, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    if (slug === SHOWCASE_SLUG) {
      return res.status(404).type('html').send(renderNotFound());
    }
    const school = db.getActiveSchoolBySlug(slug);
    if (!school) {
      return res.status(404).type('html').send(renderNotFound());
    }
    res.setHeader('Cache-Control', 'no-cache');
    return res.type('html').send(renderResponses(school, { isRoot: false, includeBranding: false }));
  });

  app.get('/s/:slug/quiz', (req, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    if (slug === SHOWCASE_SLUG) {
      return res.status(404).type('html').send(renderNotFound());
    }
    const school = db.getActiveSchoolBySlug(slug);
    if (!school) {
      return res.status(404).type('html').send(renderNotFound());
    }
    res.setHeader('Cache-Control', 'no-cache');
    return res.type('html').send(
      renderQuizPage(school, {
        isRoot: false,
        includeBranding: false,
      })
    );
  });

  app.get('/s/:slug/manage', (req, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    if (slug === SHOWCASE_SLUG) {
      return res.status(404).type('html').send(renderNotFound());
    }
    const school = db.getActiveSchoolBySlug(slug);
    if (!school) {
      return res.status(404).type('html').send(renderNotFound());
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.type('html').send(renderSchoolManage(school));
  });

  // --- Public Replies APIs (Tenant-Scoped) ---
  function handleCreateReply(req, res, school) {
    const ip = getClientIp(req);
    const limitStatus = replyLimiter.consume(ip);
    if (!limitStatus.allowed) {
      res.setHeader('Retry-After', String(limitStatus.retryAfterSec));
      return res.status(429).json({
        error: 'تم إرسال عدد كبير من المشاركات خلال فترة قصيرة، يرجى المحاولة لاحقًا.',
      });
    }

    const validation = validateReplyInput(req.body);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.error });
    }

    const cfg = school && school.custom_config ? school.custom_config : {};
    let effectiveIsPublic = validation.data.is_public;
    if (cfg.gallery_mode === 'private_only') {
      effectiveIsPublic = 0;
    } else if (cfg.gallery_mode === 'public_only' && !effectiveIsPublic) {
      return res.status(400).json({ error: 'تتطلب هذه المدرسة الموافقة على عرض المشاركة في المعرض.' });
    }

    const requiresApproval = school.slug === SHOWCASE_SLUG ? true : Boolean(cfg.require_reply_approval);
    const moderationStatus = effectiveIsPublic === 1 && requiresApproval ? 'pending' : 'approved';

    const reply = db.createReply({
      school_id: school.id,
      name: validation.data.name,
      role: validation.data.role,
      message: validation.data.message,
      image_data: validation.data.image_data,
      is_public: effectiveIsPublic,
      public_name: effectiveIsPublic ? validation.data.public_name || 'مشاركة مدرسية' : '',
      moderation_status: moderationStatus,
    });

    return res.status(201).json({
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
    });
  }

  app.get('/api/replies', (req, res) => {
    const school = db.getShowcaseSchool();
    if (!school) return res.status(404).json({ error: 'المدرسة غير متاحة.' });
    const replies = db.listRepliesBySchoolId(school.id);
    return res.json({ replies });
  });

  app.post('/api/replies', (req, res) => {
    const school = db.getShowcaseSchool();
    if (!school) return res.status(404).json({ error: 'المدرسة غير متاحة.' });
    return handleCreateReply(req, res, school);
  });

  app.get('/api/s/:slug/replies', (req, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    if (slug === SHOWCASE_SLUG) return res.status(404).json({ error: 'المدرسة غير موجودة أو غير مفعّلة.' });
    const school = db.getActiveSchoolBySlug(slug);
    if (!school) return res.status(404).json({ error: 'المدرسة غير موجودة أو غير مفعّلة.' });
    const replies = db.listRepliesBySchoolId(school.id);
    return res.json({ replies });
  });

  app.post('/api/s/:slug/replies', (req, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    if (slug === SHOWCASE_SLUG) return res.status(404).json({ error: 'المدرسة غير موجودة أو غير مفعّلة.' });
    const school = db.getActiveSchoolBySlug(slug);
    if (!school) return res.status(404).json({ error: 'المدرسة غير موجودة أو غير مفعّلة.' });
    return handleCreateReply(req, res, school);
  });

  // --- Public Impact APIs (Tenant-Scoped) ---
  function handleCreateImpact(req, res, school) {
    const ip = getClientIp(req);
    const limitStatus = replyLimiter.consume(ip);
    if (!limitStatus.allowed) {
      res.setHeader('Retry-After', String(limitStatus.retryAfterSec));
      return res.status(429).json({
        error: 'تم إرسال عدد كبير من الطلبات خلال فترة قصيرة، يرجى المحاولة لاحقًا.',
      });
    }

    const validation = validateImpactInput(req.body);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.error });
    }

    db.createImpactMetric({
      school_id: school.id,
      ...validation.data,
    });

    return res.status(201).json({ ok: true });
  }

  app.get('/api/impact', (req, res) => {
    const school = db.getShowcaseSchool();
    if (!school) return res.status(404).json({ error: 'المدرسة غير متاحة.' });
    return res.json(db.getImpactSummaryBySchool(toShowcasePreviewSchool(school)));
  });

  app.post('/api/impact', (req, res) => {
    const school = db.getShowcaseSchool();
    if (!school) return res.status(404).json({ error: 'المدرسة غير متاحة.' });
    return handleCreateImpact(req, res, school);
  });

  app.get('/api/s/:slug/impact', (req, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    if (slug === SHOWCASE_SLUG) return res.status(404).json({ error: 'المدرسة غير موجودة أو غير مفعّلة.' });
    const school = db.getActiveSchoolBySlug(slug);
    if (!school) return res.status(404).json({ error: 'المدرسة غير موجودة أو غير مفعّلة.' });
    return res.json(db.getImpactSummaryBySchool(school));
  });

  app.post('/api/s/:slug/impact', (req, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    if (slug === SHOWCASE_SLUG) return res.status(404).json({ error: 'المدرسة غير موجودة أو غير مفعّلة.' });
    const school = db.getActiveSchoolBySlug(slug);
    if (!school) return res.status(404).json({ error: 'المدرسة غير موجودة أو غير مفعّلة.' });
    return handleCreateImpact(req, res, school);
  });

  // --- Public Platform Launch Stats (used by / showcase ONLY) ---
  app.get('/api/public-stats', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json(db.getPublicLaunchStats());
  });

  // --- Private Admin Dashboard UI ---
  app.get('/admin', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.type('html').send(adminHtml);
  });

  // --- Admin Auth & CSRF Middleware ---
  function issueSessionCookie(req, res, adminId) {
    const rawToken = generateToken(32);
    const tokenHash = sha256(rawToken);
    const csrfToken = generateToken(32);
    const expiresAtIso = new Date(Date.now() + SESSION_TTL_MS).toISOString();

    db.createSession({ adminId, tokenHash, csrfToken, expiresAtIso });
    res.setHeader(
      'Set-Cookie',
      buildCookieHeader(SESSION_COOKIE_NAME, rawToken, {
        maxAgeSec: Math.floor(SESSION_TTL_MS / 1000),
        secure: isSecureRequest(req, isProd),
        httpOnly: true,
        sameSite: 'Strict',
        path: '/',
      })
    );
    return { csrfToken };
  }

  function clearSessionCookie(req, res) {
    res.setHeader(
      'Set-Cookie',
      buildCookieHeader(SESSION_COOKIE_NAME, '', {
        maxAgeSec: 0,
        secure: isSecureRequest(req, isProd),
        httpOnly: true,
        sameSite: 'Strict',
        path: '/',
      })
    );
  }

  function requireAdminAuth(req, res, next) {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (!rawToken) {
      return res.status(401).json({ error: 'يرجى تسجيل الدخول أولًا.' });
    }
    const tokenHash = sha256(rawToken);
    const session = db.getValidSessionByTokenHash(tokenHash);
    if (!session) {
      return res.status(401).json({ error: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجددًا.' });
    }
    req.adminSession = session;
    return next();
  }

  function requireCsrf(req, res, next) {
    const headerToken = req.get('X-CSRF-Token');
    if (!headerToken || !req.adminSession || !safeEqualString(headerToken, req.adminSession.csrf_token)) {
      return res.status(403).json({ error: 'رمز الحماية (CSRF) غير صالح.' });
    }
    return next();
  }

  // --- Admin Auth Endpoints ---
  app.get('/api/admin/auth-config', (req, res) => {
    return res.json({
      googleEnabled: Boolean(googleClientId),
      googleClientId: googleClientId || '',
    });
  });

  app.post('/api/admin/login', async (req, res) => {
    const ip = getClientIp(req);
    const meta = getAttemptMeta(req);
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    const status = loginLimiter.check(ip);
    if (!status.allowed) {
      db.recordLoginAttempt({
        method: 'password',
        identifier: username || '(غير محدد)',
        display_name: '',
        status: 'rate_limited',
        reason: 'تجاوز الحد المسموح لمحاولات الدخول',
        ...meta,
      });
      res.setHeader('Retry-After', String(status.retryAfterSec));
      return res.status(429).json({
        error: 'تم تجاوز عدد محاولات تسجيل الدخول المسموح بها، يرجى الانتظار ثم المحاولة مجددًا.',
      });
    }

    if (!username || !password) {
      loginLimiter.hit(ip);
      db.recordLoginAttempt({
        method: 'password',
        identifier: username || '(فارغ)',
        display_name: '',
        status: 'invalid_credentials',
        reason: 'بيانات دخول ناقصة',
        ...meta,
      });
      return res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور.' });
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      loginLimiter.hit(ip);
      db.recordLoginAttempt({
        method: 'password',
        identifier: username,
        display_name: '',
        status: 'invalid_credentials',
        reason: 'كلمة المرور طويلة جدًا',
        ...meta,
      });
      return res.status(400).json({ error: 'كلمة المرور طويلة جدًا.' });
    }

    const admin = db.getAdminByUsername(username);
    const passwordMatches = await verifyPassword(password, admin ? admin.password_hash : DUMMY_PASSWORD_HASH);
    if (!admin || !passwordMatches) {
      loginLimiter.hit(ip);
      db.recordLoginAttempt({
        method: 'password',
        identifier: username,
        display_name: '',
        status: 'invalid_credentials',
        reason: 'اسم المستخدم أو كلمة المرور غير صحيحة',
        ...meta,
      });
      return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
    }

    // Revoke any existing session cookie if caller was already logged in
    const existingCookies = parseCookies(req.headers.cookie);
    const existingToken = existingCookies[SESSION_COOKIE_NAME];
    if (existingToken) {
      db.deleteSessionByTokenHash(sha256(existingToken));
    }

    loginLimiter.reset(ip);
    db.pruneExpiredSessions();
    const { csrfToken } = issueSessionCookie(req, res, admin.id);

    db.recordLoginAttempt({
      method: 'password',
      identifier: admin.username,
      display_name: admin.username,
      status: 'success',
      reason: '',
      ...meta,
    });

    return res.json({
      ok: true,
      admin: { id: admin.id, username: admin.username },
      csrfToken,
    });
  });

  app.post('/api/admin/login/google', async (req, res) => {
    if (!googleClientId) {
      return res.status(503).json({ error: 'تسجيل الدخول عبر Google غير مفعّل حاليًا.' });
    }

    const ip = getClientIp(req);
    const meta = getAttemptMeta(req);
    const status = loginLimiter.check(ip);
    if (!status.allowed) {
      db.recordLoginAttempt({
        method: 'google',
        identifier: '(google)',
        display_name: '',
        status: 'rate_limited',
        reason: 'تجاوز الحد المسموح لمحاولات الدخول',
        ...meta,
      });
      res.setHeader('Retry-After', String(status.retryAfterSec));
      return res.status(429).json({
        error: 'تم تجاوز عدد محاولات تسجيل الدخول المسموح بها، يرجى الانتظار ثم المحاولة مجددًا.',
      });
    }

    const credential = typeof req.body?.credential === 'string' ? req.body.credential.trim() : '';
    if (!credential) {
      loginLimiter.hit(ip);
      db.recordLoginAttempt({
        method: 'google',
        identifier: '(google)',
        display_name: '',
        status: 'invalid_token',
        reason: 'رمز Google مفقود',
        ...meta,
      });
      return res.status(400).json({ error: 'رمز تسجيل الدخول عبر Google مطلوب.' });
    }

    const verified = await verifyGoogleToken(credential, googleClientId);
    if (!verified || !verified.ok || !verified.payload?.email) {
      loginLimiter.hit(ip);
      db.recordLoginAttempt({
        method: 'google',
        identifier: '(google)',
        display_name: '',
        status: 'invalid_token',
        reason: verified?.error || 'رمز Google غير صالح',
        ...meta,
      });
      return res.status(401).json({ error: verified?.error || 'تعذّر التحقق من حساب Google.' });
    }

    const email = String(verified.payload.email).trim();
    const displayName = typeof verified.payload.name === 'string' ? verified.payload.name.trim() : '';

    if (email.toLowerCase() !== ownerEmail.toLowerCase()) {
      loginLimiter.hit(ip);
      db.recordLoginAttempt({
        method: 'google',
        identifier: email,
        display_name: displayName,
        status: 'denied_email',
        reason: 'بريد Google غير مصرح له',
        ...meta,
      });
      return res.status(403).json({
        error: 'عذرًا، هذا البريد غير مصرّح له بالدخول إلى لوحة الإدارة.',
      });
    }

    const admin = db.getOwnerAdmin();
    if (!admin) {
      return res.status(500).json({ error: 'حساب المالك غير مهيّأ في قاعدة البيانات.' });
    }

    const existingCookies = parseCookies(req.headers.cookie);
    const existingToken = existingCookies[SESSION_COOKIE_NAME];
    if (existingToken) {
      db.deleteSessionByTokenHash(sha256(existingToken));
    }

    loginLimiter.reset(ip);
    db.pruneExpiredSessions();
    const { csrfToken } = issueSessionCookie(req, res, admin.id);

    db.recordLoginAttempt({
      method: 'google',
      identifier: email,
      display_name: displayName,
      status: 'success',
      reason: '',
      ...meta,
    });

    return res.json({
      ok: true,
      admin: { id: admin.id, username: admin.username },
      csrfToken,
    });
  });

  app.get('/api/admin/login-attempts', requireAdminAuth, (req, res) => {
    const rawLimit = Number(req.query.limit);
    const limit = Math.min(500, Math.max(1, Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : 100));
    return res.json({ attempts: db.listLoginAttempts(limit) });
  });

  app.delete('/api/admin/login-attempts', requireAdminAuth, requireCsrf, (req, res) => {
    db.clearLoginAttempts();
    return res.json({ ok: true });
  });

  app.get('/api/admin/me', requireAdminAuth, (req, res) => {
    return res.json({
      authenticated: true,
      admin: {
        id: req.adminSession.admin_id,
        username: req.adminSession.username,
      },
      csrfToken: req.adminSession.csrf_token,
    });
  });

  app.post('/api/admin/logout', requireAdminAuth, requireCsrf, (req, res) => {
    db.deleteSessionByTokenHash(req.adminSession.token_hash);
    clearSessionCookie(req, res);
    return res.json({ ok: true });
  });

  app.post('/api/admin/change-password', requireAdminAuth, requireCsrf, async (req, res) => {
    const rateKey = `${req.adminSession.admin_id}:${getClientIp(req)}`;
    const limitStatus = passwordChangeLimiter.check(rateKey);
    if (!limitStatus.allowed) {
      res.setHeader('Retry-After', String(limitStatus.retryAfterSec));
      return res.status(429).json({
        error: 'تم تجاوز عدد محاولات تغيير كلمة المرور المسموح بها، يرجى الانتظار ثم المحاولة مجددًا.',
      });
    }

    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword) {
      return res.status(400).json({ error: 'يرجى إدخال كلمة المرور الحالية.' });
    }
    if (currentPassword.length > MAX_PASSWORD_LENGTH) {
      passwordChangeLimiter.hit(rateKey);
      return res.status(400).json({ error: 'كلمة المرور الحالية غير صالحة.' });
    }

    const checkNew = validateNewPassword(newPassword);
    if (!checkNew.ok) {
      return res.status(400).json({ error: checkNew.error });
    }

    const admin = db.getAdminById(req.adminSession.admin_id);
    const currentMatches = await verifyPassword(currentPassword, admin ? admin.password_hash : DUMMY_PASSWORD_HASH);
    if (!admin || !currentMatches) {
      passwordChangeLimiter.hit(rateKey);
      return res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة.' });
    }

    passwordChangeLimiter.reset(rateKey);
    const newHash = await hashPassword(newPassword);
    db.updateAdminPassword(admin.id, newHash);
    // Invalidate all existing sessions and rotate current session
    db.deleteAllAdminSessions(admin.id);
    const { csrfToken } = issueSessionCookie(req, res, admin.id);

    return res.json({ ok: true, csrfToken });
  });

  // --- Admin Dashboard Data & Management APIs ---
  app.get('/api/admin/stats', requireAdminAuth, (req, res) => {
    return res.json(db.getStats());
  });

  app.get('/api/admin/settings', requireAdminAuth, (req, res) => {
    return res.json({ settings: db.getPlatformSettings() });
  });

  app.put('/api/admin/settings', requireAdminAuth, requireCsrf, (req, res) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ error: 'بيانات إعدادات المنصة غير صالحة.' });
    }
    const current = db.getPlatformSettings();
    const merged = {
      brand_name: req.body.brand_name !== undefined ? req.body.brand_name : current.brand_name,
      brand_subtitle: req.body.brand_subtitle !== undefined ? req.body.brand_subtitle : current.brand_subtitle,
      whatsapp_1_label: req.body.whatsapp_1_label !== undefined ? req.body.whatsapp_1_label : current.whatsapp_1_label,
      whatsapp_1_number: req.body.whatsapp_1_number !== undefined ? req.body.whatsapp_1_number : current.whatsapp_1_number,
      whatsapp_2_label: req.body.whatsapp_2_label !== undefined ? req.body.whatsapp_2_label : current.whatsapp_2_label,
      whatsapp_2_number: req.body.whatsapp_2_number !== undefined ? req.body.whatsapp_2_number : current.whatsapp_2_number,
      whatsapp_message: req.body.whatsapp_message !== undefined ? req.body.whatsapp_message : current.whatsapp_message,
      instagram_url: req.body.instagram_url !== undefined ? req.body.instagram_url : current.instagram_url,
      twitter_url: req.body.twitter_url !== undefined ? req.body.twitter_url : current.twitter_url,
      tiktok_url: req.body.tiktok_url !== undefined ? req.body.tiktok_url : current.tiktok_url,
      snapchat_url: req.body.snapchat_url !== undefined ? req.body.snapchat_url : current.snapchat_url,
      website_url: req.body.website_url !== undefined ? req.body.website_url : current.website_url,
    };

    const check = validatePlatformSettingsInput(merged);
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }

    const settings = db.updatePlatformSettings(check.data);
    return res.json({ ok: true, settings });
  });

  app.get('/api/admin/schools', requireAdminAuth, (req, res) => {
    return res.json({ schools: db.listSchoolsWithCounts() });
  });

  // --- Admin Versions Management (Site-Wide + Per-School) ---
  app.get('/api/admin/versions', requireAdminAuth, (req, res) => {
    const overview = db.getVersionsOverview();
    return res.json({
      versions: THEME_VERSION_CATALOG,
      ...overview,
    });
  });

  app.put('/api/admin/versions/switcher', requireAdminAuth, requireCsrf, (req, res) => {
    const rawShow = req.body?.show_version_switcher;
    if (typeof rawShow !== 'boolean') {
      return res.status(400).json({ error: 'خيار إظهار أيقونة الإصدارات يجب أن يكون true أو false.' });
    }
    const rawVisible = req.body?.visible_theme_versions;
    if (!Array.isArray(rawVisible)) {
      return res.status(400).json({ error: 'قائمة الإصدارات الظاهرة يجب أن تكون مصفوفة.' });
    }
    const rawScope = typeof req.body?.scope === 'string' ? req.body.scope.trim() : 'site';
    const scope = rawScope === 'all' || rawScope === 'schools' ? rawScope : 'site';
    const seen = new Set();
    for (const item of rawVisible) {
      if (typeof item !== 'string' || !ALLOWED_THEME_VERSIONS.includes(item.trim())) {
        return res.status(400).json({ error: 'أحد الإصدارات المختارة للعرض غير صالح.' });
      }
      seen.add(normalizeThemeVersion(item.trim()));
    }
    const visibleThemeVersions = CANONICAL_THEME_VERSIONS.filter((id) => seen.has(id));
    const result = db.updateVersionSwitcherConfig({
      showVersionSwitcher: rawShow,
      visibleThemeVersions,
      scope,
    });
    return res.json({
      ok: true,
      scope,
      updatedSchoolsCount: result.updatedSchoolsCount,
      versions: THEME_VERSION_CATALOG,
      ...result.overview,
    });
  });

  app.put('/api/admin/versions/schools/:id/switcher', requireAdminAuth, requireCsrf, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف المدرسة غير صالح.' });
    }
    const rawShow = req.body?.show_version_switcher;
    if (typeof rawShow !== 'boolean') {
      return res.status(400).json({ error: 'خيار إظهار أيقونة الإصدارات يجب أن يكون true أو false.' });
    }
    let visibleThemeVersions;
    if (req.body?.visible_theme_versions !== undefined) {
      if (!Array.isArray(req.body.visible_theme_versions)) {
        return res.status(400).json({ error: 'قائمة الإصدارات الظاهرة يجب أن تكون مصفوفة.' });
      }
      const seen = new Set();
      for (const item of req.body.visible_theme_versions) {
        if (typeof item !== 'string' || !ALLOWED_THEME_VERSIONS.includes(item.trim())) {
          return res.status(400).json({ error: 'أحد الإصدارات المختارة للعرض غير صالح.' });
        }
        seen.add(normalizeThemeVersion(item.trim()));
      }
      visibleThemeVersions = CANONICAL_THEME_VERSIONS.filter((verId) => seen.has(verId));
    }
    const updated = db.updateSchoolVersionSwitcher(id, {
      showVersionSwitcher: rawShow,
      visibleThemeVersions,
    });
    if (!updated) {
      return res.status(404).json({ error: 'المدرسة غير موجودة.' });
    }
    return res.json({
      ok: true,
      school: updated,
      ...db.getVersionsOverview(),
    });
  });

  app.put('/api/admin/versions/site', requireAdminAuth, requireCsrf, (req, res) => {
    const themeVersion = typeof req.body?.theme_version === 'string' ? req.body.theme_version.trim() : '';
    if (!ALLOWED_THEME_VERSIONS.includes(themeVersion)) {
      return res.status(400).json({ error: 'إصدار التصميم المختار غير صالح.' });
    }
    const applyToAllSchools = req.body?.apply_to_all_schools === true;
    const result = db.updateSiteThemeVersion(themeVersion, { applyToAllSchools });
    return res.json({
      ok: true,
      versions: THEME_VERSION_CATALOG,
      siteVersion: result.siteVersion,
      updatedSchoolsCount: result.updatedSchoolsCount,
      ...result.overview,
    });
  });

  app.put('/api/admin/versions/schools/:id', requireAdminAuth, requireCsrf, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف المدرسة غير صالح.' });
    }
    const themeVersion = typeof req.body?.theme_version === 'string' ? req.body.theme_version.trim() : '';
    if (!ALLOWED_THEME_VERSIONS.includes(themeVersion)) {
      return res.status(400).json({ error: 'إصدار التصميم المختار غير صالح.' });
    }
    const updated = db.updateSchoolThemeVersion(id, themeVersion);
    if (!updated) {
      return res.status(404).json({ error: 'المدرسة غير موجودة.' });
    }
    return res.json({
      ok: true,
      school: updated,
      ...db.getVersionsOverview(),
    });
  });

  app.post('/api/admin/schools', requireAdminAuth, requireCsrf, async (req, res) => {
    const isAutoSlug = typeof req.body?.slug !== 'string' || req.body.slug.trim() === '';
    const check = validateSchoolInput(req.body, { allowAutoSlug: true });
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }

    let managerUsername = '';
    if (req.body?.manager_username !== undefined && req.body.manager_username !== null && req.body.manager_username !== '') {
      if (typeof req.body.manager_username !== 'string') {
        return res.status(400).json({ error: 'اسم مستخدم لوحة المدرسة غير صالح.' });
      }
      managerUsername = req.body.manager_username.trim().toLowerCase();
      if (!MANAGER_USERNAME_REGEX.test(managerUsername)) {
        return res.status(400).json({
          error: 'اسم مستخدم لوحة المدرسة يجب أن يكون بين 3 و32 حرفًا (أحرف إنجليزية، أرقام، أو . _ - فقط).',
        });
      }
    }

    let managerPassword = '';
    if (req.body?.manager_password !== undefined && req.body.manager_password !== null && req.body.manager_password !== '') {
      if (typeof req.body.manager_password !== 'string') {
        return res.status(400).json({ error: 'كلمة مرور لوحة المدرسة غير صالحة.' });
      }
      if (req.body.manager_password.length < 6 || req.body.manager_password.length > MAX_PASSWORD_LENGTH) {
        return res.status(400).json({ error: 'كلمة مرور لوحة المدرسة يجب أن تكون بين 6 و128 حرفًا.' });
      }
      managerPassword = req.body.manager_password;
    }

    if (isAutoSlug) {
      let attempts = 0;
      while (db.getSchoolBySlug(check.data.slug) && attempts < 5) {
        check.data.slug = generateAutoSlug(check.data.school_name);
        attempts += 1;
      }
    }

    const existing = db.getSchoolBySlug(check.data.slug);
    if (existing) {
      return res.status(409).json({ error: 'هذا الرابط المختصر مستخدم بالفعل لمدرسة أخرى.' });
    }

    const finalManagerUsername = managerUsername || deriveManagerUsername(check.data.slug);
    const finalManagerPassword = managerPassword || generateReadablePassword();
    const managerPasswordHash = await hashPassword(finalManagerPassword);

    const school = db.createSchool({
      ...check.data,
      manager_username: finalManagerUsername,
      manager_password_hash: managerPasswordHash,
      manager_enabled: 1,
    });
    return res.status(201).json({
      ok: true,
      school,
      generatedCredentials: {
        username: finalManagerUsername,
        password: finalManagerPassword,
        managePath: `/s/${school.slug}/manage`,
      },
    });
  });

  app.post('/api/admin/schools/:id/credentials', requireAdminAuth, requireCsrf, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف المدرسة غير صالح.' });
    }

    const authRecord = db.getSchoolAuthById(id);
    if (!authRecord) {
      return res.status(404).json({ error: 'المدرسة غير موجودة.' });
    }
    if (authRecord.school.slug === SHOWCASE_SLUG) {
      return res.status(400).json({ error: 'لا يمكن إدارة بيانات دخول لصفحة المعاينة الافتراضية.' });
    }

    const validation = validateSchoolManagerCredentialsInput(req.body);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.error });
    }

    const { mode, username, password, enabled } = validation.data;
    const managePath = `/s/${authRecord.school.slug}/manage`;

    if (mode === 'toggle') {
      const updated = db.updateSchoolManagerEnabled(id, enabled);
      if (!enabled) {
        db.deleteAllSchoolSessions(id);
      }
      return res.json({ ok: true, school: updated });
    }

    const effectiveUsername =
      username || authRecord.school.manager_username || deriveManagerUsername(authRecord.school.slug);

    if (mode === 'random') {
      const freshPassword = generateReadablePassword();
      const passwordHash = await hashPassword(freshPassword);
      const updated = db.updateSchoolManagerCredentials(id, {
        manager_username: effectiveUsername,
        manager_password_hash: passwordHash,
        manager_enabled: 1,
      });
      db.deleteAllSchoolSessions(id);
      return res.json({
        ok: true,
        school: updated,
        credentials: {
          username: effectiveUsername,
          password: freshPassword,
          managePath,
        },
      });
    }

    // mode === 'custom'
    if (!password && !authRecord.manager_password_hash) {
      return res.status(400).json({
        error: 'يرجى إدخال كلمة مرور (6 أحرف على الأقل) عند إعداد بيانات الدخول لأول مرة.',
      });
    }
    const nextHash = password ? await hashPassword(password) : authRecord.manager_password_hash;
    const effectiveEnabled = enabled !== undefined ? enabled : authRecord.school.manager_enabled;
    const updated = db.updateSchoolManagerCredentials(id, {
      manager_username: effectiveUsername,
      manager_password_hash: nextHash,
      manager_enabled: effectiveEnabled ? 1 : 0,
    });
    if (password || !effectiveEnabled) {
      db.deleteAllSchoolSessions(id);
    }
    return res.json({
      ok: true,
      school: updated,
      credentials: {
        username: effectiveUsername,
        password: password || null,
        managePath,
      },
    });
  });

  app.put('/api/admin/schools/:id', requireAdminAuth, requireCsrf, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف المدرسة غير صالح.' });
    }

    const current = db.getSchoolById(id);
    if (!current || current.slug === SHOWCASE_SLUG) {
      return res.status(404).json({ error: 'المدرسة غير موجودة.' });
    }

    const check = validateSchoolInput(
      {
        school_name: req.body?.school_name ?? current.school_name,
        teacher_title: req.body?.teacher_title !== undefined ? req.body.teacher_title : current.teacher_title,
        teacher_name: req.body?.teacher_name ?? current.teacher_name,
        principal_title: req.body?.principal_title !== undefined ? req.body.principal_title : current.principal_title,
        principal_name: req.body?.principal_name ?? current.principal_name,
        slug: req.body?.slug ?? current.slug,
        logo_data: req.body?.logo_data !== undefined ? req.body.logo_data : current.logo_data,
        custom_config: req.body?.custom_config !== undefined ? req.body.custom_config : current.custom_config,
        is_active: req.body?.is_active !== undefined ? req.body.is_active : current.is_active,
        is_default: req.body?.is_default !== undefined ? req.body.is_default : current.is_default,
      },
      { allowAutoSlug: false }
    );
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }

    const slugOwner = db.getSchoolBySlug(check.data.slug);
    if (slugOwner && slugOwner.id !== id) {
      return res.status(409).json({ error: 'هذا الرابط المختصر مستخدم بالفعل لمدرسة أخرى.' });
    }

    if (current.is_default === 1 && check.data.is_default === 0) {
      return res.status(400).json({
        error: 'لا يمكن إلغاء المدرسة الافتراضية مباشرة. قم بتعيين مدرسة أخرى كافتراضية أولًا.',
      });
    }

    if (current.is_default === 1 && check.data.is_active === 0) {
      return res.status(400).json({
        error: 'لا يمكن إيقاف المدرسة الافتراضية. قم بتعيين مدرسة أخرى كافتراضية أولًا.',
      });
    }

    const school = db.updateSchool(id, check.data);
    return res.json({ ok: true, school });
  });

  app.get('/api/admin/schools/:id/impact', requireAdminAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف المدرسة غير صالح.' });
    }

    const school = db.getSchoolById(id);
    if (!school || school.slug === SHOWCASE_SLUG) {
      return res.status(404).json({ error: 'المدرسة غير موجودة.' });
    }

    return res.json(db.getImpactSummaryBySchool(school));
  });

  app.delete('/api/admin/schools/:id', requireAdminAuth, requireCsrf, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف المدرسة غير صالح.' });
    }

    const current = db.getSchoolById(id);
    if (!current || current.slug === SHOWCASE_SLUG) {
      return res.status(404).json({ error: 'المدرسة غير موجودة.' });
    }

    if (current.is_default === 1) {
      return res.status(400).json({
        error: 'لا يمكن حذف المدرسة الافتراضية قبل تعيين مدرسة أخرى كافتراضية.',
      });
    }

    db.deleteSchool(id);
    return res.json({ ok: true });
  });

  app.get('/api/admin/replies', requireAdminAuth, (req, res) => {
    const schoolIdRaw = typeof req.query.school_id === 'string' ? req.query.school_id.trim() : '';
    const showcaseOnly = schoolIdRaw === 'showcase' || schoolIdRaw === SHOWCASE_SLUG;
    const schoolId = !showcaseOnly && schoolIdRaw ? Number(schoolIdRaw) : null;
    if (!showcaseOnly && schoolIdRaw && (!Number.isInteger(schoolId) || schoolId <= 0)) {
      return res.status(400).json({ error: 'معرّف المدرسة غير صالح.' });
    }

    const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    const roleRaw = typeof req.query.role === 'string' ? req.query.role.trim() : '';
    const role = roleRaw && ALLOWED_ROLES.includes(roleRaw) ? roleRaw : '';
    const statusRaw = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const status = statusRaw && ALLOWED_MODERATION_STATUSES.includes(statusRaw) ? statusRaw : '';
    const rawLimit = Number(req.query.limit);
    const rawOffset = Number(req.query.offset);
    const limit = Math.min(500, Math.max(1, Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : 200));
    const offset = Math.max(0, Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0);

    const data = db.listAdminReplies({ schoolId, showcaseOnly, search, role, status, limit, offset });
    return res.json(data);
  });

  app.post('/api/admin/replies/approve-all', requireAdminAuth, requireCsrf, (req, res) => {
    const rawSchoolId = req.body && req.body.school_id !== undefined && req.body.school_id !== null
      ? String(req.body.school_id).trim()
      : '';
    const showcaseOnly = rawSchoolId === 'showcase' || rawSchoolId === SHOWCASE_SLUG;
    const schoolId = !showcaseOnly && rawSchoolId ? Number(rawSchoolId) : null;
    if (!showcaseOnly && rawSchoolId && (!Number.isInteger(schoolId) || schoolId <= 0)) {
      return res.status(400).json({ error: 'معرّف المدرسة غير صالح.' });
    }
    const approvedCount = db.approveAllPendingReplies({ schoolId, showcaseOnly });
    const pendingCount = db.countPendingReplies({ schoolId, showcaseOnly });
    const totalPendingCount = db.countPendingReplies();
    return res.json({ ok: true, approvedCount, pendingCount, totalPendingCount });
  });

  app.post('/api/admin/replies/:id/moderate', requireAdminAuth, requireCsrf, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف المشاركة غير صالح.' });
    }
    const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
    if (!ALLOWED_MODERATION_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'حالة الموافقة غير صالحة (approved أو pending أو rejected).' });
    }
    const updated = db.moderateReply(id, status);
    if (!updated) {
      return res.status(404).json({ error: 'المشاركة غير موجودة.' });
    }
    const totalPendingCount = db.countPendingReplies();
    return res.json({ ok: true, reply: updated, totalPendingCount });
  });

  app.post('/api/admin/replies', requireAdminAuth, requireCsrf, (req, res) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ error: 'بيانات المشاركة غير صالحة.' });
    }
    const schoolId = Number(req.body.school_id);
    if (!Number.isInteger(schoolId) || schoolId <= 0) {
      return res.status(400).json({ error: 'يرجى اختيار المدرسة بشكل صحيح.' });
    }
    const school = db.getSchoolById(schoolId);
    if (!school || school.slug === SHOWCASE_SLUG || Number(school.is_active) !== 1) {
      return res.status(404).json({ error: 'المدرسة غير موجودة أو غير مفعّلة.' });
    }

    const validation = validateReplyInput(req.body);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.error });
    }

    const created = db.createReply({
      school_id: school.id,
      name: validation.data.name,
      role: validation.data.role,
      message: validation.data.message,
      image_data: validation.data.image_data,
      is_public: validation.data.is_public,
      public_name: validation.data.public_name,
    });
    const fullReply = db.getReplyById(created.id) || created;
    return res.status(201).json({ ok: true, reply: fullReply });
  });

  app.put('/api/admin/replies/:id', requireAdminAuth, requireCsrf, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف المشاركة غير صالح.' });
    }
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ error: 'بيانات المشاركة غير صالحة.' });
    }

    const validation = validateReplyInput({
      name: req.body.name,
      role: req.body.role,
      message: req.body.message,
      is_public: req.body.is_public,
      public_name: req.body.public_name,
    });
    if (!validation.ok) {
      return res.status(400).json({ error: validation.error });
    }

    const moderationStatusRaw = typeof req.body.moderation_status === 'string' ? req.body.moderation_status.trim() : '';
    const moderationStatus =
      moderationStatusRaw && ALLOWED_MODERATION_STATUSES.includes(moderationStatusRaw) ? moderationStatusRaw : undefined;

    const updated = db.updateReply(id, {
      name: validation.data.name,
      role: validation.data.role,
      message: validation.data.message,
      remove_image: req.body.remove_image === true,
      is_public: req.body.is_public !== undefined ? validation.data.is_public : undefined,
      public_name: req.body.public_name !== undefined ? validation.data.public_name : undefined,
      moderation_status: moderationStatus,
    });
    if (!updated) {
      return res.status(404).json({ error: 'المشاركة غير موجودة.' });
    }
    return res.json({ ok: true, reply: updated });
  });

  app.delete('/api/admin/replies/:id', requireAdminAuth, requireCsrf, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف المشاركة غير صالح.' });
    }

    const deleted = db.deleteReply(id);
    if (!deleted) {
      return res.status(404).json({ error: 'المشاركة غير موجودة.' });
    }
    return res.json({ ok: true });
  });

  app.get('/api/admin/replies/export.csv', requireAdminAuth, (req, res) => {
    const schoolIdRaw = typeof req.query.school_id === 'string' ? req.query.school_id.trim() : '';
    const showcaseOnly = schoolIdRaw === 'showcase' || schoolIdRaw === SHOWCASE_SLUG;
    const schoolId = !showcaseOnly && schoolIdRaw ? Number(schoolIdRaw) : null;
    if (!showcaseOnly && schoolIdRaw && (!Number.isInteger(schoolId) || schoolId <= 0)) {
      return res.status(400).json({ error: 'معرّف المدرسة غير صالح.' });
    }

    const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    const roleRaw = typeof req.query.role === 'string' ? req.query.role.trim() : '';
    const role = roleRaw && ALLOWED_ROLES.includes(roleRaw) ? roleRaw : '';
    const statusRaw = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const status = statusRaw && ALLOWED_MODERATION_STATUSES.includes(statusRaw) ? statusRaw : '';

    const { replies } = db.listAdminReplies({ schoolId, showcaseOnly, search, role, status, limit: 100000, offset: 0 });

    const statusLabel = (s) => (s === 'pending' ? 'بانتظار الموافقة' : s === 'rejected' ? 'مرفوضة' : 'معتمدة');
    const headers = ['الرقم', 'المدرسة', 'الرابط المختصر', 'الاسم', 'المسمى', 'حالة الموافقة', 'المشاركة', 'التاريخ'];
    const lines = [headers.map(escapeCsvCell).join(',')];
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
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="junaih-replies.csv"');
    return res.send(csvContent);
  });

  // --- Per-School / Teacher Isolated Management Portal APIs ---
  function issueSchoolSessionCookie(req, res, schoolId) {
    const rawToken = generateToken(32);
    const tokenHash = sha256(rawToken);
    const csrfToken = generateToken(32);
    const expiresAtIso = new Date(Date.now() + SESSION_TTL_MS).toISOString();

    db.createSchoolSession({ schoolId, tokenHash, csrfToken, expiresAtIso });
    res.setHeader(
      'Set-Cookie',
      buildCookieHeader(SCHOOL_SESSION_COOKIE_NAME, rawToken, {
        maxAgeSec: Math.floor(SESSION_TTL_MS / 1000),
        secure: isSecureRequest(req, isProd),
        httpOnly: true,
        sameSite: 'Strict',
        path: '/',
      })
    );
    return { csrfToken };
  }

  function clearSchoolSessionCookie(req, res) {
    res.setHeader(
      'Set-Cookie',
      buildCookieHeader(SCHOOL_SESSION_COOKIE_NAME, '', {
        maxAgeSec: 0,
        secure: isSecureRequest(req, isProd),
        httpOnly: true,
        sameSite: 'Strict',
        path: '/',
      })
    );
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

  function resolveManageSchool(req, res, next) {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    if (!slug || slug === SHOWCASE_SLUG) {
      return res.status(404).json({ error: 'المدرسة غير موجودة أو غير مفعّلة.' });
    }
    const authRecord = db.getSchoolAuthBySlug(slug);
    if (!authRecord) {
      return res.status(404).json({ error: 'المدرسة غير موجودة أو غير مفعّلة.' });
    }
    req.tenantSchool = authRecord.school;
    req.tenantPasswordHash = authRecord.manager_password_hash;
    return next();
  }

  function requireSchoolManageAuth(req, res, next) {
    if (!req.tenantSchool || !req.tenantSchool.manager_enabled) {
      return res.status(401).json({ error: 'لوحة إدارة هذه المدرسة موقوفة حاليًا.' });
    }
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SCHOOL_SESSION_COOKIE_NAME];
    if (!rawToken) {
      return res.status(401).json({ error: 'يرجى تسجيل الدخول أولًا.' });
    }
    const tokenHash = sha256(rawToken);
    const session = db.getValidSchoolSessionByTokenHash(tokenHash);
    if (!session || Number(session.school_id) !== Number(req.tenantSchool.id)) {
      return res.status(401).json({ error: 'انتهت صلاحية الجلسة أو أنها غير صالحة لهذه المدرسة، يرجى تسجيل الدخول مجددًا.' });
    }
    req.schoolSession = session;
    return next();
  }

  function requireSchoolManageCsrf(req, res, next) {
    const headerToken = req.get('X-CSRF-Token');
    if (!headerToken || !req.schoolSession || !safeEqualString(headerToken, req.schoolSession.csrf_token)) {
      return res.status(403).json({ error: 'رمز الحماية (CSRF) غير صالح.' });
    }
    return next();
  }

  app.post('/api/s/:slug/manage/login', resolveManageSchool, async (req, res) => {
    const school = req.tenantSchool;
    const rateKey = `school:${school.slug}:${getClientIp(req)}`;
    const status = schoolLoginLimiter.check(rateKey);
    if (!status.allowed) {
      res.setHeader('Retry-After', String(status.retryAfterSec));
      return res.status(429).json({
        error: 'تم تجاوز عدد محاولات تسجيل الدخول المسموح بها، يرجى الانتظار ثم المحاولة مجددًا.',
      });
    }

    if (!school.manager_enabled) {
      return res.status(403).json({ error: 'تم إيقاف الدخول إلى لوحة إدارة هذه المدرسة حاليًا.' });
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      schoolLoginLimiter.hit(rateKey);
      return res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور.' });
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      schoolLoginLimiter.hit(rateKey);
      return res.status(400).json({ error: 'كلمة المرور طويلة جدًا.' });
    }

    const hasCreds = Boolean(school.manager_username && req.tenantPasswordHash);
    const passwordMatches = await verifyPassword(
      password,
      hasCreds ? req.tenantPasswordHash : DUMMY_PASSWORD_HASH
    );
    const usernameMatches =
      hasCreds && safeEqualString(username, school.manager_username.trim().toLowerCase());

    if (!hasCreds || !usernameMatches || !passwordMatches) {
      schoolLoginLimiter.hit(rateKey);
      return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
    }

    const existingCookies = parseCookies(req.headers.cookie);
    const existingToken = existingCookies[SCHOOL_SESSION_COOKIE_NAME];
    if (existingToken) {
      db.deleteSchoolSessionByTokenHash(sha256(existingToken));
    }

    schoolLoginLimiter.reset(rateKey);
    db.pruneExpiredSchoolSessions();
    const { csrfToken } = issueSchoolSessionCookie(req, res, school.id);

    return res.json({
      ok: true,
      csrfToken,
      school,
    });
  });

  app.get('/api/s/:slug/manage/me', resolveManageSchool, (req, res) => {
    const school = req.tenantSchool;
    const publicSchoolInfo = {
      slug: school.slug,
      school_name: school.school_name,
      manager_enabled: school.manager_enabled,
      has_manager_credentials: school.has_manager_credentials,
    };

    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SCHOOL_SESSION_COOKIE_NAME];
    if (!rawToken) {
      return res.json({
        authenticated: false,
        school: publicSchoolInfo,
      });
    }

    const tokenHash = sha256(rawToken);
    const session = db.getValidSchoolSessionByTokenHash(tokenHash);
    if (!school.manager_enabled || !session || Number(session.school_id) !== Number(school.id)) {
      return res.status(401).json({
        authenticated: false,
        error: 'انتهت صلاحية الجلسة أو أنها غير صالحة لهذه المدرسة، يرجى تسجيل الدخول مجددًا.',
        school: publicSchoolInfo,
      });
    }

    const impact = db.getImpactSummaryBySchool(school);
    const stats = buildSchoolManageStats(school, impact);

    return res.json({
      authenticated: true,
      csrfToken: session.csrf_token,
      school,
      stats,
      impact,
      versions: THEME_VERSION_CATALOG,
    });
  });

  app.post('/api/s/:slug/manage/logout', resolveManageSchool, requireSchoolManageAuth, requireSchoolManageCsrf, (req, res) => {
    db.deleteSchoolSessionByTokenHash(req.schoolSession.token_hash);
    clearSchoolSessionCookie(req, res);
    return res.json({ ok: true });
  });

  app.post(
    '/api/s/:slug/manage/change-password',
    resolveManageSchool,
    requireSchoolManageAuth,
    requireSchoolManageCsrf,
    async (req, res) => {
      const school = req.tenantSchool;
      const rateKey = `school:${school.id}:${getClientIp(req)}`;
      const limitStatus = schoolPasswordChangeLimiter.check(rateKey);
      if (!limitStatus.allowed) {
        res.setHeader('Retry-After', String(limitStatus.retryAfterSec));
        return res.status(429).json({
          error: 'تم تجاوز عدد محاولات تغيير كلمة المرور المسموح بها، يرجى الانتظار ثم المحاولة مجددًا.',
        });
      }

      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (!currentPassword) {
        return res.status(400).json({ error: 'يرجى إدخال كلمة المرور الحالية.' });
      }
      if (currentPassword.length > MAX_PASSWORD_LENGTH) {
        schoolPasswordChangeLimiter.hit(rateKey);
        return res.status(400).json({ error: 'كلمة المرور الحالية غير صالحة.' });
      }

      const checkNew = validateNewPassword(newPassword);
      if (!checkNew.ok) {
        return res.status(400).json({ error: checkNew.error });
      }

      const currentMatches = await verifyPassword(
        currentPassword,
        req.tenantPasswordHash || DUMMY_PASSWORD_HASH
      );
      if (!req.tenantPasswordHash || !currentMatches) {
        schoolPasswordChangeLimiter.hit(rateKey);
        return res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة.' });
      }

      schoolPasswordChangeLimiter.reset(rateKey);
      const newHash = await hashPassword(newPassword);
      db.updateSchoolManagerCredentials(school.id, {
        manager_username: school.manager_username,
        manager_password_hash: newHash,
        manager_enabled: 1,
      });
      db.deleteAllSchoolSessions(school.id);
      const { csrfToken } = issueSchoolSessionCookie(req, res, school.id);

      return res.json({ ok: true, csrfToken });
    }
  );

  app.put('/api/s/:slug/manage/school', resolveManageSchool, requireSchoolManageAuth, requireSchoolManageCsrf, (req, res) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ error: 'بيانات المدرسة غير صالحة.' });
    }
    const current = req.tenantSchool;
    const merged = {
      school_name: req.body.school_name !== undefined ? req.body.school_name : current.school_name,
      teacher_title: req.body.teacher_title !== undefined ? req.body.teacher_title : current.teacher_title,
      teacher_name: req.body.teacher_name !== undefined ? req.body.teacher_name : current.teacher_name,
      principal_title: req.body.principal_title !== undefined ? req.body.principal_title : current.principal_title,
      principal_name: req.body.principal_name !== undefined ? req.body.principal_name : current.principal_name,
      logo_data: req.body.logo_data !== undefined ? req.body.logo_data : current.logo_data,
      custom_config: req.body.custom_config !== undefined ? req.body.custom_config : current.custom_config,
    };

    const check = validateSchoolSelfUpdateInput(merged);
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }

    const updated = db.updateSchoolSelf(current.id, check.data);
    return res.json({ ok: true, school: updated });
  });

  app.get('/api/s/:slug/manage/replies/export.csv', resolveManageSchool, requireSchoolManageAuth, (req, res) => {
    const school = req.tenantSchool;
    const rawSearch = typeof req.query.search === 'string' ? req.query.search : (typeof req.query.q === 'string' ? req.query.q : '');
    const search = rawSearch.trim().slice(0, 120);
    const roleRaw = typeof req.query.role === 'string' ? req.query.role.trim() : '';
    const role = roleRaw && ALLOWED_ROLES.includes(roleRaw) ? roleRaw : '';
    const statusRaw = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const status = statusRaw && ALLOWED_MODERATION_STATUSES.includes(statusRaw) ? statusRaw : '';

    const { replies } = db.listSchoolManageReplies(school.id, { search, role, status, limit: 100000, offset: 0 });
    const statusLabel = (s) => (s === 'pending' ? 'بانتظار الموافقة' : s === 'rejected' ? 'مرفوضة' : 'معتمدة');
    const headers = ['الرقم', 'الاسم', 'الاسم في المعرض', 'المسمى', 'حالة العرض', 'حالة الموافقة', 'المشاركة', 'التاريخ'];
    const lines = [headers.map(escapeCsvCell).join(',')];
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
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="school-${safeFileSlug}-replies.csv"`);
    return res.send(csvContent);
  });

  app.get('/api/s/:slug/manage/replies', resolveManageSchool, requireSchoolManageAuth, (req, res) => {
    const rawSearch = typeof req.query.search === 'string' ? req.query.search : (typeof req.query.q === 'string' ? req.query.q : '');
    const search = rawSearch.trim().slice(0, 120);
    const roleRaw = typeof req.query.role === 'string' ? req.query.role.trim() : '';
    const role = roleRaw && ALLOWED_ROLES.includes(roleRaw) ? roleRaw : '';
    const statusRaw = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const status = statusRaw && ALLOWED_MODERATION_STATUSES.includes(statusRaw) ? statusRaw : '';
    const rawLimit = Number(req.query.limit);
    const rawOffset = Number(req.query.offset);
    const limit = Math.min(500, Math.max(1, Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : 200));
    const offset = Math.max(0, Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0);

    const data = db.listSchoolManageReplies(req.tenantSchool.id, { search, role, status, limit, offset });
    return res.json(data);
  });

  app.post('/api/s/:slug/manage/replies/approve-all', resolveManageSchool, requireSchoolManageAuth, requireSchoolManageCsrf, (req, res) => {
    const approvedCount = db.approveAllPendingReplies({ schoolId: req.tenantSchool.id });
    const pendingCount = db.countPendingReplies({ schoolId: req.tenantSchool.id });
    return res.json({ ok: true, approvedCount, pendingCount });
  });

  app.post('/api/s/:slug/manage/replies/:id/moderate', resolveManageSchool, requireSchoolManageAuth, requireSchoolManageCsrf, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف المشاركة غير صالح.' });
    }
    const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
    if (!ALLOWED_MODERATION_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'حالة الموافقة غير صالحة (approved أو pending أو rejected).' });
    }
    const updated = db.moderateSchoolReply(req.tenantSchool.id, id, status);
    if (!updated) {
      return res.status(404).json({ error: 'المشاركة غير موجودة.' });
    }
    const pendingCount = db.countPendingReplies({ schoolId: req.tenantSchool.id });
    return res.json({ ok: true, reply: updated, pendingCount });
  });

  app.post('/api/s/:slug/manage/replies', resolveManageSchool, requireSchoolManageAuth, requireSchoolManageCsrf, (req, res) => {
    const validation = validateReplyInput(req.body);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.error });
    }

    const reply = db.createReply({
      school_id: req.tenantSchool.id,
      name: validation.data.name,
      role: validation.data.role,
      message: validation.data.message,
      image_data: validation.data.image_data,
      is_public: validation.data.is_public,
      public_name: validation.data.public_name,
    });
    return res.status(201).json({ ok: true, reply });
  });

  app.put('/api/s/:slug/manage/replies/:id', resolveManageSchool, requireSchoolManageAuth, requireSchoolManageCsrf, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف المشاركة غير صالح.' });
    }
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ error: 'بيانات المشاركة غير صالحة.' });
    }

    const existing = db.getSchoolReplyById(req.tenantSchool.id, id);
    if (!existing) {
      return res.status(404).json({ error: 'المشاركة غير موجودة.' });
    }

    const merged = {
      name: req.body.name !== undefined ? req.body.name : existing.name,
      role: req.body.role !== undefined ? req.body.role : existing.role,
      message: req.body.message !== undefined ? req.body.message : existing.message,
      is_public: req.body.is_public !== undefined ? req.body.is_public : Number(existing.is_public ?? 1) === 1,
      public_name: req.body.public_name !== undefined ? req.body.public_name : (existing.public_name || ''),
      image_data: req.body.remove_image === true ? null : (req.body.image_data !== undefined ? req.body.image_data : undefined),
    };

    const validation = validateReplyInput(merged);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.error });
    }

    const updated = db.updateSchoolReply(req.tenantSchool.id, id, {
      name: validation.data.name,
      role: validation.data.role,
      message: validation.data.message,
      is_public: validation.data.is_public,
      public_name: validation.data.public_name,
      remove_image: req.body.remove_image === true,
      image_data: req.body.image_data !== undefined ? validation.data.image_data : undefined,
    });
    if (!updated) {
      return res.status(404).json({ error: 'المشاركة غير موجودة.' });
    }
    return res.json({ ok: true, reply: updated });
  });

  app.delete('/api/s/:slug/manage/replies/:id', resolveManageSchool, requireSchoolManageAuth, requireSchoolManageCsrf, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف المشاركة غير صالح.' });
    }
    const deleted = db.deleteSchoolReply(req.tenantSchool.id, id);
    if (!deleted) {
      return res.status(404).json({ error: 'المشاركة غير موجودة.' });
    }
    return res.json({ ok: true });
  });

  app.get('/api/s/:slug/manage/impact', resolveManageSchool, requireSchoolManageAuth, (req, res) => {
    const impact = db.getImpactSummaryBySchool(req.tenantSchool);
    return res.json({
      ...impact,
      visits: Number(req.tenantSchool.visits_count || 0),
    });
  });

  // --- Fallback 404 ---
  app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'نقطة النهاية غير موجودة.' });
    }
    return res.status(404).type('html').send(renderNotFound());
  });

  // --- Error Handler ---
  app.use((err, req, res, _next) => {
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'صيغة JSON غير صالحة.' });
    }
    if (err && err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'حجم الطلب يتجاوز الحد المسموح به.' });
    }
    console.error('[500]', req.method, req.path, err);
    if (req.path.startsWith('/api/')) {
      return res.status(500).json({ error: 'حدث خطأ داخلي في الخادم.' });
    }
    return res.status(500).type('text/plain; charset=utf-8').send('حدث خطأ داخلي في الخادم.');
  });

  app.locals.db = db;
  app.locals.replyLimiter = replyLimiter;
  app.locals.loginLimiter = loginLimiter;
  app.locals.passwordChangeLimiter = passwordChangeLimiter;
  app.locals.schoolLoginLimiter = schoolLoginLimiter;
  app.locals.schoolPasswordChangeLimiter = schoolPasswordChangeLimiter;

  return { app, db };
}

module.exports = {
  SESSION_COOKIE_NAME,
  SCHOOL_SESSION_COOKIE_NAME,
  createApp,
};
