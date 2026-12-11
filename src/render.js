'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { escapeHtml } = require('./security');
const { isSafeHttpUrl, sanitizeWhatsAppNumber, parseCustomConfig, ALLOWED_THEME_VERSIONS, normalizeThemeVersion } = require('./validation');

const viewsDir = path.join(__dirname, '..', 'views');

const initiativeTemplate = fs.readFileSync(path.join(viewsDir, 'initiative.html'), 'utf8');
const initiativeV1Template = fs.readFileSync(path.join(viewsDir, 'versions', 'v1_original.html'), 'utf8');
const initiativeV2GateTemplate = fs.readFileSync(path.join(viewsDir, 'versions', 'v2_diriyah_gate.html'), 'utf8');
const responsesTemplate = fs.readFileSync(path.join(viewsDir, 'responses.html'), 'utf8');
const quizTemplate = fs.readFileSync(path.join(viewsDir, 'quiz.html'), 'utf8');
const notFoundTemplate = fs.readFileSync(path.join(viewsDir, '404.html'), 'utf8');
const schoolManageTemplatePath = path.join(viewsDir, 'school-manage.html');
let cachedSchoolManageTemplate = null;

function getSchoolManageTemplate() {
  if (cachedSchoolManageTemplate !== null) return cachedSchoolManageTemplate;
  if (fs.existsSync(schoolManageTemplatePath)) {
    cachedSchoolManageTemplate = fs.readFileSync(schoolManageTemplatePath, 'utf8');
    return cachedSchoolManageTemplate;
  }
  return (
    '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="robots" content="noindex,nofollow">' +
    '<title>لوحة إدارة المدرسة — {{SCHOOL_NAME}}</title></head>' +
    '<body data-school-slug="{{SCHOOL_SLUG}}" data-back-url="{{BACK_URL}}" data-manager-enabled="{{MANAGER_ENABLED}}" data-has-credentials="{{HAS_CREDENTIALS}}">' +
    '<main>{{SCHOOL_LOGO_HTML}}<h1>{{SCHOOL_NAME}}</h1><a href="{{BACK_URL}}">العودة لصفحة المبادرة</a></main>' +
    '</body></html>'
  );
}

function buildSchoolManageDotHtml(school) {
  if (!school || !school.slug || school.slug === '__showcase__') return '';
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

const EMBLEM_SVG =
  '<svg class="upgrade-emblem" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
  '<path d="M12 2L19.5 6.3V17.7L12 22L4.5 17.7V6.3L12 2Z" stroke="currentColor" stroke-width="1.6"/>' +
  '<path d="M12 7L16 11.5H13.4V16.8H10.6V11.5H8L12 7Z" fill="currentColor"/>' +
  '</svg>';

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
  youtube:
    '<svg class="upgrade-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<rect x="2.5" y="5.5" width="19" height="13" rx="4" stroke="currentColor" stroke-width="1.8"/>' +
    '<path d="M10 9.2L15.6 12L10 14.8V9.2Z" fill="currentColor"/>' +
    '</svg>',
  tiktok:
    '<svg class="upgrade-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<path d="M14.5 4V14.2A3.6 3.6 0 1 1 11.5 10.7V13.1A1.4 1.4 0 1 0 12.4 14.4V4H14.5ZM14.5 4C15.2 6.2 17 7.7 19.3 8V10.2C17.4 10.1 15.8 9.4 14.5 8.3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' +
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
  // Compact top bar is now integrated into buildIdentityHeaderHtml so mobile headers stay concise (~48px).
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

  const isTelegram = typeof settings.twitter_url === 'string' && settings.twitter_url.includes('t.me');
  const isYoutube = typeof settings.snapchat_url === 'string' && settings.snapchat_url.includes('youtu');
  const socialItems = [
    ['instagram_url', 'إنستغرام', SOCIAL_ICONS.instagram],
    ['tiktok_url', 'تيك توك', SOCIAL_ICONS.tiktok],
    ['twitter_url', isTelegram ? 'تيليجرام' : 'إكس (X)', isTelegram ? SOCIAL_ICONS.telegram : SOCIAL_ICONS.twitter],
    ['snapchat_url', isYoutube ? 'يوتيوب' : 'سناب شات', isYoutube ? SOCIAL_ICONS.youtube : SOCIAL_ICONS.snapchat],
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

const SCHOOL_LOGO_RE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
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
  const raw = school && typeof school.logo_data === 'string' ? school.logo_data.trim() : '';
  if (!raw || !SCHOOL_LOGO_RE.test(raw)) return '';
  return `<div class="school-logo-medallion"><img src="${escapeHtml(raw)}" alt="شعار المدرسة"></div>`;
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
    '{{SCHOOL_LOGO_HTML}}': buildSchoolLogoHtml(school),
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

function renderSchoolManage(school) {
  const backUrl = `/s/${encodeURIComponent(school.slug)}`;
  const managerEnabled =
    school.manager_enabled === false || Number(school.manager_enabled) === 0 ? 'false' : 'true';
  const hasCredentials = school.has_manager_credentials ? 'true' : 'false';
  const replacements = {
    '{{SCHOOL_NAME}}': escapeHtml(school.school_name),
    '{{SCHOOL_SLUG}}': escapeHtml(school.slug),
    '{{SCHOOL_LOGO_HTML}}': buildSchoolLogoHtml(school),
    '{{BACK_URL}}': backUrl,
    '{{MANAGER_ENABLED}}': managerEnabled,
    '{{HAS_CREDENTIALS}}': hasCredentials,
  };
  return getSchoolManageTemplate().replace(
    /\{\{(?:SCHOOL_NAME|SCHOOL_SLUG|SCHOOL_LOGO_HTML|BACK_URL|MANAGER_ENABLED|HAS_CREDENTIALS)\}\}/g,
    (token) => replacements[token]
  );
}

function renderNotFound() {
  return notFoundTemplate;
}

module.exports = {
  renderInitiative,
  renderResponses,
  renderQuizPage,
  renderSchoolManage,
  renderNotFound,
};
