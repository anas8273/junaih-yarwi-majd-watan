'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp, SESSION_COOKIE_NAME } = require('../src/app');
const { createDatabase } = require('../src/db');
const { escapeCsvCell, createRateLimiter, verifyGoogleIdToken } = require('../src/security');

function extractCookie(res) {
  const setCookie = res.headers.get('set-cookie');
  if (!setCookie) return '';
  return setCookie.split(';')[0];
}

async function startTestServer(options = {}) {
  const { app, db } = createApp({
    databasePath: ':memory:',
    adminUsername: 'Upgrade',
    adminPassword: 'Upgrade@Junaih#2026!',
    replyRateLimitMax: options.replyRateLimitMax ?? 50,
    loginRateLimitMax: options.loginRateLimitMax ?? 10,
    ...options,
  });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    baseUrl,
    db,
    app,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      db.close();
    },
  };
}

async function loginAsOwner(baseUrl, username = 'Upgrade', password = 'Upgrade@Junaih#2026!') {
  const res = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json();
  const cookie = extractCookie(res);
  return { res, data, cookie };
}

test('Public default school rendering, fidelity, security headers, and static media', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Health check
    const healthRes = await fetch(`${ctx.baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    assert.deepEqual(await healthRes.json(), { ok: true, db: true });

    // 2. Root initiative page
    const res = await fetch(`${ctx.baseUrl}/`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.ok(res.headers.get('content-security-policy'));

    const html = await res.text();
    // Root showcase preview mode uses generic placeholders and does NOT leak customer school names
    assert.ok(html.includes('نموذج معاينة — اسم مدرستكِ هنا'));
    assert.ok(html.includes('اسم المعلمة'));
    assert.ok(html.includes('اسم مديرة المدرسة'));
    assert.equal(html.includes('الأكاديمية العصرية (حي الوادي)'), false);
    assert.equal(html.includes('أ. أمواج بحر'), false);
    assert.equal(html.includes('أ. جواهر السهلي'), false);

    // Zero old school names, zero Cloudflare script; discreet owner icon present on showcase root
    assert.equal(html.includes('الابتدائية الحادية والعشرون'), false);
    assert.equal(html.includes('أ. مريم البقيلي'), false);
    assert.equal(html.includes('أ. حياة عسيري'), false);
    assert.equal(html.includes('cdn-cgi'), false);
    assert.ok(html.includes('class="upgrade-owner-dot" href="/admin"'));

    // Key original elements & root-relative assets
    assert.ok(html.includes('id="certificate-print-layout"'));
    assert.ok(html.includes('id="certificate-print-script"'));
    assert.ok(html.includes('src="/purple.jpeg"'));
    assert.ok(html.includes('src="/junaih-film.mp4"'));
    assert.ok(html.includes("url('/gold.jpeg')"));
    assert.ok(html.includes("url('/lavender-camel.png')"));
    assert.ok(html.includes("url('/real-lavender.png')"));
    assert.ok(html.includes('href="/responses"'));
    assert.ok(html.includes('href="/quiz"'));
    assert.ok(html.includes("fetch('/api/replies',"));
    assert.ok(html.includes('class="film-carousel"'));
    assert.ok(html.includes('class="journey-nav"'));
    assert.ok(html.includes('© منصة الترقية الإلكترونية — Upgrade • جميع الحقوق محفوظة'));

    // 3. /index.html alias renders identically
    const idxRes = await fetch(`${ctx.baseUrl}/index.html`);
    assert.equal(idxRes.status, 200);
    assert.equal(await idxRes.text(), html);

    // 4. /responses & /responses.html use showcase preview placeholders + full Upgrade branding (no /admin)
    const respRes = await fetch(`${ctx.baseUrl}/responses`);
    assert.equal(respRes.status, 200);
    const respHtml = await respRes.text();
    assert.ok(respHtml.includes('نموذج معاينة — اسم مدرستكِ هنا'));
    assert.ok(respHtml.includes('اسم المعلمة'));
    assert.ok(respHtml.includes('اسم مديرة المدرسة'));
    assert.equal(respHtml.includes('الأكاديمية العصرية (حي الوادي)'), false);
    assert.equal(respHtml.includes('الابتدائية الحادية والعشرون'), false);
    assert.equal(respHtml.includes('cdn-cgi'), false);
    assert.equal(respHtml.includes('/admin'), false);
    assert.ok(respHtml.includes('href="/" data-back-link'));
    assert.ok(respHtml.includes('src="/upgrade-logo.png"'));
    assert.ok(respHtml.includes('wa.me/966547597535'));
    assert.ok(respHtml.includes('© منصة الترقية الإلكترونية — Upgrade • جميع الحقوق محفوظة'));
    assert.equal(respHtml.includes('{{PLATFORM_BRANDING_STYLES}}'), false);
    assert.equal(respHtml.includes('{{PLATFORM_BRANDING_TOP}}'), false);
    assert.equal(respHtml.includes('{{PLATFORM_BRANDING_FOOTER}}'), false);

    // 4b. Customer tenant /s/modern-academy-alwadi renders real school identity with zero Upgrade branding
    const realSchoolRes = await fetch(`${ctx.baseUrl}/s/modern-academy-alwadi`);
    assert.equal(realSchoolRes.status, 200);
    const realSchoolHtml = await realSchoolRes.text();
    assert.ok(realSchoolHtml.includes('الأكاديمية العصرية (حي الوادي)'));
    assert.ok(realSchoolHtml.includes('أ. أمواج بحر'));
    assert.ok(realSchoolHtml.includes('أ. جواهر السهلي'));
    assert.ok(realSchoolHtml.includes('href="/s/modern-academy-alwadi/quiz"'));
    assert.equal(realSchoolHtml.toLowerCase().includes('upgrade'), false);

    // 5. All 15 media assets + site-audio.js available
    const assets = [
      '/purple.jpeg',
      '/gold.jpeg',
      '/lavender-camel.png',
      '/real-lavender.png',
      '/landscape.png',
      '/heritage.png',
      '/flowers.png',
      '/diriyah.png',
      '/quiz-junaih.png',
      '/diriyah-courtyard.png',
      '/watan-future.png',
      '/purple-gold-coin.png',
      '/junaih-film.mp4',
      '/welcome-audio.m4a',
      '/national-song.m4a',
      '/site-audio.js',
    ];
    for (const asset of assets) {
      const aRes = await fetch(`${ctx.baseUrl}${asset}`, { method: 'HEAD' });
      assert.equal(aRes.status, 200, `Asset ${asset} should return 200`);
    }

    // 6. HTTP Range support on video
    const rangeRes = await fetch(`${ctx.baseUrl}/junaih-film.mp4`, {
      headers: { Range: 'bytes=0-1023' },
    });
    assert.equal(rangeRes.status, 206);
    assert.ok(rangeRes.headers.get('content-range')?.startsWith('bytes 0-1023/'));
  } finally {
    await ctx.close();
  }
});

test('Multi-tenant routing, strict data isolation, deactivation, deletion, and XSS escaping', async () => {
  const ctx = await startTestServer();
  try {
    const { cookie, data: loginData } = await loginAsOwner(ctx.baseUrl);
    const csrf = loginData.csrfToken;

    // Create School B
    const createB = await fetch(`${ctx.baseUrl}/api/admin/schools`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrf,
      },
      body: JSON.stringify({
        school_name: 'متوسطة النور الأهلية',
        teacher_name: 'أ. سارة العتيبي',
        principal_name: 'أ. نورة القحطاني',
        slug: 'alnoor-middle',
      }),
    });
    assert.equal(createB.status, 201);
    const schoolB = (await createB.json()).school;
    assert.equal(schoolB.slug, 'alnoor-middle');

    // Duplicate slug rejected with 409
    const dupRes = await fetch(`${ctx.baseUrl}/api/admin/schools`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrf,
      },
      body: JSON.stringify({
        school_name: 'مدرسة مكررة',
        teacher_name: 'أ. أ',
        principal_name: 'أ. ب',
        slug: 'alnoor-middle',
      }),
    });
    assert.equal(dupRes.status, 409);

    // Reserved slug rejected with 400
    const reservedRes = await fetch(`${ctx.baseUrl}/api/admin/schools`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrf,
      },
      body: JSON.stringify({
        school_name: 'مدرسة محجوزة',
        teacher_name: 'أ. أ',
        principal_name: 'أ. ب',
        slug: 'admin',
      }),
    });
    assert.equal(reservedRes.status, 400);

    // Auto-generated slug works when blank
    const autoSlugRes = await fetch(`${ctx.baseUrl}/api/admin/schools`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrf,
      },
      body: JSON.stringify({
        school_name: 'مدرسة الرواد <script>alert(1)</script>',
        teacher_name: 'أ. "هند" & <img onerror=alert(1)>',
        principal_name: "أ. 'ريم'",
        slug: '',
      }),
    });
    assert.equal(autoSlugRes.status, 201);
    const xssSchool = (await autoSlugRes.json()).school;
    assert.match(xssSchool.slug, /^[a-z0-9-]+$/);

    // Verify XSS escaping on rendered tenant HTML
    const xssPage = await fetch(`${ctx.baseUrl}/s/${xssSchool.slug}`);
    assert.equal(xssPage.status, 200);
    const xssHtml = await xssPage.text();
    assert.equal(xssHtml.includes('<script>alert(1)</script>'), false);
    assert.ok(xssHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(xssHtml.includes('&quot;هند&quot; &amp; &lt;img onerror=alert(1)&gt;'));
    assert.ok(xssHtml.includes('&#39;ريم&#39;'));

    // Verify School B public page and responses page
    const bPage = await fetch(`${ctx.baseUrl}/s/alnoor-middle`);
    assert.equal(bPage.status, 200);
    const bHtml = await bPage.text();
    assert.ok(bHtml.includes('متوسطة النور الأهلية'));
    assert.ok(bHtml.includes('أ. سارة العتيبي'));
    assert.ok(bHtml.includes('أ. نورة القحطاني'));
    assert.ok(bHtml.includes('href="/s/alnoor-middle/responses"'));
    assert.ok(bHtml.includes("fetch('/api/s/alnoor-middle/replies',"));
    assert.equal(bHtml.includes('الأكاديمية العصرية (حي الوادي)'), false);

    const bRespPage = await fetch(`${ctx.baseUrl}/s/alnoor-middle/responses`);
    assert.equal(bRespPage.status, 200);
    const bRespHtml = await bRespPage.text();
    assert.ok(bRespHtml.includes('متوسطة النور الأهلية'));
    assert.ok(bRespHtml.includes('href="/s/alnoor-middle" data-back-link'));
    assert.ok(bRespHtml.includes("fetch('/api/s/alnoor-middle/replies',{cache:'no-store'})"));

    // Post reply to public showcase (/) -> requires owner approval before appearing publicly
    const postDefault = await fetch(`${ctx.baseUrl}/api/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'ليان',
        role: 'طالبة',
        message: 'فخورة بوطني الغالي في الأكاديمية العصرية',
        is_public: true,
        public_name: 'ليان',
      }),
    });
    assert.equal(postDefault.status, 201);
    assert.equal(postDefault.headers.get('cache-control'), 'no-store');
    const postDefaultJson = await postDefault.json();
    assert.equal(postDefaultJson.pendingApproval, true);
    assert.equal(postDefaultJson.reply.moderation_status, 'pending');

    // Post reply to School B (default require_reply_approval=false -> immediate publish)
    const postB = await fetch(`${ctx.baseUrl}/api/s/alnoor-middle/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'شهد',
        role: 'معلمة',
        message: 'مبادرة رائعة في متوسطة النور',
        is_public: true,
        public_name: 'شهد',
      }),
    });
    assert.equal(postB.status, 201);
    const postBJson = await postB.json();
    assert.equal(postBJson.pendingApproval, false);

    // Before owner approval: showcase (/) stays at 12 seeded demo replies (ليان hidden until approved)
    const showcaseBeforeApprove = (await (await fetch(`${ctx.baseUrl}/api/replies`)).json()).replies;
    assert.equal(showcaseBeforeApprove.length, 12);
    assert.equal(showcaseBeforeApprove.some((r) => r.name === 'ليان'), false);

    // Owner approves ليان -> now appears on /api/replies (13)
    const approveLayanRes = await fetch(`${ctx.baseUrl}/api/admin/replies/${postDefaultJson.reply.id}/moderate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({ status: 'approved' }),
    });
    assert.equal(approveLayanRes.status, 200);

    // Strict isolation: showcase (/) now has 12 seeded demo replies + ليان = 13; modern-academy-alwadi has 0; School B only sees شهد
    const showcaseReplies = (await (await fetch(`${ctx.baseUrl}/api/replies`)).json()).replies;
    assert.equal(showcaseReplies.length, 13);
    assert.equal(showcaseReplies[0].name, 'ليان');

    const modernReplies = (await (await fetch(`${ctx.baseUrl}/api/s/modern-academy-alwadi/replies`)).json()).replies;
    assert.equal(modernReplies.length, 0);

    const bReplies = (await (await fetch(`${ctx.baseUrl}/api/s/alnoor-middle/replies`)).json()).replies;
    assert.equal(bReplies.length, 1);
    assert.equal(bReplies[0].name, 'شهد');

    // Deactivate School B -> public routes & API return 404
    const deactivateB = await fetch(`${ctx.baseUrl}/api/admin/schools/${schoolB.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrf,
      },
      body: JSON.stringify({ is_active: false }),
    });
    assert.equal(deactivateB.status, 200);

    assert.equal((await fetch(`${ctx.baseUrl}/s/alnoor-middle`)).status, 404);
    assert.equal((await fetch(`${ctx.baseUrl}/s/alnoor-middle/responses`)).status, 404);
    assert.equal((await fetch(`${ctx.baseUrl}/api/s/alnoor-middle/replies`)).status, 404);
    assert.equal(
      (
        await fetch(`${ctx.baseUrl}/api/s/alnoor-middle/replies`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'test', role: 'طالبة', message: 'msg' }),
        })
      ).status,
      404
    );

    // Cannot delete default school (id=1)
    const delDefault = await fetch(`${ctx.baseUrl}/api/admin/schools/1`, {
      method: 'DELETE',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf },
    });
    assert.equal(delDefault.status, 400);

    // Deleting School B succeeds and cascade-deletes its replies
    const delB = await fetch(`${ctx.baseUrl}/api/admin/schools/${schoolB.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf },
    });
    assert.equal(delB.status, 200);

    const allAdminReplies = (
      await (await fetch(`${ctx.baseUrl}/api/admin/replies`, { headers: { Cookie: cookie } })).json()
    ).replies;
    assert.equal(allAdminReplies.length, 13);
    assert.equal(allAdminReplies[0].name, 'ليان');
    assert.equal(allAdminReplies.some((r) => r.name === 'شهد'), false);
  } finally {
    await ctx.close();
  }
});

test('Public reply validation and rate limiting', async () => {
  const ctx = await startTestServer({ replyRateLimitMax: 3 });
  try {
    // Invalid inputs
    const badPayloads = [
      { name: '', role: 'طالبة', message: 'رسالة' },
      { name: 'أ'.repeat(81), role: 'طالبة', message: 'رسالة' },
      { name: 'سارة', role: 'زائر', message: 'رسالة' },
      { name: 'سارة', role: 'طالبة', message: '   ' },
      { name: 'سارة', role: 'طالبة', message: 'م'.repeat(1001) },
    ];
    for (const payload of badPayloads) {
      ctx.app.locals.replyLimiter.clear();
      const res = await fetch(`${ctx.baseUrl}/api/replies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, 400, `Expected 400 for ${JSON.stringify(payload).slice(0, 50)}`);
    }

    // Rate limiting after 3 valid submissions
    ctx.app.locals.replyLimiter.clear();
    for (let i = 0; i < 3; i++) {
      const okRes = await fetch(`${ctx.baseUrl}/api/replies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: `طالبة ${i}`, role: 'طالبة', message: 'دام عزك يا وطن' }),
      });
      assert.equal(okRes.status, 201);
    }

    const limitedRes = await fetch(`${ctx.baseUrl}/api/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'طالبة 4', role: 'طالبة', message: 'دام عزك يا وطن' }),
    });
    assert.equal(limitedRes.status, 429);
    assert.ok(limitedRes.headers.get('retry-after'));
  } finally {
    await ctx.close();
  }
});

test('Admin authentication, HttpOnly cookie, CSRF, brute-force limit, CSV export, and password change', async () => {
  const ctx = await startTestServer({ loginRateLimitMax: 3 });
  try {
    // Unauthenticated requests return 401
    assert.equal((await fetch(`${ctx.baseUrl}/api/admin/me`)).status, 401);
    assert.equal((await fetch(`${ctx.baseUrl}/api/admin/schools`)).status, 401);
    assert.equal((await fetch(`${ctx.baseUrl}/api/admin/replies`)).status, 401);
    assert.equal((await fetch(`${ctx.baseUrl}/api/admin/stats`)).status, 401);

    // Admin HTML page is served with noindex
    const adminPageRes = await fetch(`${ctx.baseUrl}/admin`);
    assert.equal(adminPageRes.status, 200);
    assert.equal(adminPageRes.headers.get('x-robots-tag'), 'noindex, nofollow');

    // Brute-force login protection
    for (let i = 0; i < 3; i++) {
      const bad = await fetch(`${ctx.baseUrl}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'Upgrade', password: 'wrong-password' }),
      });
      assert.equal(bad.status, 401);
    }
    const blocked = await fetch(`${ctx.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Upgrade', password: 'Upgrade@Junaih#2026!' }),
    });
    assert.equal(blocked.status, 429);

    // Reset login limiter & perform real login
    ctx.app.locals.loginLimiter.clear();
    const { res: loginRes, data: loginData, cookie: cookie1 } = await loginAsOwner(ctx.baseUrl);
    assert.equal(loginRes.status, 200);
    const setCookie = loginRes.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes(`${SESSION_COOKIE_NAME}=`));
    assert.ok(setCookie.includes('HttpOnly'));
    assert.ok(setCookie.includes('SameSite=Strict'));
    assert.ok(loginData.csrfToken);

    // Second login session (to verify password change invalidates other sessions)
    const { cookie: cookie2 } = await loginAsOwner(ctx.baseUrl);
    assert.equal((await fetch(`${ctx.baseUrl}/api/admin/me`, { headers: { Cookie: cookie2 } })).status, 200);

    // CSRF enforcement: mutating without token -> 403
    const noCsrfRes = await fetch(`${ctx.baseUrl}/api/admin/schools`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        school_name: 'اختبار',
        teacher_name: 'أ. س',
        principal_name: 'أ. ص',
        slug: 'csrf-test',
      }),
    });
    assert.equal(noCsrfRes.status, 403);

    // Add a reply with CSV formula-like text and test CSV export + moderation delete
    const formulaReply = await fetch(`${ctx.baseUrl}/api/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: '=HYPERLINK("http://evil")',
        role: 'ولي أمر',
        message: 'رسالة وطنية جميلة',
      }),
    });
    assert.equal(formulaReply.status, 201);
    const createdReplyId = (await formulaReply.json()).reply.id;

    const csvRes = await fetch(`${ctx.baseUrl}/api/admin/replies/export.csv`, {
      headers: { Cookie: cookie1 },
    });
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.headers.get('content-type')?.includes('text/csv'));
    const csvBuf = Buffer.from(await csvRes.arrayBuffer());
    assert.equal(csvBuf[0], 0xef, 'CSV byte 0 should be UTF-8 BOM 0xEF');
    assert.equal(csvBuf[1], 0xbb, 'CSV byte 1 should be UTF-8 BOM 0xBB');
    assert.equal(csvBuf[2], 0xbf, 'CSV byte 2 should be UTF-8 BOM 0xBF');
    const csvText = csvBuf.slice(3).toString('utf8');
    assert.ok(csvText.includes("'=HYPERLINK"), 'Formula injection must be neutralized');

    // Delete reply via admin API
    const delReplyRes = await fetch(`${ctx.baseUrl}/api/admin/replies/${createdReplyId}`, {
      method: 'DELETE',
      headers: { Cookie: cookie1, 'X-CSRF-Token': loginData.csrfToken },
    });
    assert.equal(delReplyRes.status, 200);

    // Change password: short password rejected (400)
    const shortPassRes = await fetch(`${ctx.baseUrl}/api/admin/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie1,
        'X-CSRF-Token': loginData.csrfToken,
      },
      body: JSON.stringify({ currentPassword: 'Upgrade@Junaih#2026!', newPassword: 'short' }),
    });
    assert.equal(shortPassRes.status, 400);

    // Change password: valid
    const changeRes = await fetch(`${ctx.baseUrl}/api/admin/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie1,
        'X-CSRF-Token': loginData.csrfToken,
      },
      body: JSON.stringify({ currentPassword: 'Upgrade@Junaih#2026!', newPassword: 'NewStrong#Password2026' }),
    });
    assert.equal(changeRes.status, 200);
    const changeData = await changeRes.json();
    const rotatedCookie = extractCookie(changeRes);
    assert.ok(rotatedCookie && rotatedCookie !== cookie1);
    assert.ok(changeData.csrfToken && changeData.csrfToken !== loginData.csrfToken);

    // Old sessions (cookie1 & cookie2) are now invalidated!
    assert.equal((await fetch(`${ctx.baseUrl}/api/admin/me`, { headers: { Cookie: cookie1 } })).status, 401);
    assert.equal((await fetch(`${ctx.baseUrl}/api/admin/me`, { headers: { Cookie: cookie2 } })).status, 401);
    // Rotated session works
    assert.equal((await fetch(`${ctx.baseUrl}/api/admin/me`, { headers: { Cookie: rotatedCookie } })).status, 200);

    // Logout invalidates rotated session
    const logoutRes = await fetch(`${ctx.baseUrl}/api/admin/logout`, {
      method: 'POST',
      headers: { Cookie: rotatedCookie, 'X-CSRF-Token': changeData.csrfToken },
    });
    assert.equal(logoutRes.status, 200);
    assert.equal((await fetch(`${ctx.baseUrl}/api/admin/me`, { headers: { Cookie: rotatedCookie } })).status, 401);

    // Login with new password works; old password fails
    const oldLogin = await loginAsOwner(ctx.baseUrl, 'Upgrade', 'Upgrade@Junaih#2026!');
    assert.equal(oldLogin.res.status, 401);
    const newLogin = await loginAsOwner(ctx.baseUrl, 'Upgrade', 'NewStrong#Password2026');
    assert.equal(newLogin.res.status, 200);
  } finally {
    await ctx.close();
  }
});

test('Edge cases: default school promotion, auto-slug boundary, LIKE escaping, float pagination, empty env rate limits, and admin CSS hidden rule', async () => {
  // 1. Empty string rate limit options fall back safely instead of locking out all requests
  const ctx = await startTestServer({
    replyRateLimitMax: '',
    loginRateLimitMax: '',
  });
  try {
    const { res: loginRes, data: loginData, cookie } = await loginAsOwner(ctx.baseUrl);
    assert.equal(loginRes.status, 200, 'Empty loginRateLimitMax should fall back to default, not 429');
    const csrf = loginData.csrfToken;

    // 2. Auto-slug boundary: 35 ASCII chars + hyphen at index 35 must not produce '--' and 400
    const boundarySchoolRes = await fetch(`${ctx.baseUrl}/api/admin/schools`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrf,
      },
      body: JSON.stringify({
        school_name: 'a'.repeat(35) + '-bcde',
        teacher_name: 'أ. المعلمة',
        principal_name: 'أ. المديرة',
        slug: '',
      }),
    });
    assert.equal(boundarySchoolRes.status, 201);
    const boundarySchool = (await boundarySchoolRes.json()).school;
    assert.match(boundarySchool.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.equal(boundarySchool.slug.includes('--'), false);

    // 3. Promote secondary school to is_default: true -> `/` and `/api/replies` switch immediately
    const promoSchoolRes = await fetch(`${ctx.baseUrl}/api/admin/schools`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrf,
      },
      body: JSON.stringify({
        school_name: 'مدرسة الريادة الجديدة',
        teacher_name: 'أ. نوف الحربي',
        principal_name: 'أ. مها الشمري',
        slug: 'riyadah-new',
        is_active: false,
      }),
    });
    assert.equal(promoSchoolRes.status, 201);
    const promoSchool = (await promoSchoolRes.json()).school;

    const promoteRes = await fetch(`${ctx.baseUrl}/api/admin/schools/${promoSchool.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrf,
      },
      body: JSON.stringify({ is_default: true }),
    });
    assert.equal(promoteRes.status, 200);
    const promoted = (await promoteRes.json()).school;
    assert.equal(promoted.is_default, 1);
    assert.equal(promoted.is_active, 1);

    // Root page stays in showcase preview mode (never leaks customer school names), while /s/riyadah-new shows the promoted school
    const rootHtml = await (await fetch(`${ctx.baseUrl}/`)).text();
    assert.ok(rootHtml.includes('نموذج معاينة — اسم مدرستكِ هنا'));
    assert.equal(rootHtml.includes('مدرسة الريادة الجديدة'), false);
    assert.equal(rootHtml.includes('الأكاديمية العصرية (حي الوادي)'), false);

    const promotedTenantHtml = await (await fetch(`${ctx.baseUrl}/s/riyadah-new`)).text();
    assert.ok(promotedTenantHtml.includes('مدرسة الريادة الجديدة'));
    assert.ok(promotedTenantHtml.includes('أ. نوف الحربي'));

    // Newly promoted default cannot be deleted, while previous default (id=1) can now be deleted
    const delNewDef = await fetch(`${ctx.baseUrl}/api/admin/schools/${promoSchool.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf },
    });
    assert.equal(delNewDef.status, 400);

    const delOldDef = await fetch(`${ctx.baseUrl}/api/admin/schools/1`, {
      method: 'DELETE',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf },
    });
    assert.equal(delOldDef.status, 200);

    // 4. LIKE wildcard escaping & float limit/offset pagination
    const r1 = await fetch(`${ctx.baseUrl}/api/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'طالبة 100%', role: 'طالبة', message: 'وطني فخر' }),
    });
    assert.equal(r1.status, 201);
    const r2 = await fetch(`${ctx.baseUrl}/api/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'طالبة 1000', role: 'ولية أمر', message: 'دام عزك' }),
    });
    assert.equal(r2.status, 201);

    const likeSearchRes = await fetch(
      `${ctx.baseUrl}/api/admin/replies?q=${encodeURIComponent('100%')}&limit=10.5&offset=0.5`,
      { headers: { Cookie: cookie } }
    );
    assert.equal(likeSearchRes.status, 200);
    const likeSearchData = await likeSearchRes.json();
    assert.equal(likeSearchData.total, 1);
    assert.equal(likeSearchData.replies[0].name, 'طالبة 100%');

    // 5. Admin CSS ensures [hidden] overrides display:grid on .login-shell
    const cssRes = await fetch(`${ctx.baseUrl}/admin/admin.css`);
    assert.equal(cssRes.status, 200);
    const cssText = await cssRes.text();
    assert.match(cssText, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
  } finally {
    await ctx.close();
  }
});

