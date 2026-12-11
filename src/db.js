'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { hashPasswordSync } = require('./security');
const { parseCustomConfig, normalizeThemeVersion } = require('./validation');

const DEFAULT_DEV_ADMIN_PASSWORD = 'Upgrade@Junaih#2026!';
const LEGACY_DEV_ADMIN_PASSWORD = 'Admin@Junaih2026!';

const DEFAULT_SCHOOL = Object.freeze({
  slug: 'modern-academy-alwadi',
  school_name: 'الأكاديمية العصرية (حي الوادي)',
  teacher_title: 'المعلمة',
  teacher_name: 'أ. أمواج بحر',
  principal_title: 'مديرة المدرسة',
  principal_name: 'أ. جواهر السهلي',
  is_active: 1,
  is_default: 1,
});

const SHOWCASE_SLUG = '__showcase__';

const SHOWCASE_SCHOOL = Object.freeze({
  slug: SHOWCASE_SLUG,
  school_name: 'نموذج معاينة — اسم مدرستكِ هنا',
  teacher_title: 'المعلمة / الوكيلة',
  teacher_name: 'اسم المعلمة',
  principal_title: 'مديرة المدرسة',
  principal_name: 'اسم مديرة المدرسة',
  is_active: 1,
  is_default: 0,
});

const SHOWCASE_DEMO_REPLIES = Object.freeze([
  Object.freeze({
    name: 'أ. هيفاء بنت ناصر المالكي',
    role: 'مديرة',
    message:
      'بكل فخر واعتزاز نشارك في توثيق مشاعر الولاء والانتماء لوطننا الغالي في ذكرى ثلاثة قرون من المجد. حفظ الله مملكتنا الغالية وأدام ازدهارها.',
    image_data: null,
  }),
  Object.freeze({
    name: 'أبو راكان العنزي',
    role: 'ولي أمر',
    message:
      'نعتز بتاريخنا الممتد لثلاثمائة عام من البناء والتمكين، ونسعد بهذه المبادرات التعليمية التي تربط الجيل الجديد بجذوره الراسخة في الدرعية.',
    image_data: null,
  }),
  Object.freeze({
    name: 'ريما بنت خالد المطيري',
    role: 'طالبة',
    message:
      'شعور الفخر لا يوصف وأنا أقرأ تفاصيل الجنيه السعودي الذهبي 1448هـ وأستمع لأنغام الوطن. دام عزّك يا بلادي وحفظ الله قادتنا وشعبنا.',
    image_data: null,
  }),
  Object.freeze({
    name: 'أبو فيصل الشمري',
    role: 'ولي أمر',
    message:
      'ثلاثة قرون من الراية الخفّاقة والأمن والرخاء، وتراثٌ أصيل نفخر بنقله لأبنائنا وبناتنا. اللهم احفظ المملكة العربية السعودية وقيادتها الرشيدة وأدم عليها العز والأمان.',
    image_data: '/heritage.png',
  }),
  Object.freeze({
    name: 'أم شهد الزهراني',
    role: 'ولية أمر',
    message:
      'مبادرة «جنيه يروي مجد وطن» فكرة راقية تعزّز الانتماء وتعرّف بناتنا بقيمة تاريخنا المجيد وتراثنا السعودي الأصيل. بوركت الجهود المخلصة.',
    image_data: null,
  }),
  Object.freeze({
    name: 'أم ريم الدوسري',
    role: 'ولية أمر',
    message:
      'تزهر أرضنا بالخزامى كما تزهر قلوبنا بحب هذا الوطن المعطاء. شكرًا على هذه المبادرة الجميلة التي جمعت بين عبق التراث السعودي وجمال الجنيه الذهبي.',
    image_data: '/flowers.png',
  }),
  Object.freeze({
    name: 'جود بنت سلطان الشهري',
    role: 'طالبة',
    message:
      'من الدرعية انطلقت الحكاية، واليوم نحتفي بـ 300 عام من المجد المتواصل. أفتخر بانتمائي لهذا الوطن العظيم وأدعو الله أن يحفظه ويديم عزه.',
    image_data: null,
  }),
  Object.freeze({
    name: 'أ. جواهر بنت محمد السبيعي',
    role: 'مديرة',
    message:
      'بين أصالة الماضي في الدرعية وطموح المستقبل في رؤية 2030، نفخر بغرس حب الوطن في قلوب بناتنا الطالبات. مبادرة وطنية مثرية تجسّد اعتزازنا بهويتنا السعودية.',
    image_data: '/watan-future.png',
  }),
  Object.freeze({
    name: 'أ. منى بنت صالح الغامدي',
    role: 'معلمة',
    message:
      'سعيدة جدًا بتفاعل طالباتنا مع قصة الجنيه السعودي الذهبي وتاريخ التأسيس منذ عام 1139هـ. هكذا نصنع أثرًا تربويًا ووطنيًا يبقى في الذاكرة.',
    image_data: null,
  }),
  Object.freeze({
    name: 'أ. نوف بنت عبدالعزيز العتيبي',
    role: 'معلمة',
    message:
      'الجنيه السعودي الذهبي لعام 1448هـ ليس مجرد عملة تذكارية، بل هو وثيقة فخر تحكي لأجيالنا مسيرة ثلاثة قرون من التأسيس والوحدة والازدهار. دام عزّك يا وطن المجد والشموخ.',
    image_data: '/gold.jpeg',
  }),
  Object.freeze({
    name: 'ليان بنت فهد الحربي',
    role: 'طالبة',
    message:
      'لون الخزامى وبريق الذهب في جنيه 1448هـ يذكّرنا بأن وطننا يجمع بين الجمال والقوة والأصالة. كل عام ووطني الغالي في قمة المجد والرفعة.',
    image_data: null,
  }),
  Object.freeze({
    name: 'سارة بنت عبدالله القحطاني',
    role: 'طالبة',
    message:
      'من قلب الدرعية العريقة وبيوتها الطينية الشامخة، نستلهم قصة 300 عام من المجد والعز. فخورة بوطني المملكة العربية السعودية وبإصدار الجنيه السعودي الذهبي 1448هـ الذي يخلّد تاريخنا العظيم.',
    image_data: '/diriyah-courtyard.png',
  }),
]);

