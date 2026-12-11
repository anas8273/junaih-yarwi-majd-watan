'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createApp } = require('../src/app');

const PORT = Number(process.env.STAGING_PORT || 3099);
const HOST = '127.0.0.1';
const DB_PATH = path.join(__dirname, '..', 'data', 'staging-preview.db');

// Start from a clean isolated staging DB each time when STAGING_RESET=1
if (process.env.STAGING_RESET === '1' && fs.existsSync(DB_PATH)) {
  fs.rmSync(DB_PATH, { force: true });
}

const { app, db } = createApp({
  databasePath: DB_PATH,
  adminUsername: 'Upgrade',
  adminPassword: process.env.ADMIN_PASSWORD || 'Upgrade@Junaih#2026!',
  nodeEnv: 'development',
});

// Seed two differently named test schools strictly in staging
const testSchools = [
  {
    slug: 'staging-diriyah-1',
    school_name: 'ثانوية الدرعية النموذجية (تجريبي ١)',
    teacher_title: 'رائدة النشاط',
    teacher_name: 'أ. منيرة الدوسري',
    principal_title: 'مديرة المدرسة',
    principal_name: 'أ. هدى العسيري',
    is_active: 1,
    is_default: 0,
  },
  {
    slug: 'staging-khuzama-2',
    school_name: 'متوسطة الخزامى الأهلية (تجريبي ٢)',
    teacher_title: 'وكيلة المدرسة',
    teacher_name: 'أ. ريم الشهري',
    principal_title: 'قائدة المدرسة',
    principal_name: 'أ. نوف الحربي',
    is_active: 1,
    is_default: 0,
  },
];

for (const s of testSchools) {
  if (!db.getSchoolBySlug(s.slug)) {
    db.createSchool(s);
  }
}

app.listen(PORT, HOST, () => {
  console.log(`Staging preview server running at http://${HOST}:${PORT}`);
  console.log(`- Public showcase: http://${HOST}:${PORT}/`);
  console.log(`- Test school 1:   http://${HOST}:${PORT}/s/staging-diriyah-1`);
  console.log(`- Test school 2:   http://${HOST}:${PORT}/s/staging-khuzama-2`);
});