test('Security audit regressions: prod password guard, HSTS, admin CSP, SameSite=Strict, 413, change-password 400 & rate limit, session revocation, single-pass render, CSV escaping, and print hardening', async () => {
  // 1. Production fail-fast on missing, short (<12), overlong (>128), or default ADMIN_PASSWORD
  for (const badPassword of [undefined, '', '   ', 'Short12345!', 'A'.repeat(129), 'Admin@Junaih2026!', 'Upgrade@Junaih#2026!']) {
    assert.throws(
      () =>
        createApp({
          nodeEnv: 'production',
          databasePath: ':memory:',
          adminPassword: badPassword,
        }),
      /ADMIN_PASSWORD/,
      `Expected production startup failure for password: ${String(badPassword)}`
    );
  }

  // Production with strong >=12 char password succeeds, sets HSTS & trust proxy = 1
  const prodCtx = await startTestServer({
    nodeEnv: 'production',
    adminPassword: 'ProdStrongPassword#2026!',
  });
  try {
    assert.equal(prodCtx.app.get('trust proxy'), 1);
    const prodRoot = await fetch(`${prodCtx.baseUrl}/`);
    assert.equal(prodRoot.status, 200);
    assert.equal(
      prodRoot.headers.get('strict-transport-security'),
      'max-age=31536000; includeSubDomains'
    );
  } finally {
    await prodCtx.close();
  }

  // Default dev credentials seed Upgrade / Upgrade@Junaih#2026! when omitted
  const defaultDevCtx = await startTestServer({
    adminUsername: undefined,
    adminPassword: '',
  });
  try {
    const devLogin = await loginAsOwner(defaultDevCtx.baseUrl, 'Upgrade', 'Upgrade@Junaih#2026!');
    assert.equal(devLogin.res.status, 200);
    assert.equal(devLogin.data.admin.username, 'Upgrade');
  } finally {
    await defaultDevCtx.close();
  }

  // 2. Main dev server regression checks
  const ctx = await startTestServer({ loginRateLimitMax: 2 });
  try {
    // Dev defaults: trust proxy = false, no HSTS
    assert.equal(ctx.app.get('trust proxy'), false);

    // Stricter CSP on /admin vs public / (both allow Google Fonts)
    const publicRes = await fetch(`${ctx.baseUrl}/`);
    assert.equal(publicRes.headers.get('strict-transport-security'), null);
    const publicCsp = publicRes.headers.get('content-security-policy') || '';
    assert.ok(publicCsp.includes("script-src 'self' 'unsafe-inline'"));
    assert.ok(publicCsp.includes("style-src 'self' 'unsafe-inline' https://fonts.googleapis.com"));
    assert.ok(publicCsp.includes("font-src 'self' https://fonts.gstatic.com data:"));

    // Certificate PDF download & Ctrl+P print hardening checks on rendered public HTML
    const publicHtml = await publicRes.text();
    assert.ok(publicHtml.includes('downloadCertificatePdf()'));
    assert.equal(publicHtml.includes('onclick="window.print()"'), false);
    assert.ok(publicHtml.includes('body > .print-certificate { display: none; }'));
    assert.ok(publicHtml.includes('min-height: 170mm !important; height: auto !important; max-height: 190mm !important;'));
    assert.ok(publicHtml.includes("copy.style.removeProperty('display')"));
    assert.ok(publicHtml.includes("copy.querySelectorAll('[id]')"));
    assert.equal(publicHtml.includes('#thanks{display:block!important;position:absolute;inset:12px'), false);

    const adminRes = await fetch(`${ctx.baseUrl}/admin`);
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.headers.get('x-frame-options'), 'DENY');
    const adminCsp = adminRes.headers.get('content-security-policy') || '';
    assert.ok(adminCsp.includes("script-src 'self'"));
    assert.ok(adminCsp.includes("style-src 'self' 'unsafe-inline' https://fonts.googleapis.com"));
    assert.ok(adminCsp.includes("font-src 'self' https://fonts.gstatic.com data:"));
    assert.ok(adminCsp.includes("frame-ancestors 'none'"));
    assert.equal(/script-src[^;]*'unsafe-inline'/.test(adminCsp), false);

    // Oversized JSON body (> 64kb on non-reply routes, > 512kb on reply routes) returns HTTP 413
    const hugeAdminRes = await fetch(`${ctx.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Upgrade', password: 'A'.repeat(70_000) }),
    });
    assert.equal(hugeAdminRes.status, 413);

    const hugeReplyRes = await fetch(`${ctx.baseUrl}/api/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'طالبة', role: 'طالبة', message: 'A'.repeat(550_000) }),
    });
    assert.equal(hugeReplyRes.status, 413);

    // Password > 128 chars rejected with 400 before hashing
    const longLoginRes = await fetch(`${ctx.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Upgrade', password: 'A'.repeat(129) }),
    });
    assert.equal(longLoginRes.status, 400);
    ctx.app.locals.loginLimiter.clear();

    // Login & verify SameSite=Strict and revocation of previous cookie on re-login
    const firstLogin = await loginAsOwner(ctx.baseUrl);
    assert.equal(firstLogin.res.status, 200);
    assert.ok((firstLogin.res.headers.get('set-cookie') || '').includes('SameSite=Strict'));

    const reloginRes = await fetch(`${ctx.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: firstLogin.cookie,
      },
      body: JSON.stringify({ username: 'Upgrade', password: 'Upgrade@Junaih#2026!' }),
    });
    assert.equal(reloginRes.status, 200);
    const reloginData = await reloginRes.json();
    const activeCookie = extractCookie(reloginRes);
    const activeCsrf = reloginData.csrfToken;
    // Old session cookie was revoked on re-login
    assert.equal(
      (await fetch(`${ctx.baseUrl}/api/admin/me`, { headers: { Cookie: firstLogin.cookie } })).status,
      401
    );
    assert.equal(
      (await fetch(`${ctx.baseUrl}/api/admin/me`, { headers: { Cookie: activeCookie } })).status,
      200
    );

    // Overlong currentPassword (>128) and newPassword (>128) rejected with 400 before hashing
    const longCurrPass = await fetch(`${ctx.baseUrl}/api/admin/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: activeCookie,
        'X-CSRF-Token': activeCsrf,
      },
      body: JSON.stringify({ currentPassword: 'A'.repeat(129), newPassword: 'NewStrong#Password2026' }),
    });
    assert.equal(longCurrPass.status, 400);
    ctx.app.locals.passwordChangeLimiter.clear();

    const longNewPass = await fetch(`${ctx.baseUrl}/api/admin/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: activeCookie,
        'X-CSRF-Token': activeCsrf,
      },
      body: JSON.stringify({ currentPassword: 'Upgrade@Junaih#2026!', newPassword: 'B'.repeat(129) }),
    });
    assert.equal(longNewPass.status, 400);

    // Wrong currentPassword returns 400 (NOT 401), keeps session alive, and is rate-limited
    const wrongPass1 = await fetch(`${ctx.baseUrl}/api/admin/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: activeCookie,
        'X-CSRF-Token': activeCsrf,
      },
      body: JSON.stringify({ currentPassword: 'WrongPassword1', newPassword: 'NewStrong#Password2026' }),
    });
    assert.equal(wrongPass1.status, 400);
    // Session must still be valid!
    assert.equal(
      (await fetch(`${ctx.baseUrl}/api/admin/me`, { headers: { Cookie: activeCookie } })).status,
      200
    );

    const wrongPass2 = await fetch(`${ctx.baseUrl}/api/admin/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: activeCookie,
        'X-CSRF-Token': activeCsrf,
      },
      body: JSON.stringify({ currentPassword: 'WrongPassword2', newPassword: 'NewStrong#Password2026' }),
    });
    assert.equal(wrongPass2.status, 400);

    // 3rd attempt hits rate limit (429) because loginRateLimitMax is 2
    const rateLimitedPass = await fetch(`${ctx.baseUrl}/api/admin/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: activeCookie,
        'X-CSRF-Token': activeCsrf,
      },
      body: JSON.stringify({ currentPassword: 'Upgrade@Junaih#2026!', newPassword: 'NewStrong#Password2026' }),
    });
    assert.equal(rateLimitedPass.status, 429);
    ctx.app.locals.passwordChangeLimiter.clear();

    // Single-pass template replacement: {{TEACHER_NAME}} inside school_name is NOT re-substituted
    const tplSchoolRes = await fetch(`${ctx.baseUrl}/api/admin/schools`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: activeCookie,
        'X-CSRF-Token': activeCsrf,
      },
      body: JSON.stringify({
        school_name: 'مدرسة {{TEACHER_NAME}} النموذجية',
        teacher_name: 'أ. فاطمة الزهراني',
        principal_name: 'أ. منى الدوسري',
        slug: 'single-pass-test',
      }),
    });
    assert.equal(tplSchoolRes.status, 201);

    const tplInitHtml = await (await fetch(`${ctx.baseUrl}/s/single-pass-test`)).text();
    assert.ok(tplInitHtml.includes('مدرسة {{TEACHER_NAME}} النموذجية'));
    assert.equal(tplInitHtml.includes('مدرسة أ. فاطمة الزهراني النموذجية'), false);

    const tplRespHtml = await (await fetch(`${ctx.baseUrl}/s/single-pass-test/responses`)).text();
    assert.ok(tplRespHtml.includes('مدرسة {{TEACHER_NAME}} النموذجية'));
    assert.equal(tplRespHtml.includes('مدرسة أ. فاطمة الزهراني النموذجية'), false);

    // Broadened CSV formula escaping
    assert.equal(escapeCsvCell('  =SUM(A1:A2)'), "'  =SUM(A1:A2)");
    assert.equal(escapeCsvCell(' |cmd'), "' |cmd");
    assert.equal(escapeCsvCell('\t+1+1'), "'\t+1+1");
    assert.equal(escapeCsvCell('\nnormal'), '"\'\nnormal"');
    assert.equal(escapeCsvCell('   @evil'), "'   @evil");
    assert.equal(escapeCsvCell('  -10'), "'  -10");
    assert.equal(escapeCsvCell('مدرسة عادية'), 'مدرسة عادية');

    // Rate limiter maxKeys eviction cap
    const boundedLimiter = createRateLimiter({ max: 5, windowMs: 60_000, maxKeys: 3 });
    boundedLimiter.hit('ip-1');
    boundedLimiter.hit('ip-2');
    boundedLimiter.hit('ip-3');
    boundedLimiter.hit('ip-4'); // evicts ip-1
    assert.equal(boundedLimiter.check('ip-1').remaining, 5, 'Oldest key should have been evicted');
    assert.equal(boundedLimiter.check('ip-4').remaining, 4);

    // Public replies query enforces LIMIT 500
    const showcaseSchool = ctx.db.getShowcaseSchool();
    const insertStmt = ctx.db.raw.prepare(
      'INSERT INTO replies (school_id, name, role, message) VALUES (?, ?, ?, ?)'
    );
    ctx.db.raw.exec('BEGIN');
    for (let i = 1; i <= 505; i++) {
      insertStmt.run(showcaseSchool.id, `طالبة ${i}`, 'طالبة', `مشاركة رقم ${i}`);
    }
    ctx.db.raw.exec('COMMIT');
    const boundedRepliesRes = await fetch(`${ctx.baseUrl}/api/replies`);
    assert.equal(boundedRepliesRes.status, 200);
    const boundedReplies = (await boundedRepliesRes.json()).replies;
    assert.equal(boundedReplies.length, 500, 'Public replies must be capped at 500');
    assert.equal(boundedReplies[0].message, 'مشاركة رقم 505', 'Newest reply should appear first');
    assert.equal(boundedReplies[0].name, 'مشاركة مدرسية', 'Legacy records without an explicit display name keep the certificate name private');

    // Unhandled 500 logs unconditionally to console.error('[500]', ...) and returns generic Arabic JSON
    const loggedErrors = [];
    const origConsoleError = console.error;
    console.error = (...args) => loggedErrors.push(args);
    const origListReplies = ctx.db.listRepliesBySchoolId;
    ctx.db.listRepliesBySchoolId = () => {
      throw new Error('simulated-db-failure');
    };
    try {
      const errRes = await fetch(`${ctx.baseUrl}/api/replies`);
      assert.equal(errRes.status, 500);
      const errJson = await errRes.json();
      assert.equal(errJson.error, 'حدث خطأ داخلي في الخادم.');
      assert.equal(loggedErrors.length, 1);
      assert.equal(loggedErrors[0][0], '[500]');
      assert.equal(loggedErrors[0][1], 'GET');
      assert.equal(loggedErrors[0][2], '/api/replies');
    } finally {
      ctx.db.listRepliesBySchoolId = origListReplies;
      console.error = origConsoleError;
    }
  } finally {
    await ctx.close();
  }
});

test('White-Label SaaS separation (/ showcase vs /s/:slug white-label) and Platform Settings Admin API', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Main showcase route (GET / and GET /index.html) shows Upgrade branding, WhatsApp links, and social links
    const rootRes = await fetch(`${ctx.baseUrl}/`);
    assert.equal(rootRes.status, 200);
    const rootHtml = await rootRes.text();

    assert.ok(rootHtml.includes('منصة الترقية الإلكترونية'), 'Root should include brand_name');
    assert.ok(rootHtml.includes('Upgrade'), 'Root should include brand_subtitle');
    assert.ok(
      rootHtml.includes('هل أعجبتكِ المبادرة؟ اطلبي نسختكِ الخاصة باسم مدرستكِ'),
      'Root should include order heading'
    );
    assert.ok(
      rootHtml.includes('تُخصَّص النسخة برابط مستقل باسم مدرستكِ وشعارها وأسماء فريقها'),
      'Root should include precise customization note'
    );
    assert.ok(rootHtml.includes('https://wa.me/966547597535?text='), 'Root should include WhatsApp 1 link');
    assert.ok(rootHtml.includes('https://wa.me/966533234429?text='), 'Root should include WhatsApp 2 link');
    assert.ok(rootHtml.includes('src="/upgrade-logo.png"'), 'Root should include official Upgrade logo');
    assert.ok(rootHtml.includes('href="https://www.instagram.com/upgrade.sa_academic/"'), 'Root should include Instagram link');
    assert.ok(rootHtml.includes('href="https://t.me/upgrade_sa_academic"'), 'Root should include Telegram/X link');
    assert.ok(rootHtml.includes('href="https://www.tiktok.com/@upgrade.sa_academic"'), 'Root should include TikTok link');
    assert.ok(rootHtml.includes('href="https://sites.google.com/view/upgrade-ex"'), 'Root should include official website link');
    assert.ok(rootHtml.includes('rel="noopener noreferrer"'), 'External links must include rel=noopener noreferrer');
    assert.ok(
      rootHtml.includes('@media print{.upgrade-branding-top,.upgrade-branding-footer{display:none!important}}'),
      'Print CSS must hide upgrade branding blocks'
    );
    assert.equal(rootHtml.includes('{{PLATFORM_BRANDING_STYLES}}'), false);
    assert.equal(rootHtml.includes('{{PLATFORM_BRANDING_TOP}}'), false);
    assert.equal(rootHtml.includes('{{PLATFORM_BRANDING_FOOTER}}'), false);

    // 2. Customer white-label route (GET /s/modern-academy-alwadi) has ZERO Upgrade branding (even case-insensitively in CSS), ZERO wa.me, ZERO social links
    const wlDefaultRes = await fetch(`${ctx.baseUrl}/s/modern-academy-alwadi`);
    assert.equal(wlDefaultRes.status, 200);
    const wlDefaultHtml = await wlDefaultRes.text();
    assert.ok(wlDefaultHtml.includes('الأكاديمية العصرية (حي الوادي)'));
    assert.equal(wlDefaultHtml.includes('منصة الترقية الإلكترونية'), false);
    assert.equal(wlDefaultHtml.toLowerCase().includes('upgrade'), false, 'White-label page must have zero case-insensitive Upgrade references in HTML or CSS');
    assert.equal(wlDefaultHtml.includes('wa.me'), false);
    assert.equal(wlDefaultHtml.includes('https://www.instagram.com/upgrade.sa_academic/'), false);
    assert.equal(wlDefaultHtml.includes('https://t.me/upgrade_sa_academic'), false);
    assert.equal(wlDefaultHtml.includes('https://www.tiktok.com/@upgrade.sa_academic'), false);
    assert.equal(wlDefaultHtml.includes('https://sites.google.com/view/upgrade-ex'), false);
    assert.equal(wlDefaultHtml.includes('هل أعجبتكِ المبادرة؟'), false);
    assert.equal(wlDefaultHtml.includes('/admin'), false);
    assert.equal(wlDefaultHtml.includes('{{PLATFORM_BRANDING_STYLES}}'), false);
    assert.equal(wlDefaultHtml.includes('{{PLATFORM_BRANDING_TOP}}'), false);
    assert.equal(wlDefaultHtml.includes('{{PLATFORM_BRANDING_FOOTER}}'), false);

    // White-label responses page also has ZERO Upgrade branding
    const wlDefaultRespRes = await fetch(`${ctx.baseUrl}/s/modern-academy-alwadi/responses`);
    assert.equal(wlDefaultRespRes.status, 200);
    const wlDefaultRespHtml = await wlDefaultRespRes.text();
    assert.equal(wlDefaultRespHtml.includes('منصة الترقية الإلكترونية'), false);
    assert.equal(wlDefaultRespHtml.toLowerCase().includes('upgrade'), false);
    assert.equal(wlDefaultRespHtml.includes('/upgrade-logo.png'), false);
    assert.equal(wlDefaultRespHtml.includes('wa.me'), false);
    assert.equal(wlDefaultRespHtml.includes('/admin'), false);
    assert.equal(wlDefaultRespHtml.includes('{{PLATFORM_BRANDING_STYLES}}'), false);
    assert.equal(wlDefaultRespHtml.includes('{{PLATFORM_BRANDING_TOP}}'), false);
    assert.equal(wlDefaultRespHtml.includes('{{PLATFORM_BRANDING_FOOTER}}'), false);

    // 3. Settings API requires auth (401) and CSRF (403)
    assert.equal((await fetch(`${ctx.baseUrl}/api/admin/settings`)).status, 401);
    assert.equal(
      (
        await fetch(`${ctx.baseUrl}/api/admin/settings`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ brand_name: 'اختبار' }),
        })
      ).status,
      401
    );

    const { cookie, data: loginData } = await loginAsOwner(ctx.baseUrl);
    const csrf = loginData.csrfToken;

    // Missing CSRF -> 403
    const noCsrfPut = await fetch(`${ctx.baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ brand_name: 'اختبار' }),
    });
    assert.equal(noCsrfPut.status, 403);

    // GET /api/admin/settings returns seeded defaults
    const getSettingsRes = await fetch(`${ctx.baseUrl}/api/admin/settings`, {
      headers: { Cookie: cookie },
    });
    assert.equal(getSettingsRes.status, 200);
    const initialSettings = (await getSettingsRes.json()).settings;
    assert.equal(initialSettings.brand_name, 'منصة الترقية الإلكترونية');
    assert.equal(initialSettings.brand_subtitle, 'Upgrade');
    assert.equal(initialSettings.whatsapp_1_number, '966547597535');
    assert.equal(initialSettings.whatsapp_2_number, '966533234429');

    // 4. Reject javascript:, data:, whitespace/control chars, non-string values, and invalid WhatsApp inputs with 400
    for (const badUrl of [
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'ftp://example.com',
      'not-a-url',
      'https://instagram.com/foo bar',
      'https://instagram.com/\nfoo',
    ]) {
      const badRes = await fetch(`${ctx.baseUrl}/api/admin/settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
          'X-CSRF-Token': csrf,
        },
        body: JSON.stringify({ instagram_url: badUrl }),
      });
      assert.equal(badRes.status, 400, `Expected 400 for bad URL: ${badUrl}`);
    }

    for (const badPayload of [
      { whatsapp_1_number: 'abc' },
      { whatsapp_1_number: '---' },
      { whatsapp_1_number: '12345' },
      { whatsapp_2_number: '966500000001abc' },
      { instagram_url: 12345 },
      { brand_name: ['array'] },
    ]) {
      const badRes = await fetch(`${ctx.baseUrl}/api/admin/settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
          'X-CSRF-Token': csrf,
        },
        body: JSON.stringify(badPayload),
      });
      assert.equal(badRes.status, 400, `Expected 400 for payload: ${JSON.stringify(badPayload)}`);
    }

    // Arabic-Indic numerals in WhatsApp number are normalized cleanly to ASCII digits
    const arabicDigitsRes = await fetch(`${ctx.baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrf,
      },
      body: JSON.stringify({ whatsapp_1_number: '+٩٦٦ ٥٥ ١٢٣ ٤٥٦٧' }),
    });
    assert.equal(arabicDigitsRes.status, 200);
    assert.equal((await arabicDigitsRes.json()).settings.whatsapp_1_number, '966551234567');

    // 5. Update settings with formatted WhatsApp number, cleared WA2, XSS-like brand name, and new social URLs
    const updateRes = await fetch(`${ctx.baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrf,
      },
      body: JSON.stringify({
        brand_name: 'منصة الترقية <b>المطورة</b>',
        brand_subtitle: 'Upgrade Pro',
        whatsapp_1_label: 'اطلبي الآن',
        whatsapp_1_number: '+966 55 123 4567',
        whatsapp_2_label: 'واتساب إضافي',
        whatsapp_2_number: '',
        whatsapp_message: 'مرحبًا أرغب في نسخة لمدرستي',
        instagram_url: 'https://instagram.com/upgrade_sa',
        twitter_url: '',
        tiktok_url: '',
        snapchat_url: 'https://snapchat.com/add/upgrade_sa',
        website_url: 'https://upgrade.example.com',
      }),
    });
    assert.equal(updateRes.status, 200);
    const updatedSettings = (await updateRes.json()).settings;
    assert.equal(updatedSettings.whatsapp_1_number, '966551234567');
    assert.equal(updatedSettings.whatsapp_2_number, '');

    // Immediately reflected on GET / with proper HTML escaping and sanitized WhatsApp digits
    const updatedRootHtml = await (await fetch(`${ctx.baseUrl}/`)).text();
    assert.equal(updatedRootHtml.includes('<b>المطورة</b>'), false, 'HTML in brand_name must be escaped');
    assert.ok(updatedRootHtml.includes('منصة الترقية &lt;b&gt;المطورة&lt;/b&gt;'));
    assert.ok(updatedRootHtml.includes('Upgrade Pro'));
    assert.ok(updatedRootHtml.includes('https://wa.me/966551234567?text='));
    assert.equal(updatedRootHtml.includes('966500000001'), false);
    assert.equal(updatedRootHtml.includes('966500000002'), false);
    assert.equal(updatedRootHtml.includes('واتساب إضافي'), false, 'Empty WA2 number must hide WA2 button');
    assert.ok(updatedRootHtml.includes('href="https://instagram.com/upgrade_sa"'));
    assert.ok(updatedRootHtml.includes('href="https://snapchat.com/add/upgrade_sa"'));
    assert.ok(updatedRootHtml.includes('href="https://upgrade.example.com"'));
    assert.equal(updatedRootHtml.includes('href="https://x.com"'), false);

    // 6. Newly created customer school (/s/:slug) remains 100% white-label
    const newSchoolRes = await fetch(`${ctx.baseUrl}/api/admin/schools`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrf,
      },
      body: JSON.stringify({
        school_name: 'ثانوية التميز الأهلية',
        teacher_name: 'أ. منال السبيعي',
        principal_name: 'أ. أمل الغامدي',
        slug: 'tamayoz-high',
      }),
    });
    assert.equal(newSchoolRes.status, 201);

    const newWlHtml = await (await fetch(`${ctx.baseUrl}/s/tamayoz-high`)).text();
    assert.ok(newWlHtml.includes('ثانوية التميز الأهلية'));
    assert.equal(newWlHtml.toLowerCase().includes('upgrade'), false);
    assert.equal(newWlHtml.includes('منصة الترقية'), false);
    assert.equal(newWlHtml.includes('wa.me'), false);
    assert.equal(newWlHtml.includes('966551234567'), false);
    assert.equal(newWlHtml.includes('instagram.com/upgrade_sa'), false);
    assert.equal(newWlHtml.includes('snapchat.com/add/upgrade_sa'), false);
    assert.equal(newWlHtml.includes('upgrade.example.com'), false);
    assert.equal(newWlHtml.includes('/admin'), false);

    // 7. Admin HTML has the 4th settings tab and ZERO inline <script> or <style> tags (strict CSP compliance)
    const adminHtml = await (await fetch(`${ctx.baseUrl}/admin`)).text();
    assert.ok(adminHtml.includes('data-tab="settings"'));
    assert.ok(adminHtml.includes('هوية المنصة والواتساب'));
    assert.ok(adminHtml.includes('id="platform-settings-form"'));
    assert.equal(/<style[\s>]/i.test(adminHtml), false, 'admin.html must have zero inline <style> tags');
    assert.equal(
      /<script(?![^>]*\bsrc=)[^>]*>/i.test(adminHtml),
      false,
      'admin.html must have zero inline <script> tags'
    );

    // 8. On-disk SQLite upgrade path: existing DB without platform_settings gets seeded and persists updates across reopen
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'junaih-upgrade-test-'));
    const dbFile = path.join(tmpDir, 'legacy.db');
    try {
      // Simulate legacy DB before platform_settings table existed
      const legacyRaw = new DatabaseSync(dbFile);
      legacyRaw.exec(`
        CREATE TABLE schools (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          slug TEXT NOT NULL UNIQUE,
          school_name TEXT NOT NULL,
          teacher_name TEXT NOT NULL,
          principal_name TEXT NOT NULL,
          is_active INTEGER NOT NULL DEFAULT 1,
          is_default INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);
      legacyRaw.close();

      const upgradedDb1 = createDatabase({ databasePath: dbFile });
      try {
        const seeded = upgradedDb1.getPlatformSettings();
        assert.equal(seeded.brand_name, 'منصة الترقية الإلكترونية');
        assert.equal(seeded.whatsapp_1_number, '966547597535');
        upgradedDb1.updatePlatformSettings({
          ...seeded,
          brand_name: 'منصة الترقية الدائمة',
          whatsapp_1_number: '966599999999',
        });
      } finally {
        upgradedDb1.close();
      }

      const upgradedDb2 = createDatabase({ databasePath: dbFile });
      try {
        const persisted = upgradedDb2.getPlatformSettings();
        assert.equal(persisted.brand_name, 'منصة الترقية الدائمة');
        assert.equal(persisted.whatsapp_1_number, '966599999999');
      } finally {
        upgradedDb2.close();
      }
    } finally {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 });
      } catch {
        // Windows SQLite WAL handle release may lag briefly on temp cleanup
      }
    }
  } finally {
    await ctx.close();
  }
});

test('Quiz routes (/quiz showcase vs /s/:slug/quiz white-label), optional reply image_data, and legacy replies.image_data migration', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Showcase /quiz renders with preview placeholders & Upgrade branding, zero real customer leakage
    const rootQuizRes = await fetch(`${ctx.baseUrl}/quiz`);
    assert.equal(rootQuizRes.status, 200);
    const rootQuizHtml = await rootQuizRes.text();
    assert.ok(rootQuizHtml.includes('نموذج معاينة — اسم مدرستكِ هنا'));
    assert.ok(rootQuizHtml.includes('منصة الترقية الإلكترونية'));
    assert.equal(rootQuizHtml.includes('الأكاديمية العصرية (حي الوادي)'), false);
    assert.equal(rootQuizHtml.includes('/admin'), false);
    assert.equal(rootQuizHtml.includes('{{SCHOOL_NAME}}'), false);
    assert.equal(rootQuizHtml.includes('{{BACK_URL}}'), false);

    // 2. White-label /s/modern-academy-alwadi/quiz renders real school with ZERO Upgrade branding
    const wlQuizRes = await fetch(`${ctx.baseUrl}/s/modern-academy-alwadi/quiz`);
    assert.equal(wlQuizRes.status, 200);
    const wlQuizHtml = await wlQuizRes.text();
    assert.ok(wlQuizHtml.includes('الأكاديمية العصرية (حي الوادي)'));
    assert.ok(wlQuizHtml.includes('أ. أمواج بحر'));
    assert.ok(wlQuizHtml.includes('أ. جواهر السهلي'));
    assert.equal(wlQuizHtml.toLowerCase().includes('upgrade'), false);
    assert.equal(wlQuizHtml.includes('منصة الترقية الإلكترونية'), false);
    assert.equal(wlQuizHtml.includes('wa.me'), false);
    assert.equal(wlQuizHtml.includes('/admin'), false);
    assert.equal(wlQuizHtml.includes('{{PLATFORM_BRANDING_TOP}}'), false);
    assert.equal(wlQuizHtml.includes('{{PLATFORM_BRANDING_FOOTER}}'), false);

    // 3. Unknown slug on /s/:slug/quiz returns 404
    const unknownQuizRes = await fetch(`${ctx.baseUrl}/s/unknown-school-xyz/quiz`);
    assert.equal(unknownQuizRes.status, 404);

    // 4. Optional image_data on POST /api/s/:slug/replies
    const validPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const validJpeg =
      'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';

    const pngPost = await fetch(`${ctx.baseUrl}/api/s/modern-academy-alwadi/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'نورة',
        role: 'طالبة',
        message: 'مشاركة مع صورة PNG',
        is_public: true,
        public_name: 'نورة',
        image_data: validPng,
      }),
    });
    assert.equal(pngPost.status, 201);
    const pngBody = await pngPost.json();
    assert.equal(pngBody.reply.image_data, validPng);

    const jpegPost = await fetch(`${ctx.baseUrl}/api/s/modern-academy-alwadi/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'سارة',
        role: 'معلمة',
        message: 'مشاركة مع صورة JPEG',
        is_public: true,
        public_name: 'سارة',
        image_data: validJpeg,
      }),
    });
    assert.equal(jpegPost.status, 201);
    const jpegBody = await jpegPost.json();
    assert.equal(jpegBody.reply.image_data, validJpeg);

    const noImgPost = await fetch(`${ctx.baseUrl}/api/s/modern-academy-alwadi/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'مها',
        role: 'طالبة',
        message: 'مشاركة بدون صورة',
        is_public: true,
        public_name: 'مها',
      }),
    });
    assert.equal(noImgPost.status, 201);
    assert.equal((await noImgPost.json()).reply.image_data, null);

    // Returned in public GET /api/s/modern-academy-alwadi/replies
    const getRepliesRes = await fetch(`${ctx.baseUrl}/api/s/modern-academy-alwadi/replies`);
    assert.equal(getRepliesRes.status, 200);
    const repliesList = (await getRepliesRes.json()).replies;
    assert.equal(repliesList.length, 3);
    assert.equal(repliesList.find((r) => r.name === 'نورة')?.image_data, validPng);
    assert.equal(repliesList.find((r) => r.name === 'سارة')?.image_data, validJpeg);
    assert.equal(repliesList.find((r) => r.name === 'مها')?.image_data, null);

    // Returned in admin GET /api/admin/replies
    const { cookie } = await loginAsOwner(ctx.baseUrl);
    const adminRepliesRes = await fetch(`${ctx.baseUrl}/api/admin/replies`, {
      headers: { Cookie: cookie },
    });
    assert.equal(adminRepliesRes.status, 200);
    const adminReplies = (await adminRepliesRes.json()).replies;
    assert.equal(adminReplies.find((r) => r.name === 'نورة')?.image_data, validPng);

    // Invalid image formats rejected with 400
    const badImages = [
      'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      'javascript:alert(1)',
      'https://example.com/photo.png',
      'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
      12345,
    ];
    for (const badImg of badImages) {
      const badRes = await fetch(`${ctx.baseUrl}/api/s/modern-academy-alwadi/replies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'اختبار',
          role: 'طالبة',
          message: 'صورة غير صالحة',
          image_data: badImg,
        }),
      });
      assert.equal(badRes.status, 400, `Expected 400 for invalid image_data: ${String(badImg).slice(0, 40)}`);
    }

    // Oversized image_data (> 420,000 chars, still under 512KB JSON limit) rejected with 400
    const oversizedImg = 'data:image/jpeg;base64,' + 'A'.repeat(420_000);
    const overRes = await fetch(`${ctx.baseUrl}/api/s/modern-academy-alwadi/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'اختبار',
        role: 'طالبة',
        message: 'صورة كبيرة جدًا',
        image_data: oversizedImg,
      }),
    });
    assert.equal(overRes.status, 400);
    const overJson = await overRes.json();
    assert.equal(overJson.error, 'حجم الصورة بعد الضغط كبير جدًا، يرجى اختيار صورة أصغر (بحد أقصى 2 ميجابايت).');

    // 5. Existing SQLite DB without replies.image_data column is safely migrated
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'junaih-img-mig-test-'));
    const dbFile = path.join(tmpDir, 'legacy-replies.db');
    try {
      const legacyRaw = new DatabaseSync(dbFile);
      legacyRaw.exec(`
        CREATE TABLE schools (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          slug TEXT NOT NULL UNIQUE,
          school_name TEXT NOT NULL,
          teacher_name TEXT NOT NULL,
          principal_name TEXT NOT NULL,
          is_active INTEGER NOT NULL DEFAULT 1,
          is_default INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE TABLE replies (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          role TEXT NOT NULL,
          message TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);
      legacyRaw.close();

      const migratedDb = createDatabase({ databasePath: dbFile });
      try {
        const defaultSchool = migratedDb.getDefaultActiveSchool();
        const created = migratedDb.createReply({
          school_id: defaultSchool.id,
          name: 'ريم',
          role: 'طالبة',
          message: 'بعد الترقية',
          image_data: validPng,
        });
        assert.equal(created.image_data, validPng);
      } finally {
        migratedDb.close();
      }
    } finally {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 });
      } catch {
        // Windows SQLite WAL handle release may lag briefly on temp cleanup
      }
    }
  } finally {
    await ctx.close();
  }
});

test('Google Sign-In owner restriction, login-attempts audit log, CSP, and discreet owner icon isolation', async () => {
  // 1. When GOOGLE_CLIENT_ID is omitted, auth-config reports disabled and /login/google returns 503
  const disabledCtx = await startTestServer({ googleClientId: '' });
  try {
    const cfgRes = await fetch(`${disabledCtx.baseUrl}/api/admin/auth-config`);
    assert.equal(cfgRes.status, 200);
    assert.equal(cfgRes.headers.get('cache-control'), 'no-store');
    const cfg = await cfgRes.json();
    assert.deepEqual(cfg, { googleEnabled: false, googleClientId: '' });
    assert.equal(JSON.stringify(cfg).includes('upgrade.sa.academic@gmail.com'), false);

    const gRes = await fetch(`${disabledCtx.baseUrl}/api/admin/login/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: 'any-token' }),
    });
    assert.equal(gRes.status, 503);
  } finally {
    await disabledCtx.close();
  }

  // 2. When GOOGLE_CLIENT_ID is configured with deterministic verifier
  const testClientId = 'test-client-id-12345.apps.googleusercontent.com';
  const mockVerifier = async (credential, expectedAud) => {
    assert.equal(expectedAud, testClientId);
    if (credential === 'valid-owner-token') {
      return {
        ok: true,
        payload: { email: 'upgrade.sa.academic@gmail.com', name: 'مالك منصة الترقية', sub: 'sub-owner' },
      };
    }
    if (credential === 'valid-owner-uppercase') {
      return {
        ok: true,
        payload: { email: 'Upgrade.SA.Academic@GMAIL.com', name: 'مالك المنصة', sub: 'sub-owner' },
      };
    }
    if (credential === 'intruder-token') {
      return {
        ok: true,
        payload: { email: 'intruder@gmail.com', name: 'دخيل غير مصرح', sub: 'sub-intruder' },
      };
    }
    return { ok: false, error: 'توقيع رمز Google غير صالح.' };
  };

  const ctx = await startTestServer({
    googleClientId: testClientId,
    ownerEmail: 'upgrade.sa.academic@gmail.com',
    verifyGoogleIdToken: mockVerifier,
    loginRateLimitMax: 10,
  });

  try {
    // Discreet /admin owner icon ONLY on / and completely absent on /s/modern-academy-alwadi, /quiz, /responses
    const rootHtml = await (await fetch(`${ctx.baseUrl}/`)).text();
    assert.ok(rootHtml.includes('class="upgrade-owner-dot" href="/admin"'));
    assert.ok(rootHtml.includes('aria-label="إدارة المالك"'));

    for (const cleanPath of [
      '/s/modern-academy-alwadi',
      '/s/modern-academy-alwadi/responses',
      '/s/modern-academy-alwadi/quiz',
      '/responses',
      '/quiz',
    ]) {
      const pageHtml = await (await fetch(`${ctx.baseUrl}${cleanPath}`)).text();
      assert.equal(pageHtml.includes('/admin'), false, `${cleanPath} must NOT contain /admin`);
      assert.equal(pageHtml.includes('<a class="upgrade-owner-dot"'), false, `${cleanPath} must NOT render owner dot link`);
      if (cleanPath.startsWith('/s/')) {
        assert.equal(pageHtml.toLowerCase().includes('upgrade'), false, `${cleanPath} must have zero upgrade references`);
      }
    }

    // Admin CSP allows Google Identity Services while staying strict (no unsafe-inline)
    const adminPageRes = await fetch(`${ctx.baseUrl}/admin`);
    assert.equal(adminPageRes.status, 200);
    const adminCsp = adminPageRes.headers.get('content-security-policy') || '';
    assert.ok(adminCsp.includes("script-src 'self' https://accounts.google.com/gsi/client"));
    assert.ok(adminCsp.includes("style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style"));
    assert.ok(adminCsp.includes('frame-src https://accounts.google.com/gsi/'));
    assert.ok(adminCsp.includes("connect-src 'self' https://accounts.google.com/gsi/"));
    assert.equal(/script-src[^;]*'unsafe-inline'/.test(adminCsp), false);

    const adminHtml = await adminPageRes.text();
    assert.ok(adminHtml.includes('id="google-login-section"'));
    assert.ok(adminHtml.includes('id="login-attempts-list"'));
    assert.equal(/<style[\s>]/i.test(adminHtml), false);
    assert.equal(/<script(?![^>]*\bsrc=)[^>]*>/i.test(adminHtml), false);

    // auth-config returns enabled without exposing owner email
    const cfgRes = await fetch(`${ctx.baseUrl}/api/admin/auth-config`);
    assert.equal(cfgRes.status, 200);
    const cfg = await cfgRes.json();
    assert.deepEqual(cfg, { googleEnabled: true, googleClientId: testClientId });
    assert.equal(JSON.stringify(cfg).includes('upgrade.sa.academic@gmail.com'), false);

    // Unauthenticated access to login-attempts returns 401
    assert.equal((await fetch(`${ctx.baseUrl}/api/admin/login-attempts`)).status, 401);
    assert.equal((await fetch(`${ctx.baseUrl}/api/admin/login-attempts`, { method: 'DELETE' })).status, 401);

    // 1) Password failure logged with CF headers and truncated User-Agent
    const longUa = 'Mozilla/5.0 ' + 'X'.repeat(300);
    const badPassRes = await fetch(`${ctx.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '198.51.100.42',
        'CF-IPCountry': 'SA',
        'User-Agent': longUa,
      },
      body: JSON.stringify({ username: 'hacker', password: 'wrong-password' }),
    });
    assert.equal(badPassRes.status, 401);

    // 2) Google invalid token -> 401 logged as invalid_token
    const invalidGoogleRes = await fetch(`${ctx.baseUrl}/api/admin/login/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: 'tampered-jwt' }),
    });
    assert.equal(invalidGoogleRes.status, 401);

    // 3) Google unauthorized email -> 403 logged as denied_email with intruder's email & display_name
    const intruderRes = await fetch(`${ctx.baseUrl}/api/admin/login/google`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '203.0.113.77',
        'CF-IPCountry': 'US',
        'User-Agent': 'TestBrowser/1.0',
      },
      body: JSON.stringify({ credential: 'intruder-token' }),
    });
    assert.equal(intruderRes.status, 403);
    const intruderJson = await intruderRes.json();
    assert.ok(intruderJson.error.includes('غير مصرّح له'));

    // 4) Google authorized owner email -> 200 with session cookie & csrfToken, logged as success
    const ownerGoogleRes = await fetch(`${ctx.baseUrl}/api/admin/login/google`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '198.51.100.10',
        'CF-IPCountry': 'SA',
      },
      body: JSON.stringify({ credential: 'valid-owner-token' }),
    });
    assert.equal(ownerGoogleRes.status, 200);
    const setCookie = ownerGoogleRes.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes(`${SESSION_COOKIE_NAME}=`));
    assert.ok(setCookie.includes('HttpOnly'));
    assert.ok(setCookie.includes('SameSite=Strict'));
    const ownerGoogleData = await ownerGoogleRes.json();
    assert.equal(ownerGoogleData.ok, true);
    assert.equal(ownerGoogleData.admin.username, 'Upgrade');
    assert.ok(ownerGoogleData.csrfToken);

    const googleCookie = extractCookie(ownerGoogleRes);
    const googleCsrf = ownerGoogleData.csrfToken;

    // Case-insensitive owner email match also succeeds
    const upperGoogleRes = await fetch(`${ctx.baseUrl}/api/admin/login/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: 'valid-owner-uppercase' }),
    });
    assert.equal(upperGoogleRes.status, 200);

    // 5) Password login success also logged
    const passOk = await loginAsOwner(ctx.baseUrl);
    assert.equal(passOk.res.status, 200);

    // 6) Verify GET /api/admin/login-attempts returns all attempts newest-first
    const attemptsRes = await fetch(`${ctx.baseUrl}/api/admin/login-attempts`, {
      headers: { Cookie: googleCookie },
    });
    assert.equal(attemptsRes.status, 200);
    const { attempts } = await attemptsRes.json();
    assert.equal(attempts.length, 6);

    const passSuccessEntry = attempts.find((a) => a.method === 'password' && a.status === 'success');
    assert.ok(passSuccessEntry);
    assert.equal(passSuccessEntry.identifier, 'Upgrade');

    const googleSuccessEntry = attempts.find(
      (a) => a.method === 'google' && a.status === 'success' && a.identifier === 'upgrade.sa.academic@gmail.com'
    );
    assert.ok(googleSuccessEntry);
    assert.equal(googleSuccessEntry.display_name, 'مالك منصة الترقية');
    assert.equal(googleSuccessEntry.ip_address, '198.51.100.10');
    assert.equal(googleSuccessEntry.country, 'SA');

    const deniedEntry = attempts.find((a) => a.status === 'denied_email');
    assert.ok(deniedEntry);
    assert.equal(deniedEntry.method, 'google');
    assert.equal(deniedEntry.identifier, 'intruder@gmail.com');
    assert.equal(deniedEntry.display_name, 'دخيل غير مصرح');
    assert.equal(deniedEntry.ip_address, '203.0.113.77');
    assert.equal(deniedEntry.country, 'US');

    const invalidTokenEntry = attempts.find((a) => a.status === 'invalid_token');
    assert.ok(invalidTokenEntry);
    assert.equal(invalidTokenEntry.method, 'google');

    const passFailEntry = attempts.find((a) => a.method === 'password' && a.status === 'invalid_credentials');
    assert.ok(passFailEntry);
    assert.equal(passFailEntry.identifier, 'hacker');
    assert.equal(passFailEntry.ip_address, '198.51.100.42');
    assert.equal(passFailEntry.country, 'SA');
    assert.equal(passFailEntry.user_agent.length, 220);

    // 7) DELETE /api/admin/login-attempts requires CSRF (403 without token)
    const noCsrfDel = await fetch(`${ctx.baseUrl}/api/admin/login-attempts`, {
      method: 'DELETE',
      headers: { Cookie: googleCookie },
    });
    assert.equal(noCsrfDel.status, 403);

    // DELETE with valid CSRF clears all attempts
    const validDel = await fetch(`${ctx.baseUrl}/api/admin/login-attempts`, {
      method: 'DELETE',
      headers: { Cookie: googleCookie, 'X-CSRF-Token': googleCsrf },
    });
    assert.equal(validDel.status, 200);

    const afterDelRes = await fetch(`${ctx.baseUrl}/api/admin/login-attempts`, {
      headers: { Cookie: googleCookie },
    });
    assert.equal(afterDelRes.status, 200);
    assert.deepEqual((await afterDelRes.json()).attempts, []);

    // 8) Cryptographic RS256 verification test of verifyGoogleIdToken with real Web Crypto RSA keypair
    const keyPair = await globalThis.crypto.subtle.generateKey(
      {
        name: 'RSASSA-PKCS1-v1_5',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256',
      },
      true,
      ['sign', 'verify']
    );
    const pubJwk = await globalThis.crypto.subtle.exportKey('jwk', keyPair.publicKey);
    pubJwk.kid = 'test-rsa-kid-1';
    pubJwk.alg = 'RS256';
    pubJwk.use = 'sig';

    const toB64Url = (input) =>
      Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

    async function signTestJwt(payloadObj, { tamper = false } = {}) {
      const headerB64 = toB64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'test-rsa-kid-1' }));
      const payloadB64 = toB64Url(JSON.stringify(payloadObj));
      const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
      const sigBuf = await globalThis.crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, signingInput);
      const sigBytes = new Uint8Array(sigBuf);
      if (tamper) sigBytes[0] ^= 0xff;
      return `${headerB64}.${payloadB64}.${toB64Url(sigBytes)}`;
    }

    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      if (String(url) === 'https://www.googleapis.com/oauth2/v3/certs') {
        return new Response(JSON.stringify({ keys: [pubJwk] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return origFetch(url, init);
    };

    try {
      const futureExp = Math.floor(Date.now() / 1000) + 3600;
      const validJwt = await signTestJwt({
        iss: 'https://accounts.google.com',
        aud: testClientId,
        exp: futureExp,
        email: 'upgrade.sa.academic@gmail.com',
        email_verified: true,
        name: 'Owner RSA',
        sub: '123456',
      });
      const okRes = await verifyGoogleIdToken(validJwt, testClientId);
      assert.equal(okRes.ok, true);
      assert.equal(okRes.payload.email, 'upgrade.sa.academic@gmail.com');
      assert.equal(okRes.payload.name, 'Owner RSA');

      // Tampered signature must fail
      const tamperedJwt = await signTestJwt(
        {
          iss: 'https://accounts.google.com',
          aud: testClientId,
          exp: futureExp,
          email: 'upgrade.sa.academic@gmail.com',
          email_verified: true,
        },
        { tamper: true }
      );
      assert.equal((await verifyGoogleIdToken(tamperedJwt, testClientId)).ok, false);

      // Wrong audience must fail
      const wrongAudJwt = await signTestJwt({
        iss: 'https://accounts.google.com',
        aud: 'other-client.apps.googleusercontent.com',
        exp: futureExp,
        email: 'upgrade.sa.academic@gmail.com',
        email_verified: true,
      });
      assert.equal((await verifyGoogleIdToken(wrongAudJwt, testClientId)).ok, false);

      // Expired token must fail
      const expiredJwt = await signTestJwt({
        iss: 'https://accounts.google.com',
        aud: testClientId,
        exp: Math.floor(Date.now() / 1000) - 60,
        email: 'upgrade.sa.academic@gmail.com',
        email_verified: true,
      });
      assert.equal((await verifyGoogleIdToken(expiredJwt, testClientId)).ok, false);

      // Unverified email must fail
      const unverifiedJwt = await signTestJwt({
        iss: 'https://accounts.google.com',
        aud: testClientId,
        exp: futureExp,
        email: 'upgrade.sa.academic@gmail.com',
        email_verified: false,
      });
      assert.equal((await verifyGoogleIdToken(unverifiedJwt, testClientId)).ok, false);

      // Non-object JSON header/payload & invalid base64url chars must fail cleanly
      const arrayJwt = `${toB64Url('[]')}.${toB64Url('[]')}.${toB64Url('sig')}`;
      assert.equal((await verifyGoogleIdToken(arrayJwt, testClientId)).ok, false);
      assert.equal((await verifyGoogleIdToken('bad+char.bad/char.sig=', testClientId)).ok, false);
    } finally {
      globalThis.fetch = origFetch;
    }

    // 9) Rate-limited attempts & missing Google credential are logged in login_attempts
    const rlCtx = await startTestServer({
      googleClientId: testClientId,
      ownerEmail: 'upgrade.sa.academic@gmail.com',
      verifyGoogleIdToken: mockVerifier,
      loginRateLimitMax: 2,
    });
    try {
      // Missing credential -> 400 + invalid_token
      const missingCredRes = await fetch(`${rlCtx.baseUrl}/api/admin/login/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      assert.equal(missingCredRes.status, 400);

      // Second failure hits limit cap (2)
      const secondFail = await fetch(`${rlCtx.baseUrl}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'bot', password: 'wrong' }),
      });
      assert.equal(secondFail.status, 401);

      // Third attempt (password) -> 429 rate_limited
      const rlPass = await fetch(`${rlCtx.baseUrl}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'bot', password: 'wrong' }),
      });
      assert.equal(rlPass.status, 429);

      // Fourth attempt (google) -> 429 rate_limited
      const rlGoogle = await fetch(`${rlCtx.baseUrl}/api/admin/login/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: 'valid-owner-token' }),
      });
      assert.equal(rlGoogle.status, 429);

      rlCtx.app.locals.loginLimiter.clear();
      const loginOk = await loginAsOwner(rlCtx.baseUrl);
      assert.equal(loginOk.res.status, 200);
      const rlAttemptsRes = await fetch(`${rlCtx.baseUrl}/api/admin/login-attempts`, {
        headers: { Cookie: loginOk.cookie },
      });
      const { attempts: rlAttempts } = await rlAttemptsRes.json();
      assert.ok(rlAttempts.some((a) => a.method === 'password' && a.status === 'rate_limited'));
      assert.ok(rlAttempts.some((a) => a.method === 'google' && a.status === 'rate_limited'));
      assert.ok(rlAttempts.some((a) => a.method === 'google' && a.status === 'invalid_token'));
    } finally {
      await rlCtx.close();
    }
  } finally {
    await ctx.close();
  }
});

test('Cloudflare Worker (src/worker.js) D1 runtime verification for Google Sign-In, login_attempts, CSP, and owner dot', async () => {
  const { pathToFileURL } = require('node:url');
  const tmpWorkerDir = fs.mkdtempSync(path.join(os.tmpdir(), 'junaih-worker-esm-'));
  const workerViewsSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'worker-views.js'), 'utf8');
  const workerSrc = fs
    .readFileSync(path.join(__dirname, '..', 'src', 'worker.js'), 'utf8')
    .replace("from './worker-views.js';", "from './worker-views.mjs';");
  fs.writeFileSync(path.join(tmpWorkerDir, 'worker-views.mjs'), workerViewsSrc, 'utf8');
  fs.writeFileSync(path.join(tmpWorkerDir, 'worker.mjs'), workerSrc, 'utf8');
  const { default: worker } = await import(pathToFileURL(path.join(tmpWorkerDir, 'worker.mjs')).href);

  // Build an in-memory SQLite-backed D1 mock and apply all real migrations
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  for (const migFile of [
    '0001_init.sql',
    '0002_reply_images.sql',
    '0003_login_attempts.sql',
    '0004_showcase_demo_replies.sql',
    '0005_school_logo_and_impact.sql',
    '0006_custom_role_titles.sql',
    '0007_school_customizations_and_visits.sql',
    '0008_impact_measurement_and_privacy.sql',
    '0009_school_manager_portal.sql',
    '0010_reply_moderation.sql',
  ]) {
    const sql = fs.readFileSync(path.join(__dirname, '..', 'migrations', migFile), 'utf8');
    sqlite.exec(sql);
  }
  // Verify 0004 migration is idempotent when re-executed
  sqlite.exec(fs.readFileSync(path.join(__dirname, '..', 'migrations', '0004_showcase_demo_replies.sql'), 'utf8'));
  // Verify 0005 seed inserts are idempotent when re-executed (skipping the one-time ALTER TABLE)
  const mig0005SeedOnly = fs
    .readFileSync(path.join(__dirname, '..', 'migrations', '0005_school_logo_and_impact.sql'), 'utf8')
    .replace(/^ALTER TABLE schools ADD COLUMN logo_data TEXT;\s*/m, '');
  sqlite.exec(mig0005SeedOnly);

  function createD1Mock(rawDb) {
    function makeStmt(sql, params = []) {
      return {
        bind(...args) {
          return makeStmt(sql, args);
        },
        async first() {
          const row = rawDb.prepare(sql).get(...params);
          return row ? { ...row } : null;
        },
        async all() {
          const rows = rawDb.prepare(sql).all(...params);
          return { results: rows.map((r) => ({ ...r })) };
        },
        async run() {
          const info = rawDb.prepare(sql).run(...params);
          return {
            success: true,
            meta: {
              changes: Number(info.changes || 0),
              last_row_id: Number(info.lastInsertRowid || 0),
            },
          };
        },
      };
    }
    return {
      prepare(sql) {
        return makeStmt(sql);
      },
      async batch(stmts) {
        const out = [];
        rawDb.exec('BEGIN');
        try {
          for (const st of stmts) {
            out.push(await st.run());
          }
          rawDb.exec('COMMIT');
        } catch (err) {
          rawDb.exec('ROLLBACK');
          throw err;
        }
        return out;
      },
    };
  }

  const testClientId = 'worker-client-id.apps.googleusercontent.com';
  const baseEnv = {
    DB: createD1Mock(sqlite),
    ADMIN_USERNAME: 'Upgrade',
    ADMIN_PASSWORD: 'WorkerStrong#Password2026!',
    OWNER_EMAIL: 'upgrade.sa.academic@gmail.com',
    GOOGLE_CLIENT_ID: testClientId,
    NODE_ENV: 'production',
  };

  function makeWorkerReq(urlPath, { method = 'GET', headers = {}, body, cf } = {}) {
    const req = new Request(`https://junaih.upgrade-nafes.top${urlPath}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (cf) {
      Object.defineProperty(req, 'cf', { value: cf, configurable: true });
    }
    return req;
  }

  // Generate RSA keypair for real RS256 verification inside src/worker.js
  const keyPair = await globalThis.crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );
  const pubJwk = await globalThis.crypto.subtle.exportKey('jwk', keyPair.publicKey);
  pubJwk.kid = 'worker-rsa-kid-1';
  pubJwk.alg = 'RS256';
  pubJwk.use = 'sig';

  const toB64Url = (input) =>
    Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

  async function signWorkerJwt(payloadObj, { tamper = false } = {}) {
    const headerB64 = toB64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'worker-rsa-kid-1' }));
    const payloadB64 = toB64Url(JSON.stringify(payloadObj));
    const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const sigBuf = await globalThis.crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, signingInput);
    const sigBytes = new Uint8Array(sigBuf);
    if (tamper) sigBytes[0] ^= 0xff;
    return `${headerB64}.${payloadB64}.${toB64Url(sigBytes)}`;
  }

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url) === 'https://www.googleapis.com/oauth2/v3/certs') {
      return new Response(JSON.stringify({ keys: [pubJwk] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return origFetch(url, init);
  };

  try {
    // 1. Discreet owner icon ONLY on / and absent on /s/:slug* and /quiz
    const rootRes = await worker.fetch(makeWorkerReq('/'), baseEnv);
    assert.equal(rootRes.status, 200);
    const rootHtml = await rootRes.text();
    assert.ok(rootHtml.includes('class="upgrade-owner-dot" href="/admin"'));

    for (const cleanPath of [
      '/s/modern-academy-alwadi',
      '/s/modern-academy-alwadi/quiz',
      '/s/modern-academy-alwadi/responses',
      '/quiz',
      '/responses',
    ]) {
      const r = await worker.fetch(makeWorkerReq(cleanPath), baseEnv);
      assert.equal(r.status, 200);
      const html = await r.text();
      assert.equal(html.includes('/admin'), false, `Worker ${cleanPath} must not contain /admin`);
      if (cleanPath.startsWith('/s/')) {
        const htmlWithoutOgHost = html.replace(/https:\/\/junaih\.upgrade-nafes\.top\/og-banner\.jpg(?:\?v=\d+)?/g, '/og-banner.jpg');
        assert.equal(
          htmlWithoutOgHost.toLowerCase().includes('upgrade'),
          false,
          `Worker ${cleanPath} must have zero upgrade refs`
        );
        if (cleanPath === '/s/modern-academy-alwadi') {
          assert.ok(
            html.includes('id="floatingVersionSwitcher"') && html.includes('/s/modern-academy-alwadi?preview_version=v3_creative'),
            'Tenant initiative page shows white-label version switcher scoped to its own slug'
          );
        } else {
          assert.equal(
            html.includes('floatingVersionSwitcher'),
            false,
            `Worker subpage ${cleanPath} must have zero floatingVersionSwitcher`
          );
        }
      }
    }

    // 2. Admin CSP & auth-config
    const adminRes = await worker.fetch(makeWorkerReq('/admin'), baseEnv);
    assert.equal(adminRes.status, 200);
    const csp = adminRes.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("script-src 'self' https://accounts.google.com/gsi/client"));
    assert.ok(csp.includes("style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style"));
    assert.ok(csp.includes('frame-src https://accounts.google.com/gsi/'));
    assert.ok(csp.includes("connect-src 'self' https://accounts.google.com/gsi/"));
    assert.equal(/script-src[^;]*'unsafe-inline'/.test(csp), false);

    const cfgDisabledRes = await worker.fetch(makeWorkerReq('/api/admin/auth-config'), {
      ...baseEnv,
      GOOGLE_CLIENT_ID: '',
    });
    assert.equal(cfgDisabledRes.status, 200);
    assert.equal(cfgDisabledRes.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await cfgDisabledRes.json(), { googleEnabled: false, googleClientId: '' });

    const cfgEnabledRes = await worker.fetch(makeWorkerReq('/api/admin/auth-config'), baseEnv);
    assert.equal(cfgEnabledRes.status, 200);
    assert.deepEqual(await cfgEnabledRes.json(), { googleEnabled: true, googleClientId: testClientId });

    // 3. Google login disabled -> 503
    const disabledGoogleRes = await worker.fetch(
      makeWorkerReq('/api/admin/login/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: { credential: 'anything' },
      }),
      { ...baseEnv, GOOGLE_CLIENT_ID: '' }
    );
    assert.equal(disabledGoogleRes.status, 503);

    // 4. Password failure logged with request.cf.country & CF-Connecting-IP & truncated UA
    const longUa = 'WorkerUA/1.0 ' + 'Z'.repeat(300);
    const badPassRes = await worker.fetch(
      makeWorkerReq('/api/admin/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.99',
          'User-Agent': longUa,
        },
        body: { username: 'attacker', password: 'wrong' },
        cf: { country: 'SA' },
      }),
      baseEnv
    );
    assert.equal(badPassRes.status, 401);

    // 5. Unauthorized Google email -> 403 + denied_email logged
    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    const intruderJwt = await signWorkerJwt({
      iss: 'https://accounts.google.com',
      aud: testClientId,
      exp: futureExp,
      email: 'intruder@gmail.com',
      email_verified: true,
      name: 'مستخدم غير مصرح',
      sub: 'sub-999',
    });
    const intruderRes = await worker.fetch(
      makeWorkerReq('/api/admin/login/google', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '203.0.113.55',
          'User-Agent': 'Chrome/120.0',
        },
        body: { credential: intruderJwt },
        cf: { country: 'AE' },
      }),
      baseEnv
    );
    assert.equal(intruderRes.status, 403);

    // 6. Authorized owner Google email -> 200 + Secure HttpOnly SameSite=Strict cookie + success logged
    const ownerJwt = await signWorkerJwt({
      iss: 'accounts.google.com',
      aud: testClientId,
      exp: futureExp,
      email: 'upgrade.sa.academic@gmail.com',
      email_verified: true,
      name: 'مالك المنصة',
      sub: 'sub-owner',
    });
    const ownerRes = await worker.fetch(
      makeWorkerReq('/api/admin/login/google', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.12',
          'User-Agent': 'Edge/120.0',
        },
        body: { credential: ownerJwt },
        cf: { country: 'SA' },
      }),
      baseEnv
    );
    assert.equal(ownerRes.status, 200);
    const setCookie = ownerRes.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes(`${SESSION_COOKIE_NAME}=`));
    assert.ok(setCookie.includes('HttpOnly'));
    assert.ok(setCookie.includes('SameSite=Strict'));
    assert.ok(setCookie.includes('Secure'));
    const ownerData = await ownerRes.json();
    assert.equal(ownerData.ok, true);
    assert.equal(ownerData.admin.username, 'Upgrade');
    const cookieHeader = setCookie.split(';')[0];

    // 7. GET & DELETE /api/admin/login-attempts
    assert.equal((await worker.fetch(makeWorkerReq('/api/admin/login-attempts'), baseEnv)).status, 401);

    const listRes = await worker.fetch(
      makeWorkerReq('/api/admin/login-attempts', {
        headers: { Cookie: cookieHeader },
      }),
      baseEnv
    );
    assert.equal(listRes.status, 200);
    const { attempts } = await listRes.json();
    assert.equal(attempts.length, 3);
    assert.equal(attempts[0].status, 'success');
    assert.equal(attempts[0].method, 'google');
    assert.equal(attempts[0].identifier, 'upgrade.sa.academic@gmail.com');
    assert.equal(attempts[1].status, 'denied_email');
    assert.equal(attempts[1].identifier, 'intruder@gmail.com');
    assert.equal(attempts[1].display_name, 'مستخدم غير مصرح');
    assert.equal(attempts[1].country, 'AE');
    assert.equal(attempts[2].status, 'invalid_credentials');
    assert.equal(attempts[2].user_agent.length, 220);

    // DELETE without CSRF -> 403
    const noCsrfDel = await worker.fetch(
      makeWorkerReq('/api/admin/login-attempts', {
        method: 'DELETE',
        headers: { Cookie: cookieHeader },
      }),
      baseEnv
    );
    assert.equal(noCsrfDel.status, 403);

    // DELETE with CSRF -> 200 and clears table
    const okDel = await worker.fetch(
      makeWorkerReq('/api/admin/login-attempts', {
        method: 'DELETE',
        headers: { Cookie: cookieHeader, 'X-CSRF-Token': ownerData.csrfToken },
      }),
      baseEnv
    );
    assert.equal(okDel.status, 200);

    const afterDel = await worker.fetch(
      makeWorkerReq('/api/admin/login-attempts', {
        headers: { Cookie: cookieHeader },
      }),
      baseEnv
    );
    assert.deepEqual((await afterDel.json()).attempts, []);

    // 8. Worker multi-tenant showcase isolation (__showcase__ vs real customer schools)
    const workerRootHtml = rootHtml;
    assert.match(workerRootHtml, /class="[^"]*\bstation\b[^"]*\bstation-link\b[^"]*"\s+href="\/quiz"/);
    assert.ok(workerRootHtml.includes('downloadCertificatePdf()'));
    assert.ok(workerRootHtml.includes('class="film-carousel"'));
    assert.ok(workerRootHtml.includes('class="journey-nav"'));
    assert.ok(workerRootHtml.includes('class="hero-coins-stage"'));
    assert.ok(workerRootHtml.includes('© منصة الترقية الإلكترونية — Upgrade • جميع الحقوق محفوظة'));

    for (const respPath of ['/responses', '/responses.html']) {
      const workerRespRes = await worker.fetch(makeWorkerReq(respPath), baseEnv);
      assert.equal(workerRespRes.status, 200);
      const workerRespHtml = await workerRespRes.text();
      assert.ok(workerRespHtml.includes('src="/upgrade-logo.png"'), `Worker ${respPath} should include Upgrade logo`);
      assert.ok(workerRespHtml.includes('wa.me/966547597535'), `Worker ${respPath} should include WhatsApp CTA`);
      assert.ok(workerRespHtml.includes('© منصة الترقية الإلكترونية — Upgrade • جميع الحقوق محفوظة'));
      assert.ok(workerRespHtml.includes('is-embedded'));
      assert.equal(workerRespHtml.includes('/admin'), false);
    }

    const workerModernRespRes = await worker.fetch(makeWorkerReq('/s/modern-academy-alwadi/responses'), baseEnv);
    assert.equal(workerModernRespRes.status, 200);
    const workerModernRespHtml = await workerModernRespRes.text();
    assert.equal(
      workerModernRespHtml.replace(/https:\/\/junaih\.upgrade-nafes\.top\/og-banner\.jpg(?:\?v=\d+)?/g, '/og-banner.jpg').toLowerCase().includes('upgrade'),
      false,
      'Worker white-label /s/modern-academy-alwadi/responses must have zero Upgrade branding'
    );
    assert.equal(workerModernRespHtml.includes('/upgrade-logo.png'), false);
    assert.equal(workerModernRespHtml.includes('wa.me/'), false);
    assert.equal(workerModernRespHtml.includes('/admin'), false);
    assert.equal(workerModernRespHtml.includes('{{PLATFORM_BRANDING_'), false);

    const workerShowcaseRepliesRes = await worker.fetch(makeWorkerReq('/api/replies'), baseEnv);
    assert.equal(workerShowcaseRepliesRes.status, 200);
    const workerShowcaseReplies = (await workerShowcaseRepliesRes.json()).replies;
    assert.equal(workerShowcaseReplies.length, 12);
    const workerPhotoReplies = workerShowcaseReplies.filter((r) => typeof r.image_data === 'string' && r.image_data.startsWith('/'));
    assert.equal(workerPhotoReplies.length, 5);
    assert.deepEqual(
      workerPhotoReplies.map((r) => r.image_data).sort(),
      ['/diriyah-courtyard.png', '/flowers.png', '/gold.jpeg', '/heritage.png', '/watan-future.png']
    );

    const workerModernHtml = await (await worker.fetch(makeWorkerReq('/s/modern-academy-alwadi'), baseEnv)).text();
    assert.match(workerModernHtml, /class="[^"]*\bstation\b[^"]*\bstation-link\b[^"]*"\s+href="\/s\/modern-academy-alwadi\/quiz"/);
    assert.equal(
      workerModernHtml.replace(/https:\/\/junaih\.upgrade-nafes\.top\/og-banner\.jpg(?:\?v=\d+)?/g, '/og-banner.jpg').toLowerCase().includes('upgrade'),
      false
    );
    assert.equal(workerModernHtml.includes('/admin'), false);

    const workerModernReplies0 = (
      await (await worker.fetch(makeWorkerReq('/api/s/modern-academy-alwadi/replies'), baseEnv)).json()
    ).replies;
    assert.equal(workerModernReplies0.length, 0);

    // Reject /s/__showcase__* and /api/s/__showcase__/replies with 404
    for (const blockedPath of [
      '/s/__showcase__',
      '/s/__showcase__/responses',
      '/s/__showcase__/quiz',
      '/api/s/__showcase__/replies',
    ]) {
      const blockedRes = await worker.fetch(makeWorkerReq(blockedPath), baseEnv);
      assert.equal(blockedRes.status, 404, `Worker ${blockedPath} must return 404`);
    }
    const blockedPostRes = await worker.fetch(
      makeWorkerReq('/api/s/__showcase__/replies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: { name: 'تجربة', role: 'طالبة', message: 'محظور' },
      }),
      baseEnv
    );
    assert.equal(blockedPostRes.status, 404);

    // Admin schools & stats exclude __showcase__
    const workerSchoolsRes = await worker.fetch(
      makeWorkerReq('/api/admin/schools', { headers: { Cookie: cookieHeader } }),
      baseEnv
    );
    assert.equal(workerSchoolsRes.status, 200);
    const workerSchools = (await workerSchoolsRes.json()).schools;
    assert.equal(workerSchools.length, 1);
    assert.equal(workerSchools[0].slug, 'modern-academy-alwadi');
    assert.equal(workerSchools[0].reply_count, 0);
    assert.equal(workerSchools.some((s) => s.slug === '__showcase__'), false);

    const workerStatsRes = await worker.fetch(
      makeWorkerReq('/api/admin/stats', { headers: { Cookie: cookieHeader } }),
      baseEnv
    );
    assert.equal(workerStatsRes.status, 200);
    const workerStats = await workerStatsRes.json();
    assert.equal(workerStats.totalSchools, 1);
    assert.equal(workerStats.activeSchools, 1);

    // Create another customer school in Worker
    const createOtherRes = await worker.fetch(
      makeWorkerReq('/api/admin/schools', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader,
          'X-CSRF-Token': ownerData.csrfToken,
        },
        body: {
          school_name: 'ابتدائية الفجر',
          teacher_name: 'أ. هدى',
          principal_name: 'أ. منيرة',
          slug: 'other',
        },
      }),
      baseEnv
    );
    assert.equal(createOtherRes.status, 201);

    // POST /api/replies is pending until owner approves, then appears ONLY on / (13) and never leaks to modern-academy-alwadi (0)
    const postShowcaseRes = await worker.fetch(
      makeWorkerReq('/api/replies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: { name: 'زائرة المعرض', is_public: true, public_name: 'زائرة المعرض', role: 'طالبة', message: 'رسالة خاصة بصفحة المعاينة فقط' },
      }),
      baseEnv
    );
    assert.equal(postShowcaseRes.status, 201);
    const postShowcaseData = await postShowcaseRes.json();
    assert.equal(postShowcaseData.pendingApproval, true);
    assert.equal(postShowcaseData.reply.moderation_status, 'pending');

    // Hidden from public /api/replies until owner approves
    assert.equal((await (await worker.fetch(makeWorkerReq('/api/replies'), baseEnv)).json()).replies.length, 12);

    // Owner approves -> now 13 on /api/replies
    const approveShowcaseRes = await worker.fetch(
      makeWorkerReq(`/api/admin/replies/${postShowcaseData.reply.id}/moderate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader,
          'X-CSRF-Token': ownerData.csrfToken,
        },
        body: { status: 'approved' },
      }),
      baseEnv
    );
    assert.equal(approveShowcaseRes.status, 200);

    assert.equal((await (await worker.fetch(makeWorkerReq('/api/replies'), baseEnv)).json()).replies.length, 13);
    assert.equal(
      (await (await worker.fetch(makeWorkerReq('/api/s/modern-academy-alwadi/replies'), baseEnv)).json()).replies.length,
      0
    );

    // POST /api/s/modern-academy-alwadi/replies adds ONLY to modern-academy-alwadi (1), never to / (13) or /s/other (0)
    const postModernRes = await worker.fetch(
      makeWorkerReq('/api/s/modern-academy-alwadi/replies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: { name: 'طالبة الأكاديمية', is_public: true, public_name: 'طالبة الأكاديمية', role: 'طالبة', message: 'رسالة خاصة بالأكاديمية العصرية' },
      }),
      baseEnv
    );
    assert.equal(postModernRes.status, 201);

    const modernAfter = (await (await worker.fetch(makeWorkerReq('/api/s/modern-academy-alwadi/replies'), baseEnv)).json()).replies;
    assert.equal(modernAfter.length, 1);
    assert.equal(modernAfter[0].name, 'طالبة الأكاديمية');
    assert.equal((await (await worker.fetch(makeWorkerReq('/api/replies'), baseEnv)).json()).replies.length, 13);
    assert.equal((await (await worker.fetch(makeWorkerReq('/api/s/other/replies'), baseEnv)).json()).replies.length, 0);

    // 9. Worker 0005 migration: school logo_data + tenant-scoped impact APIs
    const tinyPngLogo =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';

    // Showcase /api/impact has 6 seeded quizzes + 6 seeded surveys + 13 replies
    const wShowcaseImpact = await (await worker.fetch(makeWorkerReq('/api/impact'), baseEnv)).json();
    assert.equal(wShowcaseImpact.quizCompletions, 6);
    assert.equal(wShowcaseImpact.avgQuizPercent, 92);
    assert.equal(wShowcaseImpact.surveyCount, 6);
    assert.equal(wShowcaseImpact.avgPreRating, 2.5);
    assert.equal(wShowcaseImpact.avgPostRating, 4.8);
    assert.equal(wShowcaseImpact.knowledgeGrowthPercent, 93);
    assert.equal(wShowcaseImpact.avgSatisfaction, 4.8);
    assert.equal(wShowcaseImpact.totalReplies, 13);

    // Real school modern-academy-alwadi starts at 0 quizzes & 0 surveys (zero leakage from showcase)
    const wModernImpact0 = await (
      await worker.fetch(makeWorkerReq('/api/s/modern-academy-alwadi/impact'), baseEnv)
    ).json();
    assert.equal(wModernImpact0.quizCompletions, 0);
    assert.equal(wModernImpact0.surveyCount, 0);
    assert.equal(wModernImpact0.knowledgeGrowthPercent, 0);
    assert.equal(wModernImpact0.totalReplies, 1);

    // Blocked /api/s/__showcase__/impact -> 404
    assert.equal((await worker.fetch(makeWorkerReq('/api/s/__showcase__/impact'), baseEnv)).status, 404);
    assert.equal(
      (
        await worker.fetch(
          makeWorkerReq('/api/s/__showcase__/impact', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: { event_type: 'quiz', quiz_score: 8, quiz_total: 8 },
          }),
          baseEnv
        )
      ).status,
      404
    );

    // Create school with logo_data in Worker
    const createLogoSchoolRes = await worker.fetch(
      makeWorkerReq('/api/admin/schools', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader,
          'X-CSRF-Token': ownerData.csrfToken,
        },
        body: {
          school_name: 'مدارس الإبداع الأهلية',
          teacher_name: 'أ. نورة',
          principal_name: 'أ. خلود',
          slug: 'ibdaa-logo',
          logo_data: tinyPngLogo,
        },
      }),
      baseEnv
    );
    assert.equal(createLogoSchoolRes.status, 201);
    const logoSchool = (await createLogoSchoolRes.json()).school;
    assert.equal(logoSchool.logo_data, tinyPngLogo);

    // Post quiz & survey to /api/s/ibdaa-logo/impact
    assert.equal(
      (
        await worker.fetch(
          makeWorkerReq('/api/s/ibdaa-logo/impact', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: { event_type: 'quiz', quiz_score: 8, quiz_total: 8, role: 'طالبة' },
          }),
          baseEnv
        )
      ).status,
      201
    );
    assert.equal(
      (
        await worker.fetch(
          makeWorkerReq('/api/s/ibdaa-logo/impact', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: { event_type: 'survey', pre_rating: 2, post_rating: 4, satisfaction: 5, role: 'معلمة' },
          }),
          baseEnv
        )
      ).status,
      201
    );

    // Admin impact endpoint requires auth (401 without cookie) and returns exact summary with cookie
    assert.equal(
      (await worker.fetch(makeWorkerReq(`/api/admin/schools/${logoSchool.id}/impact`), baseEnv)).status,
      401
    );
    const wAdminImpactRes = await worker.fetch(
      makeWorkerReq(`/api/admin/schools/${logoSchool.id}/impact`, {
        headers: { Cookie: cookieHeader },
      }),
      baseEnv
    );
    assert.equal(wAdminImpactRes.status, 200);
    const wAdminImpact = await wAdminImpactRes.json();
    assert.equal(wAdminImpact.school.logo_data, tinyPngLogo);
    assert.equal(wAdminImpact.quizCompletions, 1);
    assert.equal(wAdminImpact.avgQuizPercent, 100);
    assert.equal(wAdminImpact.surveyCount, 1);
    assert.equal(wAdminImpact.avgPreRating, 2);
    assert.equal(wAdminImpact.avgPostRating, 4);
    assert.equal(wAdminImpact.knowledgeGrowthPercent, 100);
    assert.equal(wAdminImpact.avgSatisfaction, 5);

    // 10. Worker 0006 migration: custom teacher_title & principal_title across pages, cert, and impact APIs
    assert.equal(wShowcaseImpact.school.teacher_title, 'المعلمة / الوكيلة');
    assert.equal(wShowcaseImpact.school.principal_title, 'مديرة المدرسة');

    const createCustomTitlesRes = await worker.fetch(
      makeWorkerReq('/api/admin/schools', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader,
          'X-CSRF-Token': ownerData.csrfToken,
        },
        body: {
          school_name: 'ثانوية التميز',
          teacher_title: 'الوكيلة',
          teacher_name: 'أ. منال الحربي',
          principal_title: 'قائدة المدرسة',
          principal_name: 'أ. ريم الشهري',
          slug: 'tamayuz-custom',
        },
      }),
      baseEnv
    );
    assert.equal(createCustomTitlesRes.status, 201);
    const wCustomSchool = (await createCustomTitlesRes.json()).school;
    assert.equal(wCustomSchool.teacher_title, 'الوكيلة');
    assert.equal(wCustomSchool.principal_title, 'قائدة المدرسة');

    const wInitHtml = await (await worker.fetch(makeWorkerReq('/s/tamayuz-custom'), baseEnv)).text();
    assert.ok(wInitHtml.includes('<small>الوكيلة</small><strong>أ. منال الحربي</strong>'));
    assert.ok(wInitHtml.includes('<small>قائدة المدرسة</small><strong>أ. ريم الشهري</strong>'));
    assert.ok(wInitHtml.includes('id="certTeacherTitle">الوكيلة</span>'));
    assert.ok(wInitHtml.includes('id="certPrincipalTitle">قائدة المدرسة</span>'));
    assert.equal(wInitHtml.includes('{{TEACHER_TITLE}}'), false);
    assert.equal(wInitHtml.includes('{{PRINCIPAL_TITLE}}'), false);

    const wRespHtml = await (await worker.fetch(makeWorkerReq('/s/tamayuz-custom/responses'), baseEnv)).text();
    assert.ok(wRespHtml.includes('الوكيلة: أ. منال الحربي'));
    assert.ok(wRespHtml.includes('قائدة المدرسة: أ. ريم الشهري'));

    const wQuizHtml = await (await worker.fetch(makeWorkerReq('/s/tamayuz-custom/quiz'), baseEnv)).text();
    assert.ok(wQuizHtml.includes('الوكيلة: أ. منال الحربي'));
    assert.ok(wQuizHtml.includes('قائدة المدرسة: أ. ريم الشهري'));

    const wCustomImpact = await (await worker.fetch(makeWorkerReq('/api/s/tamayuz-custom/impact'), baseEnv)).json();
    assert.equal(wCustomImpact.school.teacher_title, 'الوكيلة');
    assert.equal(wCustomImpact.school.principal_title, 'قائدة المدرسة');

    const wCustomAdminImpact = await (
      await worker.fetch(
        makeWorkerReq(`/api/admin/schools/${wCustomSchool.id}/impact`, { headers: { Cookie: cookieHeader } }),
        baseEnv
      )
    ).json();
    assert.equal(wCustomAdminImpact.school.teacher_title, 'الوكيلة');
    assert.equal(wCustomAdminImpact.school.principal_title, 'قائدة المدرسة');

    // Editing custom titles & preserving them on partial PUT
    const wUpdateTitleRes = await worker.fetch(
      makeWorkerReq(`/api/admin/schools/${wCustomSchool.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader,
          'X-CSRF-Token': ownerData.csrfToken,
        },
        body: { teacher_title: 'رائدة النشاط', principal_title: 'المشرفة التربوية' },
      }),
      baseEnv
    );
    assert.equal(wUpdateTitleRes.status, 200);
    const wUpdatedSchool = (await wUpdateTitleRes.json()).school;
    assert.equal(wUpdatedSchool.teacher_title, 'رائدة النشاط');
    assert.equal(wUpdatedSchool.principal_title, 'المشرفة التربوية');

    // Reject >60 chars custom title with 400
    const wTooLongTitleRes = await worker.fetch(
      makeWorkerReq(`/api/admin/schools/${wCustomSchool.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader,
          'X-CSRF-Token': ownerData.csrfToken,
        },
        body: { teacher_title: 'أ'.repeat(61) },
      }),
      baseEnv
    );
    assert.equal(wTooLongTitleRes.status, 400);

    // 11. Worker 0007 migration: custom_config, PUT /api/admin/replies/:id, GET /api/public-stats, & ctx.waitUntil visits
    const wWaitUntilTasks = [];
    const mockWorkerCtx = {
      waitUntil(promise) {
        wWaitUntilTasks.push(Promise.resolve(promise));
      },
    };
    const wPubStatsBefore = await (await worker.fetch(makeWorkerReq('/api/public-stats'), baseEnv, mockWorkerCtx)).json();
    const wVisitRes = await worker.fetch(makeWorkerReq('/'), baseEnv, mockWorkerCtx);
    assert.equal(wVisitRes.status, 200);
    const wVisitHtml = await wVisitRes.text();
    assert.ok(wVisitHtml.includes('id="upgrade-launch-stats"'));
    assert.ok(wWaitUntilTasks.length >= 1, 'Worker should schedule visit increment via ctx.waitUntil');
    await Promise.all(wWaitUntilTasks);

    const wPubStatsAfter = await (await worker.fetch(makeWorkerReq('/api/public-stats'), baseEnv, mockWorkerCtx)).json();
    assert.equal(wPubStatsAfter.totalVisits, wPubStatsBefore.totalVisits + 1);

    // Custom config on Worker tenant school
    const wCfgRes = await worker.fetch(
      makeWorkerReq(`/api/admin/schools/${wCustomSchool.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader,
          'X-CSRF-Token': ownerData.csrfToken,
        },
        body: {
          custom_config: {
            event_subtitle: 'شعار احتفالي خاص',
            welcome_note: 'أهلًا بضيفاتنا العزيزات',
            cert_text: 'شكرًا لمشاركتكِ المتميزة',
            show_theater: false,
            allow_audio: false,
          },
        },
      }),
      baseEnv
    );
    assert.equal(wCfgRes.status, 200);
    const wCfgSchool = (await wCfgRes.json()).school;
    assert.equal(wCfgSchool.custom_config.event_subtitle, 'شعار احتفالي خاص');
    assert.equal(wCfgSchool.custom_config.show_theater, false);
    assert.equal(wCfgSchool.custom_config.allow_audio, false);
    assert.equal(wCfgSchool.custom_config.show_stories, true);

    const wCfgHtml = await (await worker.fetch(makeWorkerReq('/s/tamayuz-custom'), baseEnv, mockWorkerCtx)).text();
    assert.ok(wCfgHtml.includes('شعار احتفالي خاص'));
    assert.ok(wCfgHtml.includes('أهلًا بضيفاتنا العزيزات'));
    assert.ok(wCfgHtml.includes('شكرًا لمشاركتكِ المتميزة'));
    assert.ok(wCfgHtml.includes('#theater,.journey-nav-pill[href="#theater"],.world-landmarks a[href="#theater"]{display:none!important}'));
    assert.ok(wCfgHtml.includes('data-allow-audio="false"'));
    assert.ok(wCfgHtml.includes('data-audio-mode="off"'));
    assert.equal(wCfgHtml.includes('id="upgrade-launch-stats"'), false);

    // Expanded CMS in Worker: audio_mode='welcome_only', mute_videos, granular toggles, custom texts, custom_sections + XSS + >6 rejection
    const wTooManySectionsRes = await worker.fetch(
      makeWorkerReq(`/api/admin/schools/${wCustomSchool.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader,
          'X-CSRF-Token': ownerData.csrfToken,
        },
        body: {
          custom_config: {
            custom_sections: Array.from({ length: 7 }, (_, i) => ({
              title: `قسم ${i + 1}`,
              body: `محتوى ${i + 1}`,
              position: 'top',
            })),
          },
        },
      }),
      baseEnv
    );
    assert.equal(wTooManySectionsRes.status, 400);

    const wBadAudioModeRes = await worker.fetch(
      makeWorkerReq(`/api/admin/schools/${wCustomSchool.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader,
          'X-CSRF-Token': ownerData.csrfToken,
        },
        body: {
          custom_config: { audio_mode: 'invalid_mode' },
        },
      }),
      baseEnv
    );
    assert.equal(wBadAudioModeRes.status, 400);

    const wExpandedCfgRes = await worker.fetch(
      makeWorkerReq(`/api/admin/schools/${wCustomSchool.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader,
          'X-CSRF-Token': ownerData.csrfToken,
        },
        body: {
          custom_config: {
            hero_title: 'مبادرة التميّز الوطنية',
            event_subtitle: 'شعار احتفالي خاص',
            ticker_text: '✦ شريط مخصص لثانوية التميز ✦',
            welcome_note: 'أهلًا بضيفاتنا العزيزات',
            cert_title: 'شهادة شكر وتقدير ملكية',
            cert_text: 'شكرًا لمشاركتكِ المتميزة',
            footer_note: 'جميع الحقوق لثانوية التميز 💜',
            audio_mode: 'welcome_only',
            mute_videos: true,
            show_ticker: false,
            show_film_2: false,
            show_balance_lab: false,
            custom_sections: [
              {
                badge: '✦ كلمة المديرة ✦',
                title: 'رسالة فخر <script>alert(1)</script>',
                body: 'السطر الأول\nالسطر الثاني <img onerror=alert(1)>',
                position: 'top',
              },
              {
                badge: '',
                title: 'ختام المبادرة',
                body: 'شكرًا لكل المشاركات.',
                position: 'bottom',
              },
            ],
          },
        },
      }),
      baseEnv
    );
    assert.equal(wExpandedCfgRes.status, 200);
    const wExpandedSchool = (await wExpandedCfgRes.json()).school;
    assert.equal(wExpandedSchool.custom_config.audio_mode, 'welcome_only');
    assert.equal(wExpandedSchool.custom_config.allow_audio, true);
    assert.equal(wExpandedSchool.custom_config.mute_videos, true);
    assert.equal(wExpandedSchool.custom_config.show_ticker, false);
    assert.equal(wExpandedSchool.custom_config.show_film_2, false);
    assert.equal(wExpandedSchool.custom_config.show_balance_lab, false);
    assert.equal(wExpandedSchool.custom_config.custom_sections.length, 2);

    const wExpandedHtml = await (await worker.fetch(makeWorkerReq('/s/tamayuz-custom'), baseEnv, mockWorkerCtx)).text();
    assert.ok(wExpandedHtml.includes('data-audio-mode="welcome_only"'));
    assert.ok(wExpandedHtml.includes('data-allow-audio="true"'));
    assert.ok(wExpandedHtml.includes('data-mute-videos="true"'));
    assert.ok(wExpandedHtml.includes('مبادرة التميّز الوطنية'));
    assert.ok(wExpandedHtml.includes('✦ شريط مخصص لثانوية التميز ✦'));
    assert.ok(wExpandedHtml.includes('id="certTitle">شهادة شكر وتقدير ملكية</h3>'));
    assert.ok(wExpandedHtml.includes('جميع الحقوق لثانوية التميز 💜'));
    assert.ok(wExpandedHtml.includes('.ticker{display:none!important}'));
    assert.ok(wExpandedHtml.includes('.film-slide[data-film-index="1"],.film-dot[data-slide="1"]{display:none!important}'));
    assert.ok(wExpandedHtml.includes('.balance-lab{display:none!important}'));
    assert.ok(wExpandedHtml.includes('class="wrap custom-school-section"'));
    assert.ok(wExpandedHtml.includes('رسالة فخر &lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.equal(wExpandedHtml.includes('<script>alert(1)</script>'), false);
    assert.ok(wExpandedHtml.includes('السطر الأول<br>السطر الثاني &lt;img onerror=alert(1)&gt;'));
    assert.ok(wExpandedHtml.includes('ختام المبادرة'));
    // Verify top section appears before #theater and bottom section appears after #impact and before #share
    assert.ok(wExpandedHtml.indexOf('رسالة فخر') > wExpandedHtml.indexOf('id="leadership"'));
    assert.ok(wExpandedHtml.indexOf('رسالة فخر') < wExpandedHtml.indexOf('id="theater"'));
    assert.ok(wExpandedHtml.indexOf('ختام المبادرة') > wExpandedHtml.indexOf('id="impact"'));
    assert.ok(wExpandedHtml.indexOf('ختام المبادرة') > wExpandedHtml.indexOf('id="share"'));

    // PUT /api/admin/replies/:id in Worker (with remove_image)
    const wNewReplyRes = await worker.fetch(
      makeWorkerReq('/api/s/tamayuz-custom/replies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: {
          name: 'نورة',
          role: 'طالبة',
          message: 'مشاركة أولى',
          image_data: tinyPngLogo,
        },
      }),
      baseEnv
    );
    assert.equal(wNewReplyRes.status, 201);
    const wReplyId = (await wNewReplyRes.json()).reply.id;

    const wEditReplyRes = await worker.fetch(
      makeWorkerReq(`/api/admin/replies/${wReplyId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader,
          'X-CSRF-Token': ownerData.csrfToken,
        },
        body: {
          name: 'نورة المعدّلة',
          role: 'معلمة',
          message: 'مشاركة بعد التعديل',
          remove_image: true,
        },
      }),
      baseEnv
    );
    assert.equal(wEditReplyRes.status, 200);
    const wEditedReply = (await wEditReplyRes.json()).reply;
    assert.equal(wEditedReply.name, 'نورة المعدّلة');
    assert.equal(wEditedReply.role, 'معلمة');
    assert.equal(wEditedReply.message, 'مشاركة بعد التعديل');
    assert.equal(wEditedReply.image_data, null);
  } finally {
    globalThis.fetch = origFetch;
    sqlite.close();
    fs.rmSync(tmpWorkerDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test('Dedicated showcase tenant (__showcase__) isolation, 12 seeded demo replies (5 photos), Station 2 quiz link, PDF cert, and zero leakage', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Showcase root (GET /) has Station 2 direct /quiz link and downloadCertificatePdf()
    const rootRes = await fetch(`${ctx.baseUrl}/`);
    assert.equal(rootRes.status, 200);
    const rootHtml = await rootRes.text();
    assert.match(rootHtml, /class="[^"]*\bstation\b[^"]*\bstation-link\b[^"]*"\s+href="\/quiz"/);
    assert.ok(rootHtml.includes('downloadCertificatePdf()'));

    // 2. GET /api/replies returns 12 seeded demo participations (5 with heritage photos, 7 text-only)
    const showcaseRepliesRes = await fetch(`${ctx.baseUrl}/api/replies`);
    assert.equal(showcaseRepliesRes.status, 200);
    const showcaseReplies = (await showcaseRepliesRes.json()).replies;
    assert.equal(showcaseReplies.length, 12);

    const photoReplies = showcaseReplies.filter((r) => typeof r.image_data === 'string' && r.image_data.startsWith('/'));
    const textOnlyReplies = showcaseReplies.filter((r) => r.image_data === null);
    assert.equal(photoReplies.length, 5);
    assert.equal(textOnlyReplies.length, 7);
    assert.deepEqual(
      photoReplies.map((r) => r.image_data).sort(),
      ['/diriyah-courtyard.png', '/flowers.png', '/gold.jpeg', '/heritage.png', '/watan-future.png']
    );

    // Varied Saudi roles are represented across the 12 demo participations
    const rolesSet = new Set(showcaseReplies.map((r) => r.role));
    for (const expectedRole of ['طالبة', 'معلمة', 'مديرة', 'ولية أمر', 'ولي أمر']) {
      assert.ok(rolesSet.has(expectedRole), `Demo replies must include role ${expectedRole}`);
    }

    // 3. Real customer school /s/modern-academy-alwadi has direct quiz link, ZERO upgrade, ZERO /admin, and 0 replies
    const modernRes = await fetch(`${ctx.baseUrl}/s/modern-academy-alwadi`);
    assert.equal(modernRes.status, 200);
    const modernHtml = await modernRes.text();
    assert.match(modernHtml, /class="[^"]*\bstation\b[^"]*\bstation-link\b[^"]*"\s+href="\/s\/modern-academy-alwadi\/quiz"/);
    assert.ok(modernHtml.includes('downloadCertificatePdf()'));
    assert.equal(modernHtml.toLowerCase().includes('upgrade'), false);
    assert.equal(modernHtml.includes('/admin'), false);

    const modernReplies0 = (await (await fetch(`${ctx.baseUrl}/api/s/modern-academy-alwadi/replies`)).json()).replies;
    assert.equal(modernReplies0.length, 0, 'Real customer school must start with 0 replies (zero leakage from showcase)');

    // 4. Direct access to /s/__showcase__* and /api/s/__showcase__/replies returns 404
    for (const blockedPath of [
      '/s/__showcase__',
      '/s/__showcase__/responses',
      '/s/__showcase__/quiz',
      '/api/s/__showcase__/replies',
    ]) {
      const blockedRes = await fetch(`${ctx.baseUrl}${blockedPath}`);
      assert.equal(blockedRes.status, 404, `${blockedPath} must return 404`);
    }
    const blockedPost = await fetch(`${ctx.baseUrl}/api/s/__showcase__/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'تجربة', role: 'طالبة', message: 'محاولة غير مصرح بها' }),
    });
    assert.equal(blockedPost.status, 404);

    // 5. Admin schools list & stats exclude __showcase__; PUT/DELETE on __showcase__ id returns 404
    const { cookie, data: loginData } = await loginAsOwner(ctx.baseUrl);
    const csrf = loginData.csrfToken;

    const schoolsRes = await fetch(`${ctx.baseUrl}/api/admin/schools`, { headers: { Cookie: cookie } });
    assert.equal(schoolsRes.status, 200);
    const schools = (await schoolsRes.json()).schools;
    assert.equal(schools.length, 1);
    assert.equal(schools[0].slug, 'modern-academy-alwadi');
    assert.equal(schools[0].reply_count, 0);
    assert.equal(schools.some((s) => s.slug === '__showcase__'), false);

    const statsRes = await fetch(`${ctx.baseUrl}/api/admin/stats`, { headers: { Cookie: cookie } });
    assert.equal(statsRes.status, 200);
    const stats = await statsRes.json();
    assert.equal(stats.totalSchools, 1);
    assert.equal(stats.activeSchools, 1);

    const showcaseSchoolRow = ctx.db.getShowcaseSchool();
    assert.ok(showcaseSchoolRow);
    const putShowcase = await fetch(`${ctx.baseUrl}/api/admin/schools/${showcaseSchoolRow.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({ school_name: 'تعديل محظور' }),
    });
    assert.equal(putShowcase.status, 404);

    const delShowcase = await fetch(`${ctx.baseUrl}/api/admin/schools/${showcaseSchoolRow.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf },
    });
    assert.equal(delShowcase.status, 404);

    // 6. Create another school /s/other
    const otherSchoolRes = await fetch(`${ctx.baseUrl}/api/admin/schools`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({
        school_name: 'مدرسة الأفق الأهلية',
        teacher_name: 'أ. عبير',
        principal_name: 'أ. ريم',
        slug: 'other',
      }),
    });
    assert.equal(otherSchoolRes.status, 201);

    // 7. POST /api/replies is held pending until owner approves, then adds ONLY to / (13) and NEVER leaks to schools (0)
    const postShowcase = await fetch(`${ctx.baseUrl}/api/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'مشاركة معاينة', is_public: true, public_name: 'مشاركة معاينة', role: 'طالبة', message: 'تبقى في المعاينة فقط' }),
    });
    assert.equal(postShowcase.status, 201);
    const postShowcaseData = await postShowcase.json();
    assert.equal(postShowcaseData.pendingApproval, true);
    assert.equal(postShowcaseData.reply.moderation_status, 'pending');
    assert.equal((await (await fetch(`${ctx.baseUrl}/api/replies`)).json()).replies.length, 12);

    const approveShowcase = await fetch(`${ctx.baseUrl}/api/admin/replies/${postShowcaseData.reply.id}/moderate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({ status: 'approved' }),
    });
    assert.equal(approveShowcase.status, 200);

    assert.equal((await (await fetch(`${ctx.baseUrl}/api/replies`)).json()).replies.length, 13);
    assert.equal((await (await fetch(`${ctx.baseUrl}/api/s/modern-academy-alwadi/replies`)).json()).replies.length, 0);
    assert.equal((await (await fetch(`${ctx.baseUrl}/api/s/other/replies`)).json()).replies.length, 0);

    // 8. POST /api/s/modern-academy-alwadi/replies adds ONLY to modern-academy-alwadi (1), never to / (13) or /s/other (0)
    const postModern = await fetch(`${ctx.baseUrl}/api/s/modern-academy-alwadi/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'مشاركة الأكاديمية', is_public: true, public_name: 'مشاركة الأكاديمية', role: 'معلمة', message: 'تبقى في الأكاديمية العصرية فقط' }),
    });
    assert.equal(postModern.status, 201);

    const modernAfter = (await (await fetch(`${ctx.baseUrl}/api/s/modern-academy-alwadi/replies`)).json()).replies;
    assert.equal(modernAfter.length, 1);
    assert.equal(modernAfter[0].name, 'مشاركة الأكاديمية');
    assert.equal((await (await fetch(`${ctx.baseUrl}/api/replies`)).json()).replies.length, 13);
    assert.equal((await (await fetch(`${ctx.baseUrl}/api/s/other/replies`)).json()).replies.length, 0);
  } finally {
    await ctx.close();
  }
});