const SHOWCASE_DEMO_IMPACT = Object.freeze([
  Object.freeze({ event_type: 'quiz', quiz_score: 8, quiz_total: 8, pre_rating: null, post_rating: null, satisfaction: null, role: 'طالبة' }),
  Object.freeze({ event_type: 'quiz', quiz_score: 7, quiz_total: 8, pre_rating: null, post_rating: null, satisfaction: null, role: 'طالبة' }),
  Object.freeze({ event_type: 'quiz', quiz_score: 8, quiz_total: 8, pre_rating: null, post_rating: null, satisfaction: null, role: 'معلمة' }),
  Object.freeze({ event_type: 'quiz', quiz_score: 7, quiz_total: 8, pre_rating: null, post_rating: null, satisfaction: null, role: 'ولي أمر' }),
  Object.freeze({ event_type: 'quiz', quiz_score: 8, quiz_total: 8, pre_rating: null, post_rating: null, satisfaction: null, role: 'مديرة' }),
  Object.freeze({ event_type: 'quiz', quiz_score: 6, quiz_total: 8, pre_rating: null, post_rating: null, satisfaction: null, role: 'ولية أمر' }),
  Object.freeze({ event_type: 'survey', quiz_score: null, quiz_total: null, pre_rating: 2, post_rating: 5, satisfaction: 5, role: 'طالبة' }),
  Object.freeze({ event_type: 'survey', quiz_score: null, quiz_total: null, pre_rating: 3, post_rating: 5, satisfaction: 5, role: 'طالبة' }),
  Object.freeze({ event_type: 'survey', quiz_score: null, quiz_total: null, pre_rating: 2, post_rating: 5, satisfaction: 5, role: 'معلمة' }),
  Object.freeze({ event_type: 'survey', quiz_score: null, quiz_total: null, pre_rating: 3, post_rating: 5, satisfaction: 4, role: 'ولي أمر' }),
  Object.freeze({ event_type: 'survey', quiz_score: null, quiz_total: null, pre_rating: 2, post_rating: 4, satisfaction: 5, role: 'ولية أمر' }),
  Object.freeze({ event_type: 'survey', quiz_score: null, quiz_total: null, pre_rating: 3, post_rating: 5, satisfaction: 5, role: 'مديرة' }),
]);

const DEFAULT_PLATFORM_SETTINGS = Object.freeze({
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
});

function toPlain(row) {
  return row ? { ...row } : null;
}

function toPlainList(rows) {
  return rows.map((row) => ({ ...row }));
}

