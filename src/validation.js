'use strict';

const crypto = require('node:crypto');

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
const ALLOWED_MEASUREMENT_TYPES = Object.freeze(['paired_pre_post', 'retrospective', 'legacy']);
const ALLOWED_GALLERY_MODES = Object.freeze(['choice', 'public_only', 'private_only']);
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

function normalizeVisibleThemeVersions(raw) {
  if (!Array.isArray(raw)) return [...CANONICAL_THEME_VERSIONS];
  const seen = new Set();
  for (const item of raw) {
    if (typeof item === 'string' && ALLOWED_THEME_VERSIONS.includes(item.trim())) {
      seen.add(normalizeThemeVersion(item.trim()));
    }
  }
  return CANONICAL_THEME_VERSIONS.filter((id) => seen.has(id));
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
  audio_mode: 'full',
  gallery_mode: 'choice',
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

  let measurement_type = 'retrospective';
  if (body.measurement_type !== undefined && body.measurement_type !== null && body.measurement_type !== '') {
    if (typeof body.measurement_type !== 'string' || !ALLOWED_MEASUREMENT_TYPES.includes(body.measurement_type.trim())) {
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

  if (!name) {
    return { ok: false, error: 'يرجى كتابة الاسم.' };
  }
  if (name.length > 80) {
    return { ok: false, error: 'الاسم طويل جدًا (الحد الأقصى 80 حرفًا).' };
  }
  if (!ALLOWED_ROLES.includes(role)) {
    return { ok: false, error: 'يرجى اختيار المسمى الصحيح.' };
  }
  if (!message) {
    return { ok: false, error: 'يرجى كتابة المشاركة.' };
  }
  if (message.length > 1000) {
    return { ok: false, error: 'المشاركة طويلة جدًا (الحد الأقصى 1000 حرف).' };
  }

  const imageCheck = validateReplyImage(body.image_data);
  if (!imageCheck.ok) {
    return { ok: false, error: imageCheck.error };
  }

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

  return {
    ok: true,
    data: {
      name,
      role,
      message,
      image_data: imageCheck.value,
      is_public,
      public_name,
    },
  };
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
  const suffix = crypto.randomBytes(3).toString('hex');
  if (fromAscii && fromAscii.length >= 2 && !RESERVED_SLUGS.has(fromAscii)) {
    return `${fromAscii}-${suffix}`;
  }
  return `school-${suffix}`;
}

function validateSlug(rawSlug) {
  const slug = String(rawSlug || '').trim().toLowerCase();
  if (!slug) {
    return { ok: false, error: 'الرابط المختصر (slug) مطلوب.' };
  }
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
  if (!slugCheck.ok) {
    return { ok: false, error: slugCheck.error };
  }

  const is_active = body.is_active === undefined ? 1 : (body.is_active ? 1 : 0);
  const is_default = body.is_default === undefined ? 0 : (body.is_default ? 1 : 0);

  const logoCheck = validateSchoolLogo(body.logo_data);
  if (!logoCheck.ok) {
    return { ok: false, error: logoCheck.error };
  }

  const customConfigCheck = validateCustomConfig(body.custom_config);
  if (!customConfigCheck.ok) {
    return { ok: false, error: customConfigCheck.error };
  }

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

const MANAGER_USERNAME_REGEX = /^[a-z0-9._-]{3,32}$/;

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
    if (mode === 'custom' && (password.length < 6 || password.length > 128)) {
      return { ok: false, error: 'كلمة المرور يجب أن تكون بين 6 و128 حرفًا.' };
    }
    if (password.length > 128) {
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
    data: {
      mode,
      username,
      password,
      enabled,
    },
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
  if (!logoCheck.ok) {
    return { ok: false, error: logoCheck.error };
  }

  const customConfigCheck = validateCustomConfig(body.custom_config);
  if (!customConfigCheck.ok) {
    return { ok: false, error: customConfigCheck.error };
  }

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
  if (password.length > 128) {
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
  if (!trimmed) {
    return { ok: true, value: '' };
  }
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

module.exports = {
  ALLOWED_ROLES,
  ALLOWED_MODERATION_STATUSES,
  ALLOWED_THEME_VERSIONS,
  CANONICAL_THEME_VERSIONS,
  THEME_VERSION_CATALOG,
  normalizeThemeVersion,
  normalizeVisibleThemeVersions,
  RESERVED_SLUGS,
  MAX_REPLY_IMAGE_LENGTH,
  MAX_SCHOOL_LOGO_LENGTH,
  DEFAULT_CUSTOM_CONFIG,
  validateCustomConfig,
  parseCustomConfig,
  validateReplyImage,
  validateSchoolLogo,
  validateImpactInput,
  validateReplyInput,
  validateSlug,
  validateSchoolInput,
  MANAGER_USERNAME_REGEX,
  validateSchoolManagerCredentialsInput,
  validateSchoolSelfUpdateInput,
  validateNewPassword,
  isSafeHttpUrl,
  sanitizeWhatsAppNumber,
  validatePlatformSettingsInput,
  generateAutoSlug,
};