test('School optional logo_data validation/upload/rendering and tenant-scoped Impact Metrics APIs', async () => {
  const ctx = await startTestServer();
  const tinyPngLogo =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';
  try {
    const { cookie, data: loginData } = await loginAsOwner(ctx.baseUrl);
    const csrf = loginData.csrfToken;

    // 1. Showcase /api/impact has 6 seeded quizzes + 6 seeded surveys + 12 seeded replies
    const showcaseImpactRes = await fetch(`${ctx.baseUrl}/api/impact`);
    assert.equal(showcaseImpactRes.status, 200);
    assert.equal(showcaseImpactRes.headers.get('cache-control'), 'no-store');
    const showcaseImpact = await showcaseImpactRes.json();
    assert.equal(showcaseImpact.school.school_name, 'نموذج معاينة — اسم مدرستكِ هنا');
    assert.equal(showcaseImpact.totalReplies, 12);
    assert.equal(showcaseImpact.repliesWithPhotos, 5);
    assert.equal(showcaseImpact.quizCompletions, 6);
    assert.equal(showcaseImpact.avgQuizPercent, 92);
    assert.equal(showcaseImpact.surveyCount, 6);
    assert.equal(showcaseImpact.avgPreRating, 2.5);
    assert.equal(showcaseImpact.avgPostRating, 4.8);
    assert.equal(showcaseImpact.knowledgeGrowthPercent, 93);
    assert.equal(showcaseImpact.avgSatisfaction, 4.8);
    assert.deepEqual(showcaseImpact.roleBreakdown, {
      'طالبة': 4,
      'معلمة': 2,
      'مديرة': 2,
      'ولي أمر': 2,
      'ولية أمر': 2,
    });

    // 2. Real customer school /s/modern-academy-alwadi starts at 0 impact metrics (strict tenant isolation)
    const modernImpact0 = await (await fetch(`${ctx.baseUrl}/api/s/modern-academy-alwadi/impact`)).json();
    assert.equal(modernImpact0.totalReplies, 0);
    assert.equal(modernImpact0.repliesWithPhotos, 0);
    assert.equal(modernImpact0.quizCompletions, 0);
    assert.equal(modernImpact0.avgQuizPercent, 0);
    assert.equal(modernImpact0.surveyCount, 0);
    assert.equal(modernImpact0.avgPreRating, 0);
    assert.equal(modernImpact0.avgPostRating, 0);
    assert.equal(modernImpact0.knowledgeGrowthPercent, 0);
    assert.equal(modernImpact0.avgSatisfaction, 0);

    // 3. School logo_data validation rejects invalid MIME (SVG/JS) and oversized (>280,000 chars)
    const badSvgLogo = await fetch(`${ctx.baseUrl}/api/admin/schools`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({
        school_name: 'مدرسة اختبار الشعار',
        teacher_name: 'أ. سارة',
        principal_name: 'أ. منى',
        slug: 'bad-svg-logo',
        logo_data: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      }),
    });
    assert.equal(badSvgLogo.status, 400);

    const hugeLogo = await fetch(`${ctx.baseUrl}/api/admin/schools`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({
        school_name: 'مدرسة شعار ضخم',
        teacher_name: 'أ. سارة',
        principal_name: 'أ. منى',
        slug: 'huge-logo',
        logo_data: 'data:image/png;base64,' + 'A'.repeat(290_000),
      }),
    });
    assert.equal(hugeLogo.status, 400);

    // 4. Create school WITH valid logo_data (including a ~150KB logo to verify 512kb body limit on /api/admin/schools)
    const mediumValidLogo = 'data:image/png;base64,' + 'A'.repeat(150_000);
    const createWithLogoRes = await fetch(`${ctx.baseUrl}/api/admin/schools`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({
        school_name: 'مدرسة النخبة الأهلية',
        teacher_name: 'أ. ريم',
        principal_name: 'أ. أمل',
        slug: 'nukhbah-school',
        logo_data: mediumValidLogo,
      }),
    });
    assert.equal(createWithLogoRes.status, 201);
    const nukhbah = (await createWithLogoRes.json()).school;
    assert.equal(nukhbah.logo_data, mediumValidLogo);

    // Update school to tiny PNG logo, then verify rendering & clearing
    const updateLogoRes = await fetch(`${ctx.baseUrl}/api/admin/schools/${nukhbah.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({ logo_data: tinyPngLogo }),
    });
    assert.equal(updateLogoRes.status, 200);
    assert.equal((await updateLogoRes.json()).school.logo_data, tinyPngLogo);

    // Toggling is_active without passing logo_data preserves existing logo_data
    const keepLogoRes = await fetch(`${ctx.baseUrl}/api/admin/schools/${nukhbah.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({ is_active: true }),
    });
    assert.equal(keepLogoRes.status, 200);
    assert.equal((await keepLogoRes.json()).school.logo_data, tinyPngLogo);

    // Rendered tenant HTML shows logo medallion when logo_data is set, and omits it when null
    const withLogoHtml = await (await fetch(`${ctx.baseUrl}/s/nukhbah-school`)).text();
    assert.ok(withLogoHtml.includes('class="school-logo-medallion"'));
    assert.ok(withLogoHtml.includes(tinyPngLogo));

    const noLogoHtml = await (await fetch(`${ctx.baseUrl}/s/modern-academy-alwadi`)).text();
    assert.equal(noLogoHtml.includes('class="school-logo-medallion"'), false);

    // 5. Impact POST validation rejects bad payloads
    for (const badPayload of [
      { event_type: 'other' },
      { event_type: 'quiz', quiz_score: 9, quiz_total: 8 },
      { event_type: 'quiz', quiz_score: -1, quiz_total: 8 },
      { event_type: 'quiz', quiz_score: null, quiz_total: 8 },
      { event_type: 'survey', pre_rating: 0, post_rating: 5 },
      { event_type: 'survey', pre_rating: 3, post_rating: 6 },
      { event_type: 'survey', pre_rating: 3, post_rating: 5, satisfaction: 9 },
      { event_type: 'survey', pre_rating: 3, post_rating: 5, role: 'زائر' },
    ]) {
      const badRes = await fetch(`${ctx.baseUrl}/api/s/nukhbah-school/impact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(badPayload),
      });
      assert.equal(badRes.status, 400, `Expected 400 for ${JSON.stringify(badPayload)}`);
    }

    // 6. Post valid quiz & survey events to nukhbah-school and verify strict tenant isolation
    assert.equal(
      (
        await fetch(`${ctx.baseUrl}/api/s/nukhbah-school/impact`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event_type: 'quiz', quiz_score: 7, quiz_total: 8 }),
        })
      ).status,
      201
    );
    assert.equal(
      (
        await fetch(`${ctx.baseUrl}/api/s/nukhbah-school/impact`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event_type: 'survey', pre_rating: 2, post_rating: 5, satisfaction: 5, role: 'طالبة' }),
        })
      ).status,
      201
    );

    const nukhbahImpact = await (await fetch(`${ctx.baseUrl}/api/s/nukhbah-school/impact`)).json();
    assert.equal(nukhbahImpact.school.logo_data, tinyPngLogo);
    assert.equal(nukhbahImpact.quizCompletions, 1);
    assert.equal(nukhbahImpact.avgQuizPercent, 88);
    assert.equal(nukhbahImpact.surveyCount, 1);
    assert.equal(nukhbahImpact.avgPreRating, 2);
    assert.equal(nukhbahImpact.avgPostRating, 5);
    assert.equal(nukhbahImpact.knowledgeGrowthPercent, 150);
    assert.equal(nukhbahImpact.avgSatisfaction, 5);

    // Other schools remain untouched
    assert.equal((await (await fetch(`${ctx.baseUrl}/api/s/modern-academy-alwadi/impact`)).json()).quizCompletions, 0);
    assert.equal((await (await fetch(`${ctx.baseUrl}/api/impact`)).json()).quizCompletions, 6);

    // 7. Admin impact endpoint: 401 unauthenticated, 404 for __showcase__ / unknown, 200 for real school
    assert.equal((await fetch(`${ctx.baseUrl}/api/admin/schools/${nukhbah.id}/impact`)).status, 401);
    const showcaseRow = ctx.db.getShowcaseSchool();
    assert.equal(
      (await fetch(`${ctx.baseUrl}/api/admin/schools/${showcaseRow.id}/impact`, { headers: { Cookie: cookie } })).status,
      404
    );
    const adminImpactRes = await fetch(`${ctx.baseUrl}/api/admin/schools/${nukhbah.id}/impact`, {
      headers: { Cookie: cookie },
    });
    assert.equal(adminImpactRes.status, 200);
    assert.deepEqual(await adminImpactRes.json(), nukhbahImpact);

    // 8. Clearing logo_data with null removes the medallion
    const clearLogoRes = await fetch(`${ctx.baseUrl}/api/admin/schools/${nukhbah.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({ logo_data: null }),
    });
    assert.equal(clearLogoRes.status, 200);
    assert.equal((await clearLogoRes.json()).school.logo_data, null);

    // 9. Blocked /api/s/__showcase__/impact and unknown/inactive schools return 404
    assert.equal((await fetch(`${ctx.baseUrl}/api/s/__showcase__/impact`)).status, 404);
    assert.equal((await fetch(`${ctx.baseUrl}/api/s/nonexistent-school/impact`)).status, 404);
    assert.equal(
      (
        await fetch(`${ctx.baseUrl}/api/s/__showcase__/impact`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event_type: 'quiz', quiz_score: 8, quiz_total: 8 }),
        })
      ).status,
      404
    );
  } finally {
    await ctx.close();
  }
});