function hydrateSchool(row) {
  if (!row) return null;
  const plain = toPlain(row);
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

function createDatabase({
  databasePath = './data/junaih.db',
  adminUsername = 'Upgrade',
  adminPassword,
  isProd = false,
} = {}) {
  if (databasePath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(databasePath)), { recursive: true });
  }

  const db = new DatabaseSync(databasePath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  if (databasePath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS schools (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      school_name TEXT NOT NULL,
      teacher_title TEXT NOT NULL DEFAULT 'المعلمة',
      teacher_name TEXT NOT NULL,
      principal_title TEXT NOT NULL DEFAULT 'مديرة المدرسة',
      principal_name TEXT NOT NULL,
      logo_data TEXT,
      custom_config TEXT NOT NULL DEFAULT '{}',
      manager_username TEXT NOT NULL DEFAULT '',
      manager_password_hash TEXT NOT NULL DEFAULT '',
      manager_enabled INTEGER NOT NULL DEFAULT 1,
      manager_updated_at TEXT NOT NULL DEFAULT '',
      visits_count INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS school_sessions (
      token_hash TEXT PRIMARY KEY,
      school_id INTEGER NOT NULL,
      csrf_token TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL,
      FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_school_sessions_school ON school_sessions(school_id);
    CREATE INDEX IF NOT EXISTS idx_school_sessions_expires ON school_sessions(expires_at);

    CREATE TABLE IF NOT EXISTS replies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      message TEXT NOT NULL,
      image_data TEXT,
      is_public INTEGER NOT NULL DEFAULT 1,
      public_name TEXT NOT NULL DEFAULT '',
      moderation_status TEXT NOT NULL DEFAULT 'approved',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_replies_school_id ON replies(school_id, id DESC);

    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      csrf_token TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS platform_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      brand_name TEXT NOT NULL,
      brand_subtitle TEXT NOT NULL,
      whatsapp_1_label TEXT NOT NULL,
      whatsapp_1_number TEXT NOT NULL,
      whatsapp_2_label TEXT NOT NULL,
      whatsapp_2_number TEXT NOT NULL,
      whatsapp_message TEXT NOT NULL,
      instagram_url TEXT NOT NULL,
      twitter_url TEXT NOT NULL,
      tiktok_url TEXT NOT NULL,
      snapchat_url TEXT NOT NULL,
      website_url TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS login_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      method TEXT NOT NULL,
      identifier TEXT NOT NULL,
      display_name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      ip_address TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT '',
      user_agent TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_login_attempts_created ON login_attempts(id DESC);

    CREATE TABLE IF NOT EXISTS impact_metrics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      quiz_score INTEGER,
      quiz_total INTEGER,
      completed_count INTEGER,
      pre_rating INTEGER,
      post_rating INTEGER,
      pride_rating INTEGER,
      satisfaction INTEGER,
      measurement_type TEXT NOT NULL DEFAULT 'legacy',
      session_key TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_impact_school_id ON impact_metrics(school_id, id DESC);

    CREATE TABLE IF NOT EXISTS site_stats (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      total_visits INTEGER NOT NULL DEFAULT 0,
      launched_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    INSERT OR IGNORE INTO site_stats (id, total_visits) VALUES (1, 0);
  `);

  // Safe migration for existing DBs missing replies columns
  const replyColumns = db.prepare('PRAGMA table_info(replies)').all();
  if (!replyColumns.some((col) => col.name === 'image_data')) {
    db.exec('ALTER TABLE replies ADD COLUMN image_data TEXT;');
  }
  if (!replyColumns.some((col) => col.name === 'is_public')) {
    db.exec('ALTER TABLE replies ADD COLUMN is_public INTEGER NOT NULL DEFAULT 1;');
  }
  if (!replyColumns.some((col) => col.name === 'public_name')) {
    db.exec("ALTER TABLE replies ADD COLUMN public_name TEXT NOT NULL DEFAULT '';");
  }
  if (!replyColumns.some((col) => col.name === 'moderation_status')) {
    db.exec("ALTER TABLE replies ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'approved';");
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_replies_moderation ON replies(school_id, moderation_status, is_public, id DESC);');

  // Safe migration for existing DBs missing impact_metrics columns
  const impactColumns = db.prepare('PRAGMA table_info(impact_metrics)').all();
  if (!impactColumns.some((col) => col.name === 'measurement_type')) {
    db.exec("ALTER TABLE impact_metrics ADD COLUMN measurement_type TEXT NOT NULL DEFAULT 'legacy';");
  }
  if (!impactColumns.some((col) => col.name === 'pride_rating')) {
    db.exec('ALTER TABLE impact_metrics ADD COLUMN pride_rating INTEGER;');
  }
  if (!impactColumns.some((col) => col.name === 'completed_count')) {
    db.exec('ALTER TABLE impact_metrics ADD COLUMN completed_count INTEGER;');
  }
  if (!impactColumns.some((col) => col.name === 'session_key')) {
    db.exec("ALTER TABLE impact_metrics ADD COLUMN session_key TEXT NOT NULL DEFAULT '';");
  }

  // Safe migration for existing DBs missing schools.logo_data or custom role titles
  const schoolColumns = db.prepare('PRAGMA table_info(schools)').all();
  if (!schoolColumns.some((col) => col.name === 'logo_data')) {
    db.exec('ALTER TABLE schools ADD COLUMN logo_data TEXT;');
  }
  if (!schoolColumns.some((col) => col.name === 'teacher_title')) {
    db.exec("ALTER TABLE schools ADD COLUMN teacher_title TEXT NOT NULL DEFAULT 'المعلمة';");
  }
  if (!schoolColumns.some((col) => col.name === 'principal_title')) {
    db.exec("ALTER TABLE schools ADD COLUMN principal_title TEXT NOT NULL DEFAULT 'مديرة المدرسة';");
  }
  if (!schoolColumns.some((col) => col.name === 'custom_config')) {
    db.exec("ALTER TABLE schools ADD COLUMN custom_config TEXT NOT NULL DEFAULT '{}';");
  }
  if (!schoolColumns.some((col) => col.name === 'manager_username')) {
    db.exec("ALTER TABLE schools ADD COLUMN manager_username TEXT NOT NULL DEFAULT '';");
  }
  if (!schoolColumns.some((col) => col.name === 'manager_password_hash')) {
    db.exec("ALTER TABLE schools ADD COLUMN manager_password_hash TEXT NOT NULL DEFAULT '';");
  }
  if (!schoolColumns.some((col) => col.name === 'manager_enabled')) {
    db.exec('ALTER TABLE schools ADD COLUMN manager_enabled INTEGER NOT NULL DEFAULT 1;');
  }
  if (!schoolColumns.some((col) => col.name === 'manager_updated_at')) {
    db.exec("ALTER TABLE schools ADD COLUMN manager_updated_at TEXT NOT NULL DEFAULT '';");
  }
  if (!schoolColumns.some((col) => col.name === 'visits_count')) {
    db.exec('ALTER TABLE schools ADD COLUMN visits_count INTEGER NOT NULL DEFAULT 0;');
  }

  // Seed default platform settings if empty
  const settingsCount = db.prepare('SELECT COUNT(*) AS count FROM platform_settings').get().count;
  if (settingsCount === 0) {
    db.prepare(`
      INSERT INTO platform_settings (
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
        website_url
      )
      VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      DEFAULT_PLATFORM_SETTINGS.brand_name,
      DEFAULT_PLATFORM_SETTINGS.brand_subtitle,
      DEFAULT_PLATFORM_SETTINGS.whatsapp_1_label,
      DEFAULT_PLATFORM_SETTINGS.whatsapp_1_number,
      DEFAULT_PLATFORM_SETTINGS.whatsapp_2_label,
      DEFAULT_PLATFORM_SETTINGS.whatsapp_2_number,
      DEFAULT_PLATFORM_SETTINGS.whatsapp_message,
      DEFAULT_PLATFORM_SETTINGS.instagram_url,
      DEFAULT_PLATFORM_SETTINGS.twitter_url,
      DEFAULT_PLATFORM_SETTINGS.tiktok_url,
      DEFAULT_PLATFORM_SETTINGS.snapchat_url,
      DEFAULT_PLATFORM_SETTINGS.website_url
    );
  }

  // Seed default customer school if no customer school exists
  const customerSchoolCount = db
    .prepare('SELECT COUNT(*) AS count FROM schools WHERE slug != ?')
    .get(SHOWCASE_SLUG).count;
  if (customerSchoolCount === 0) {
    db.prepare(`
      INSERT OR IGNORE INTO schools (slug, school_name, teacher_title, teacher_name, principal_title, principal_name, is_active, is_default)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      DEFAULT_SCHOOL.slug,
      DEFAULT_SCHOOL.school_name,
      DEFAULT_SCHOOL.teacher_title,
      DEFAULT_SCHOOL.teacher_name,
      DEFAULT_SCHOOL.principal_title,
      DEFAULT_SCHOOL.principal_name,
      DEFAULT_SCHOOL.is_active,
      DEFAULT_SCHOOL.is_default
    );
  }

  // Seed dedicated isolated showcase tenant (__showcase__) and 12 demo replies if empty
  db.prepare(`
    INSERT OR IGNORE INTO schools (slug, school_name, teacher_title, teacher_name, principal_title, principal_name, is_active, is_default)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    SHOWCASE_SCHOOL.slug,
    SHOWCASE_SCHOOL.school_name,
    SHOWCASE_SCHOOL.teacher_title,
    SHOWCASE_SCHOOL.teacher_name,
    SHOWCASE_SCHOOL.principal_title,
    SHOWCASE_SCHOOL.principal_name,
    SHOWCASE_SCHOOL.is_active,
    SHOWCASE_SCHOOL.is_default
  );

  const showcaseRow = db.prepare('SELECT id FROM schools WHERE slug = ? LIMIT 1').get(SHOWCASE_SLUG);
  if (showcaseRow) {
    const showcaseReplyCount = db
      .prepare('SELECT COUNT(*) AS count FROM replies WHERE school_id = ?')
      .get(showcaseRow.id).count;
    if (showcaseReplyCount === 0) {
      const insertDemo = db.prepare(`
        INSERT INTO replies (school_id, name, role, message, image_data)
        VALUES (?, ?, ?, ?, ?)
      `);
      db.exec('BEGIN');
      try {
        for (const demo of SHOWCASE_DEMO_REPLIES) {
          insertDemo.run(showcaseRow.id, demo.name, demo.role, demo.message, demo.image_data);
        }
        db.exec('COMMIT');
      } catch (err) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // ignore rollback error
        }
        throw err;
      }
    }

    const showcaseImpactCount = db
      .prepare('SELECT COUNT(*) AS count FROM impact_metrics WHERE school_id = ?')
      .get(showcaseRow.id).count;
    if (showcaseImpactCount === 0) {
      const insertDemoImpact = db.prepare(`
        INSERT INTO impact_metrics (school_id, event_type, quiz_score, quiz_total, pre_rating, post_rating, satisfaction, role)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      db.exec('BEGIN');
      try {
        for (const item of SHOWCASE_DEMO_IMPACT) {
          insertDemoImpact.run(
            showcaseRow.id,
            item.event_type,
            item.quiz_score,
            item.quiz_total,
            item.pre_rating,
            item.post_rating,
            item.satisfaction,
            item.role
          );
        }
        db.exec('COMMIT');
      } catch (err) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // ignore rollback error
        }
        throw err;
      }
    }
  }

  // Seed initial owner admin if none exists
  const adminCount = db.prepare('SELECT COUNT(*) AS count FROM admins').get().count;
  if (adminCount === 0) {
    let effectivePassword = typeof adminPassword === 'string' ? adminPassword : '';
    if (isProd) {
      if (
        !effectivePassword ||
        effectivePassword.trim().length === 0 ||
        effectivePassword.length < 12 ||
        effectivePassword.length > 128 ||
        effectivePassword === DEFAULT_DEV_ADMIN_PASSWORD ||
        effectivePassword === LEGACY_DEV_ADMIN_PASSWORD
      ) {
        try {
          db.close();
        } catch {
          // ignore close error
        }
        throw new Error(
          'ADMIN_PASSWORD must be set in production, between 12 and 128 characters long, and must not use a development password.'
        );
      }
    } else if (effectivePassword.trim().length === 0) {
      effectivePassword = DEFAULT_DEV_ADMIN_PASSWORD;
    }

    const passwordHash = hashPasswordSync(effectivePassword);
    db.prepare(`
      INSERT INTO admins (username, password_hash)
      VALUES (?, ?)
    `).run(String(adminUsername).trim() || 'Upgrade', passwordHash);
  }

  function runInTransaction(fn) {
    db.exec('BEGIN');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  return {
    raw: db,

    close() {
      db.close();
    },

    healthCheck() {
      const row = db.prepare('SELECT 1 AS ok').get();
      return Boolean(row && row.ok === 1);
    },

    // --- Schools ---
    getShowcaseSchool() {
      const row = db.prepare(`
        SELECT * FROM schools
        WHERE slug = ? AND is_active = 1
        LIMIT 1
      `).get(SHOWCASE_SLUG);
      return hydrateSchool(row);
    },

    getDefaultActiveSchool() {
      const row = db.prepare(`
        SELECT * FROM schools
        WHERE is_default = 1 AND is_active = 1 AND slug != ?
        ORDER BY id ASC
        LIMIT 1
      `).get(SHOWCASE_SLUG);
      return hydrateSchool(row);
    },

    getActiveSchoolBySlug(slug) {
      if (slug === SHOWCASE_SLUG) return null;
      const row = db.prepare(`
        SELECT * FROM schools
        WHERE slug = ? AND slug != ? AND is_active = 1
        LIMIT 1
      `).get(slug, SHOWCASE_SLUG);
      return hydrateSchool(row);
    },

    getSchoolById(id) {
      const row = db.prepare('SELECT * FROM schools WHERE id = ? LIMIT 1').get(id);
      return hydrateSchool(row);
    },

    getSchoolBySlug(slug) {
      const row = db.prepare('SELECT * FROM schools WHERE slug = ? LIMIT 1').get(slug);
      return hydrateSchool(row);
    },

    getSchoolAuthBySlug(slug) {
      if (slug === SHOWCASE_SLUG) return null;
      const row = db.prepare(`
        SELECT * FROM schools
        WHERE slug = ? AND slug != ? AND is_active = 1
        LIMIT 1
      `).get(slug, SHOWCASE_SLUG);
      return hydrateSchoolAuth(row);
    },

    getSchoolAuthById(id) {
      const row = db.prepare('SELECT * FROM schools WHERE id = ? LIMIT 1').get(id);
      return hydrateSchoolAuth(row);
    },

    incrementSchoolVisits(id) {
      db.prepare('UPDATE schools SET visits_count = visits_count + 1 WHERE id = ?').run(id);
    },

    listSchoolsWithCounts() {
      const rows = db.prepare(`
        SELECT
          s.*,
          COUNT(r.id) AS reply_count
        FROM schools s
        LEFT JOIN replies r ON r.school_id = s.id
        WHERE s.slug != ?
        GROUP BY s.id
        ORDER BY s.is_default DESC, s.id ASC
      `).all(SHOWCASE_SLUG);
      return rows.map(hydrateSchool);
    },

    createSchool({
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
    }) {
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

      return runInTransaction(() => {
        if (effectiveDefault) {
          db.prepare('UPDATE schools SET is_default = 0, updated_at = datetime(\'now\') WHERE is_default = 1').run();
        }
        const info = db.prepare(`
          INSERT INTO schools (
            slug, school_name, teacher_title, teacher_name, principal_title, principal_name,
            logo_data, custom_config, manager_username, manager_password_hash, manager_enabled, manager_updated_at,
            is_active, is_default
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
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
        const created = db.prepare(`
          SELECT s.*, 0 AS reply_count FROM schools s WHERE s.id = ?
        `).get(Number(info.lastInsertRowid));
        return hydrateSchool(created);
      });
    },

    updateSchoolManagerCredentials(id, { manager_username, manager_password_hash, manager_enabled }) {
      const safeUsername = typeof manager_username === 'string' ? manager_username.trim().toLowerCase() : '';
      const safeHash = typeof manager_password_hash === 'string' ? manager_password_hash : '';
      const safeEnabled = manager_enabled ? 1 : 0;
      const info = db.prepare(`
        UPDATE schools
        SET manager_username = ?,
            manager_password_hash = ?,
            manager_enabled = ?,
            manager_updated_at = datetime('now'),
            updated_at = datetime('now')
        WHERE id = ?
      `).run(safeUsername, safeHash, safeEnabled, id);
      if (Number(info.changes) === 0) return null;
      const updated = db.prepare(`
        SELECT s.*, COUNT(r.id) AS reply_count
        FROM schools s
        LEFT JOIN replies r ON r.school_id = s.id
        WHERE s.id = ?
        GROUP BY s.id
      `).get(id);
      return hydrateSchool(updated);
    },

    updateSchoolManagerEnabled(id, enabled) {
      const safeEnabled = enabled ? 1 : 0;
      const info = db.prepare(`
        UPDATE schools
        SET manager_enabled = ?,
            manager_updated_at = datetime('now'),
            updated_at = datetime('now')
        WHERE id = ?
      `).run(safeEnabled, id);
      if (Number(info.changes) === 0) return null;
      const updated = db.prepare(`
        SELECT s.*, COUNT(r.id) AS reply_count
        FROM schools s
        LEFT JOIN replies r ON r.school_id = s.id
        WHERE s.id = ?
        GROUP BY s.id
      `).get(id);
      return hydrateSchool(updated);
    },

    updateSchoolSelf(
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
      const info = db.prepare(`
        UPDATE schools
        SET school_name = ?,
            teacher_title = ?,
            teacher_name = ?,
            principal_title = ?,
            principal_name = ?,
            logo_data = ?,
            custom_config = ?,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(
        school_name,
        effectiveTeacherTitle,
        teacher_name,
        effectivePrincipalTitle,
        principal_name,
        logo_data ?? null,
        serializedConfig,
        id
      );
      if (Number(info.changes) === 0) return null;
      const updated = db.prepare(`
        SELECT s.*, COUNT(r.id) AS reply_count
        FROM schools s
        LEFT JOIN replies r ON r.school_id = s.id
        WHERE s.id = ?
        GROUP BY s.id
      `).get(id);
      return hydrateSchool(updated);
    },

    updateSchool(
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

      return runInTransaction(() => {
        if (effectiveDefault) {
          db.prepare('UPDATE schools SET is_default = 0, updated_at = datetime(\'now\') WHERE is_default = 1 AND id != ?').run(id);
        }
        db.prepare(`
          UPDATE schools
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
          WHERE id = ?
        `).run(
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

        const updated = db.prepare(`
          SELECT s.*, COUNT(r.id) AS reply_count
          FROM schools s
          LEFT JOIN replies r ON r.school_id = s.id
          WHERE s.id = ?
          GROUP BY s.id
        `).get(id);
        return hydrateSchool(updated);
      });
    },

    deleteSchool(id) {
      const info = db.prepare('DELETE FROM schools WHERE id = ?').run(id);
      return Number(info.changes) > 0;
    },

    getVersionsOverview() {
      const showcase = this.getShowcaseSchool();
      const showcaseCfg = parseCustomConfig(showcase?.custom_config);
      const siteVersion = normalizeThemeVersion(showcaseCfg.theme_version);
      const switcherConfig = {
        show_version_switcher: showcaseCfg.show_version_switcher !== false,
        visible_theme_versions: Array.isArray(showcaseCfg.visible_theme_versions)
          ? showcaseCfg.visible_theme_versions
          : ['v3_creative', 'v2_diriyah_gate', 'v1_original'],
      };
      const schools = this.listSchoolsWithCounts().map((s) => {
        const sCfg = parseCustomConfig(s.custom_config);
        const sVisible = Array.isArray(sCfg.visible_theme_versions)
          ? sCfg.visible_theme_versions
          : ['v3_creative', 'v2_diriyah_gate', 'v1_original'];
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
    },

    updateVersionSwitcherConfig({ showVersionSwitcher, visibleThemeVersions, scope = 'site' }) {
      return runInTransaction(() => {
        if (scope === 'site' || scope === 'all') {
          const showcase = this.getShowcaseSchool();
          if (showcase) {
            const curCfg = parseCustomConfig(showcase.custom_config);
            const nextShowcaseCfg = {
              ...curCfg,
              show_version_switcher: Boolean(showVersionSwitcher),
              visible_theme_versions: Array.isArray(visibleThemeVersions)
                ? visibleThemeVersions
                : curCfg.visible_theme_versions,
            };
            db.prepare("UPDATE schools SET custom_config = ?, updated_at = datetime('now') WHERE id = ?").run(
              JSON.stringify(nextShowcaseCfg),
              showcase.id
            );
          }
        }
        let updatedSchoolsCount = 0;
        if (scope === 'all' || scope === 'schools') {
          const allSchools = db.prepare('SELECT id, custom_config FROM schools WHERE slug != ?').all(SHOWCASE_SLUG);
          const updateStmt = db.prepare("UPDATE schools SET custom_config = ?, updated_at = datetime('now') WHERE id = ?");
          for (const row of allSchools) {
            const curCfg = parseCustomConfig(row.custom_config);
            const nextCfg = {
              ...curCfg,
              show_version_switcher: Boolean(showVersionSwitcher),
              visible_theme_versions: Array.isArray(visibleThemeVersions)
                ? visibleThemeVersions
                : curCfg.visible_theme_versions,
            };
            updateStmt.run(JSON.stringify(nextCfg), row.id);
            updatedSchoolsCount += 1;
          }
        }
        return {
          updatedSchoolsCount,
          overview: this.getVersionsOverview(),
        };
      });
    },

    updateSchoolVersionSwitcher(id, { showVersionSwitcher, visibleThemeVersions }) {
      const current = this.getSchoolById(id);
      if (!current || current.slug === SHOWCASE_SLUG) return null;
      const curCfg = parseCustomConfig(current.custom_config);
      const nextCfg = {
        ...curCfg,
        show_version_switcher: typeof showVersionSwitcher === 'boolean' ? showVersionSwitcher : curCfg.show_version_switcher,
        visible_theme_versions: Array.isArray(visibleThemeVersions)
          ? visibleThemeVersions
          : curCfg.visible_theme_versions,
      };
      db.prepare("UPDATE schools SET custom_config = ?, updated_at = datetime('now') WHERE id = ?").run(
        JSON.stringify(nextCfg),
        id
      );
      const updated = db.prepare(`
        SELECT s.*, COUNT(r.id) AS reply_count
        FROM schools s
        LEFT JOIN replies r ON r.school_id = s.id
        WHERE s.id = ?
        GROUP BY s.id
      `).get(id);
      return hydrateSchool(updated);
    },

    updateSiteThemeVersion(themeVersion, { applyToAllSchools = false } = {}) {
      return runInTransaction(() => {
        const showcase = this.getShowcaseSchool();
        if (showcase) {
          const nextShowcaseCfg = {
            ...parseCustomConfig(showcase.custom_config),
            theme_version: themeVersion,
          };
          db.prepare("UPDATE schools SET custom_config = ?, updated_at = datetime('now') WHERE id = ?").run(
            JSON.stringify(nextShowcaseCfg),
            showcase.id
          );
        }

        let updatedSchoolsCount = 0;
        if (applyToAllSchools) {
          const allSchools = db.prepare('SELECT id, custom_config FROM schools WHERE slug != ?').all(SHOWCASE_SLUG);
          const updateStmt = db.prepare("UPDATE schools SET custom_config = ?, updated_at = datetime('now') WHERE id = ?");
          for (const row of allSchools) {
            const nextCfg = {
              ...parseCustomConfig(row.custom_config),
              theme_version: themeVersion,
            };
            updateStmt.run(JSON.stringify(nextCfg), row.id);
            updatedSchoolsCount += 1;
          }
        }

        return {
          siteVersion: themeVersion,
          updatedSchoolsCount,
          overview: this.getVersionsOverview(),
        };
      });
    },

    updateSchoolThemeVersion(id, themeVersion) {
      const current = this.getSchoolById(id);
      if (!current || current.slug === SHOWCASE_SLUG) return null;
      const nextCfg = {
        ...parseCustomConfig(current.custom_config),
        theme_version: themeVersion,
      };
      db.prepare("UPDATE schools SET custom_config = ?, updated_at = datetime('now') WHERE id = ?").run(
        JSON.stringify(nextCfg),
        id
      );
      const updated = db.prepare(`
        SELECT s.*, COUNT(r.id) AS reply_count
        FROM schools s
        LEFT JOIN replies r ON r.school_id = s.id
        WHERE s.id = ?
        GROUP BY s.id
      `).get(id);
      return hydrateSchool(updated);
    },

    // --- Replies ---
    listRepliesBySchoolId(schoolId, { publicOnly = true } = {}) {
      const whereClause = publicOnly
        ? "WHERE school_id = ? AND is_public = 1 AND moderation_status = 'approved'"
        : 'WHERE school_id = ?';
      const rows = db.prepare(`
        SELECT id, name, public_name, is_public, moderation_status, role, message, image_data, created_at
        FROM replies
        ${whereClause}
        ORDER BY id DESC
        LIMIT 500
      `).all(schoolId);
      return rows.map((row) => ({
        id: row.id,
        name: publicOnly ? (String(row.public_name || '').trim() || 'مشاركة مدرسية') : row.name,
        role: row.role,
        message: row.message,
        image_data: row.image_data ?? null,
        is_public: Number(row.is_public ?? 1),
        moderation_status: row.moderation_status || 'approved',
        created_at: row.created_at,
      }));
    },

    createReply({
      school_id,
      name,
      role,
      message,
      image_data = null,
      is_public = 1,
      public_name = '',
      moderation_status = 'approved',
    }) {
      const safePublic = is_public ? 1 : 0;
      const safePublicName = typeof public_name === 'string' ? public_name.trim() : '';
      const safeStatus =
        moderation_status === 'pending' || moderation_status === 'rejected' ? moderation_status : 'approved';
      const info = db.prepare(`
        INSERT INTO replies (school_id, name, role, message, image_data, is_public, public_name, moderation_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(school_id, name, role, message, image_data ?? null, safePublic, safePublicName, safeStatus);

      const created = db.prepare(`
        SELECT id, school_id, name, public_name, is_public, moderation_status, role, message, image_data, created_at
        FROM replies
        WHERE id = ?
      `).get(Number(info.lastInsertRowid));
      return toPlain(created);
    },

    countPendingReplies({ schoolId = null, showcaseOnly = false } = {}) {
      if (showcaseOnly) {
        return Number(
          db.prepare(`
            SELECT COUNT(*) AS count
            FROM replies r
            INNER JOIN schools s ON s.id = r.school_id
            WHERE s.slug = ? AND r.moderation_status = 'pending'
          `).get(SHOWCASE_SLUG).count || 0
        );
      }
      if (schoolId !== null && Number.isInteger(schoolId) && schoolId > 0) {
        return Number(
          db.prepare("SELECT COUNT(*) AS count FROM replies WHERE school_id = ? AND moderation_status = 'pending'").get(
            schoolId
          ).count || 0
        );
      }
      return Number(
        db.prepare("SELECT COUNT(*) AS count FROM replies WHERE moderation_status = 'pending'").get().count || 0
      );
    },

    listAdminReplies({ schoolId = null, showcaseOnly = false, search = '', role = '', status = '', limit = 200, offset = 0 } = {}) {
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

      const total = db.prepare(`
        SELECT COUNT(*) AS count
        FROM replies r
        INNER JOIN schools s ON s.id = r.school_id
        ${whereSql}
      `).get(...params).count;

      const pendingCount = this.countPendingReplies({ schoolId, showcaseOnly });
      const totalPendingCount = this.countPendingReplies();

      const rows = db.prepare(`
        SELECT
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
        LIMIT ? OFFSET ?
      `).all(...params, safeLimit, safeOffset);

      return { total, pendingCount, totalPendingCount, replies: toPlainList(rows) };
    },

    getReplyById(id) {
      const row = db.prepare(`
        SELECT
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
        LIMIT 1
      `).get(id);
      return toPlain(row);
    },

    updateReply(id, { name, role, message, remove_image = false, is_public, public_name, moderation_status }) {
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
      const info = db.prepare(`UPDATE replies SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
      if (Number(info.changes) === 0) return null;
      return this.getReplyById(id);
    },

    moderateReply(id, status) {
      const safeStatus = status === 'pending' || status === 'rejected' ? status : 'approved';
      const info = db.prepare('UPDATE replies SET moderation_status = ? WHERE id = ?').run(safeStatus, id);
      if (Number(info.changes) === 0) return null;
      return this.getReplyById(id);
    },

    approveAllPendingReplies({ schoolId = null, showcaseOnly = false } = {}) {
      let info;
      if (showcaseOnly) {
        info = db.prepare(`
          UPDATE replies
          SET moderation_status = 'approved'
          WHERE moderation_status = 'pending'
            AND school_id IN (SELECT id FROM schools WHERE slug = ?)
        `).run(SHOWCASE_SLUG);
      } else if (schoolId !== null && Number.isInteger(schoolId) && schoolId > 0) {
        info = db.prepare(`
          UPDATE replies
          SET moderation_status = 'approved'
          WHERE moderation_status = 'pending' AND school_id = ?
        `).run(schoolId);
      } else {
        info = db.prepare("UPDATE replies SET moderation_status = 'approved' WHERE moderation_status = 'pending'").run();
      }
      return Number(info.changes || 0);
    },

    deleteReply(id) {
      const info = db.prepare('DELETE FROM replies WHERE id = ?').run(id);
      return Number(info.changes) > 0;
    },

    listSchoolManageReplies(schoolId, { search = '', role = '', status = '', limit = 200, offset = 0 } = {}) {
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

      const total = db.prepare(`SELECT COUNT(*) AS count FROM replies r ${whereSql}`).get(...params).count;
      const pendingCount = this.countPendingReplies({ schoolId });
      const rows = db.prepare(`
        SELECT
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
        LIMIT ? OFFSET ?
      `).all(...params, safeLimit, safeOffset);

      return { total, pendingCount, replies: toPlainList(rows) };
    },

    getSchoolReplyById(schoolId, replyId) {
      const row = db.prepare(`
        SELECT id, school_id, name, public_name, is_public, moderation_status, role, message, image_data, created_at
        FROM replies
        WHERE id = ? AND school_id = ?
        LIMIT 1
      `).get(replyId, schoolId);
      return toPlain(row);
    },

    updateSchoolReply(schoolId, replyId, { name, role, message, is_public, public_name = '', moderation_status, remove_image = false, image_data }) {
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
      const info = db.prepare(`UPDATE replies SET ${sets.join(', ')} WHERE id = ? AND school_id = ?`).run(...vals);
      if (Number(info.changes) === 0) return null;
      return this.getSchoolReplyById(schoolId, replyId);
    },

    moderateSchoolReply(schoolId, replyId, status) {
      const safeStatus = status === 'pending' || status === 'rejected' ? status : 'approved';
      const info = db.prepare('UPDATE replies SET moderation_status = ? WHERE id = ? AND school_id = ?').run(
        safeStatus,
        replyId,
        schoolId
      );
      if (Number(info.changes) === 0) return null;
      return this.getSchoolReplyById(schoolId, replyId);
    },

    deleteSchoolReply(schoolId, replyId) {
      const info = db.prepare('DELETE FROM replies WHERE id = ? AND school_id = ?').run(replyId, schoolId);
      return Number(info.changes) > 0;
    },

    // --- Impact Metrics ---
    createImpactMetric({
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
    }) {
      const info = db.prepare(`
        INSERT INTO impact_metrics (
          school_id, event_type, quiz_score, quiz_total, completed_count,
          pre_rating, post_rating, pride_rating, satisfaction,
          measurement_type, session_key, role
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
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
      );
      return Number(info.lastInsertRowid);
    },

    getImpactSummaryBySchool(school) {
      const repliesAgg = db.prepare(`
        SELECT
          COUNT(*) AS totalReplies,
          SUM(CASE WHEN is_public = 1 AND moderation_status = 'approved' THEN 1 ELSE 0 END) AS publicReplies,
          SUM(CASE WHEN moderation_status = 'pending' THEN 1 ELSE 0 END) AS pendingReplies,
          SUM(CASE WHEN image_data IS NOT NULL AND TRIM(image_data) != '' THEN 1 ELSE 0 END) AS repliesWithPhotos,
          MIN(created_at) AS firstReplyAt,
          MAX(created_at) AS latestReplyAt
        FROM replies
        WHERE school_id = ?
      `).get(school.id);

      const roleRows = db.prepare(`
        SELECT role, COUNT(*) AS cnt
        FROM replies
        WHERE school_id = ?
        GROUP BY role
      `).all(school.id);

      const roleBreakdown = {
        'طالبة': 0,
        'معلمة': 0,
        'مديرة': 0,
        'ولي أمر': 0,
        'ولية أمر': 0,
      };
      for (const row of roleRows) {
        if (Object.prototype.hasOwnProperty.call(roleBreakdown, row.role)) {
          roleBreakdown[row.role] = Number(row.cnt || 0);
        }
      }

      const quizAgg = db.prepare(`
        SELECT
          COUNT(*) AS quizCompletions,
          AVG(CASE WHEN quiz_total > 0 THEN (CAST(quiz_score AS REAL) * 100.0 / quiz_total) END) AS avgQuizPercent,
          AVG(CAST(quiz_score AS REAL)) AS avgFirstAttemptScore,
          AVG(CAST(COALESCE(completed_count, quiz_total) AS REAL)) AS avgCompletedCount,
          MIN(created_at) AS firstQuizAt,
          MAX(created_at) AS latestQuizAt
        FROM impact_metrics
        WHERE school_id = ? AND event_type = 'quiz' AND quiz_total > 0
      `).get(school.id);

      const surveyAgg = db.prepare(`
        SELECT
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
        WHERE school_id = ? AND event_type = 'survey'
      `).get(school.id);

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
    },

    getStats() {
      const schoolsRow = db.prepare(`
        SELECT
          COUNT(*) AS totalSchools,
          SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS activeSchools
        FROM schools
        WHERE slug != ?
      `).get(SHOWCASE_SLUG);
      const repliesRow = db.prepare(`
        SELECT
          COUNT(*) AS totalReplies,
          SUM(CASE WHEN moderation_status = 'pending' THEN 1 ELSE 0 END) AS pendingReplies,
          MAX(created_at) AS latestReplyAt
        FROM replies
      `).get();

      return {
        totalSchools: Number(schoolsRow.totalSchools || 0),
        activeSchools: Number(schoolsRow.activeSchools || 0),
        totalReplies: Number(repliesRow.totalReplies || 0),
        pendingReplies: Number(repliesRow.pendingReplies || 0),
        latestReplyAt: repliesRow.latestReplyAt || null,
      };
    },

    incrementSiteVisits() {
      db.prepare(
        "UPDATE site_stats SET total_visits = total_visits + 1, updated_at = datetime('now') WHERE id = 1"
      ).run();
    },

    getPublicLaunchStats() {
      const statsRow = db
        .prepare('SELECT total_visits, launched_at FROM site_stats WHERE id = 1 LIMIT 1')
        .get();
      const schoolsRow = db
        .prepare('SELECT COUNT(*) AS count FROM schools WHERE is_active = 1 AND slug != ?')
        .get(SHOWCASE_SLUG);
      const repliesRow = db.prepare('SELECT COUNT(*) AS count FROM replies').get();
      const quizRow = db
        .prepare("SELECT COUNT(*) AS count FROM impact_metrics WHERE event_type = 'quiz'")
        .get();

      return {
        totalVisits: Number(statsRow?.total_visits || 0),
        totalSchools: Number(schoolsRow?.count || 0),
        totalReplies: Number(repliesRow?.count || 0),
        totalQuizCompletions: Number(quizRow?.count || 0),
        launchedAt: statsRow?.launched_at || null,
      };
    },

    // --- Admins & Sessions ---
    getAdminByUsername(username) {
      const row = db.prepare('SELECT * FROM admins WHERE username = ? LIMIT 1').get(username);
      return toPlain(row);
    },

    getAdminById(id) {
      const row = db.prepare('SELECT * FROM admins WHERE id = ? LIMIT 1').get(id);
      return toPlain(row);
    },

    getOwnerAdmin() {
      const row = db.prepare('SELECT * FROM admins ORDER BY id ASC LIMIT 1').get();
      return toPlain(row);
    },

    updateAdminPassword(adminId, passwordHash) {
      db.prepare(`
        UPDATE admins
        SET password_hash = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(passwordHash, adminId);
    },

    createSession({ adminId, tokenHash, csrfToken, expiresAtIso }) {
      db.prepare(`
        INSERT INTO sessions (admin_id, token_hash, csrf_token, expires_at)
        VALUES (?, ?, ?, ?)
      `).run(adminId, tokenHash, csrfToken, expiresAtIso);
    },

    getValidSessionByTokenHash(tokenHash) {
      const nowIso = new Date().toISOString();
      const row = db.prepare(`
        SELECT
          s.id AS session_id,
          s.admin_id,
          s.token_hash,
          s.csrf_token,
          s.expires_at,
          a.username
        FROM sessions s
        INNER JOIN admins a ON a.id = s.admin_id
        WHERE s.token_hash = ? AND s.expires_at > ?
        LIMIT 1
      `).get(tokenHash, nowIso);
      return toPlain(row);
    },

    deleteSessionByTokenHash(tokenHash) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    },

    deleteAllAdminSessions(adminId) {
      db.prepare('DELETE FROM sessions WHERE admin_id = ?').run(adminId);
    },

    pruneExpiredSessions() {
      const nowIso = new Date().toISOString();
      db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(nowIso);
    },

    // --- Per-School Manager Sessions ---
    createSchoolSession({ schoolId, tokenHash, csrfToken, expiresAtIso }) {
      db.prepare(`
        INSERT INTO school_sessions (token_hash, school_id, csrf_token, expires_at)
        VALUES (?, ?, ?, ?)
      `).run(tokenHash, schoolId, csrfToken, expiresAtIso);
    },

    getValidSchoolSessionByTokenHash(tokenHash) {
      const nowIso = new Date().toISOString();
      const row = db.prepare(`
        SELECT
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
        LIMIT 1
      `).get(tokenHash, nowIso, SHOWCASE_SLUG);
      return toPlain(row);
    },

    deleteSchoolSessionByTokenHash(tokenHash) {
      db.prepare('DELETE FROM school_sessions WHERE token_hash = ?').run(tokenHash);
    },

    deleteAllSchoolSessions(schoolId) {
      db.prepare('DELETE FROM school_sessions WHERE school_id = ?').run(schoolId);
    },

    pruneExpiredSchoolSessions() {
      const nowIso = new Date().toISOString();
      db.prepare('DELETE FROM school_sessions WHERE expires_at <= ?').run(nowIso);
    },

    // --- Login Attempts Audit Log ---
    recordLoginAttempt({
      method = 'password',
      identifier = '',
      display_name = '',
      status = 'invalid_credentials',
      reason = '',
      ip_address = '',
      country = '',
      user_agent = '',
    } = {}) {
      const safeMethod = String(method || 'password').slice(0, 32);
      const safeIdentifier = String(identifier || '').slice(0, 160);
      const safeDisplayName = String(display_name || '').slice(0, 120);
      const safeStatus = String(status || 'invalid_credentials').slice(0, 40);
      const safeReason = String(reason || '').slice(0, 200);
      const safeIp = String(ip_address || '').slice(0, 64);
      const safeCountry = String(country || '').slice(0, 16);
      const safeUa = String(user_agent || '').slice(0, 220);

      const info = db.prepare(`
        INSERT INTO login_attempts (
          method,
          identifier,
          display_name,
          status,
          reason,
          ip_address,
          country,
          user_agent
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        safeMethod,
        safeIdentifier,
        safeDisplayName,
        safeStatus,
        safeReason,
        safeIp,
        safeCountry,
        safeUa
      );

      const row = db.prepare('SELECT * FROM login_attempts WHERE id = ?').get(Number(info.lastInsertRowid));
      return toPlain(row);
    },

    listLoginAttempts(limit = 100) {
      const safeLimit = Math.min(500, Math.max(1, Math.trunc(Number(limit) || 100)));
      const rows = db.prepare(`
        SELECT id, method, identifier, display_name, status, reason, ip_address, country, user_agent, created_at
        FROM login_attempts
        ORDER BY id DESC
        LIMIT ?
      `).all(safeLimit);
      return toPlainList(rows);
    },

    clearLoginAttempts() {
      const info = db.prepare('DELETE FROM login_attempts').run();
      return Number(info.changes || 0);
    },

    // --- Platform Settings (Singleton id = 1) ---
    getPlatformSettings() {
      const row = db.prepare('SELECT * FROM platform_settings WHERE id = 1 LIMIT 1').get();
      if (!row) {
        return { id: 1, ...DEFAULT_PLATFORM_SETTINGS, updated_at: null };
      }
      return toPlain(row);
    },

    updatePlatformSettings(data) {
      db.prepare(`
        INSERT INTO platform_settings (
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
          updated_at = datetime('now')
      `).run(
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
      );

      return this.getPlatformSettings();
    },
  };
}

module.exports = {
  DEFAULT_SCHOOL,
  SHOWCASE_SLUG,
  SHOWCASE_SCHOOL,
  SHOWCASE_DEMO_REPLIES,
  SHOWCASE_DEMO_IMPACT,
  DEFAULT_PLATFORM_SETTINGS,
  createDatabase,
};
