-- Initial D1 schema and default seed data for Junaih Yarwi Majd Watan

CREATE TABLE IF NOT EXISTS schools (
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

CREATE TABLE IF NOT EXISTS replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  message TEXT NOT NULL,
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

-- Seed default school (idempotent)
INSERT OR IGNORE INTO schools (
  slug,
  school_name,
  teacher_name,
  principal_name,
  is_active,
  is_default
)
VALUES (
  'modern-academy-alwadi',
  'الأكاديمية العصرية (حي الوادي)',
  'أ. أمواج بحر',
  'أ. جواهر السهلي',
  1,
  1
);

-- Seed default platform settings (idempotent)
INSERT OR IGNORE INTO platform_settings (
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
VALUES (
  1,
  'منصة الترقية الإلكترونية',
  'Upgrade',
  'طلب عبر واتساب ١',
  '966547597535',
  'طلب عبر واتساب ٢',
  '966533234429',
  'السلام عليكم، أرغب بطلب نسخة خاصة من مبادرة جنيه يروي مجد وطن باسم مدرستي',
  'https://www.instagram.com/upgrade.sa_academic/',
  'https://t.me/upgrade_sa_academic',
  'https://www.tiktok.com/@upgrade.sa_academic',
  'https://youtube.com/@upgradingeducationplatform',
  'https://sites.google.com/view/upgrade-ex'
);