test('Customizable teacher_title & principal_title per school across Express routes, certificate, impact API, validation, XSS, and legacy migration', async () => {
  const ctx = await startTestServer();
  try {
    const { cookie, data: loginData } = await loginAsOwner(ctx.baseUrl);
    const csrf = loginData.csrfToken;

    // 1. Showcase DB row, root HTML, & /api/impact expose preview role titles
    const seededShowcase = ctx.db.getShowcaseSchool();
    assert.equal(seededShowcase.teacher_title, 'المعلمة / الوكيلة');
    assert.equal(seededShowcase.principal_title, 'مديرة المدرسة');

    const rootHtml = await (await fetch(`${ctx.baseUrl}/`)).text();
    assert.ok(rootHtml.includes('نسخة استعراضية'));
    assert.ok(rootHtml.includes('id="certTeacherTitle">المعلمة / الوكيلة</span>'));
    assert.ok(rootHtml.includes('id="certPrincipalTitle">مديرة المدرسة</span>'));
    assert.equal(rootHtml.includes('{{TEACHER_TITLE}}'), false);
    assert.equal(rootHtml.includes('{{PRINCIPAL_TITLE}}'), false);
    assert.ok(rootHtml.includes('ctx.fillText(teacherTitle, W * 0.72, 1252, W * 0.38)'));
    assert.ok(rootHtml.includes('ctx.fillText(subLine, W / 2, 260, maxSubW)'));

    const showcaseImpact = await (await fetch(`${ctx.baseUrl}/api/impact`)).json();
    assert.equal(showcaseImpact.school.teacher_title, 'المعلمة / الوكيلة');
    assert.equal(showcaseImpact.school.principal_title, 'مديرة المدرسة');

    // 2. /admin HTML includes datalist preset inputs and ZERO inline script/style
    const adminHtml = await (await fetch(`${ctx.baseUrl}/admin`)).text();
    assert.ok(adminHtml.includes('id="school-teacher-title"'));
    assert.ok(adminHtml.includes('list="teacher-title-presets"'));
    assert.ok(adminHtml.includes('id="teacher-title-presets"'));
    assert.ok(adminHtml.includes('id="school-principal-title"'));
    assert.ok(adminHtml.includes('list="principal-title-presets"'));
    assert.ok(adminHtml.includes('id="principal-title-presets"'));
    assert.equal(/<style[\s>]/i.test(adminHtml), false);
    assert.equal(/<script(?![^>]*\bsrc=)[^>]*>/i.test(adminHtml), false);

    // 3. Create school with custom role titles: الوكيلة & قائدة المدرسة
    const createRes = await fetch(`${ctx.baseUrl}/api/admin/schools`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({
        school_name: 'ثانوية الريادة للبنات',
        teacher_title: '  الوكيلة  ',
        teacher_name: 'أ. نوف السبيعي',
        principal_title: '  قائدة المدرسة  ',
        principal_name: 'أ. سلوى الدوسري',
        slug: 'riyadah-custom',
      }),
    });
    assert.equal(createRes.status, 201);
    const createdSchool = (await createRes.json()).school;
    assert.equal(createdSchool.teacher_title, 'الوكيلة');
    assert.equal(createdSchool.principal_title, 'قائدة المدرسة');

    // Verify rendering on /s/:slug, /s/:slug/responses, /s/:slug/quiz, certificate, and impact APIs
    const initHtml = await (await fetch(`${ctx.baseUrl}/s/riyadah-custom`)).text();
    assert.ok(initHtml.includes('<small>الوكيلة</small><strong>أ. نوف السبيعي</strong>'));
    assert.ok(initHtml.includes('<small>قائدة المدرسة</small><strong>أ. سلوى الدوسري</strong>'));
    assert.ok(initHtml.includes('id="certTeacherTitle">الوكيلة</span>'));
    assert.ok(initHtml.includes('id="certPrincipalTitle">قائدة المدرسة</span>'));
    assert.equal(initHtml.includes('{{TEACHER_TITLE}}'), false);
    assert.equal(initHtml.includes('{{PRINCIPAL_TITLE}}'), false);

    const respHtml = await (await fetch(`${ctx.baseUrl}/s/riyadah-custom/responses`)).text();
    assert.ok(respHtml.includes('الوكيلة: أ. نوف السبيعي'));
    assert.ok(respHtml.includes('قائدة المدرسة: أ. سلوى الدوسري'));

    const quizHtml = await (await fetch(`${ctx.baseUrl}/s/riyadah-custom/quiz`)).text();
    assert.ok(quizHtml.includes('الوكيلة: أ. نوف السبيعي'));
    assert.ok(quizHtml.includes('قائدة المدرسة: أ. سلوى الدوسري'));

    const pubImpact = await (await fetch(`${ctx.baseUrl}/api/s/riyadah-custom/impact`)).json();
    assert.equal(pubImpact.school.teacher_title, 'الوكيلة');
    assert.equal(pubImpact.school.principal_title, 'قائدة المدرسة');

    const adminImpact = await (
      await fetch(`${ctx.baseUrl}/api/admin/schools/${createdSchool.id}/impact`, { headers: { Cookie: cookie } })
    ).json();
    assert.equal(adminImpact.school.teacher_title, 'الوكيلة');
    assert.equal(adminImpact.school.principal_title, 'قائدة المدرسة');

    // 4. Partial PUT preserves custom titles; explicit PUT updates them; empty string resets to defaults
    const keepTitlesRes = await fetch(`${ctx.baseUrl}/api/admin/schools/${createdSchool.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({ is_active: true }),
    });
    assert.equal(keepTitlesRes.status, 200);
    const keptSchool = (await keepTitlesRes.json()).school;
    assert.equal(keptSchool.teacher_title, 'الوكيلة');
    assert.equal(keptSchool.principal_title, 'قائدة المدرسة');

    const editTitlesRes = await fetch(`${ctx.baseUrl}/api/admin/schools/${createdSchool.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({
        teacher_title: 'منسقة الموهوبات <script>',
        principal_title: 'المشرفة التربوية',
      }),
    });
    assert.equal(editTitlesRes.status, 200);
    const editedSchool = (await editTitlesRes.json()).school;
    assert.equal(editedSchool.teacher_title, 'منسقة الموهوبات <script>');
    assert.equal(editedSchool.principal_title, 'المشرفة التربوية');

    // XSS escaping check in rendered HTML
    const escapedHtml = await (await fetch(`${ctx.baseUrl}/s/riyadah-custom`)).text();
    assert.ok(escapedHtml.includes('منسقة الموهوبات &lt;script&gt;'));
    assert.equal(escapedHtml.includes('منسقة الموهوبات <script>'), false);

    // Blank strings reset cleanly to defaults
    const resetTitlesRes = await fetch(`${ctx.baseUrl}/api/admin/schools/${createdSchool.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({ teacher_title: '   ', principal_title: '' }),
    });
    assert.equal(resetTitlesRes.status, 200);
    const resetSchool = (await resetTitlesRes.json()).school;
    assert.equal(resetSchool.teacher_title, 'المعلمة');
    assert.equal(resetSchool.principal_title, 'مديرة المدرسة');

    // 5. Validation rejects >60 chars and non-string titles
    for (const badBody of [
      { teacher_title: 'أ'.repeat(61) },
      { principal_title: 'ب'.repeat(61) },
      { teacher_title: 12345 },
      { principal_title: ['قائدة'] },
    ]) {
      const badRes = await fetch(`${ctx.baseUrl}/api/admin/schools/${createdSchool.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
        body: JSON.stringify(badBody),
      });
      assert.equal(badRes.status, 400, `Expected 400 for ${JSON.stringify(badBody)}`);
    }

    // 6. Legacy SQLite DB missing teacher_title & principal_title columns is safely migrated
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'junaih-role-titles-mig-'));
    const dbFile = path.join(tmpDir, 'legacy-titles.db');
    try {
      const legacyRaw = new DatabaseSync(dbFile);
      legacyRaw.exec(`
        CREATE TABLE schools (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          slug TEXT NOT NULL UNIQUE,
          school_name TEXT NOT NULL,
          teacher_name TEXT NOT NULL,
          principal_name TEXT NOT NULL,
          logo_data TEXT,
          is_active INTEGER NOT NULL DEFAULT 1,
          is_default INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO schools (slug, school_name, teacher_name, principal_name, is_active, is_default)
        VALUES ('legacy-school', 'مدرسة قديمة', 'أ. أمل', 'أ. ليلى', 1, 1);
      `);
      legacyRaw.close();

      const migratedDb = createDatabase({ databasePath: dbFile });
      try {
        const legacySchool = migratedDb.getSchoolBySlug('legacy-school');
        assert.equal(legacySchool.teacher_title, 'المعلمة');
        assert.equal(legacySchool.principal_title, 'مديرة المدرسة');
        const updated = migratedDb.updateSchool(legacySchool.id, {
          ...legacySchool,
          teacher_title: 'الوكيلة',
          principal_title: 'قائدة المدرسة',
        });
        assert.equal(updated.teacher_title, 'الوكيلة');
        assert.equal(updated.principal_title, 'قائدة المدرسة');
      } finally {
        migratedDb.close();
      }
    } finally {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 });
      } catch {
        // Windows SQLite WAL handle release may lag briefly on temp cleanup
      }
    }
  } finally {
    await ctx.close();
  }
});

test('Per-school custom_config CMS, PUT /api/admin/replies/:id, public launch stats & visit counter, and legacy migration', async () => {
  const ctx = await startTestServer();
  const tinyPng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';
  try {
    const { cookie, data: loginData } = await loginAsOwner(ctx.baseUrl);
    const csrf = loginData.csrfToken;

    // 1. Initial GET /api/public-stats returns baseline counts & Cache-Control: no-store
    const stats0Res = await fetch(`${ctx.baseUrl}/api/public-stats`);
    assert.equal(stats0Res.status, 200);
    assert.equal(stats0Res.headers.get('cache-control'), 'no-store');
    const stats0 = await stats0Res.json();
    assert.equal(stats0.totalVisits, 0);
    assert.equal(stats0.totalSchools, 1); // modern-academy-alwadi (excludes __showcase__)
    assert.equal(stats0.totalReplies, 12); // 12 seeded showcase replies
    assert.equal(stats0.totalQuizCompletions, 6); // 6 seeded showcase quizzes
    assert.ok(stats0.launchedAt);

    // 2. GET / increments totalVisits and includes #upgrade-launch-stats; HEAD / does NOT increment
    const headRoot = await fetch(`${ctx.baseUrl}/`, { method: 'HEAD' });
    assert.equal(headRoot.status, 200);
    assert.equal((await (await fetch(`${ctx.baseUrl}/api/public-stats`)).json()).totalVisits, 0);

    const rootRes = await fetch(`${ctx.baseUrl}/`);
    assert.equal(rootRes.status, 200);
    const rootHtml = await rootRes.text();
    assert.ok(rootHtml.includes('id="upgrade-launch-stats"'));
    assert.ok(rootHtml.includes('/api/public-stats'));
    assert.equal(rootHtml.includes('class="extra-stories"'), false);

    const indexRes = await fetch(`${ctx.baseUrl}/index.html`);
    assert.equal(indexRes.status, 200);
    assert.equal((await (await fetch(`${ctx.baseUrl}/api/public-stats`)).json()).totalVisits, 2);

    // 3. School A (/s/modern-academy-alwadi) increments visits, has ZERO launch-stats bar, and keeps default custom_config
    const schoolARes = await fetch(`${ctx.baseUrl}/s/modern-academy-alwadi`);
    assert.equal(schoolARes.status, 200);
    const schoolAHtml = await schoolARes.text();
    assert.equal(schoolAHtml.includes('upgrade-launch-stats'), false);
    assert.equal(schoolAHtml.includes('/api/public-stats'), false);
    assert.ok(schoolAHtml.includes('سرُّ الذهب البنفسجي.. وحكاية ثلاثة قرون'));
    assert.ok(schoolAHtml.includes('تقديرًا لمشاركتها الجميلة واعتزازها بوطنها الغالي'));
    assert.ok(schoolAHtml.includes('data-allow-audio="true"'));
    assert.equal(schoolAHtml.includes('id="school-custom-visibility"'), false);
    assert.equal((await (await fetch(`${ctx.baseUrl}/api/public-stats`)).json()).totalVisits, 3);

    // 4. custom_config validation rejects invalid JSON, overlong strings, non-boolean toggles, bad audio_mode, and invalid custom_sections
    for (const badConfig of [
      '{not-json',
      { hero_title: 'أ'.repeat(101) },
      { event_subtitle: 'أ'.repeat(141) },
      { ticker_text: 'أ'.repeat(241) },
      { welcome_note: 'ب'.repeat(281) },
      { cert_title: 'ج'.repeat(101) },
      { cert_text: 'ج'.repeat(181) },
      { footer_note: 'د'.repeat(161) },
      { audio_mode: 'music_only' },
      { mute_videos: 'yes' },
      { show_theater: 'no' },
      { show_film_2: 0 },
      { allow_audio: 0 },
      { custom_sections: 'not-an-array' },
      { custom_sections: [{ title: '', body: 'نص' }] },
      { custom_sections: [{ title: 'عنوان', body: '   ' }] },
      { custom_sections: [{ title: 'عنوان', body: 'نص', position: 'middle' }] },
      {
        custom_sections: Array.from({ length: 7 }, (_, i) => ({
          title: `قسم ${i + 1}`,
          body: `محتوى ${i + 1}`,
          position: 'top',
        })),
      },
      ['invalid'],
    ]) {
      const badRes = await fetch(`${ctx.baseUrl}/api/admin/schools`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
        body: JSON.stringify({
          school_name: 'مدرسة تحقق',
          teacher_name: 'أ. سارة',
          principal_name: 'أ. منى',
          slug: 'bad-cfg-school',
          custom_config: badConfig,
        }),
      });
      assert.equal(badRes.status, 400, `Expected 400 for custom_config=${JSON.stringify(badConfig)}`);
    }

    // 5. Create School B with custom_config (toggling off show_theater & allow_audio, custom texts + XSS payload)
    const createBRes = await fetch(`${ctx.baseUrl}/api/admin/schools`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({
        school_name: 'ابتدائية الفجر الأهلية',
        teacher_name: 'أ. هند الدوسري',
        principal_name: 'أ. نورة العتيبي',
        slug: 'alfajr-custom',
        custom_config: {
          event_subtitle: 'ثلاثة قرون من العطاء <script>',
          welcome_note: 'مرحبًا بجميع طالبات وأولياء أمور ابتدائية الفجر',
          cert_text: 'تقديرًا لمشاركتها الوطنية المشرّفة في ابتدائية الفجر',
          show_theater: false,
          allow_photo_upload: false,
          allow_audio: false,
        },
      }),
    });
    assert.equal(createBRes.status, 201);
    const schoolB = (await createBRes.json()).school;
    assert.equal(schoolB.custom_config.event_subtitle, 'ثلاثة قرون من العطاء <script>');
    assert.equal(schoolB.custom_config.welcome_note, 'مرحبًا بجميع طالبات وأولياء أمور ابتدائية الفجر');
    assert.equal(schoolB.custom_config.cert_text, 'تقديرًا لمشاركتها الوطنية المشرّفة في ابتدائية الفجر');
    assert.equal(schoolB.custom_config.show_theater, false);
    assert.equal(schoolB.custom_config.allow_photo_upload, false);
    assert.equal(schoolB.custom_config.allow_audio, false);
    assert.equal(schoolB.custom_config.show_leadership, true);
    assert.equal(schoolB.custom_config.show_stories, true);

    // Partial PUT without custom_config preserves School B's custom_config
    const partialPutB = await fetch(`${ctx.baseUrl}/api/admin/schools/${schoolB.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({ is_active: true }),
    });
    assert.equal(partialPutB.status, 200);
    assert.equal((await partialPutB.json()).school.custom_config.show_theater, false);

    // Render School B & verify isolated customizations + XSS escaping + zero launch-stats bar
    const schoolBHtml = await (await fetch(`${ctx.baseUrl}/s/alfajr-custom`)).text();
    assert.ok(schoolBHtml.includes('ثلاثة قرون من العطاء &lt;script&gt;'));
    assert.equal(schoolBHtml.includes('ثلاثة قرون من العطاء <script>'), false);
    assert.ok(schoolBHtml.includes('class="school-welcome-note"'));
    assert.ok(schoolBHtml.includes('مرحبًا بجميع طالبات وأولياء أمور ابتدائية الفجر'));
    assert.ok(schoolBHtml.includes('تقديرًا لمشاركتها الوطنية المشرّفة في ابتدائية الفجر'));
    assert.ok(schoolBHtml.includes('#theater,.journey-nav-pill[href="#theater"],.world-landmarks a[href="#theater"]{display:none!important}'));
    assert.ok(schoolBHtml.includes('.photo-upload-box{display:none!important}'));
    assert.ok(schoolBHtml.includes('.audio-toggle{display:none!important}'));
    assert.ok(schoolBHtml.includes('data-allow-audio="false"'));
    assert.ok(schoolBHtml.includes('data-audio-mode="off"'));
    assert.ok(schoolBHtml.includes('data-mute-videos="false"'));
    assert.equal(schoolBHtml.includes('upgrade-launch-stats'), false);

    // 5b. Update School B with expanded CMS (audio_mode='welcome_only', mute_videos=true, granular toggles, custom texts, custom_sections top & bottom + XSS)
    const updateExpandedBRes = await fetch(`${ctx.baseUrl}/api/admin/schools/${schoolB.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({
        custom_config: {
          hero_title: 'جنيه الفجر الذهبي',
          event_subtitle: 'ثلاثة قرون من العطاء',
          ticker_text: '✦ شريط ابتدائية الفجر ✦',
          welcome_note: 'مرحبًا بجميع طالبات وأولياء أمور ابتدائية الفجر',
          cert_title: 'شهادة تميز واعتزاز',
          cert_text: 'تقديرًا لمشاركتها الوطنية المشرّفة في ابتدائية الفجر',
          footer_note: 'إعداد ابتدائية الفجر الأهلية 💜',
          audio_mode: 'welcome_only',
          mute_videos: true,
          show_ticker: false,
          show_film_2: false,
          show_balance_lab: false,
          custom_sections: [
            {
              badge: '✦ كلمة القائدة ✦',
              title: 'افتتاح الفعالية <script>alert(1)</script>',
              body: 'أهلًا بكنّ\nفي رحاب الدرعية <script>evil()</script>',
              position: 'top',
            },
            {
              badge: '✦ مسك الختام ✦',
              title: 'شكر وتقدير',
              body: 'نشكركنّ على المشاركة.',
              position: 'bottom',
            },
          ],
        },
      }),
    });
    assert.equal(updateExpandedBRes.status, 200);
    const expandedB = (await updateExpandedBRes.json()).school;
    assert.equal(expandedB.custom_config.audio_mode, 'welcome_only');
    assert.equal(expandedB.custom_config.allow_audio, true);
    assert.equal(expandedB.custom_config.mute_videos, true);
    assert.equal(expandedB.custom_config.show_ticker, false);
    assert.equal(expandedB.custom_config.show_film_2, false);
    assert.equal(expandedB.custom_config.show_balance_lab, false);
    assert.equal(expandedB.custom_config.custom_sections.length, 2);

    const expandedBHtml = await (await fetch(`${ctx.baseUrl}/s/alfajr-custom`)).text();
    assert.ok(expandedBHtml.includes('data-audio-mode="welcome_only"'));
    assert.ok(expandedBHtml.includes('data-allow-audio="true"'));
    assert.ok(expandedBHtml.includes('data-mute-videos="true"'));
    assert.ok(expandedBHtml.includes('<h1>جنيه الفجر الذهبي</h1>'));
    assert.ok(expandedBHtml.includes('✦ شريط ابتدائية الفجر ✦'));
    assert.ok(expandedBHtml.includes('id="certTitle">شهادة تميز واعتزاز</h3>'));
    assert.ok(expandedBHtml.includes('إعداد ابتدائية الفجر الأهلية 💜'));
    assert.ok(expandedBHtml.includes('.ticker{display:none!important}'));
    assert.ok(expandedBHtml.includes('.film-slide[data-film-index="1"],.film-dot[data-slide="1"]{display:none!important}'));
    assert.ok(expandedBHtml.includes('.balance-lab{display:none!important}'));
    assert.ok(expandedBHtml.includes('افتتاح الفعالية &lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(expandedBHtml.includes('أهلًا بكنّ<br>في رحاب الدرعية &lt;script&gt;evil()&lt;/script&gt;'));
    assert.equal(expandedBHtml.includes('<script>alert(1)</script>'), false);
    assert.equal(expandedBHtml.includes('<script>evil()</script>'), false);
    assert.ok(expandedBHtml.indexOf('افتتاح الفعالية') > expandedBHtml.indexOf('id="leadership"'));
    assert.ok(expandedBHtml.indexOf('افتتاح الفعالية') < expandedBHtml.indexOf('id="theater"'));
    assert.ok(expandedBHtml.indexOf('شكر وتقدير') > expandedBHtml.indexOf('id="impact"'));
    assert.ok(expandedBHtml.indexOf('شكر وتقدير') > expandedBHtml.indexOf('id="share"'));

    // Also verify audio_mode='off' explicitly sets allow_audio=false, and explicit audio_mode overrides stale allow_audio
    const offModeRes = await fetch(`${ctx.baseUrl}/api/admin/schools/${schoolB.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({ custom_config: { audio_mode: 'off', allow_audio: true } }),
    });
    assert.equal(offModeRes.status, 200);
    const offModeSchool = (await offModeRes.json()).school;
    assert.equal(offModeSchool.custom_config.audio_mode, 'off');
    assert.equal(offModeSchool.custom_config.allow_audio, false);

    const overrideModeRes = await fetch(`${ctx.baseUrl}/api/admin/schools/${schoolB.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({
        custom_config: {
          audio_mode: 'welcome_only',
          allow_audio: false,
          show_theater: true,
          show_film_1: false,
          show_film_2: false,
          show_film_3: false,
        },
      }),
    });
    assert.equal(overrideModeRes.status, 200);
    const overrideSchool = (await overrideModeRes.json()).school;
    assert.equal(overrideSchool.custom_config.audio_mode, 'welcome_only');
    assert.equal(overrideSchool.custom_config.allow_audio, true);
    const overrideHtml = await (await fetch(`${ctx.baseUrl}/s/alfajr-custom`)).text();
    assert.ok(overrideHtml.includes('data-audio-mode="welcome_only"'));
    assert.ok(overrideHtml.includes('data-allow-audio="true"'));
    assert.ok(overrideHtml.includes('#theater,.journey-nav-pill[href="#theater"],.world-landmarks a[href="#theater"]{display:none!important}'));

    // Runtime execution test of public/site-audio.js across 'off', 'welcome_only' (including ended->time=0), and 'full'
    const vm = require('node:vm');
    const siteAudioCode = fs.readFileSync(path.join(__dirname, '..', 'public', 'site-audio.js'), 'utf8');
    function runSiteAudioSim(dataset, initialStorage = {}) {
      const storage = new Map(Object.entries(initialStorage));
      const appended = [];
      const docListeners = {};
      const winListeners = {};
      const linkListeners = {};
      const fakeLink = {
        getAttribute: () => '/s/alfajr-custom/responses',
        addEventListener: (ev, fn) => { linkListeners[ev] = fn; },
      };
      const fakeAudioInstances = [];
      class FakeAudio {
        constructor() {
          this.src = '';
          this.loop = false;
          this.paused = true;
          this.ended = false;
          this.currentTime = 0;
          this.duration = 12.5;
          this.listeners = {};
          fakeAudioInstances.push(this);
        }
        addEventListener(ev, fn) {
          (this.listeners[ev] ||= []).push(fn);
        }
        removeEventListener(ev, fn) {
          if (this.listeners[ev]) this.listeners[ev] = this.listeners[ev].filter((f) => f !== fn);
        }
        emit(ev) {
          for (const fn of (this.listeners[ev] || []).slice()) fn();
        }
        async play() {
          this.paused = false;
          this.ended = false;
          this.emit('play');
        }
        pause() {
          this.paused = true;
          this.emit('pause');
        }
      }
      function makeEl(tag) {
        const listeners = {};
        const el = {
          tagName: tag.toUpperCase(),
          id: '',
          className: '',
          textContent: '',
          src: '',
          children: [],
          attributes: {},
          classList: {
            add() {},
            toggle() {},
          },
          setAttribute(k, v) { this.attributes[k] = v; },
          addEventListener(ev, fn) { (listeners[ev] ||= []).push(fn); },
          click() { for (const fn of listeners.click || []) fn({ stopPropagation() {} }); },
          append(...nodes) { this.children.push(...nodes); },
          remove() {
            const idx = appended.indexOf(el);
            if (idx !== -1) appended.splice(idx, 1);
          },
        };
        return el;
      }
      const sandbox = {
        location: { origin: 'https://example.test' },
        localStorage: {
          getItem: (k) => (storage.has(k) ? storage.get(k) : null),
          setItem: (k, v) => storage.set(k, String(v)),
        },
        sessionStorage: {
          getItem: (k) => (storage.has(k) ? storage.get(k) : null),
          setItem: (k, v) => storage.set(k, String(v)),
        },
        Audio: FakeAudio,
        document: {
          body: {
            dataset,
            appendChild(el) { appended.push(el); return el; },
          },
          querySelector: () => null,
          querySelectorAll: () => [fakeLink],
          getElementById: (id) => appended.find((el) => el.id === id) || null,
          createElement: makeEl,
          addEventListener: (ev, fn) => { (docListeners[ev] ||= []).push(fn); },
        },
        window: null,
      };
      sandbox.window = {
        parent: null,
        addEventListener: (ev, fn) => { (winListeners[ev] ||= []).push(fn); },
      };
      sandbox.window.parent = sandbox.window;
      vm.runInNewContext(siteAudioCode, sandbox);
      return { appended, fakeAudioInstances, linkListeners, storage };
    }

    // Mode 'off': no audio, no toggle button
    const offSim = runSiteAudioSim({ audioMode: 'off', allowAudio: 'false' });
    assert.equal(offSim.fakeAudioInstances.length, 0);
    assert.equal(offSim.appended.some((el) => el.className === 'audio-toggle'), false);

    // Mode 'welcome_only': strictly opt-in (paused on load), starts only on explicit button click, does NOT transition to /national-song.m4a
    const welcomeSim = runSiteAudioSim({ audioMode: 'welcome_only', allowAudio: 'true' });
    assert.equal(welcomeSim.fakeAudioInstances.length, 1);
    const wAudio = welcomeSim.fakeAudioInstances[0];
    assert.equal(wAudio.paused, true, 'Audio must be opt-in and paused on initial load');
    const wBtn = welcomeSim.appended.find((el) => el.className === 'audio-toggle');
    assert.ok(wBtn, 'Audio toggle button should exist');
    wBtn.click();
    assert.equal(wAudio.src, '/welcome-audio.m4a');
    assert.equal(wAudio.loop, false);
    wAudio.currentTime = 12.5;
    wAudio.paused = true;
    wAudio.ended = true;
    wAudio.emit('ended');
    assert.equal(wAudio.src, '/welcome-audio.m4a');
    assert.equal(wAudio.currentTime, 0);
    const savedWelcome = JSON.parse(welcomeSim.storage.get('junaih-audio-pref-v2'));
    assert.equal(savedWelcome.track, 'welcome');
    assert.equal(savedWelcome.paused, true);

    // Mode 'full': opt-in on click, on ended transitions to /national-song.m4a with loop=true
    const fullSim = runSiteAudioSim({ audioMode: 'full', allowAudio: 'true' });
    assert.equal(fullSim.fakeAudioInstances.length, 1);
    const fAudio = fullSim.fakeAudioInstances[0];
    assert.equal(fAudio.paused, true);
    const fBtn = fullSim.appended.find((el) => el.className === 'audio-toggle');
    fBtn.click();
    assert.equal(fAudio.src, '/welcome-audio.m4a');
    fAudio.emit('ended');
    assert.equal(fAudio.src, '/national-song.m4a');
    assert.equal(fAudio.loop, true);

    // Verify /admin UI contains new CMS controls and ZERO inline <script>/<style>
    const adminCmsHtml = await (await fetch(`${ctx.baseUrl}/admin`)).text();
    assert.ok(adminCmsHtml.includes('id="cfg-audio-mode"'));
    assert.ok(adminCmsHtml.includes('id="cfg-mute-videos"'));
    assert.ok(adminCmsHtml.includes('id="add-custom-section-btn"'));
    assert.ok(adminCmsHtml.includes('id="custom-sections-list"'));
    assert.equal(/<style[\s>]/i.test(adminCmsHtml), false);
    assert.equal(/<script(?![^>]*\bsrc=)[^>]*>/i.test(adminCmsHtml), false);

    // School A remains completely unaffected by School B's custom_config
    const schoolAAfterHtml = await (await fetch(`${ctx.baseUrl}/s/modern-academy-alwadi`)).text();
    assert.equal(schoolAAfterHtml.includes('class="school-welcome-note"'), false);
    assert.equal(schoolAAfterHtml.includes('id="school-custom-visibility"'), false);
    assert.equal(schoolAAfterHtml.includes('class="wrap custom-school-section"'), false);
    assert.ok(schoolAAfterHtml.includes('data-allow-audio="true"'));
    assert.ok(schoolAAfterHtml.includes('data-audio-mode="full"'));
    assert.ok(schoolAAfterHtml.includes('data-mute-videos="false"'));

    // Public stats reflects active customer school count = 2 and incremented visits = 7
    const statsAfterSchools = await (await fetch(`${ctx.baseUrl}/api/public-stats`)).json();
    assert.equal(statsAfterSchools.totalSchools, 2);
    assert.equal(statsAfterSchools.totalVisits, 7);

    // 6. PUT /api/admin/replies/:id (auth, CSRF, validation, edit text preserving image, remove_image)
    const createReplyRes = await fetch(`${ctx.baseUrl}/api/s/alfajr-custom/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'سارة الأولية',
        role: 'طالبة',
        message: 'رسالة قبل التعديل',
        image_data: tinyPng,
      }),
    });
    assert.equal(createReplyRes.status, 201);
    const replyId = (await createReplyRes.json()).reply.id;

    // 401 without auth
    assert.equal(
      (
        await fetch(`${ctx.baseUrl}/api/admin/replies/${replyId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'سارة', role: 'طالبة', message: 'تعديل' }),
        })
      ).status,
      401
    );

    // 403 without CSRF
    assert.equal(
      (
        await fetch(`${ctx.baseUrl}/api/admin/replies/${replyId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Cookie: cookie },
          body: JSON.stringify({ name: 'سارة', role: 'طالبة', message: 'تعديل' }),
        })
      ).status,
      403
    );

    // 400 invalid role / empty message
    assert.equal(
      (
        await fetch(`${ctx.baseUrl}/api/admin/replies/${replyId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
          body: JSON.stringify({ name: 'سارة', role: 'مسمى خاطئ', message: 'تعديل' }),
        })
      ).status,
      400
    );

    // 404 unknown reply id
    assert.equal(
      (
        await fetch(`${ctx.baseUrl}/api/admin/replies/999999`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
          body: JSON.stringify({ name: 'سارة', role: 'طالبة', message: 'تعديل' }),
        })
      ).status,
      404
    );

    // 200 edit name/role/message while preserving existing image_data
    const editKeepImgRes = await fetch(`${ctx.baseUrl}/api/admin/replies/${replyId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({
        name: 'سارة المعدّلة',
        role: 'ولية أمر',
        message: 'رسالة وطنية معدّلة بعناية',
        remove_image: false,
      }),
    });
    assert.equal(editKeepImgRes.status, 200);
    const editedKeepImg = (await editKeepImgRes.json()).reply;
    assert.equal(editedKeepImg.name, 'سارة المعدّلة');
    assert.equal(editedKeepImg.role, 'ولية أمر');
    assert.equal(editedKeepImg.message, 'رسالة وطنية معدّلة بعناية');
    assert.equal(editedKeepImg.image_data, tinyPng);

    // 200 edit with remove_image: true clears image_data
    const editDropImgRes = await fetch(`${ctx.baseUrl}/api/admin/replies/${replyId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({
        name: 'سارة بدون صورة',
        role: 'معلمة',
        message: 'رسالة بدون صورة مرفقة',
        remove_image: true,
      }),
    });
    assert.equal(editDropImgRes.status, 200);
    const editedDropImg = (await editDropImgRes.json()).reply;
    assert.equal(editedDropImg.name, 'سارة بدون صورة');
    assert.equal(editedDropImg.role, 'معلمة');
    assert.equal(editedDropImg.image_data, null);

    // 7. Legacy SQLite DB missing schools.custom_config & site_stats is safely migrated
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'junaih-custom-cfg-mig-'));
    const dbFile = path.join(tmpDir, 'legacy-cfg.db');
    try {
      const legacyRaw = new DatabaseSync(dbFile);
      legacyRaw.exec(`
        CREATE TABLE schools (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          slug TEXT NOT NULL UNIQUE,
          school_name TEXT NOT NULL,
          teacher_title TEXT NOT NULL DEFAULT 'المعلمة',
          teacher_name TEXT NOT NULL,
          principal_title TEXT NOT NULL DEFAULT 'مديرة المدرسة',
          principal_name TEXT NOT NULL,
          logo_data TEXT,
          is_active INTEGER NOT NULL DEFAULT 1,
          is_default INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO schools (slug, school_name, teacher_name, principal_name, is_active, is_default)
        VALUES ('legacy-cfg-school', 'مدرسة قديمة', 'أ. أمل', 'أ. ليلى', 1, 1);
      `);
      legacyRaw.close();

      const migratedDb = createDatabase({ databasePath: dbFile });
      try {
        const legacySchool = migratedDb.getSchoolBySlug('legacy-cfg-school');
        assert.equal(legacySchool.custom_config.show_theater, true);
        assert.equal(legacySchool.custom_config.event_subtitle, '');
        migratedDb.incrementSiteVisits();
        const stats = migratedDb.getPublicLaunchStats();
        assert.equal(stats.totalVisits, 1);
      } finally {
        migratedDb.close();
      }
    } finally {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 });
      } catch {
        // Windows SQLite WAL handle release may lag briefly on temp cleanup
      }
    }
  } finally {
    await ctx.close();
  }
});

test('Audit & Redesign verification: compact preview, museum inscription/purity, synchronized films, quiz scoring, impact measurement & gallery privacy', async () => {
  const ctx = await startTestServer();
  try {
    const { cookie, data: loginData } = await loginAsOwner(ctx.baseUrl);
    const csrf = loginData.csrfToken;

    // 1. Public preview has compact bar, no opening-view trap, synchronized films, museum inscription + purity lab, and primary sources
    const rootHtml = await (await fetch(`${ctx.baseUrl}/`)).text();
    assert.equal(rootHtml.includes('class="opening-view"'), false, 'Should not trap cold links or scrolling behind opening-view');
    assert.ok(rootHtml.includes('نسخة استعراضية'), 'Public preview should show compact preview pill');
    assert.ok(rootHtml.includes('سرُّ الذهب البنفسجي.. وحكاية ثلاثة قرون'));
    assert.equal(rootHtml.includes('الريل التفاعلي السريع ٩:١٦'), false, 'Mismatched 9:16 reel selector must be removed');
    assert.ok(rootHtml.includes('poster="/heritage/posters/junaih-story-poster.jpg"'));
    assert.ok(rootHtml.includes('poster="/heritage/posters/cinema-16x9-poster.jpg"'));
    assert.ok(rootHtml.includes('poster="/heritage/posters/original-film-poster.jpg"'));
    assert.ok(rootHtml.includes('المدة: ٠:٢٤') && rootHtml.includes('المدة: ٠:٢٠') && rootHtml.includes('المدة: ٢:٠٩'));
    assert.ok(rootHtml.includes('id="inscriptionLab"'));
    assert.ok(rootHtml.includes('id="floatingVersionSwitcher"'), 'Top-bar inline version switcher must appear on /');
    assert.equal(rootHtml.includes('upgrade-subtitle-pill'), false, 'Redundant cylindrical upgrade-subtitle-pill must be removed');
    assert.ok(
      rootHtml.includes('class="upgrade-logo-wrap"') && rootHtml.includes('@keyframes upgradeHaloSpin'),
      'Circular animated rotating-halo platform logo must appear on /'
    );
    assert.ok(rootHtml.includes('id="activitiesHubDialog"'), 'Interactive activities & games hub dialog must be present on /');
    assert.ok(rootHtml.includes('id="participation"'), 'Dedicated participation section must be present on /');
    assert.equal(rootHtml.includes('المصادر الأولية'), false, 'Verbose primary-sources label must be removed');
    assert.equal(rootHtml.includes('مرجع الإصدار:'), false, 'Reference footer clutter must be removed');
    assert.ok(rootHtml.includes('pre: null, post: null, pride: null, satisfaction: null'));

    // 2. Create two distinct test schools and verify strict isolation, privacy consent, and interpretable impact metrics
    const createSchool = async (payload) => {
      const res = await fetch(`${ctx.baseUrl}/api/admin/schools`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, 201);
      return (await res.json()).school;
    };

    const schoolOne = await createSchool({
      school_name: 'ثانوية الدرعية النموذجية (تجريبي ١)',
      teacher_title: 'رائدة النشاط',
      teacher_name: 'أ. منيرة الدوسري',
      principal_title: 'مديرة المدرسة',
      principal_name: 'أ. هدى العسيري',
      slug: 'staging-diriyah-1',
    });
    const schoolTwo = await createSchool({
      school_name: 'متوسطة الخزامى الأهلية (تجريبي ٢)',
      teacher_title: 'وكيلة المدرسة',
      teacher_name: 'أ. ريم الشهري',
      principal_title: 'قائدة المدرسة',
      principal_name: 'أ. نوف الحربي',
      slug: 'staging-khuzama-2',
    });

    // Public gallery privacy: private certificate name vs public display name + private-only submission
    const privRes = await fetch(`${ctx.baseUrl}/api/s/${schoolOne.slug}/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'سارة بنت عبدالله القحطاني الخاصة',
        role: 'طالبة',
        message: 'مشاركة خاصة للشهادة فقط',
        is_public: false,
      }),
    });
    assert.equal(privRes.status, 201);

    const aliasRes = await fetch(`${ctx.baseUrl}/api/s/${schoolOne.slug}/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'نورة بنت محمد السبيعي',
        public_name: 'طالبة من الصف الثالث ثانوي',
        role: 'طالبة',
        message: 'فخورة بإرث الدرعية والجنيه الذهبي ١٤٤٨هـ',
        is_public: true,
      }),
    });
    assert.equal(aliasRes.status, 201);

    const schoolOnePublic = (await (await fetch(`${ctx.baseUrl}/api/s/${schoolOne.slug}/replies`)).json()).replies;
    assert.equal(schoolOnePublic.length, 1, 'Private submission must not appear in public gallery');
    assert.equal(schoolOnePublic[0].name, 'طالبة من الصف الثالث ثانوي', 'Public gallery must show public alias, not private certificate name');

    const schoolTwoPublic = (await (await fetch(`${ctx.baseUrl}/api/s/${schoolTwo.slug}/replies`)).json()).replies;
    assert.equal(schoolTwoPublic.length, 0, 'School Two must have zero leaked replies from School One');

    // 3. Quiz (7/8 first attempt, 8/8 completed) & Survey (paired 2->4 = +2.0 scale points, separate pride & satisfaction)
    const quizPost = await fetch(`${ctx.baseUrl}/api/s/${schoolOne.slug}/impact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_type: 'quiz', quiz_score: 7, quiz_total: 8, completed_count: 8 }),
    });
    assert.equal(quizPost.status, 201);

    const surveyPost = await fetch(`${ctx.baseUrl}/api/s/${schoolOne.slug}/impact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_type: 'survey',
        pre_rating: 2,
        post_rating: 4,
        pride_rating: 5,
        satisfaction: 4,
        measurement_type: 'paired_pre_post',
        role: 'طالبة',
      }),
    });
    assert.equal(surveyPost.status, 201);

    // Untouched/empty survey must be rejected with 400
    const badSurvey = await fetch(`${ctx.baseUrl}/api/s/${schoolOne.slug}/impact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_type: 'survey' }),
    });
    assert.equal(badSurvey.status, 400);

    const summaryOne = await (await fetch(`${ctx.baseUrl}/api/s/${schoolOne.slug}/impact`)).json();
    assert.equal(summaryOne.isDemoData, false);
    assert.equal(summaryOne.totalReplies, 2);
    assert.equal(summaryOne.publicReplies, 1);
    assert.equal(summaryOne.quizCompletions, 1);
    assert.equal(summaryOne.avgFirstAttemptScore, 7);
    assert.equal(summaryOne.avgCompletedCount, 8);
    assert.equal(summaryOne.pairedSurveyCount, 1);
    assert.equal(summaryOne.avgKnowledgeDeltaPoints, 2);
    assert.equal(summaryOne.avgPrideRating, 5);
    assert.equal(summaryOne.avgSatisfaction, 4);

    // School Two remains completely isolated with zero records
    const summaryTwo = await (await fetch(`${ctx.baseUrl}/api/s/${schoolTwo.slug}/impact`)).json();
    assert.equal(summaryTwo.totalReplies, 0);
    assert.equal(summaryTwo.quizCompletions, 0);
    assert.equal(summaryTwo.surveyCount, 0);

    // 4. Per-school theme_version switching / restoring (classic_v1 vs cinematic_v2) from Owner Dashboard
    const switchRes = await fetch(`${ctx.baseUrl}/api/admin/schools/${schoolTwo.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: JSON.stringify({
        school_name: schoolTwo.school_name,
        teacher_title: schoolTwo.teacher_title,
        teacher_name: schoolTwo.teacher_name,
        principal_title: schoolTwo.principal_title,
        principal_name: schoolTwo.principal_name,
        slug: schoolTwo.slug,
        custom_config: { theme_version: 'classic_v1', gallery_mode: 'private_only' },
      }),
    });
    assert.equal(switchRes.status, 200);
    const schoolOneHtml = await (await fetch(`${ctx.baseUrl}/s/${schoolOne.slug}`)).text();
    const schoolTwoHtml = await (await fetch(`${ctx.baseUrl}/s/${schoolTwo.slug}`)).text();
    assert.ok(schoolOneHtml.includes('data-theme-version="v3_creative"'));
    assert.ok(schoolOneHtml.includes('id="floatingVersionSwitcher"') && schoolOneHtml.includes(`/s/${schoolOne.slug}?preview_version=v3_creative`), 'Tenant school page renders white-label switcher scoped to its slug');
    assert.ok(schoolTwoHtml.includes('opening-view'), 'classic_v1 must restore the real V1 original HTML template');
    assert.ok(schoolTwoHtml.includes('id="floatingVersionSwitcher"') && schoolTwoHtml.includes(`/s/${schoolTwo.slug}?preview_version=v1_original`), 'V1 tenant school page renders white-label switcher scoped to its slug');
    assert.ok(schoolOneHtml.includes('id="entranceGate"') && schoolOneHtml.includes('goldDustCanvas') && schoolOneHtml.includes('ticker-track'));
  } finally {
    await ctx.close();
  }
});

test('Phase 2 & 4 upgrades: standalone entrance gate, V6 creative hub & participation, school-preview isolation, and interactive quiz evidence vault', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Public showcase `/` contains minimalist animated entrance gate, V6 activities hub, dedicated participation section, circular animated platform logo, and discreet school-preview drawer
    const rootRes = await fetch(`${ctx.baseUrl}/`);
    assert.equal(rootRes.status, 200);
    const rootHtml = await rootRes.text();

    assert.ok(rootHtml.includes('id="entranceGate"'), 'Standalone #entranceGate must be present');
    assert.ok(rootHtml.includes('id="entranceStartBtn"'), 'Primary entrance CTA button must be present');
    assert.ok(rootHtml.includes('اكتشفي الحكاية'), 'Minimalist V6 entrance CTA label must be present');
    assert.ok(rootHtml.includes('function openEntranceGate(') && rootHtml.includes('function skipEntranceGate(') && rootHtml.includes('function replayEntranceGate('));
    assert.ok(rootHtml.includes('id="activitiesHubDialog"'), 'Activities & games hub modal must be present');
    assert.ok(rootHtml.includes('id="participation"'), 'Dedicated participation section must be present');
    assert.equal(rootHtml.includes('upgrade-subtitle-pill'), false, 'Redundant cylindrical upgrade-subtitle-pill must be absent');
    assert.ok(rootHtml.includes('class="upgrade-logo-wrap"') && rootHtml.includes('@keyframes upgradeHaloSpin'), 'Circular animated platform logo must be present');
    assert.ok(rootHtml.includes('class="flip-coin-focal" src="/heritage/gy-mint.png"'), 'Story card #4 must display official yellow pound /heritage/gy-mint.png');
    assert.equal(rootHtml.includes('id="schoolPreviewToggle"'), false, 'Showcase root must NOT include removed schoolPreviewToggle');
    assert.equal(rootHtml.includes('id="schoolPreviewDrawer"'), false, 'Showcase root must NOT include removed schoolPreviewDrawer');
    assert.equal(rootHtml.includes('id="preludeAudioBtn"'), false, 'V3 opening must NOT include duplicate preludeAudioBtn (unified bottom-right audio-toggle is used)');
    assert.equal(rootHtml.includes('data-audio-slot'), false, 'Header must NOT dock audio-toggle via data-audio-slot');
    assert.ok(rootHtml.includes('class="prelude-light-beam"') && rootHtml.includes('class="prelude-curtains"') && rootHtml.includes('class="prelude-crest-pill"'), 'V3 opening must include royal light beam, parting curtains, and commemorative crest');
    assert.equal(rootHtml.includes('class="entrance-school-plaque"'), false, 'Public showcase opening must NOT show placeholder school plaque');

    // 2. White-label tenant `/s/modern-academy-alwadi` includes redesigned V3 opening with centered school plaque + centered royal crest header, ZERO school-preview drawer, ZERO upgrade, and ZERO /admin strings
    const tenantRes = await fetch(`${ctx.baseUrl}/s/modern-academy-alwadi`);
    assert.equal(tenantRes.status, 200);
    const tenantHtml = await tenantRes.text();

    assert.ok(tenantHtml.includes('id="entranceGate"'));
    assert.ok(tenantHtml.includes('id="activitiesHubDialog"'));
    assert.ok(tenantHtml.includes('id="participation"'));
    assert.ok(tenantHtml.includes('class="school-header is-centered-crest"'), 'School V3 page must render centered royal crest school header');
    assert.ok(tenantHtml.includes('class="entrance-school-plaque"'), 'School V3 opening must showcase centered school identity plaque');
    assert.equal(tenantHtml.includes('id="schoolPreviewToggle"'), false, 'White-label tenant must NOT show showcase school-preview toggle');
    assert.equal(tenantHtml.includes('id="schoolPreviewDrawer"'), false, 'White-label tenant must NOT show showcase school-preview drawer');
    assert.equal(tenantHtml.includes('data-audio-slot'), false, 'School header must NOT dock audio-toggle via data-audio-slot');
    assert.ok(tenantHtml.includes('id="floatingVersionSwitcher"') && tenantHtml.includes('/s/modern-academy-alwadi?preview_version=v3_creative'), 'White-label tenant shows tenant-scoped version switcher by default');
    assert.equal(tenantHtml.toLowerCase().includes('upgrade'), false, 'White-label tenant must contain ZERO upgrade strings');
    assert.equal(tenantHtml.includes('/admin'), false, 'White-label tenant must contain ZERO /admin strings');

    // Also verify V2 tenant preview renders centered royal crest header & opening school plaque
    const tenantV2Res = await fetch(`${ctx.baseUrl}/s/modern-academy-alwadi?preview_version=v2_diriyah_gate`);
    assert.equal(tenantV2Res.status, 200);
    const tenantV2Html = await tenantV2Res.text();
    assert.ok(tenantV2Html.includes('class="school-header is-centered-crest"'), 'School V2 page must render centered royal crest school header');
    assert.ok(tenantV2Html.includes('class="entrance-school-plaque"'), 'School V2 opening must showcase centered school identity plaque');
    assert.equal(tenantV2Html.includes('data-audio-slot'), false, 'V2 header must NOT dock audio-toggle via data-audio-slot');

    // 3. Interactive Quiz Evidence Vault on both `/quiz` and white-label `/s/modern-academy-alwadi/quiz`
    const quizRes = await fetch(`${ctx.baseUrl}/quiz`);
    assert.equal(quizRes.status, 200);
    const quizHtml = await quizRes.text();

    assert.ok(quizHtml.includes('id="evidenceVaultSection"'), 'Quiz result must include interactive #evidenceVaultSection');
    assert.ok(quizHtml.includes('خزانة الشواهد التي جمعتِها (٨ شواهد)'), 'Evidence vault title must be present');
    assert.ok(quizHtml.includes('id="evidenceGrid"'), 'Evidence grid container must be present');
    assert.ok(quizHtml.includes('id="evidenceDetailPanel"'), 'Evidence detail panel must be present');
    assert.ok(quizHtml.includes('id="evidenceDetailClose"'), 'Evidence detail close button must be present');
    assert.ok(quizHtml.includes('id="feedbackEvidenceChip"'), 'Per-question evidence chip must be present');
    assert.ok(quizHtml.includes('id="finalFirstAttemptValue"') && quizHtml.includes('id="finalCompletedValue"'), 'Both first-attempt accuracy and completed count metrics must be present');
    assert.ok(quizHtml.includes('من المحاولة الأولى') && quizHtml.includes('بعد التدريب'), 'Attempt outcome badges must distinguish first-attempt vs after-practice');

    const tenantQuizRes = await fetch(`${ctx.baseUrl}/s/modern-academy-alwadi/quiz`);
    assert.equal(tenantQuizRes.status, 200);
    const tenantQuizHtml = await tenantQuizRes.text();
    assert.ok(tenantQuizHtml.includes('id="evidenceVaultSection"'));
    assert.equal(tenantQuizHtml.toLowerCase().includes('upgrade'), false, 'White-label quiz must contain ZERO upgrade strings');
    assert.equal(tenantQuizHtml.includes('/admin'), false, 'White-label quiz must contain ZERO /admin strings');

    // 4. White-label responses page strict isolation & return anchor
    const tenantRespRes = await fetch(`${ctx.baseUrl}/s/modern-academy-alwadi/responses`);
    assert.equal(tenantRespRes.status, 200);
    const tenantRespHtml = await tenantRespRes.text();
    assert.equal(tenantRespHtml.toLowerCase().includes('upgrade'), false, 'White-label responses must contain ZERO upgrade strings');
    assert.equal(tenantRespHtml.includes('/admin'), false, 'White-label responses must contain ZERO /admin strings');
  } finally {
    await ctx.close();
  }
});

test('17. Owner panel full versions management: site-wide, bulk all-schools, per-school, and live preview_version', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Login as owner
    const loginRes = await fetch(`${ctx.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Upgrade', password: 'Upgrade@Junaih#2026!' }),
    });
    assert.equal(loginRes.status, 200);
    const cookie = extractCookie(loginRes);
    const { csrfToken } = await loginRes.json();

    // 2. Admin HTML includes full Versions tab
    const adminHtml = await (await fetch(`${ctx.baseUrl}/admin`)).text();
    assert.ok(adminHtml.includes('data-tab="versions"'), 'Admin UI must include Versions tab button');
    assert.ok(adminHtml.includes('id="tab-versions"'), 'Admin UI must include #tab-versions panel');
    assert.ok(adminHtml.includes('id="versions-catalog-grid"'), 'Admin UI must include versions catalog grid');
    assert.ok(adminHtml.includes('id="versions-schools-list"'), 'Admin UI must include per-school versions list');

    // 3. GET /api/admin/versions lists all 3 real clean versions + siteVersion + schools
    const verRes = await fetch(`${ctx.baseUrl}/api/admin/versions`, {
      headers: { Cookie: cookie },
    });
    assert.equal(verRes.status, 200);
    const verData = await verRes.json();
    assert.equal(verData.versions.length, 3, 'All 3 real clean versions must be returned');
    assert.equal(verData.versions[0].id, 'v3_creative', 'V6 Final Creative edition must be first in catalog');
    assert.equal(verData.siteVersion, 'v3_creative');
    assert.ok(verData.schools.length >= 1);
    const targetSchool = verData.schools[0];

    // 4. Switch main public site (/) ONLY to v1_original -> renders ACTUAL original v1_original.html!
    const siteOnlyRes = await fetch(`${ctx.baseUrl}/api/admin/versions/site`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({ theme_version: 'v1_original', apply_to_all_schools: false }),
    });
    assert.equal(siteOnlyRes.status, 200);
    const siteOnlyData = await siteOnlyRes.json();
    assert.equal(siteOnlyData.siteVersion, 'v1_original');
    assert.equal(siteOnlyData.updatedSchoolsCount, 0);

    const rootV1Html = await (await fetch(`${ctx.baseUrl}/`)).text();
    assert.ok(rootV1Html.includes('opening-view'), 'Public root / on v1_original must render real V1 opening-view HTML');
    assert.equal(rootV1Html.includes('id="entranceGate"'), false, 'Real V1 template must NOT be V3 Creative template');

    // School should remain on v3_creative
    const schoolBeforeBulk = await (await fetch(`${ctx.baseUrl}/s/${targetSchool.slug}`)).text();
    assert.ok(schoolBeforeBulk.includes('data-theme-version="v3_creative"'), 'School must remain independent when site-only is changed');
    assert.ok(schoolBeforeBulk.includes(`/s/${targetSchool.slug}?preview_version=v3_creative`), 'Tenant school shows tenant-scoped version switcher by default');

    // 5. Switch single school independently to v2_diriyah_gate -> renders ACTUAL V2 Diriyah Gate template!
    const schoolSwitchRes = await fetch(`${ctx.baseUrl}/api/admin/versions/schools/${targetSchool.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({ theme_version: 'v2_diriyah_gate' }),
    });
    assert.equal(schoolSwitchRes.status, 200);
    const schoolV2Html = await (await fetch(`${ctx.baseUrl}/s/${targetSchool.slug}`)).text();
    assert.ok(schoolV2Html.includes('data-theme-version="v2_diriyah_gate"') && schoolV2Html.includes('id="entranceGate"'), 'V2 Diriyah Gate must render its gate template');
    assert.equal(schoolV2Html.toLowerCase().includes('upgrade'), false, 'White-label V2 tenant must contain ZERO upgrade strings');
    assert.ok(schoolV2Html.includes(`/s/${targetSchool.slug}?preview_version=v2_diriyah_gate`), 'V2 tenant renders white-label version switcher scoped to its slug');

    // 6. Bulk apply v3_creative to entire site + ALL schools
    const bulkRes = await fetch(`${ctx.baseUrl}/api/admin/versions/site`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({ theme_version: 'v3_creative', apply_to_all_schools: true }),
    });
    assert.equal(bulkRes.status, 200);
    const bulkData = await bulkRes.json();
    assert.equal(bulkData.siteVersion, 'v3_creative');
    assert.ok(bulkData.updatedSchoolsCount >= 1);
    assert.equal(bulkData.counts.v3_creative, bulkData.counts.totalSchools);

    // 7. Live ?preview_version= renders override without mutating saved state
    const previewV2Html = await (await fetch(`${ctx.baseUrl}/?preview_version=v2_diriyah_gate`)).text();
    assert.ok(previewV2Html.includes('data-theme-version="v2_diriyah_gate"'), 'preview_version=v2_diriyah_gate must override rendered theme');
    const previewV1Html = await (await fetch(`${ctx.baseUrl}/?preview_version=v1_original`)).text();
    assert.ok(previewV1Html.includes('opening-view'), 'preview_version=v1_original must render real V1 template');
    const afterPreviewHtml = await (await fetch(`${ctx.baseUrl}/`)).text();
    assert.ok(afterPreviewHtml.includes('data-theme-version="v3_creative"'), 'preview_version must NOT mutate saved DB version');

    // 8. Owner controls which versions appear in the public switcher or hides the icon completely
    const filterSwitcherRes = await fetch(`${ctx.baseUrl}/api/admin/versions/switcher`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({ show_version_switcher: true, visible_theme_versions: ['v3_creative', 'v2_diriyah_gate'] }),
    });
    assert.equal(filterSwitcherRes.status, 200);
    const filterSwitcherData = await filterSwitcherRes.json();
    assert.equal(filterSwitcherData.switcherConfig.show_version_switcher, true);
    assert.deepEqual(filterSwitcherData.switcherConfig.visible_theme_versions, ['v3_creative', 'v2_diriyah_gate']);

    const filteredRootHtml = await (await fetch(`${ctx.baseUrl}/`)).text();
    assert.ok(filteredRootHtml.includes('id="floatingVersionSwitcher"'), 'Switcher must render when enabled with 2 visible versions');
    assert.ok(filteredRootHtml.includes('?preview_version=v3_creative'));
    assert.ok(filteredRootHtml.includes('?preview_version=v2_diriyah_gate'));
    assert.equal(filteredRootHtml.includes('?preview_version=v1_original'), false, 'Hidden v1_original must NOT appear in switcher dropdown');

    // Hide the versions icon completely
    const hideSwitcherRes = await fetch(`${ctx.baseUrl}/api/admin/versions/switcher`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({ show_version_switcher: false, visible_theme_versions: ['v3_creative', 'v2_diriyah_gate', 'v1_original'] }),
    });
    assert.equal(hideSwitcherRes.status, 200);
    const hiddenRootHtml = await (await fetch(`${ctx.baseUrl}/`)).text();
    assert.equal(hiddenRootHtml.includes('floatingVersionSwitcher'), false, 'Versions icon must be completely hidden when show_version_switcher=false');
    // Direct ?preview_version= still works for owner previews from /admin
    const ownerDirectPreview = await (await fetch(`${ctx.baseUrl}/?preview_version=v1_original`)).text();
    assert.ok(ownerDirectPreview.includes('opening-view'), 'Owner direct preview link must still work when public switcher is hidden');
    assert.equal(ownerDirectPreview.includes('floatingVersionSwitcher'), false, 'Fallback switcher must also remain hidden when disabled');

    // Empty visible_theme_versions also hides switcher cleanly
    const emptyVisibleRes = await fetch(`${ctx.baseUrl}/api/admin/versions/switcher`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({ show_version_switcher: true, visible_theme_versions: [] }),
    });
    assert.equal(emptyVisibleRes.status, 200);
    const emptyVisibleHtml = await (await fetch(`${ctx.baseUrl}/`)).text();
    assert.equal(emptyVisibleHtml.includes('floatingVersionSwitcher'), false, 'Empty visible_theme_versions must hide switcher icon');

    // Restore all 3 visible versions
    const restoreRes = await fetch(`${ctx.baseUrl}/api/admin/versions/switcher`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({ show_version_switcher: true, visible_theme_versions: ['v3_creative', 'v2_diriyah_gate', 'v1_original'] }),
    });
    assert.equal(restoreRes.status, 200);
    const restoredHtml = await (await fetch(`${ctx.baseUrl}/`)).text();
    assert.ok(restoredHtml.includes('id="floatingVersionSwitcher"') && restoredHtml.includes('?preview_version=v1_original'));
  } finally {
    await ctx.close();
  }
});

test('18. Per-School Management Portal (/s/:slug/manage), Auto-Credentials, Owner CRUD, Footer Lock & Cross-Tenant Isolation (Express + Cloudflare Worker D1)', async () => {
  const ownerPassword = require('node:crypto').randomUUID();
  async function runPortalContractSuite(label, requestFn) {
    // 1. Login as Owner
    const ownerLoginRes = await requestFn('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: { username: 'Upgrade', password: ownerPassword },
    });
    assert.equal(ownerLoginRes.status, 200, `${label}: owner login must succeed`);
    const ownerCookie = extractCookie(ownerLoginRes);
    assert.ok(ownerCookie, `${label}: owner login must issue cookie`);
    const ownerLoginData = await ownerLoginRes.json();
    const ownerCsrf = ownerLoginData.csrfToken;
    assert.ok(ownerCsrf, `${label}: owner login must return csrfToken`);

    const ownerJsonHeaders = {
      'Content-Type': 'application/json',
      Cookie: ownerCookie,
      'X-CSRF-Token': ownerCsrf,
    };

    // 2. Create School A & School B -> auto-generated credentials, zero manager_password_hash leak
    const createARes = await requestFn('/api/admin/schools', {
      method: 'POST',
      headers: ownerJsonHeaders,
      body: {
        school_name: 'مدرسة الدرعية الأولى',
        teacher_name: 'أ. سارة التميمي',
        principal_name: 'أ. نورة السديري',
        slug: 'school-a',
      },
    });
    assert.equal(createARes.status, 201, `${label}: creating school-a must return 201`);
    const createAData = await createARes.json();
    assert.equal(JSON.stringify(createAData).includes('manager_password_hash'), false, `${label}: create response must never expose manager_password_hash`);
    assert.ok(createAData.generatedCredentials, `${label}: creating school must return generatedCredentials`);
    assert.equal(createAData.generatedCredentials.managePath, '/s/school-a/manage');
    assert.ok(createAData.generatedCredentials.username && createAData.generatedCredentials.username.length >= 3);
    assert.match(createAData.generatedCredentials.password, /^Jn-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/);
    assert.equal(createAData.school.manager_enabled, true);
    assert.equal(createAData.school.has_manager_credentials, true);
    assert.equal(createAData.school.manager_username, createAData.generatedCredentials.username);
    const schoolA = createAData.school;

    const createBRes = await requestFn('/api/admin/schools', {
      method: 'POST',
      headers: ownerJsonHeaders,
      body: {
        school_name: 'مدرسة الخزامى الثانية',
        teacher_name: 'أ. لمى العتيبي',
        principal_name: 'أ. ريم القحطاني',
        slug: 'school-b',
      },
    });
    assert.equal(createBRes.status, 201, `${label}: creating school-b must return 201`);
    const createBData = await createBRes.json();
    assert.equal(JSON.stringify(createBData).includes('manager_password_hash'), false);
    const schoolB = createBData.school;

    // 3. Credentials API: reject missing school (404), regenerate random, set custom, toggle enabled
    const missingCredRes = await requestFn('/api/admin/schools/999999/credentials', {
      method: 'POST',
      headers: ownerJsonHeaders,
      body: { mode: 'random' },
    });
    assert.equal(missingCredRes.status, 404, `${label}: credentials for missing school must return 404`);

    const randCredRes = await requestFn(`/api/admin/schools/${schoolA.id}/credentials`, {
      method: 'POST',
      headers: ownerJsonHeaders,
      body: { mode: 'random' },
    });
    assert.equal(randCredRes.status, 200, `${label}: random credential regeneration must return 200`);
    const randCredData = await randCredRes.json();
    assert.equal(JSON.stringify(randCredData).includes('manager_password_hash'), false);
    assert.equal(randCredData.credentials.managePath, '/s/school-a/manage');
    assert.match(randCredData.credentials.password, /^Jn-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/);
    const randomPassword = randCredData.credentials.password;

    const customUsername = 'school.a.mgr';
    const customPassword = 'Custom#Pass2026!';
    const customCredRes = await requestFn(`/api/admin/schools/${schoolA.id}/credentials`, {
      method: 'POST',
      headers: ownerJsonHeaders,
      body: { mode: 'custom', username: customUsername, password: customPassword, enabled: true },
    });
    assert.equal(customCredRes.status, 200, `${label}: custom credentials must return 200`);
    const customCredData = await customCredRes.json();
    assert.equal(JSON.stringify(customCredData).includes('manager_password_hash'), false);
    assert.equal(customCredData.school.manager_username, customUsername);
    assert.equal(customCredData.credentials.username, customUsername);

    // 4. Owner Reply CRUD (POST / PUT / DELETE) on School A + seed reply on School B
    const ownerAddARes = await requestFn('/api/admin/replies', {
      method: 'POST',
      headers: ownerJsonHeaders,
      body: {
        school_id: schoolA.id,
        name: 'طالبة من المالك',
        role: 'طالبة',
        message: 'مشاركة مضافة من لوحة المالك لتجربة الإضافة.',
        is_public: true,
        public_name: 'جود',
      },
    });
    assert.equal(ownerAddARes.status, 201, `${label}: owner POST /api/admin/replies must return 201`);
    const ownerReplyA = (await ownerAddARes.json()).reply;
    assert.ok(ownerReplyA && ownerReplyA.id);

    const ownerEditARes = await requestFn(`/api/admin/replies/${ownerReplyA.id}`, {
      method: 'PUT',
      headers: ownerJsonHeaders,
      body: {
        name: 'طالبة من المالك (معدّلة)',
        role: 'طالبة',
        message: 'تم تعديل المشاركة بنجاح من لوحة المالك.',
        is_public: false,
        public_name: 'جود المعدّلة',
      },
    });
    assert.equal(ownerEditARes.status, 200, `${label}: owner PUT /api/admin/replies/:id must return 200`);
    const ownerEditedA = (await ownerEditARes.json()).reply;
    assert.equal(Number(ownerEditedA.is_public), 0);

    const ownerDelARes = await requestFn(`/api/admin/replies/${ownerReplyA.id}`, {
      method: 'DELETE',
      headers: ownerJsonHeaders,
    });
    assert.equal(ownerDelARes.status, 200, `${label}: owner DELETE /api/admin/replies/:id must return 200`);

    const ownerAddBRes = await requestFn('/api/admin/replies', {
      method: 'POST',
      headers: ownerJsonHeaders,
      body: {
        school_id: schoolB.id,
        name: 'سرية مدرسة ب',
        role: 'معلمة',
        message: 'مشاركة خاصة بمدرسة ب فقط لا يجوز لمدرسة أ لمسها.',
        is_public: true,
      },
    });
    assert.equal(ownerAddBRes.status, 201);
    const schoolBReply = (await ownerAddBRes.json()).reply;
    assert.ok(schoolBReply && schoolBReply.id);

    // 5. Discreet footer lock + strict white-label isolation + strict CSP on /s/school-a/manage
    const rootHtml = await (await requestFn('/')).text();
    assert.equal(rootHtml.includes('school-manage-dot'), false, `${label}: root / must NOT render school-manage-dot`);
    assert.ok(rootHtml.includes('class="upgrade-owner-dot" href="/admin"'), `${label}: root / keeps owner dot`);

    const schoolAHtml = await (await requestFn('/s/school-a')).text();
    assert.ok(schoolAHtml.includes('class="school-manage-dot" href="/s/school-a/manage"'), `${label}: enabled tenant must render discreet footer lock`);
    assert.equal(schoolAHtml.toLowerCase().includes('upgrade'), false, `${label}: tenant /s/school-a must contain ZERO upgrade`);
    assert.equal(schoolAHtml.includes('/admin'), false, `${label}: tenant /s/school-a must contain ZERO /admin`);

    const managePageRes = await requestFn('/s/school-a/manage');
    assert.equal(managePageRes.status, 200, `${label}: GET /s/school-a/manage must return 200`);
    const manageCsp = managePageRes.headers.get('content-security-policy') || '';
    const scriptSrcDirective = (manageCsp.split(';').map((s) => s.trim()).find((d) => d.startsWith('script-src')) || '');
    assert.equal(scriptSrcDirective, "script-src 'self'", `${label}: manage portal script-src must be strictly 'self' (no unsafe-inline)`);
    assert.equal(managePageRes.headers.get('x-robots-tag'), 'noindex, nofollow');
    const manageHtml = await managePageRes.text();
    assert.ok(manageHtml.includes('مدرسة الدرعية الأولى'), `${label}: manage page must render school name`);
    assert.ok(manageHtml.includes('data-school-slug="school-a"'));
    assert.equal(manageHtml.toLowerCase().includes('upgrade'), false, `${label}: manage page must contain ZERO upgrade`);
    assert.equal(manageHtml.includes('/admin'), false, `${label}: manage page must contain ZERO /admin`);

    // Disabling hides footer lock; re-enabling restores it
    const toggleOffRes = await requestFn(`/api/admin/schools/${schoolA.id}/credentials`, {
      method: 'POST',
      headers: ownerJsonHeaders,
      body: { mode: 'toggle', enabled: false },
    });
    assert.equal(toggleOffRes.status, 200);
    const schoolADisabledHtml = await (await requestFn('/s/school-a')).text();
    assert.equal(schoolADisabledHtml.includes('school-manage-dot'), false, `${label}: disabled tenant must hide footer lock`);

    const toggleOnRes = await requestFn(`/api/admin/schools/${schoolA.id}/credentials`, {
      method: 'POST',
      headers: ownerJsonHeaders,
      body: { mode: 'toggle', enabled: true },
    });
    assert.equal(toggleOnRes.status, 200);

    // 6. School A Login, Session, CSRF, Reply CRUD, CSV Export, School Update & Change Password
    const unauthMeRes = await requestFn('/api/s/school-a/manage/me');
    assert.equal(unauthMeRes.status, 200);
    const unauthMeData = await unauthMeRes.json();
    assert.equal(unauthMeData.authenticated, false);
    assert.equal(JSON.stringify(unauthMeData).includes('manager_password_hash'), false);

    // Old random password rejected after custom password set
    const oldPassLoginRes = await requestFn('/api/s/school-a/manage/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: { username: customUsername, password: randomPassword },
    });
    assert.equal(oldPassLoginRes.status, 401, `${label}: replaced password must fail login with 401`);

    const schoolLoginRes = await requestFn('/api/s/school-a/manage/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: { username: customUsername, password: customPassword },
    });
    assert.equal(schoolLoginRes.status, 200, `${label}: valid school login must return 200`);
    const schoolSetCookie = schoolLoginRes.headers.get('set-cookie') || '';
    assert.ok(schoolSetCookie.includes('junaih_school_session='), `${label}: must set junaih_school_session cookie`);
    assert.ok(schoolSetCookie.includes('HttpOnly') && schoolSetCookie.includes('SameSite=Strict'));
    let schoolACookie = extractCookie(schoolLoginRes);
    const schoolLoginData = await schoolLoginRes.json();
    let schoolACsrf = schoolLoginData.csrfToken;
    assert.ok(schoolACsrf);
    assert.equal(JSON.stringify(schoolLoginData).includes('manager_password_hash'), false);

    const authMeRes = await requestFn('/api/s/school-a/manage/me', {
      headers: { Cookie: schoolACookie },
    });
    assert.equal(authMeRes.status, 200);
    const authMeData = await authMeRes.json();
    assert.equal(authMeData.authenticated, true);
    assert.ok(Array.isArray(authMeData.versions) && authMeData.versions.length === 3);
    assert.equal(JSON.stringify(authMeData).includes('manager_password_hash'), false);

    // CSRF protection on mutating endpoint
    const noCsrfRes = await requestFn('/api/s/school-a/manage/replies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: schoolACookie },
      body: { name: 'بدون رمز', role: 'طالبة', message: 'يجب رفض الطلب بدون CSRF.' },
    });
    assert.equal(noCsrfRes.status, 403, `${label}: missing CSRF must be rejected with 403`);

    // Add reply with formula-injection payload to test CSV escaping
    const addReplyRes = await requestFn('/api/s/school-a/manage/replies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: schoolACookie, 'X-CSRF-Token': schoolACsrf },
      body: {
        name: '=SUM(1,2)',
        role: 'طالبة',
        message: 'فخورة بمبادرة الجنيه الذهبي البنفسجي في مدرستنا.',
        is_public: true,
        public_name: 'طالبة أ',
      },
    });
    assert.equal(addReplyRes.status, 201, `${label}: school manager add reply must return 201`);
    const schoolAReply = (await addReplyRes.json()).reply;
    assert.ok(schoolAReply && schoolAReply.id);

    // List own replies only (must NOT leak school B)
    const listRepliesRes = await requestFn('/api/s/school-a/manage/replies', {
      headers: { Cookie: schoolACookie },
    });
    assert.equal(listRepliesRes.status, 200);
    const listRepliesData = await listRepliesRes.json();
    assert.equal(listRepliesData.total, 1);
    assert.equal(listRepliesData.replies.some((r) => r.id === schoolBReply.id), false);

    // Edit reply + 1-click toggle is_public
    const editReplyRes = await requestFn(`/api/s/school-a/manage/replies/${schoolAReply.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: schoolACookie, 'X-CSRF-Token': schoolACsrf },
      body: {
        name: '=SUM(1,2)',
        role: 'طالبة',
        message: 'فخورة بمبادرة الجنيه الذهبي البنفسجي — نص محدّث.',
        is_public: true,
        public_name: 'طالبة أ المميزة',
      },
    });
    assert.equal(editReplyRes.status, 200);

    const toggleReplyVisRes = await requestFn(`/api/s/school-a/manage/replies/${schoolAReply.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: schoolACookie, 'X-CSRF-Token': schoolACsrf },
      body: { is_public: false },
    });
    assert.equal(toggleReplyVisRes.status, 200);
    assert.equal(Number((await toggleReplyVisRes.json()).reply.is_public), 0);

    // Export CSV (UTF-8 BOM + escaped formula + school A only)
    const csvRes = await requestFn('/api/s/school-a/manage/replies/export.csv', {
      headers: { Cookie: schoolACookie },
    });
    assert.equal(csvRes.status, 200);
    const csvBytes = Buffer.from(await csvRes.arrayBuffer());
    assert.ok(
      csvBytes.length >= 3 && csvBytes[0] === 0xef && csvBytes[1] === 0xbb && csvBytes[2] === 0xbf,
      `${label}: CSV must start with UTF-8 BOM (EF BB BF)`
    );
    const csvText = csvBytes.toString('utf8');
    assert.ok(csvText.includes("'=SUM(1,2)"), `${label}: CSV must neutralize formula injection`);
    assert.equal(csvText.includes('سرية مدرسة ب'), false, `${label}: CSV must never include School B replies`);

    // Update own school identity + custom_config + custom_sections + theme_version (slug immutable)
    const updateSchoolRes = await requestFn('/api/s/school-a/manage/school', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: schoolACookie, 'X-CSRF-Token': schoolACsrf },
      body: {
        school_name: 'مدرسة الدرعية المتميزة',
        teacher_title: 'منسقة المبادرة',
        teacher_name: 'أ. سارة التميمي',
        principal_title: 'قائدة المدرسة',
        principal_name: 'أ. نورة السديري',
        slug: 'hijacked-slug',
        custom_config: {
          theme_version: 'v2_diriyah_gate',
          welcome_note: 'أهلاً بضيفات مدرسة الدرعية المتميزة',
          custom_sections: [
            { title: 'ركن الإبداع', badge: 'قسم مضاف', body: 'إبداعات طالباتنا في مبادرة الجنيه السعودي.', position: 'top' },
          ],
        },
      },
    });
    assert.equal(updateSchoolRes.status, 200, `${label}: school self-update must return 200`);
    const updatedSchool = (await updateSchoolRes.json()).school;
    assert.equal(updatedSchool.slug, 'school-a', `${label}: school self-update must ignore slug changes`);
    assert.equal(updatedSchool.school_name, 'مدرسة الدرعية المتميزة');
    assert.equal(updatedSchool.custom_config.theme_version, 'v2_diriyah_gate');
    assert.equal(updatedSchool.custom_config.custom_sections.length, 1);

    const updatedSchoolHtml = await (await requestFn('/s/school-a')).text();
    assert.ok(updatedSchoolHtml.includes('مدرسة الدرعية المتميزة'));
    assert.ok(updatedSchoolHtml.includes('ركن الإبداع'));
    assert.ok(updatedSchoolHtml.includes('data-theme-version="v2_diriyah_gate"'));
    assert.ok(updatedSchoolHtml.includes('class="school-manage-dot" href="/s/school-a/manage"'));

    // Impact summary endpoint
    const impactRes = await requestFn('/api/s/school-a/manage/impact', {
      headers: { Cookie: schoolACookie },
    });
    assert.equal(impactRes.status, 200);
    const impactData = await impactRes.json();
    assert.equal(typeof impactData.visits, 'number');

    // Delete own reply
    const delOwnReplyRes = await requestFn(`/api/s/school-a/manage/replies/${schoolAReply.id}`, {
      method: 'DELETE',
      headers: { Cookie: schoolACookie, 'X-CSRF-Token': schoolACsrf },
    });
    assert.equal(delOwnReplyRes.status, 200);

    // 7. STRICT CROSS-TENANT SECURITY (School A cookie vs School B endpoints & reply ID)
    const crossMeRes = await requestFn('/api/s/school-b/manage/me', {
      headers: { Cookie: schoolACookie },
    });
    assert.equal(crossMeRes.status, 401, `${label}: School A cookie must get 401 on /api/s/school-b/manage/me`);

    const crossRepliesRes = await requestFn('/api/s/school-b/manage/replies', {
      headers: { Cookie: schoolACookie },
    });
    assert.equal(crossRepliesRes.status, 401, `${label}: School A cookie must get 401 on /api/s/school-b/manage/replies`);

    const crossPutRes = await requestFn(`/api/s/school-a/manage/replies/${schoolBReply.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: schoolACookie, 'X-CSRF-Token': schoolACsrf },
      body: { is_public: false },
    });
    assert.equal(crossPutRes.status, 404, `${label}: School A must get 404 when PUTting School B reply ID`);

    const crossDelRes = await requestFn(`/api/s/school-a/manage/replies/${schoolBReply.id}`, {
      method: 'DELETE',
      headers: { Cookie: schoolACookie, 'X-CSRF-Token': schoolACsrf },
    });
    assert.equal(crossDelRes.status, 404, `${label}: School A must get 404 when DELETEing School B reply ID`);

    // 8. Change Password rotates session & invalidates old password
    const rotatedPassword = 'Rotated#SchoolA2026!';
    const chgPassRes = await requestFn('/api/s/school-a/manage/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: schoolACookie, 'X-CSRF-Token': schoolACsrf },
      body: { currentPassword: customPassword, newPassword: rotatedPassword },
    });
    assert.equal(chgPassRes.status, 200, `${label}: change-password must return 200`);
    const chgPassData = await chgPassRes.json();
    assert.ok(chgPassData.csrfToken);
    const oldSessionCookie = schoolACookie;
    schoolACookie = extractCookie(chgPassRes);
    schoolACsrf = chgPassData.csrfToken;
    assert.ok(schoolACookie && schoolACookie !== oldSessionCookie, `${label}: change-password must rotate session cookie`);

    const staleSessionRes = await requestFn('/api/s/school-a/manage/replies', {
      headers: { Cookie: oldSessionCookie },
    });
    assert.equal(staleSessionRes.status, 401, `${label}: old school session must be invalidated after password change`);

    const oldCustomLoginRes = await requestFn('/api/s/school-a/manage/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: { username: customUsername, password: customPassword },
    });
    assert.equal(oldCustomLoginRes.status, 401, `${label}: old password must fail after change-password`);

    // 9. Owner disables School A portal -> immediate 401 on active session & 403 on login
    const disableFinalRes = await requestFn(`/api/admin/schools/${schoolA.id}/credentials`, {
      method: 'POST',
      headers: ownerJsonHeaders,
      body: { mode: 'toggle', enabled: false },
    });
    assert.equal(disableFinalRes.status, 200);

    const revokedMeRes = await requestFn('/api/s/school-a/manage/me', {
      headers: { Cookie: schoolACookie },
    });
    assert.equal(revokedMeRes.status, 401, `${label}: disabling portal must immediately return 401 on active session /me`);

    const revokedRepliesRes = await requestFn('/api/s/school-a/manage/replies', {
      headers: { Cookie: schoolACookie },
    });
    assert.equal(revokedRepliesRes.status, 401, `${label}: disabling portal must immediately return 401 on active session /replies`);

    const blockedLoginRes = await requestFn('/api/s/school-a/manage/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: { username: customUsername, password: rotatedPassword },
    });
    assert.equal(blockedLoginRes.status, 403, `${label}: disabling portal must block login with 403`);

    // 10. Owner 3-level version-switcher visibility parity (site-only, all-sites, per-school) across Express & Cloudflare Worker D1
    // Default: both / and /s/school-b show switcher with all 3 versions
    const defSchoolBHtml = await (await requestFn('/s/school-b')).text();
    assert.ok(defSchoolBHtml.includes('id="floatingVersionSwitcher"'), `${label}: school shows switcher by default`);
    assert.ok(defSchoolBHtml.includes('/s/school-b?preview_version=v1_original'), `${label}: school switcher links to own slug`);
    assert.equal(defSchoolBHtml.toLowerCase().includes('upgrade'), false, `${label}: school switcher preserves white-label isolation`);

    // Level 1: Site-only subset does NOT hide school switcher
    const subSwRes = await requestFn('/api/admin/versions/switcher', {
      method: 'PUT',
      headers: ownerJsonHeaders,
      body: { show_version_switcher: true, visible_theme_versions: ['v3_creative'], scope: 'site' },
    });
    assert.equal(subSwRes.status, 200, `${label}: site-only switcher subset must return 200`);
    const subSwHtml = await (await requestFn('/')).text();
    assert.ok(subSwHtml.includes('id="floatingVersionSwitcher"'), `${label}: switcher renders on / when enabled`);
    assert.ok(subSwHtml.includes('?preview_version=v3_creative'), `${label}: selected version appears on /`);
    assert.equal(subSwHtml.includes('?preview_version=v1_original'), false, `${label}: unselected v1_original hidden on /`);
    const schoolBAfterSiteOnly = await (await requestFn('/s/school-b')).text();
    assert.ok(schoolBAfterSiteOnly.includes('/s/school-b?preview_version=v1_original'), `${label}: site-only update leaves schools untouched`);

    // Level 2: All-sites hide removes switcher from BOTH / and all schools
    const hideAllRes = await requestFn('/api/admin/versions/switcher', {
      method: 'PUT',
      headers: ownerJsonHeaders,
      body: { show_version_switcher: false, visible_theme_versions: ['v3_creative', 'v2_diriyah_gate', 'v1_original'], scope: 'all' },
    });
    assert.equal(hideAllRes.status, 200, `${label}: all-sites hide must return 200`);
    const hideRootHtml = await (await requestFn('/')).text();
    const hideSchoolBHtml = await (await requestFn('/s/school-b')).text();
    assert.equal(hideRootHtml.includes('floatingVersionSwitcher'), false, `${label}: / hidden after all-sites hide`);
    assert.equal(hideSchoolBHtml.includes('floatingVersionSwitcher'), false, `${label}: /s/school-b hidden after all-sites hide`);

    // Level 3: Per-school override enables switcher ONLY on School B with 2 versions while / stays hidden!
    const perSchoolRes = await requestFn(`/api/admin/versions/schools/${schoolB.id}/switcher`, {
      method: 'PUT',
      headers: ownerJsonHeaders,
      body: { show_version_switcher: true, visible_theme_versions: ['v3_creative', 'v2_diriyah_gate'] },
    });
    assert.equal(perSchoolRes.status, 200, `${label}: per-school switcher update must return 200`);
    const schoolBOnlyHtml = await (await requestFn('/s/school-b')).text();
    const rootStillHiddenHtml = await (await requestFn('/')).text();
    assert.ok(schoolBOnlyHtml.includes('id="floatingVersionSwitcher"'), `${label}: School B re-enabled independently`);
    assert.ok(schoolBOnlyHtml.includes('/s/school-b?preview_version=v2_diriyah_gate'), `${label}: School B shows v2`);
    assert.equal(schoolBOnlyHtml.includes('/s/school-b?preview_version=v1_original'), false, `${label}: School B hides v1`);
    assert.equal(rootStillHiddenHtml.includes('floatingVersionSwitcher'), false, `${label}: / stays hidden after per-school change`);
  }

  // Part A: Run full suite on Node Express
  const ctx = await startTestServer({ adminPassword: ownerPassword });
  try {
    await runPortalContractSuite('Express', (urlPath, opts = {}) =>
      fetch(`${ctx.baseUrl}${urlPath}`, {
        method: opts.method || 'GET',
        headers: opts.headers || {},
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      })
    );
  } finally {
    await ctx.close();
  }

  // Part B: Run identical full suite on Cloudflare Worker D1 runtime
  const { pathToFileURL } = require('node:url');
  const tmpWorkerDir = fs.mkdtempSync(path.join(os.tmpdir(), 'junaih-worker-portal-'));
  const sqlite = new DatabaseSync(':memory:');
  try {
    const workerViewsSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'worker-views.js'), 'utf8');
    const workerSrc = fs
      .readFileSync(path.join(__dirname, '..', 'src', 'worker.js'), 'utf8')
      .replace("from './worker-views.js';", "from './worker-views.mjs';");
    fs.writeFileSync(path.join(tmpWorkerDir, 'worker-views.mjs'), workerViewsSrc, 'utf8');
    fs.writeFileSync(path.join(tmpWorkerDir, 'worker.mjs'), workerSrc, 'utf8');
    const { default: worker } = await import(pathToFileURL(path.join(tmpWorkerDir, 'worker.mjs')).href);

    sqlite.exec('PRAGMA foreign_keys = ON;');
    for (const migFile of [
      '0001_init.sql',
      '0002_reply_images.sql',
      '0003_login_attempts.sql',
      '0004_showcase_demo_replies.sql',
      '0005_school_logo_and_impact.sql',
      '0006_custom_role_titles.sql',
      '0007_school_customizations_and_visits.sql',
      '0008_impact_measurement_and_privacy.sql',
      '0009_school_manager_portal.sql',
      '0010_reply_moderation.sql',
    ]) {
      sqlite.exec(fs.readFileSync(path.join(__dirname, '..', 'migrations', migFile), 'utf8'));
    }

    function createD1Mock(rawDb) {
      function makeStmt(sql, params = []) {
        return {
          bind(...args) {
            return makeStmt(sql, args);
          },
          async first() {
            const row = rawDb.prepare(sql).get(...params);
            return row ? { ...row } : null;
          },
          async all() {
            const rows = rawDb.prepare(sql).all(...params);
            return { results: rows.map((r) => ({ ...r })) };
          },
          async run() {
            const info = rawDb.prepare(sql).run(...params);
            return {
              success: true,
              meta: {
                changes: Number(info.changes || 0),
                last_row_id: Number(info.lastInsertRowid || 0),
              },
            };
          },
        };
      }
      return {
        prepare(sql) {
          return makeStmt(sql);
        },
        async batch(stmts) {
          const out = [];
          rawDb.exec('BEGIN');
          try {
            for (const st of stmts) {
              out.push(await st.run());
            }
            rawDb.exec('COMMIT');
          } catch (err) {
            rawDb.exec('ROLLBACK');
            throw err;
          }
          return out;
        },
      };
    }

    const workerEnv = {
      DB: createD1Mock(sqlite),
      ADMIN_USERNAME: 'Upgrade',
      ADMIN_PASSWORD: ownerPassword,
      NODE_ENV: 'production',
    };

    await runPortalContractSuite('WorkerD1', (urlPath, opts = {}) => {
      const req = new Request(`https://junaih.school-domain.test${urlPath}`, {
        method: opts.method || 'GET',
        headers: opts.headers || {},
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      });
      return worker.fetch(req, workerEnv);
    });
  } finally {
    sqlite.close();
    fs.rmSync(tmpWorkerDir, { recursive: true, force: true });
  }
});

test('19. V1 floating switcher visibility, public & per-school reply moderation queue, QR encoder & responses search (Express + Worker D1)', async () => {
  const ownerPassword = require('node:crypto').randomUUID();
  const qrMod = require('../public/shared/qr.js');
  for (const sampleUrl of [
    'https://junaih.upgrade-nafes.top/',
    'https://junaih.upgrade-nafes.top/s/modern-academy-alwadi',
  ]) {
    const { size, matrix: m } = qrMod.buildQrMatrix(sampleUrl);
    const copy1 = [m[8][0], m[8][1], m[8][2], m[8][3], m[8][4], m[8][5], m[8][7], m[8][8], m[7][8], m[5][8], m[4][8], m[3][8], m[2][8], m[1][8], m[0][8]].join('');
    const copy2 = [m[size - 1][8], m[size - 2][8], m[size - 3][8], m[size - 4][8], m[size - 5][8], m[size - 6][8], m[size - 7][8], m[8][size - 8], m[8][size - 7], m[8][size - 6], m[8][size - 5], m[8][size - 4], m[8][size - 3], m[8][size - 2], m[8][size - 1]].join('');
    assert.equal(copy1, copy2, 'ISO 18004 format info copy 1 and copy 2 must match bit-for-bit');
    assert.equal(m[size - 8][8], 1, 'Dark module must be 1');
  }

  async function runModerationAndSwitcherSuite(label, call) {
    // 1. V1 preview renders floating switcher at z-index:12500 without entrance-active hiding and without audio-toggle collision
    const v1Res = await call('/?preview_version=v1_original');
    assert.equal(v1Res.status, 200, `${label}: V1 preview should return 200`);
    const v1Html = await v1Res.text();
    assert.ok(v1Html.includes('id="floatingVersionSwitcher"'), `${label}: V1 must include floating version switcher`);
    assert.ok(v1Html.includes('z-index:12500'), `${label}: floating switcher must sit at z-index:12500`);
    assert.equal(
      v1Html.includes('body.entrance-active .fv-switcher{display:none!important}'),
      false,
      `${label}: floating switcher must NOT be hidden on opening screens`
    );
    assert.ok(
      v1Html.includes('.audio-toggle{position:fixed;right:16px;left:auto;bottom:16px;'),
      `${label}: V1 audio-toggle must sit on opposite bottom corner (right:16px;left:auto)`
    );

    // 2. Responses page includes instant search input
    const respPage = await call('/responses');
    assert.equal(respPage.status, 200, `${label}: /responses should return 200`);
    const respHtml = await respPage.text();
    assert.ok(respHtml.includes('id="repliesSearchInput"'), `${label}: /responses must include instant search input`);

    // A certificate name is private by default, including with a stale or malformed flag.
    const schoolPath = '/api/s/modern-academy-alwadi/replies';
    const visitor = { name: 'اسم الشهادة الخاص', role: 'طالبة', message: 'اختبار خصوصية المشاركة' };
    for (const flag of [{}, { is_public: false }, { is_public: 'false' }]) {
      const res = await call(schoolPath, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: { ...visitor, ...flag } });
      assert.equal(res.status, 201);
      assert.equal((await res.json()).reply.is_public, 0);
    }
    assert.equal((await (await call(schoolPath)).json()).replies.length, 0);
    const optIn = await call(schoolPath, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: { ...visitor, is_public: true } });
    assert.equal(optIn.status, 201);
    const publicRows = (await (await call(schoolPath)).json()).replies;
    assert.equal(publicRows.length, 1);
    assert.equal(publicRows[0].name, 'مشاركة مدرسية');
    assert.equal(JSON.stringify(publicRows).includes(visitor.name), false);

    // 3. Login as Owner
    const ownerLoginRes = await call('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: { username: 'Upgrade', password: ownerPassword },
    });
    assert.equal(ownerLoginRes.status, 200);
    const ownerCookie = ownerLoginRes.headers.get('set-cookie').split(';')[0];
    const ownerCsrf = (await ownerLoginRes.json()).csrfToken;
    const ownerHeaders = { 'Content-Type': 'application/json', Cookie: ownerCookie, 'X-CSRF-Token': ownerCsrf };

    // 4. Submit 2 public replies on / -> both held pending, invisible on GET /api/replies
    const r1Res = await call('/api/replies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: { name: 'سارة المعلّقة ١', is_public: true, public_name: 'سارة المعلّقة ١', role: 'طالبة', message: 'بصمة وطنية بانتظار الاعتماد' },
    });
    assert.equal(r1Res.status, 201);
    const r1 = await r1Res.json();
    assert.equal(r1.pendingApproval, true);
    assert.equal(r1.reply.moderation_status, 'pending');

    const r2Res = await call('/api/replies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: { name: 'نورة المعلّقة ٢', is_public: true, public_name: 'نورة المعلّقة ٢', role: 'معلمة', message: 'مشاركة ثانية للموافقة الجماعية' },
    });
    assert.equal(r2Res.status, 201);
    const r2 = await r2Res.json();
    assert.equal(r2.pendingApproval, true);

    const publicListBefore = (await (await call('/api/replies')).json()).replies;
    assert.equal(publicListBefore.length, 12, `${label}: pending showcase replies must stay hidden from public`);

    // Stats and admin pending filter reflect both pending replies
    const statsPending = await (await call('/api/admin/stats', { headers: { Cookie: ownerCookie } })).json();
    assert.equal(statsPending.pendingReplies, 2);

    const pendingQueue = await (
      await call('/api/admin/replies?school_id=showcase&status=pending', { headers: { Cookie: ownerCookie } })
    ).json();
    assert.equal(pendingQueue.total, 2);
    assert.equal(pendingQueue.pendingCount, 2);

    // Reject r1 -> still hidden from public, pending drops to 1
    const rejRes = await call(`/api/admin/replies/${r1.reply.id}/moderate`, {
      method: 'POST',
      headers: ownerHeaders,
      body: { status: 'rejected' },
    });
    assert.equal(rejRes.status, 200);
    assert.equal((await rejRes.json()).totalPendingCount, 1);
    assert.equal((await (await call('/api/replies')).json()).replies.length, 12);

    // Approve all remaining showcase pending (r2) -> public count becomes 13 with r2 visible
    const approveAllRes = await call('/api/admin/replies/approve-all', {
      method: 'POST',
      headers: ownerHeaders,
      body: { school_id: 'showcase' },
    });
    assert.equal(approveAllRes.status, 200);
    const approveAllJson = await approveAllRes.json();
    assert.equal(approveAllJson.approvedCount, 1);
    assert.equal(approveAllJson.totalPendingCount, 0);

    const publicListAfter = (await (await call('/api/replies')).json()).replies;
    assert.equal(publicListAfter.length, 13);
    assert.equal(publicListAfter[0].name, 'نورة المعلّقة ٢');
    assert.equal(publicListAfter.some((r) => r.name === 'سارة المعلّقة ١'), false);

    // 5. Per-school optional require_reply_approval=true + School Portal moderation + cross-tenant isolation
    const schARes = await call('/api/admin/schools', {
      method: 'POST',
      headers: ownerHeaders,
      body: {
        school_name: 'ثانوية المراجعة',
        teacher_name: 'أ. ريم',
        principal_name: 'أ. منى',
        slug: 'review-school-a',
        custom_config: { require_reply_approval: true },
      },
    });
    assert.equal(schARes.status, 201);
    const schA = await schARes.json();

    const schBRes = await call('/api/admin/schools', {
      method: 'POST',
      headers: ownerHeaders,
      body: {
        school_name: 'مدرسة أخرى',
        teacher_name: 'أ. سلمى',
        principal_name: 'أ. نوال',
        slug: 'review-school-b',
      },
    });
    assert.equal(schBRes.status, 201);
    const schB = await schBRes.json();

    // Visitor submits reply to review-school-a -> held pending
    const schReplyRes = await call('/api/s/review-school-a/replies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: { name: 'دانة', is_public: true, public_name: 'دانة', role: 'طالبة', message: 'تحتاج اعتماد إدارة المدرسة' },
    });
    assert.equal(schReplyRes.status, 201);
    const schReply = await schReplyRes.json();
    assert.equal(schReply.pendingApproval, true);
    assert.equal((await (await call('/api/s/review-school-a/replies')).json()).replies.length, 0);

    // Login as School B -> cannot moderate School A's reply (404)
    const loginB = await call('/api/s/review-school-b/manage/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: { username: schB.generatedCredentials.username, password: schB.generatedCredentials.password },
    });
    assert.equal(loginB.status, 200);
    const cookieB = loginB.headers.get('set-cookie').split(';')[0];
    const csrfB = (await loginB.json()).csrfToken;
    const crossMod = await call(`/api/s/review-school-b/manage/replies/${schReply.reply.id}/moderate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB, 'X-CSRF-Token': csrfB },
      body: { status: 'approved' },
    });
    assert.equal(crossMod.status, 404, `${label}: School B must not moderate School A replies`);

    // Login as School A -> approves its own pending reply -> appears publicly
    const loginA = await call('/api/s/review-school-a/manage/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: { username: schA.generatedCredentials.username, password: schA.generatedCredentials.password },
    });
    assert.equal(loginA.status, 200);
    const cookieA = loginA.headers.get('set-cookie').split(';')[0];
    const csrfA = (await loginA.json()).csrfToken;

    const listPendingA = await (
      await call('/api/s/review-school-a/manage/replies?status=pending', { headers: { Cookie: cookieA } })
    ).json();
    assert.equal(listPendingA.pendingCount, 1);
    assert.equal(listPendingA.replies.length, 1);

    const modA = await call(`/api/s/review-school-a/manage/replies/${schReply.reply.id}/moderate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA, 'X-CSRF-Token': csrfA },
      body: { status: 'approved' },
    });
    assert.equal(modA.status, 200);
    assert.equal((await modA.json()).pendingCount, 0);

    const pubA = (await (await call('/api/s/review-school-a/replies')).json()).replies;
    assert.equal(pubA.length, 1);
    assert.equal(pubA[0].name, 'دانة');
  }

  // Express run
  const ctx = await startTestServer({ adminPassword: ownerPassword });
  try {
    const qrAssetRes = await fetch(`${ctx.baseUrl}/shared/qr.js`);
    assert.equal(qrAssetRes.status, 200);
    assert.ok((await qrAssetRes.text()).includes('JunaihQR'));

    await runModerationAndSwitcherSuite('Express', (urlPath, opts = {}) =>
      fetch(`${ctx.baseUrl}${urlPath}`, {
        method: opts.method || 'GET',
        headers: opts.headers || {},
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      })
    );
  } finally {
    await ctx.close();
  }

  // Worker D1 run
  const { pathToFileURL } = require('node:url');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'junaih-worker-mod-'));
  const sqlite = new DatabaseSync(':memory:');
  try {
    const workerViewsSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'worker-views.js'), 'utf8');
    const workerSrc = fs
      .readFileSync(path.join(__dirname, '..', 'src', 'worker.js'), 'utf8')
      .replace("from './worker-views.js';", "from './worker-views.mjs';");
    fs.writeFileSync(path.join(tmpDir, 'worker-views.mjs'), workerViewsSrc, 'utf8');
    fs.writeFileSync(path.join(tmpDir, 'worker.mjs'), workerSrc, 'utf8');
    const { default: worker } = await import(pathToFileURL(path.join(tmpDir, 'worker.mjs')).href);

    sqlite.exec('PRAGMA foreign_keys = ON;');
    for (const migFile of [
      '0001_init.sql',
      '0002_reply_images.sql',
      '0003_login_attempts.sql',
      '0004_showcase_demo_replies.sql',
      '0005_school_logo_and_impact.sql',
      '0006_custom_role_titles.sql',
      '0007_school_customizations_and_visits.sql',
      '0008_impact_measurement_and_privacy.sql',
      '0009_school_manager_portal.sql',
      '0010_reply_moderation.sql',
    ]) {
      sqlite.exec(fs.readFileSync(path.join(__dirname, '..', 'migrations', migFile), 'utf8'));
    }

    function createD1(rawDb) {
      function makeStmt(sql, params = []) {
        return {
          bind(...args) { return makeStmt(sql, args); },
          async first() { const row = rawDb.prepare(sql).get(...params); return row ? { ...row } : null; },
          async all() { return { results: rawDb.prepare(sql).all(...params).map((r) => ({ ...r })) }; },
          async run() {
            const info = rawDb.prepare(sql).run(...params);
            return { success: true, meta: { changes: Number(info.changes || 0), last_row_id: Number(info.lastInsertRowid || 0) } };
          },
        };
      }
      return {
        prepare(sql) { return makeStmt(sql); },
        async batch(stmts) {
          const out = [];
          rawDb.exec('BEGIN');
          try {
            for (const st of stmts) out.push(await st.run());
            rawDb.exec('COMMIT');
          } catch (err) {
            rawDb.exec('ROLLBACK');
            throw err;
          }
          return out;
        },
      };
    }

    const workerEnv = {
      DB: createD1(sqlite),
      ADMIN_USERNAME: 'Upgrade',
      ADMIN_PASSWORD: ownerPassword,
      NODE_ENV: 'production',
    };

    await runModerationAndSwitcherSuite('WorkerD1', (urlPath, opts = {}) =>
      worker.fetch(
        new Request(`https://junaih.school-domain.test${urlPath}`, {
          method: opts.method || 'GET',
          headers: opts.headers || {},
          body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        }),
        workerEnv
      )
    );
  } finally {
    sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('20. V3 Unified Royal Photographic & Interactive Flagship: WebGL2 coins, inline #stations games, royal plum/gold palette, CSP safety, zero emojis/bullets', async () => {
  // 1. Static asset CSP & Lottie structural verification on disk
  for (const jsRelPath of [
    'public/vendor/lottie_svg.min.js',
    'public/heritage/coin-3d-engine.js',
    'public/heritage/coin-webgl-engine.js',
  ]) {
    const jsSrc = fs.readFileSync(path.join(__dirname, '..', jsRelPath), 'utf8');
    assert.ok(jsSrc.length > 500, `${jsRelPath} must be non-empty`);
    assert.equal(jsSrc.includes('eval('), false, `${jsRelPath} must contain zero eval( calls for strict CSP`);
    assert.equal(jsSrc.includes('new Function('), false, `${jsRelPath} must contain zero new Function( calls`);
  }

  function countLottieStringExpressions(node) {
    if (!node || typeof node !== 'object') return 0;
    if (Array.isArray(node)) {
      return node.reduce((sum, item) => sum + countLottieStringExpressions(item), 0);
    }
    let count = 0;
    for (const [key, val] of Object.entries(node)) {
      if (key === 'x' && typeof val === 'string') {
        count += 1;
      } else {
        count += countLottieStringExpressions(val);
      }
    }
    return count;
  }

  for (const lottieRelPath of [
    'public/lottie/coin-royal-halo.json',
    'public/lottie/royal-celebration.json',
    'public/lottie/scroll-crest.json',
  ]) {
    const raw = fs.readFileSync(path.join(__dirname, '..', lottieRelPath), 'utf8');
    const parsed = JSON.parse(raw);
    assert.ok(typeof parsed.v === 'string' && parsed.v.length > 0, `${lottieRelPath} must have Bodymovin version`);
    assert.ok(Number(parsed.fr) > 0, `${lottieRelPath} must have positive framerate`);
    assert.ok(Array.isArray(parsed.layers) && parsed.layers.length > 0, `${lottieRelPath} must have layers`);
    assert.equal(
      countLottieStringExpressions(parsed),
      0,
      `${lottieRelPath} must contain zero Bodymovin "x" string expressions`
    );
  }

  // 2. HTTP 200 + MIME verification for all 11 new assets, plus V3 Flagship & legacy token checks
  const ctx = await startTestServer();
  try {
    const assetChecks = [
      ['/vendor/lottie_svg.min.js', /javascript/i],
      ['/vendor/gsap.min.js', /javascript/i],
      ['/vendor/ScrollTrigger.min.js', /javascript/i],
      ['/heritage/coin-3d-engine.js', /javascript/i],
      ['/heritage/coin-webgl-engine.js', /javascript/i],
      ['/heritage/royal-atmosphere-webgl.js', /javascript/i],
      ['/heritage/diriyah-living-panorama.jpg', /image\/jpeg/i],
      ['/heritage/bg-loop-diriyah-gold.mp4', /video\/mp4/i],
      ['/heritage/bg-loop-salwa-clouds.mp4', /video\/mp4/i],
      ['/heritage/bg-loop-lavender-breeze.mp4', /video\/mp4/i],
      ['/lottie/coin-royal-halo.json', /application\/json/i],
      ['/lottie/royal-celebration.json', /application\/json/i],
      ['/lottie/scroll-crest.json', /application\/json/i],
      ['/heritage/v8-opening-sunlit-diriyah.jpg', /image\/jpeg/i],
      ['/heritage/v8-idea-salwa-panorama.jpg', /image\/jpeg/i],
      ['/heritage/v8-museum-sunlit-hall.jpg', /image\/jpeg/i],
      ['/heritage/v8-story-diriyah-vision.jpg', /image\/jpeg/i],
      ['/heritage/v9-theater-diriyah-evening.jpg', /image\/jpeg/i],
      ['/heritage/v9-stations-royal-treasury.jpg', /image\/jpeg/i],
    ];

    for (const [assetPath, mimeRe] of assetChecks) {
      const res = await fetch(`${ctx.baseUrl}${assetPath}`);
      assert.equal(res.status, 200, `Expected 200 OK for ${assetPath}`);
      const ctype = res.headers.get('content-type') || '';
      assert.match(ctype, mimeRe, `Expected MIME matching ${mimeRe} for ${assetPath}, got ${ctype}`);
      const buf = await res.arrayBuffer();
      assert.ok(buf.byteLength > 100, `Expected non-empty payload for ${assetPath}`);
    }

    // V3 Flagship rendered output checks on showcase (/) and white-label tenant (/s/modern-academy-alwadi)
    for (const v3Url of ['/', '/s/modern-academy-alwadi']) {
      const res = await fetch(`${ctx.baseUrl}${v3Url}`);
      assert.equal(res.status, 200, `${v3Url} must return 200`);
      const html = await res.text();
      const lower = html.toLowerCase();

      assert.ok(html.includes('data-theme-version="v3_creative"'), `${v3Url} must render v3_creative`);
      assert.ok(
        lower.includes('#1e0f38') && lower.includes('#f5d88e'),
        `${v3Url} must use unified royal plum & gold palette (#1E0F38 / #F5D88E)`
      );
      assert.equal(
        lower.includes('#f7efe2'),
        false,
        `${v3Url} V3 must not contain legacy flat beige #F7EFE2`
      );
      assert.equal(
        lower.includes('#09050f'),
        false,
        `${v3Url} V3 must not contain stark obsidian black #09050F`
      );
      assert.ok(html.includes('/vendor/gsap.min.js'), `${v3Url} must load self-hosted gsap.min.js`);
      assert.ok(html.includes('/vendor/ScrollTrigger.min.js'), `${v3Url} must load self-hosted ScrollTrigger.min.js`);
      assert.ok(html.includes('/heritage/coin-webgl-engine.js'), `${v3Url} must load WebGL2 coin-webgl-engine.js`);
      assert.ok(html.includes('/heritage/royal-atmosphere-webgl.js'), `${v3Url} must load WebGL2 royal-atmosphere-webgl.js`);
      assert.ok(html.includes('bg-loop-diriyah-gold.mp4'), `${v3Url} must mount bg-loop-diriyah-gold.mp4 ambient cinema video`);
      assert.ok(html.includes('bg-loop-salwa-clouds.mp4'), `${v3Url} must mount bg-loop-salwa-clouds.mp4 ambient cinema video`);
      assert.ok(html.includes('bg-loop-lavender-breeze.mp4'), `${v3Url} must mount bg-loop-lavender-breeze.mp4 ambient cinema video`);
      assert.ok(html.includes('data-webgl-coin'), `${v3Url} must mount real 3D WebGL2 coins (data-webgl-coin)`);
      const stationsMatch = html.match(/<section\b[^>]*id="stations"[^>]*>[\s\S]*?<\/section>/i);
      assert.ok(stationsMatch, `${v3Url} must render #stations section`);
      assert.ok(
        stationsMatch[0].includes('ميزان ٨ غرامات') && stationsMatch[0].includes('ذاكرة الدرعية'),
        `${v3Url} #stations must host the live interactive games directly inline`
      );
      assert.ok(html.includes('v8-opening-sunlit-diriyah.jpg'), `${v3Url} must reference v8-opening-sunlit-diriyah.jpg`);
      assert.ok(html.includes('v8-idea-salwa-panorama.jpg'), `${v3Url} must reference v8-idea-salwa-panorama.jpg`);
      assert.ok(html.includes('v8-museum-sunlit-hall.jpg'), `${v3Url} must reference v8-museum-sunlit-hall.jpg`);
      assert.ok(html.includes('v8-story-diriyah-vision.jpg'), `${v3Url} must reference v8-story-diriyah-vision.jpg`);
      assert.ok(html.includes('v9-theater-diriyah-evening.jpg'), `${v3Url} must reference v9-theater-diriyah-evening.jpg`);
      assert.ok(html.includes('scene-bg-layer'), `${v3Url} must include live photographic .scene-bg-layer`);
      assert.ok(html.includes('backdrop-filter'), `${v3Url} must apply smoked Obsidian crystal backdrop-filter styling`);
      assert.ok(html.includes('entranceLottieHalo'), `${v3Url} must include #entranceLottieHalo`);
      assert.ok(html.includes('living-opening-gate'), `${v3Url} must render full-viewport .living-opening-gate curiosity canvas`);
      assert.ok(html.includes('openingShaderCanvas'), `${v3Url} must include live WebGL2 #openingShaderCanvas`);
      assert.ok(html.includes('ambientSilkCanvas'), `${v3Url} must include live WebGL2 #ambientSilkCanvas`);
      assert.ok(html.includes('beam-card'), `${v3Url} must include animated conic light-beam .beam-card accents`);
      assert.ok(html.includes('diriyahSvgDivider'), `${v3Url} must include animated SVG #diriyahSvgDivider`);
      assert.ok(html.includes('replayOpeningNavBtn'), `${v3Url} must include navbar opening replay #replayOpeningNavBtn`);
      assert.ok(html.includes('diriyah-living-panorama.jpg'), `${v3Url} must showcase diriyah-living-panorama.jpg`);
      assert.ok(html.includes('bg-opening-courtyard.webp'), `${v3Url} must preserve beloved V1 Diriyah courtyard backdrop`);
      assert.ok(html.includes('lavender-camel.webp'), `${v3Url} must preserve iconic V1 lavender-camel backdrop`);
      assert.ok(html.includes('arch-watermark'), `${v3Url} must include subtle heritage .arch-watermark numerals`);
      assert.ok(html.includes('royal-bento-grid'), `${v3Url} must include structured .royal-bento-grid`);
      assert.ok(html.includes('stories-carousel-track'), `${v3Url} must include horizontal swipe .stories-carousel-track`);
      assert.ok(html.includes('family=Tajawal') && html.includes('family=Amiri'), `${v3Url} must load beloved Amiri + Tajawal Arabic fonts`);
      assert.equal(lower.includes('#0c0a14'), false, `${v3Url} must not use pitch-black #0C0A14 dark mode`);
      assert.ok(html.includes('scale-scenario-pills'), `${v3Url} must include clean 3-pill .scale-scenario-pills balance studio`);
      assert.ok(html.includes('museumSunSlider'), `${v3Url} must include live Diriyah sunlight angle #museumSunSlider`);
      assert.ok(html.includes('--cert-rx'), `${v3Url} must include 3D holographic tilt certificate styling`);
      assert.ok(html.includes('royal-timeline-rail'), `${v3Url} must include .royal-timeline-rail`);
      assert.ok(html.includes('liveCertPreview'), `${v3Url} must include #liveCertPreview`);
      assert.ok(html.includes('participationCelebrateLottie'), `${v3Url} must include #participationCelebrateLottie`);
      assert.equal(html.includes('entranceScrollLottie'), false, `${v3Url} must not contain orphaned #entranceScrollLottie`);
      assert.equal(html.includes('stationsCrestLottie'), false, `${v3Url} must not contain orphaned #stationsCrestLottie`);
      assert.ok(html.includes('select-wrap'), `${v3Url} must wrap <select> controls in .select-wrap`);
      assert.ok(html.includes('select::picker-icon'), `${v3Url} must hide native select::picker-icon for Chromium 135+`);
      const v3VisibleText = html
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&bull;|&#8226;|&#x2022;/gi, '•');
      const v3HtmlNoStyles = html
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/&bull;|&#8226;|&#x2022;/gi, '•');
      const bulletAdjacentToNumeralRe = /(?:[٠-٩0-9](?:هـ)?\s*•|•\s*[٠-٩0-9])/;
      const bulletAdjacentToArabicNumeralRe = /(?:[٠-٩](?:هـ)?\s*•|•\s*[٠-٩])/;
      assert.equal(
        bulletAdjacentToNumeralRe.test(v3VisibleText),
        false,
        `${v3Url} visible text must not place bullet • adjacent to numerals (prevents ١٨٠/٢٤٠/٨٠ misreading)`
      );
      assert.equal(
        bulletAdjacentToArabicNumeralRe.test(v3HtmlNoStyles),
        false,
        `${v3Url} markup/scripts must not place bullet • adjacent to Arabic numerals`
      );
      const forbiddenV3Emojis = ['💜', '✨', '⚖️', '🏆', '📜', '🃏', '🧩', '🔍'];
      for (const emoji of forbiddenV3Emojis) {
        assert.equal(
          html.includes(emoji),
          false,
          `${v3Url} V3 Royal Obsidian Vault HTML must contain zero Unicode emoji (${emoji})`
        );
      }
      assert.ok(
        html.includes('body[data-theme-version="v3_creative"] .fv-fab{height:36px;min-height:36px;padding:0 13px;font-size:12px;background:rgba(24,11,44,.76);backdrop-filter:blur(16px)'),
        `${v3Url} must include slim V3 royal plum capsule floating switcher styling`
      );
      assert.ok(
        html.includes('body[data-theme-version="v3_creative"] .fv-fab{height:36px;min-height:36px;padding:0 11px;font-size:11.5px'),
        `${v3Url} must include compact mobile V3 .fv-fab styling at max-width:768px`
      );

      if (v3Url === '/') {
        assert.ok(
          html.includes('body[data-theme-version="v3_creative"] .top-identity-bar.is-preview-bar{background:rgba(26,12,50,.88)!important;backdrop-filter:blur(16px)'),
          '/ must include V3 royal plum frosted preview bar styling'
        );
        assert.ok(
          html.includes('body[data-theme-version="v3_creative"] .upgrade-order-card{background:linear-gradient(135deg,rgba(45,22,82,.92),rgba(24,11,46,.95))'),
          '/ must include V3 royal plum & gold VIP branding footer styling'
        );
        assert.ok(
          html.includes('class="upgrade-copyright-row"') &&
            html.includes('body[data-theme-version="v3_creative"] .upgrade-owner-dot{position:static'),
          '/ must integrate .upgrade-owner-dot harmoniously beside .upgrade-copyright on V3'
        );
      } else {
        assert.equal(lower.includes('upgrade'), false, `${v3Url} must remain 100% white-label (zero upgrade)`);
        assert.equal(html.includes('/admin'), false, `${v3Url} must contain zero /admin references`);
        assert.ok(
          html.includes('body[data-theme-version="v3_creative"] .school-manage-dot{color:rgba(245,216,142,.52)'),
          `${v3Url} must include V3 royal plum gold school-manage-dot styling`
        );
      }
    }

    // Legacy removed tokens must stay absent across ALL 3 versions on both / and /s/modern-academy-alwadi
    const forbiddenLegacyTokens = [
      'schoolPreviewToggle',
      'schoolPreviewDrawer',
      'preludeAudioBtn',
      'data-audio-slot',
    ];
    for (const basePath of ['/', '/s/modern-academy-alwadi']) {
      for (const ver of ['v3_creative', 'v2_diriyah_gate', 'v1_original']) {
        const res = await fetch(`${ctx.baseUrl}${basePath}?preview_version=${ver}`);
        assert.equal(res.status, 200, `${basePath}?preview_version=${ver} must return 200`);
        const html = await res.text();
        for (const token of forbiddenLegacyTokens) {
          assert.equal(
            html.includes(token),
            false,
            `${basePath}?preview_version=${ver} must not contain removed token ${token}`
          );
        }
      }
    }
  } finally {
    await ctx.close();
  }
});
