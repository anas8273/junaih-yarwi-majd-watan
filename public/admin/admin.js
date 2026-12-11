(function () {
  'use strict';

  const state = {
    admin: null,
    csrfToken: null,
    schools: [],
    replies: [],
    versionsData: null,
    activeTab: 'schools',
  };

  // Elements
  const toastEl = document.getElementById('toast');
  const loginView = document.getElementById('login-view');
  const dashboardView = document.getElementById('dashboard-view');
  const loginForm = document.getElementById('login-form');
  const loginError = document.getElementById('login-error');
  const adminBadge = document.getElementById('admin-username-badge');
  const logoutBtn = document.getElementById('logout-btn');

  const statTotalSchools = document.getElementById('stat-total-schools');
  const statActiveSchools = document.getElementById('stat-active-schools');
  const statTotalReplies = document.getElementById('stat-total-replies');
  const statPendingNote = document.getElementById('stat-pending-note');
  const pendingRepliesTabBadge = document.getElementById('pending-replies-tab-badge');
  const statLatestReply = document.getElementById('stat-latest-reply');

  const schoolsList = document.getElementById('schools-list');
  const openPublicQrBtn = document.getElementById('open-public-qr-btn');
  const openCreateSchoolBtn = document.getElementById('open-create-school-btn');
  const refreshVersionsBtn = document.getElementById('refresh-versions-btn');
  const siteCurrentVersionName = document.getElementById('site-current-version-name');
  const siteCurrentVersionCounts = document.getElementById('site-current-version-counts');
  const switcherShowToggle = document.getElementById('switcher-show-toggle');
  const switcherVersionsWrap = document.getElementById('switcher-versions-wrap');
  const switcherVersionsChecks = document.getElementById('switcher-versions-checks');
  const switcherStatusBadge = document.getElementById('switcher-status-badge');
  const saveSwitcherBtn = document.getElementById('save-switcher-btn');
  const saveSwitcherAllBtn = document.getElementById('save-switcher-all-btn');
  const hideSwitcherQuickBtn = document.getElementById('hide-switcher-quick-btn');
  const showAllVersionsQuickBtn = document.getElementById('show-all-versions-quick-btn');
  const versionsCatalogGrid = document.getElementById('versions-catalog-grid');
  const versionsSchoolsList = document.getElementById('versions-schools-list');

  const filterSchool = document.getElementById('filter-school');
  const filterStatus = document.getElementById('filter-status');
  const filterRole = document.getElementById('filter-role');
  const filterSearch = document.getElementById('filter-search');
  const refreshRepliesBtn = document.getElementById('refresh-replies-btn');
  const exportCsvBtn = document.getElementById('export-csv-btn');
  const pendingRepliesBanner = document.getElementById('pending-replies-banner');
  const pendingBannerCount = document.getElementById('pending-banner-count');
  const filterPendingQuickBtn = document.getElementById('filter-pending-quick-btn');
  const approveAllPendingBtn = document.getElementById('approve-all-pending-btn');
  const repliesCountLabel = document.getElementById('replies-count-label');
  const repliesList = document.getElementById('replies-list');

  const changePasswordForm = document.getElementById('change-password-form');
  const passwordFeedback = document.getElementById('password-feedback');
  const googleLoginSection = document.getElementById('google-login-section');
  const googleSigninBtn = document.getElementById('google-signin-btn');
  const refreshAttemptsBtn = document.getElementById('refresh-attempts-btn');
  const clearAttemptsBtn = document.getElementById('clear-attempts-btn');
  const loginAttemptsList = document.getElementById('login-attempts-list');

  const settingsForm = document.getElementById('platform-settings-form');
  const settingsFeedback = document.getElementById('settings-feedback');
  const settingsSaveBtn = document.getElementById('settings-save-btn');
  const settingBrandName = document.getElementById('setting-brand-name');
  const settingBrandSubtitle = document.getElementById('setting-brand-subtitle');
  const settingWa1Label = document.getElementById('setting-wa1-label');
  const settingWa1Number = document.getElementById('setting-wa1-number');
  const settingWa2Label = document.getElementById('setting-wa2-label');
  const settingWa2Number = document.getElementById('setting-wa2-number');
  const settingWaMessage = document.getElementById('setting-wa-message');
  const settingInstagramUrl = document.getElementById('setting-instagram-url');
  const settingTwitterUrl = document.getElementById('setting-twitter-url');
  const settingTiktokUrl = document.getElementById('setting-tiktok-url');
  const settingSnapchatUrl = document.getElementById('setting-snapchat-url');
  const settingWebsiteUrl = document.getElementById('setting-website-url');

  const schoolModal = document.getElementById('school-modal');
  const schoolModalTitle = document.getElementById('school-modal-title');
  const schoolForm = document.getElementById('school-form');
  const schoolFormError = document.getElementById('school-form-error');
  const schoolIdInput = document.getElementById('school-id');
  const schoolNameInput = document.getElementById('school-name');
  const schoolTeacherTitleInput = document.getElementById('school-teacher-title');
  const schoolTeacherInput = document.getElementById('school-teacher');
  const schoolPrincipalTitleInput = document.getElementById('school-principal-title');
  const schoolPrincipalInput = document.getElementById('school-principal');
  const schoolSlugInput = document.getElementById('school-slug');
  const slugPreview = document.getElementById('slug-preview');
  const schoolLogoFileInput = document.getElementById('school-logo-file');
  const schoolLogoPreviewWrap = document.getElementById('school-logo-preview-wrap');
  const schoolLogoPreview = document.getElementById('school-logo-preview');
  const schoolLogoRemoveBtn = document.getElementById('school-logo-remove');
  const schoolLogoStatus = document.getElementById('school-logo-status');
  const schoolActiveInput = document.getElementById('school-active');
  const schoolDefaultInput = document.getElementById('school-default');
  const schoolAdvancedCms = document.getElementById('school-advanced-cms');
  const schoolHeroTitleInput = document.getElementById('school-hero-title');
  const schoolEventSubtitleInput = document.getElementById('school-event-subtitle');
  const schoolTickerTextInput = document.getElementById('school-ticker-text');
  const schoolWelcomeNoteInput = document.getElementById('school-welcome-note');
  const schoolCertTitleInput = document.getElementById('school-cert-title');
  const schoolCertTextInput = document.getElementById('school-cert-text');
  const schoolFooterNoteInput = document.getElementById('school-footer-note');
  const cfgThemeVersion = document.getElementById('cfg-theme-version');
  const cfgGalleryMode = document.getElementById('cfg-gallery-mode');
  const cfgRequireApproval = document.getElementById('cfg-require-approval');
  const cfgAudioMode = document.getElementById('cfg-audio-mode');
  const cfgMuteVideos = document.getElementById('cfg-mute-videos');
  const cfgShowTicker = document.getElementById('cfg-show-ticker');
  const cfgShowJourneyNav = document.getElementById('cfg-show-journey-nav');
  const cfgShowLeadership = document.getElementById('cfg-show-leadership');
  const cfgShowTheater = document.getElementById('cfg-show-theater');
  const cfgShowFilm1 = document.getElementById('cfg-show-film-1');
  const cfgShowFilm2 = document.getElementById('cfg-show-film-2');
  const cfgShowFilm3 = document.getElementById('cfg-show-film-3');
  const cfgShowCoinMuseum = document.getElementById('cfg-show-coin-museum');
  const cfgShowBalanceLab = document.getElementById('cfg-show-balance-lab');
  const cfgShowStories = document.getElementById('cfg-show-stories');
  const cfgShowStation1 = document.getElementById('cfg-show-station-1');
  const cfgShowStation2 = document.getElementById('cfg-show-station-2');
  const cfgShowImpact = document.getElementById('cfg-show-impact');
  const cfgShowShare = document.getElementById('cfg-show-share');
  const cfgShowVersionSwitcher = document.getElementById('cfg-show-version-switcher');
  const cfgShowResponsesLink = document.getElementById('cfg-show-responses-link');
  const cfgAllowPhoto = document.getElementById('cfg-allow-photo');
  const addCustomSectionBtn = document.getElementById('add-custom-section-btn');
  const customSectionsListEl = document.getElementById('custom-sections-list');
  const closeSchoolModalBtn = document.getElementById('close-school-modal');
  const cancelSchoolModalBtn = document.getElementById('cancel-school-modal');

  const replyModal = document.getElementById('reply-modal');
  const replyForm = document.getElementById('reply-form');
  const replyFormError = document.getElementById('reply-form-error');
  const replyEditIdInput = document.getElementById('reply-edit-id');
  const replyEditNameInput = document.getElementById('reply-edit-name');
  const replyEditRoleInput = document.getElementById('reply-edit-role');
  const replyEditMessageInput = document.getElementById('reply-edit-message');
  const replyEditImageWrap = document.getElementById('reply-edit-image-wrap');
  const replyEditImagePreview = document.getElementById('reply-edit-image-preview');
  const replyEditRemoveImageInput = document.getElementById('reply-edit-remove-image');
  const replySaveBtn = document.getElementById('reply-save-btn');
  const closeReplyModalBtn = document.getElementById('close-reply-modal');
  const cancelReplyModalBtn = document.getElementById('cancel-reply-modal');

  const openCreateReplyBtn = document.getElementById('open-create-reply-btn');
  const adminCreateReplyModal = document.getElementById('admin-create-reply-modal');
  const adminCreateReplyForm = document.getElementById('admin-create-reply-form');
  const adminCreateReplySchool = document.getElementById('admin-create-reply-school');
  const adminCreateReplyName = document.getElementById('admin-create-reply-name');
  const adminCreateReplyRole = document.getElementById('admin-create-reply-role');
  const adminCreateReplyMessage = document.getElementById('admin-create-reply-message');
  const adminCreateReplyPublic = document.getElementById('admin-create-reply-public');
  const adminCreateReplyPublicNameWrap = document.getElementById('admin-create-reply-public-name-wrap');
  const adminCreateReplyPublicName = document.getElementById('admin-create-reply-public-name');
  const adminCreateReplyPhotoInput = document.getElementById('admin-create-reply-photo');
  const adminCreateReplyPhotoWrap = document.getElementById('admin-create-reply-photo-wrap');
  const adminCreateReplyPhotoPreview = document.getElementById('admin-create-reply-photo-preview');
  const adminCreateReplyPhotoClear = document.getElementById('admin-create-reply-photo-clear');
  const adminCreateReplyError = document.getElementById('admin-create-reply-error');
  const adminCreateReplySaveBtn = document.getElementById('admin-create-reply-save');
  const closeCreateReplyModalBtn = document.getElementById('close-create-reply-modal');
  const cancelCreateReplyModalBtn = document.getElementById('cancel-create-reply-modal');

  const schoolCredentialsModal = document.getElementById('school-credentials-modal');
  const closeCredentialsModalBtn = document.getElementById('close-credentials-modal');
  const cancelCredentialsModalBtn = document.getElementById('cancel-credentials-modal');
  const credSchoolNameEl = document.getElementById('cred-school-name');
  const credStatusBadgeEl = document.getElementById('cred-status-badge');
  const credUsernamePillEl = document.getElementById('cred-username-pill');
  const credOpenPortalLink = document.getElementById('cred-open-portal-link');
  const credInitUrlEl = document.getElementById('cred-init-url');
  const credManageUrlEl = document.getElementById('cred-manage-url');
  const credCopyInitUrlBtn = document.getElementById('cred-copy-init-url');
  const credCopyManageUrlBtn = document.getElementById('cred-copy-manage-url');
  const credRevealBox = document.getElementById('cred-reveal-box');
  const credRevealUsernameEl = document.getElementById('cred-reveal-username');
  const credRevealPasswordEl = document.getElementById('cred-reveal-password');
  const credCopyUsernameBtn = document.getElementById('cred-copy-username-btn');
  const credCopyPasswordBtn = document.getElementById('cred-copy-password-btn');
  const credCopyWhatsappBtn = document.getElementById('cred-copy-whatsapp-btn');
  const credGenerateRandomBtn = document.getElementById('cred-generate-random-btn');
  const credToggleEnabledBtn = document.getElementById('cred-toggle-enabled-btn');
  const credCustomForm = document.getElementById('cred-custom-form');
  const credCustomUsernameInput = document.getElementById('cred-custom-username');
  const credCustomPasswordInput = document.getElementById('cred-custom-password');
  const credFeedbackEl = document.getElementById('cred-feedback');
  const credCustomSaveBtn = document.getElementById('cred-custom-save-btn');

  const schoolQrModal = document.getElementById('school-qr-modal');
  const closeQrModalBtn = document.getElementById('close-qr-modal');
  const qrModalSchoolName = document.getElementById('qr-modal-school-name');
  const qrPreviewCanvas = document.getElementById('qr-preview-canvas');
  const qrModalUrl = document.getElementById('qr-modal-url');
  const qrDownloadPosterBtn = document.getElementById('qr-download-poster-btn');
  const qrCopyUrlBtn = document.getElementById('qr-copy-url-btn');
  const qrOpenUrlLink = document.getElementById('qr-open-url-link');
  let activeQrTarget = null;

  let currentSchoolLogoData = null;
  let currentCustomSections = [];
  let currentSchoolVisibleVersions = ['v3_creative', 'v2_diriyah_gate', 'v1_original'];
  let activeCredSchool = null;
  let activePlaintextCredentials = null;
  let adminNewReplyPhotoData = null;

  const MAX_CUSTOM_SECTIONS = 6;
  const ALLOWED_AUDIO_MODES = ['full', 'welcome_only', 'off'];
  const ALLOWED_THEME_VERSIONS = ['v3_creative', 'v2_diriyah_gate', 'v1_original'];
  function normalizeThemeVersion(raw) {
    if (raw === 'v1_original' || raw === 'classic_v1') return 'v1_original';
    if (raw === 'v2_diriyah_gate') return 'v2_diriyah_gate';
    return 'v3_creative';
  }
  const VERSION_LABELS = {
    v3_creative: '✨ النسخة الإبداعية (المعتمدة)',
    v2_diriyah_gate: '🏛️ النسخة ٢ (بوابة الدرعية)',
    v1_original: '📜 النسخة ١ (الأصلية)',
  };
  const VERSION_FULL_NAMES = {
    v3_creative: 'النسخة النهائية الإبداعية (المعتمدة ✦)',
    v2_diriyah_gate: 'النسخة ٢ — بوابة الدرعية الفاخرة',
    v1_original: 'النسخة ١ — الإصدار الأصلي الأول',
  };
  const ALLOWED_GALLERY_MODES = ['choice', 'public_only', 'private_only'];

  function parseCustomConfig(raw) {
    let obj = {};
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      obj = raw;
    } else if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          obj = parsed;
        }
      } catch {
        obj = {};
      }
    }
    const rawAudioMode = typeof obj.audio_mode === 'string' ? obj.audio_mode : '';
    const audio_mode = ALLOWED_AUDIO_MODES.includes(rawAudioMode)
      ? rawAudioMode
      : (obj.allow_audio === false ? 'off' : 'full');
    const theme_version = normalizeThemeVersion(obj.theme_version);
    const gallery_mode = typeof obj.gallery_mode === 'string' && ALLOWED_GALLERY_MODES.includes(obj.gallery_mode)
      ? obj.gallery_mode
      : 'choice';
    const custom_sections = Array.isArray(obj.custom_sections)
      ? obj.custom_sections
          .filter((item) => item && typeof item === 'object' && !Array.isArray(item))
          .slice(0, MAX_CUSTOM_SECTIONS)
          .map((item) => ({
            badge: typeof item.badge === 'string' ? item.badge : '',
            title: typeof item.title === 'string' ? item.title : '',
            body: typeof item.body === 'string' ? item.body : '',
            position: item.position === 'bottom' ? 'bottom' : 'top',
          }))
      : [];
    return {
      hero_title: typeof obj.hero_title === 'string' ? obj.hero_title : '',
      event_subtitle: typeof obj.event_subtitle === 'string' ? obj.event_subtitle : '',
      ticker_text: typeof obj.ticker_text === 'string' ? obj.ticker_text : '',
      welcome_note: typeof obj.welcome_note === 'string' ? obj.welcome_note : '',
      cert_title: typeof obj.cert_title === 'string' ? obj.cert_title : '',
      cert_text: typeof obj.cert_text === 'string' ? obj.cert_text : '',
      footer_note: typeof obj.footer_note === 'string' ? obj.footer_note : '',
      theme_version,
      gallery_mode,
      audio_mode,
      mute_videos: obj.mute_videos === true,
      show_ticker: obj.show_ticker !== false,
      show_journey_nav: obj.show_journey_nav !== false,
      show_leadership: obj.show_leadership !== false,
      show_theater: obj.show_theater !== false,
      show_film_1: obj.show_film_1 !== false,
      show_film_2: obj.show_film_2 !== false,
      show_film_3: obj.show_film_3 !== false,
      show_coin_museum: obj.show_coin_museum !== false,
      show_balance_lab: obj.show_balance_lab !== false,
      show_stories: obj.show_stories !== false,
      show_station_1: obj.show_station_1 !== false,
      show_station_2: obj.show_station_2 !== false,
      show_impact: obj.show_impact !== false,
      show_share: obj.show_share !== false,
      show_responses_link: obj.show_responses_link !== false,
      allow_photo_upload: obj.allow_photo_upload !== false,
      allow_audio: audio_mode !== 'off',
      show_version_switcher: obj.show_version_switcher !== false,
      require_reply_approval: obj.require_reply_approval === true,
      visible_theme_versions: Array.isArray(obj.visible_theme_versions)
        ? ALLOWED_THEME_VERSIONS.filter((id) => obj.visible_theme_versions.map(normalizeThemeVersion).includes(id))
        : [...ALLOWED_THEME_VERSIONS],
      custom_sections,
    };
  }

  function renderCustomSectionsEditor() {
    if (!customSectionsListEl) return;
    customSectionsListEl.innerHTML = '';

    if (addCustomSectionBtn) {
      addCustomSectionBtn.disabled = currentCustomSections.length >= MAX_CUSTOM_SECTIONS;
    }

    if (!currentCustomSections.length) {
      const empty = document.createElement('div');
      empty.className = 'custom-sections-empty';
      empty.textContent = 'لا توجد أقسام مخصصة بعد. اضغطي «+ إضافة قسم مخصص» لإضافة كلمة مديرة أو إعلان أو فعالية خاصة بالمدرسة.';
      customSectionsListEl.appendChild(empty);
      return;
    }

    currentCustomSections.forEach((sec, idx) => {
      const card = document.createElement('div');
      card.className = 'custom-section-editor-card';

      const head = document.createElement('div');
      head.className = 'custom-section-editor-head';

      const num = document.createElement('span');
      num.className = 'custom-section-editor-num';
      num.textContent = `قسم مخصص #${idx + 1}`;

      const actions = document.createElement('div');
      actions.className = 'custom-section-editor-actions';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'btn ghost small';
      upBtn.textContent = '▲';
      upBtn.title = 'تحريك لأعلى';
      upBtn.setAttribute('aria-label', 'تحريك القسم لأعلى');
      upBtn.disabled = idx === 0;
      upBtn.addEventListener('click', () => {
        if (idx === 0) return;
        const tmp = currentCustomSections[idx - 1];
        currentCustomSections[idx - 1] = currentCustomSections[idx];
        currentCustomSections[idx] = tmp;
        renderCustomSectionsEditor();
      });

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'btn ghost small';
      downBtn.textContent = '▼';
      downBtn.title = 'تحريك لأسفل';
      downBtn.setAttribute('aria-label', 'تحريك القسم لأسفل');
      downBtn.disabled = idx === currentCustomSections.length - 1;
      downBtn.addEventListener('click', () => {
        if (idx >= currentCustomSections.length - 1) return;
        const tmp = currentCustomSections[idx + 1];
        currentCustomSections[idx + 1] = currentCustomSections[idx];
        currentCustomSections[idx] = tmp;
        renderCustomSectionsEditor();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn danger small';
      delBtn.textContent = '🗑️';
      delBtn.title = 'حذف القسم';
      delBtn.setAttribute('aria-label', 'حذف القسم المخصص');
      delBtn.addEventListener('click', () => {
        currentCustomSections.splice(idx, 1);
        renderCustomSectionsEditor();
      });

      actions.append(upBtn, downBtn, delBtn);
      head.append(num, actions);

      const topRow = document.createElement('div');
      topRow.className = 'settings-two-col';

      const badgeLabel = document.createElement('label');
      const badgeSpan = document.createElement('span');
      badgeSpan.textContent = 'شارة القسم (اختياري)';
      const badgeInput = document.createElement('input');
      badgeInput.type = 'text';
      badgeInput.maxLength = 60;
      badgeInput.placeholder = 'مثال: ✦ كلمة قائدة المدرسة ✦';
      badgeInput.value = sec.badge || '';
      badgeInput.addEventListener('input', () => {
        sec.badge = badgeInput.value;
      });
      badgeLabel.append(badgeSpan, badgeInput);

      const posLabel = document.createElement('label');
      const posSpan = document.createElement('span');
      posSpan.textContent = 'موضع العرض';
      const posSelect = document.createElement('select');
      const optTop = document.createElement('option');
      optTop.value = 'top';
      optTop.textContent = 'أعلى الرحلة (بعد القيادة)';
      const optBottom = document.createElement('option');
      optBottom.value = 'bottom';
      optBottom.textContent = 'قبل الشهادة والمشاركة';
      posSelect.append(optTop, optBottom);
      posSelect.value = sec.position === 'bottom' ? 'bottom' : 'top';
      posSelect.addEventListener('change', () => {
        sec.position = posSelect.value === 'bottom' ? 'bottom' : 'top';
      });
      posLabel.append(posSpan, posSelect);

      topRow.append(badgeLabel, posLabel);

      const titleLabel = document.createElement('label');
      const titleSpan = document.createElement('span');
      titleSpan.textContent = 'عنوان القسم *';
      const titleInput = document.createElement('input');
      titleInput.type = 'text';
      titleInput.dataset.sectionField = 'title';
      titleInput.dataset.sectionIndex = String(idx);
      titleInput.maxLength = 120;
      titleInput.placeholder = 'مثال: كلمة مديرة المدرسة بمناسبة ٣٠٠ عام';
      titleInput.value = sec.title || '';
      titleInput.addEventListener('input', () => {
        sec.title = titleInput.value;
      });
      titleLabel.append(titleSpan, titleInput);

      const bodyLabel = document.createElement('label');
      const bodySpan = document.createElement('span');
      bodySpan.textContent = 'محتوى القسم *';
      const bodyTextarea = document.createElement('textarea');
      bodyTextarea.rows = 3;
      bodyTextarea.dataset.sectionField = 'body';
      bodyTextarea.dataset.sectionIndex = String(idx);
      bodyTextarea.maxLength = 1200;
      bodyTextarea.placeholder = 'اكتبي محتوى القسم المخصص هنا...';
      bodyTextarea.value = sec.body || '';
      bodyTextarea.addEventListener('input', () => {
        sec.body = bodyTextarea.value;
      });
      bodyLabel.append(bodySpan, bodyTextarea);

      card.append(head, topRow, titleLabel, bodyLabel);
      customSectionsListEl.appendChild(card);
    });
  }

  function fillSchoolCustomConfig(raw) {
    const cfg = parseCustomConfig(raw);
    if (schoolHeroTitleInput) schoolHeroTitleInput.value = cfg.hero_title;
    if (schoolEventSubtitleInput) schoolEventSubtitleInput.value = cfg.event_subtitle;
    if (schoolTickerTextInput) schoolTickerTextInput.value = cfg.ticker_text;
    if (schoolWelcomeNoteInput) schoolWelcomeNoteInput.value = cfg.welcome_note;
    if (schoolCertTitleInput) schoolCertTitleInput.value = cfg.cert_title;
    if (schoolCertTextInput) schoolCertTextInput.value = cfg.cert_text;
    if (schoolFooterNoteInput) schoolFooterNoteInput.value = cfg.footer_note;
    if (cfgThemeVersion) cfgThemeVersion.value = cfg.theme_version;
    if (cfgGalleryMode) cfgGalleryMode.value = cfg.gallery_mode;
    if (cfgRequireApproval) cfgRequireApproval.checked = cfg.require_reply_approval === true;
    if (cfgAudioMode) cfgAudioMode.value = cfg.audio_mode;
    if (cfgMuteVideos) cfgMuteVideos.checked = cfg.mute_videos;
    if (cfgShowTicker) cfgShowTicker.checked = cfg.show_ticker;
    if (cfgShowJourneyNav) cfgShowJourneyNav.checked = cfg.show_journey_nav;
    if (cfgShowLeadership) cfgShowLeadership.checked = cfg.show_leadership;
    if (cfgShowTheater) cfgShowTheater.checked = cfg.show_theater;
    if (cfgShowFilm1) cfgShowFilm1.checked = cfg.show_film_1;
    if (cfgShowFilm2) cfgShowFilm2.checked = cfg.show_film_2;
    if (cfgShowFilm3) cfgShowFilm3.checked = cfg.show_film_3;
    if (cfgShowCoinMuseum) cfgShowCoinMuseum.checked = cfg.show_coin_museum;
    if (cfgShowBalanceLab) cfgShowBalanceLab.checked = cfg.show_balance_lab;
    if (cfgShowStories) cfgShowStories.checked = cfg.show_stories;
    if (cfgShowStation1) cfgShowStation1.checked = cfg.show_station_1;
    if (cfgShowStation2) cfgShowStation2.checked = cfg.show_station_2;
    if (cfgShowImpact) cfgShowImpact.checked = cfg.show_impact;
    if (cfgShowShare) cfgShowShare.checked = cfg.show_share;
    if (cfgShowVersionSwitcher) cfgShowVersionSwitcher.checked = cfg.show_version_switcher;
    if (cfgShowResponsesLink) cfgShowResponsesLink.checked = cfg.show_responses_link;
    if (cfgAllowPhoto) cfgAllowPhoto.checked = cfg.allow_photo_upload;
    currentSchoolVisibleVersions = Array.isArray(cfg.visible_theme_versions)
      ? [...cfg.visible_theme_versions]
      : [...ALLOWED_THEME_VERSIONS];

    currentCustomSections = cfg.custom_sections.map((s) => ({ ...s }));
    renderCustomSectionsEditor();

    if (schoolAdvancedCms) {
      const hasCustomizations = Boolean(
        cfg.hero_title ||
        cfg.event_subtitle ||
        cfg.ticker_text ||
        cfg.welcome_note ||
        cfg.cert_title ||
        cfg.cert_text ||
        cfg.footer_note ||
        cfg.theme_version !== 'v3_creative' ||
        cfg.gallery_mode !== 'choice' ||
        cfg.require_reply_approval === true ||
        cfg.audio_mode !== 'full' ||
        cfg.mute_videos ||
        !cfg.show_ticker ||
        !cfg.show_journey_nav ||
        !cfg.show_leadership ||
        !cfg.show_theater ||
        !cfg.show_film_1 ||
        !cfg.show_film_2 ||
        !cfg.show_film_3 ||
        !cfg.show_coin_museum ||
        !cfg.show_balance_lab ||
        !cfg.show_stories ||
        !cfg.show_station_1 ||
        !cfg.show_station_2 ||
        !cfg.show_impact ||
        !cfg.show_share ||
        !cfg.show_responses_link ||
        !cfg.allow_photo_upload ||
        cfg.custom_sections.length > 0
      );
      schoolAdvancedCms.open = hasCustomizations;
    }
  }

  function readSchoolCustomConfig() {
    const audioMode = cfgAudioMode && ALLOWED_AUDIO_MODES.includes(cfgAudioMode.value)
      ? cfgAudioMode.value
      : 'full';
    const themeVersion = normalizeThemeVersion(cfgThemeVersion ? cfgThemeVersion.value : 'v3_creative');
    const galleryMode = cfgGalleryMode && ALLOWED_GALLERY_MODES.includes(cfgGalleryMode.value)
      ? cfgGalleryMode.value
      : 'choice';
    return {
      hero_title: schoolHeroTitleInput ? schoolHeroTitleInput.value.trim() : '',
      event_subtitle: schoolEventSubtitleInput ? schoolEventSubtitleInput.value.trim() : '',
      ticker_text: schoolTickerTextInput ? schoolTickerTextInput.value.trim() : '',
      welcome_note: schoolWelcomeNoteInput ? schoolWelcomeNoteInput.value.trim() : '',
      cert_title: schoolCertTitleInput ? schoolCertTitleInput.value.trim() : '',
      cert_text: schoolCertTextInput ? schoolCertTextInput.value.trim() : '',
      footer_note: schoolFooterNoteInput ? schoolFooterNoteInput.value.trim() : '',
      theme_version: themeVersion,
      gallery_mode: galleryMode,
      audio_mode: audioMode,
      mute_videos: cfgMuteVideos ? cfgMuteVideos.checked : false,
      show_ticker: cfgShowTicker ? cfgShowTicker.checked : true,
      show_journey_nav: cfgShowJourneyNav ? cfgShowJourneyNav.checked : true,
      show_leadership: cfgShowLeadership ? cfgShowLeadership.checked : true,
      show_theater: cfgShowTheater ? cfgShowTheater.checked : true,
      show_film_1: cfgShowFilm1 ? cfgShowFilm1.checked : true,
      show_film_2: cfgShowFilm2 ? cfgShowFilm2.checked : true,
      show_film_3: cfgShowFilm3 ? cfgShowFilm3.checked : true,
      show_coin_museum: cfgShowCoinMuseum ? cfgShowCoinMuseum.checked : true,
      show_balance_lab: cfgShowBalanceLab ? cfgShowBalanceLab.checked : true,
      show_stories: cfgShowStories ? cfgShowStories.checked : true,
      show_station_1: cfgShowStation1 ? cfgShowStation1.checked : true,
      show_station_2: cfgShowStation2 ? cfgShowStation2.checked : true,
      show_impact: cfgShowImpact ? cfgShowImpact.checked : true,
      show_share: cfgShowShare ? cfgShowShare.checked : true,
      show_version_switcher: cfgShowVersionSwitcher ? cfgShowVersionSwitcher.checked : true,
      require_reply_approval: cfgRequireApproval ? cfgRequireApproval.checked : false,
      visible_theme_versions: [...currentSchoolVisibleVersions],
      show_responses_link: cfgShowResponsesLink ? cfgShowResponsesLink.checked : true,
      allow_photo_upload: cfgAllowPhoto ? cfgAllowPhoto.checked : true,
      allow_audio: audioMode !== 'off',
      custom_sections: currentCustomSections.map((s) => ({
        badge: (s.badge || '').trim(),
        title: (s.title || '').trim(),
        body: (s.body || '').trim(),
        position: s.position === 'bottom' ? 'bottom' : 'top',
      })),
    };
  }

  function isValidLogoDataUrl(val) {
    return typeof val === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(val);
  }

  function setSchoolLogoPreview(logoData) {
    currentSchoolLogoData = isValidLogoDataUrl(logoData) ? logoData : null;
    if (!schoolLogoPreviewWrap || !schoolLogoPreview) return;
    if (currentSchoolLogoData) {
      schoolLogoPreview.src = currentSchoolLogoData;
      schoolLogoPreviewWrap.hidden = false;
      if (schoolLogoStatus) {
        schoolLogoStatus.textContent = 'تم تجهيز شعار المدرسة وجاهز للحفظ.';
      }
    } else {
      schoolLogoPreview.removeAttribute('src');
      schoolLogoPreviewWrap.hidden = true;
      if (schoolLogoStatus) {
        schoolLogoStatus.textContent = 'اختياري • يُضغط تلقائيًا إلى 256px (PNG/JPEG/WebP)';
      }
    }
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('تعذّر قراءة ملف الشعار.'));
      reader.readAsDataURL(file);
    });
  }

  function loadImageElement(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('تعذّر تحميل الصورة المختارة.'));
      img.src = src;
    });
  }

  async function compressSchoolLogo(file) {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!file || !allowedTypes.includes(file.type)) {
      throw new Error('يرجى اختيار صورة بصيغة JPG أو PNG أو WebP فقط.');
    }

    const rawDataUrl = await readFileAsDataUrl(file);
    const img = await loadImageElement(rawDataUrl);

    const maxSide = 256;
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    let targetW = Math.max(1, Math.round((img.naturalWidth || maxSide) * scale));
    let targetH = Math.max(1, Math.round((img.naturalHeight || maxSide) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Max ~180KB decoded (~240,000 base64 chars, well under backend 280,000 char limit)
    const maxDataUrlLen = 235000;

    // Preserve transparency for PNG/WebP when within size budget
    if (file.type === 'image/png' || file.type === 'image/webp') {
      const pngUrl = canvas.toDataURL('image/png');
      if (pngUrl.length <= maxDataUrlLen && isValidLogoDataUrl(pngUrl)) {
        return pngUrl;
      }
    }

    // Fallback to white-backed JPEG with stepped quality
    const drawJpeg = (w, h, quality) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const cctx = c.getContext('2d');
      cctx.fillStyle = '#ffffff';
      cctx.fillRect(0, 0, w, h);
      cctx.imageSmoothingEnabled = true;
      cctx.imageSmoothingQuality = 'high';
      cctx.drawImage(img, 0, 0, w, h);
      return c.toDataURL('image/jpeg', quality);
    };

    for (const q of [0.88, 0.8, 0.72, 0.62]) {
      const jpegUrl = drawJpeg(targetW, targetH, q);
      if (jpegUrl.length <= maxDataUrlLen && isValidLogoDataUrl(jpegUrl)) {
        return jpegUrl;
      }
    }

    // Final compact fallback at 192px
    const smallScale = Math.min(1, 192 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const smallW = Math.max(1, Math.round((img.naturalWidth || 192) * smallScale));
    const smallH = Math.max(1, Math.round((img.naturalHeight || 192) * smallScale));
    const finalUrl = drawJpeg(smallW, smallH, 0.72);
    if (finalUrl.length > maxDataUrlLen || !isValidLogoDataUrl(finalUrl)) {
      throw new Error('حجم الشعار كبير جدًا، يرجى اختيار صورة أصغر حجمًا.');
    }
    return finalUrl;
  }

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 3200);
  }

  async function apiFetch(url, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const headers = { ...(options.headers || {}) };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (method !== 'GET' && method !== 'HEAD' && state.csrfToken) {
      headers['X-CSRF-Token'] = state.csrfToken;
    }

    const res = await fetch(url, {
      ...options,
      method,
      headers,
      credentials: 'same-origin',
      cache: 'no-store',
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (
        res.status === 401 &&
        !url.endsWith('/api/admin/login') &&
        !url.endsWith('/api/admin/login/google') &&
        !url.endsWith('/api/admin/me') &&
        !url.endsWith('/api/admin/change-password')
      ) {
        closeSchoolModal();
        closeReplyModal();
        closeCreateReplyModal();
        closeCredentialsModal();
        showLogin();
        showToast(data.error || 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجددًا.');
      }
      const err = new Error(data.error || 'حدث خطأ غير متوقع.');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function formatDate(isoStr) {
    if (!isoStr) return '—';
    const d = new Date(isoStr.includes('T') ? isoStr : isoStr.replace(' ', 'T') + 'Z');
    if (Number.isNaN(d.getTime())) return isoStr;
    return d.toLocaleString('ar-SA', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function showLogin() {
    state.admin = null;
    state.csrfToken = null;
    dashboardView.hidden = true;
    loginView.hidden = false;
    initGoogleSignIn();
  }

  function showDashboard() {
    loginView.hidden = true;
    dashboardView.hidden = false;
    adminBadge.textContent = `المالك: ${state.admin.username}`;
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll('.tab').forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    document.getElementById('tab-schools').hidden = tabName !== 'schools';
    const tabVersionsEl = document.getElementById('tab-versions');
    if (tabVersionsEl) tabVersionsEl.hidden = tabName !== 'versions';
    document.getElementById('tab-replies').hidden = tabName !== 'replies';
    document.getElementById('tab-security').hidden = tabName !== 'security';
    document.getElementById('tab-settings').hidden = tabName !== 'settings';
    if (tabName === 'versions') {
      loadVersions().catch((err) => {
        if (err.status !== 401) showToast(err.message);
      });
    } else if (tabName === 'replies') {
      loadReplies().catch((err) => {
        if (err.status !== 401) showToast(err.message);
      });
    } else if (tabName === 'security') {
      loadLoginAttempts().catch((err) => {
        if (err.status !== 401) showToast(err.message);
      });
    } else if (tabName === 'settings') {
      settingsFeedback.hidden = true;
      loadPlatformSettings().catch((err) => {
        if (err.status !== 401) showToast(err.message);
      });
    }
  }

  function updatePendingBadges(pendingTotal) {
    const count = Math.max(0, Number(pendingTotal || 0));
    if (pendingRepliesTabBadge) {
      pendingRepliesTabBadge.textContent = String(count);
      pendingRepliesTabBadge.hidden = count === 0;
    }
    if (statPendingNote) {
      statPendingNote.textContent = `⏳ ${count} بانتظار الموافقة`;
      statPendingNote.hidden = count === 0;
    }
    if (pendingRepliesBanner && pendingBannerCount) {
      pendingBannerCount.textContent = String(count);
      pendingRepliesBanner.hidden = count === 0;
    }
  }

  async function loadStats() {
    const stats = await apiFetch('/api/admin/stats');
    statTotalSchools.textContent = String(stats.totalSchools);
    statActiveSchools.textContent = String(stats.activeSchools);
    statTotalReplies.textContent = String(stats.totalReplies);
    statLatestReply.textContent = formatDate(stats.latestReplyAt);
    updatePendingBadges(stats.pendingReplies || 0);
  }

  function populateSchoolFilter() {
    const prev = filterSchool.value;
    filterSchool.innerHTML = '';
    const allOpt = document.createElement('option');
    allOpt.value = '';
    allOpt.textContent = 'جميع المدارس والموقع العام';
    filterSchool.appendChild(allOpt);

    const showcaseOpt = document.createElement('option');
    showcaseOpt.value = 'showcase';
    showcaseOpt.textContent = '🌐 الموقع العام (الصفحة الرئيسية)';
    filterSchool.appendChild(showcaseOpt);

    for (const s of state.schools) {
      const opt = document.createElement('option');
      opt.value = String(s.id);
      opt.textContent = s.school_name;
      filterSchool.appendChild(opt);
    }
    filterSchool.value = prev;

    if (adminCreateReplySchool) {
      const prevCreate = adminCreateReplySchool.value;
      adminCreateReplySchool.innerHTML = '';
      for (const s of state.schools) {
        const opt = document.createElement('option');
        opt.value = String(s.id);
        opt.textContent = s.school_name;
        adminCreateReplySchool.appendChild(opt);
      }
      if (prevCreate && state.schools.some((s) => String(s.id) === prevCreate)) {
        adminCreateReplySchool.value = prevCreate;
      }
    }
  }

  function renderSchools() {
    schoolsList.innerHTML = '';
    if (!state.schools.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'لا توجد مدارس مسجّلة بعد.';
      schoolsList.appendChild(empty);
      return;
    }

    for (const school of state.schools) {
      const card = document.createElement('article');
      card.className = 'school-card';

      const top = document.createElement('div');
      top.className = 'school-card-top';

      const heading = document.createElement('div');
      heading.className = 'school-card-heading';

      if (isValidLogoDataUrl(school.logo_data)) {
        const logoImg = document.createElement('img');
        logoImg.className = 'school-card-logo';
        logoImg.src = school.logo_data;
        logoImg.alt = `شعار ${school.school_name}`;
        logoImg.loading = 'lazy';
        heading.appendChild(logoImg);
      }

      const title = document.createElement('h3');
      title.textContent = school.school_name;
      heading.appendChild(title);

      const badges = document.createElement('div');
      badges.className = 'badges';

      const statusBadge = document.createElement('span');
      statusBadge.className = `badge ${school.is_active ? 'active' : 'inactive'}`;
      statusBadge.textContent = school.is_active ? 'نشطة' : 'متوقفة';
      badges.appendChild(statusBadge);

      if (school.is_default) {
        const defBadge = document.createElement('span');
        defBadge.className = 'badge default';
        defBadge.textContent = 'الافتراضية';
        badges.appendChild(defBadge);
      }

      const schoolCfg = parseCustomConfig(school.custom_config);
      const versionBadge = document.createElement('span');
      versionBadge.className = 'badge';
      versionBadge.textContent = VERSION_LABELS[schoolCfg.theme_version] || VERSION_LABELS.v3_creative;
      badges.appendChild(versionBadge);

      top.append(heading, badges);

      const meta = document.createElement('div');
      meta.className = 'school-meta';

      const teacherBox = document.createElement('div');
      const teacherSmall = document.createElement('small');
      teacherSmall.textContent = school.teacher_title || 'المعلمة';
      const teacherStrong = document.createElement('strong');
      teacherStrong.textContent = school.teacher_name;
      teacherBox.append(teacherSmall, teacherStrong);

      const principalBox = document.createElement('div');
      const principalSmall = document.createElement('small');
      principalSmall.textContent = school.principal_title || 'مديرة المدرسة';
      const principalStrong = document.createElement('strong');
      principalStrong.textContent = school.principal_name;
      principalBox.append(principalSmall, principalStrong);

      const repliesBox = document.createElement('div');
      const repliesSmall = document.createElement('small');
      repliesSmall.textContent = 'عدد المشاركات';
      const repliesStrong = document.createElement('strong');
      repliesStrong.textContent = String(school.reply_count || 0);
      repliesBox.append(repliesSmall, repliesStrong);

      const slugBox = document.createElement('div');
      const slugSmall = document.createElement('small');
      slugSmall.textContent = 'الرابط المختصر';
      const slugStrong = document.createElement('strong');
      slugStrong.textContent = school.slug;
      slugBox.append(slugSmall, slugStrong);

      meta.append(teacherBox, principalBox, repliesBox, slugBox);

      const publicPath = `/s/${school.slug}`;
      const fullPublicUrl = `${location.origin}${publicPath}`;

      const urlBox = document.createElement('div');
      urlBox.className = 'school-url-box';
      const urlInfo = document.createElement('div');
      urlInfo.className = 'school-url-info';
      const urlCaption = document.createElement('small');
      urlCaption.className = 'whitelabel-caption';
      urlCaption.textContent = 'رابط العميلة المستقل (بدون أي حقوق)';
      const codeEl = document.createElement('code');
      codeEl.textContent = publicPath;
      urlInfo.append(urlCaption, codeEl);

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn ghost small';
      copyBtn.textContent = 'نسخ رابط العميلة';
      copyBtn.title = 'ينسخ الرابط المستقل للعميلة بدون أي شعار أو حقوق للمنصة';
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(fullPublicUrl);
          showToast('تم نسخ رابط العميلة المستقل (بدون حقوق المنصة).');
        } catch {
          window.prompt('انسخ رابط العميلة المستقل (بدون حقوق):', fullPublicUrl);
        }
      });
      urlBox.append(urlInfo, copyBtn);

      const portalPill = document.createElement('div');
      if (!school.has_manager_credentials) {
        portalPill.className = 'school-portal-pill is-warn';
        portalPill.textContent = '⚠️ لم تُولّد بيانات دخول بعد';
      } else if (school.manager_enabled === false || school.manager_enabled === 0) {
        portalPill.className = 'school-portal-pill is-disabled';
        portalPill.textContent = `🔒 لوحة المدرسة موقوفة (${school.manager_username || school.slug})`;
      } else {
        portalPill.className = 'school-portal-pill is-enabled';
        portalPill.textContent = `🔑 لوحة المدرسة: ${school.manager_username || school.slug}`;
      }

      const actions = document.createElement('div');
      actions.className = 'school-actions';

      const previewLink = document.createElement('a');
      previewLink.className = 'btn ghost small';
      previewLink.href = publicPath;
      previewLink.target = '_blank';
      previewLink.rel = 'noopener';
      previewLink.textContent = 'معاينة';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn ghost small';
      editBtn.textContent = 'تعديل';
      editBtn.addEventListener('click', () => openSchoolModal(school));

      const credsBtn = document.createElement('button');
      credsBtn.type = 'button';
      credsBtn.className = 'btn primary small';
      credsBtn.textContent = '🔑 بيانات الدخول';
      credsBtn.addEventListener('click', () => openCredentialsModal(school, null));

      const repliesBtn = document.createElement('button');
      repliesBtn.type = 'button';
      repliesBtn.className = 'btn ghost small';
      repliesBtn.textContent = 'المشاركات';
      repliesBtn.addEventListener('click', () => {
        filterSchool.value = String(school.id);
        switchTab('replies');
      });

      const qrBtn = document.createElement('button');
      qrBtn.type = 'button';
      qrBtn.className = 'btn ghost small';
      qrBtn.textContent = '📱 رمز QR';
      qrBtn.title = 'عرض وتحميل بطاقة QR المباشرة للمدرسة';
      qrBtn.addEventListener('click', () => {
        openQrModal({
          title: school.school_name,
          url: fullPublicUrl,
          filename: `qr-${school.slug}.png`,
        });
      });

      const impactBtn = document.createElement('button');
      impactBtn.type = 'button';
      impactBtn.className = 'btn impact-btn small';
      impactBtn.textContent = '📊 تقرير الأثر PDF';
      impactBtn.title = 'تحميل تقرير قياس الأثر التنفيذي بصيغة PDF (A4 أفقي)';
      impactBtn.addEventListener('click', () => downloadSchoolImpactPdf(school, impactBtn));

      const versionBox = document.createElement('div');
      versionBox.className = 'school-version-switcher';
      const versionBoxLabel = document.createElement('small');
      versionBoxLabel.className = 'school-version-label';
      versionBoxLabel.textContent = 'إصدار التصميم لهذه المدرسة (انقري للتبديل فورًا):';
      const versionPills = document.createElement('div');
      versionPills.className = 'version-pills-group';
      ALLOWED_THEME_VERSIONS.forEach((verId) => {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = `version-pill-btn${schoolCfg.theme_version === verId ? ' is-active' : ''}`;
        pill.textContent = VERSION_LABELS[verId] || verId;
        pill.setAttribute('aria-pressed', String(schoolCfg.theme_version === verId));
        pill.addEventListener('click', () => {
          if (schoolCfg.theme_version === verId) return;
          switchSchoolVersionDirect(school.id, school.school_name, verId, pill);
        });
        versionPills.appendChild(pill);
      });
      versionBox.append(versionBoxLabel, versionPills);

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'btn danger small';
      deleteBtn.textContent = 'حذف';
      if (school.is_default) {
        deleteBtn.disabled = true;
        deleteBtn.title = 'لا يمكن حذف المدرسة الافتراضية';
      }
      deleteBtn.addEventListener('click', () => deleteSchool(school));

      actions.append(previewLink, credsBtn, qrBtn, editBtn, repliesBtn, impactBtn, deleteBtn);

      card.append(top, meta, urlBox, portalPill, versionBox, actions);
      schoolsList.appendChild(card);
    }
  }

  async function switchSchoolVersionDirect(schoolId, schoolName, targetVersion, triggerBtn) {
    if (triggerBtn) triggerBtn.disabled = true;
    try {
      const data = await apiFetch(`/api/admin/versions/schools/${schoolId}`, {
        method: 'PUT',
        body: JSON.stringify({ theme_version: targetVersion }),
      });
      if (state.versionsData) {
        state.versionsData = {
          ...state.versionsData,
          siteVersion: data.siteVersion,
          schools: data.schools,
          counts: data.counts,
        };
      }
      await Promise.all([loadSchools(), state.activeTab === 'versions' ? loadVersions() : Promise.resolve()]);
      showToast(`تم تبديل «${schoolName}» إلى ${VERSION_FULL_NAMES[targetVersion] || targetVersion} بنجاح.`);
    } catch (err) {
      showToast(err.message || 'تعذّر تبديل إصدار المدرسة حاليًا.');
    } finally {
      if (triggerBtn) triggerBtn.disabled = false;
    }
  }

  async function applySiteVersion(targetVersion, applyToAllSchools, triggerBtn) {
    if (applyToAllSchools) {
      const label = VERSION_FULL_NAMES[targetVersion] || targetVersion;
      const confirmed = window.confirm(
        `هل تريدين تطبيق «${label}» على الموقع العام (/) وجميع المدارس المسجّلة دفعة واحدة؟\n(لن تتأثر بيانات المدارس أو المشاركات أو الإعدادات الأخرى)`
      );
      if (!confirmed) return;
    }
    if (triggerBtn) triggerBtn.disabled = true;
    try {
      const data = await apiFetch('/api/admin/versions/site', {
        method: 'PUT',
        body: JSON.stringify({
          theme_version: targetVersion,
          apply_to_all_schools: Boolean(applyToAllSchools),
        }),
      });
      state.versionsData = data;
      renderVersionsTab();
      await loadSchools();
      const label = VERSION_FULL_NAMES[targetVersion] || targetVersion;
      showToast(
        applyToAllSchools
          ? `تم تطبيق «${label}» على الموقع العام وجميع المدارس (${data.updatedSchoolsCount || 0} مدرسة) بنجاح.`
          : `تم تحديث إصدار الموقع العام (/) إلى «${label}» بنجاح.`
      );
    } catch (err) {
      showToast(err.message || 'تعذّر تحديث إصدار الموقع حاليًا.');
    } finally {
      if (triggerBtn) triggerBtn.disabled = false;
    }
  }

  function getSelectedSwitcherVersionsFromUI() {
    if (!switcherVersionsChecks) return [...ALLOWED_THEME_VERSIONS];
    return Array.from(switcherVersionsChecks.querySelectorAll('input[name="visible-version"]:checked')).map((el) => el.value);
  }

  function updateSwitcherPreviewBadge() {
    if (!switcherStatusBadge) return;
    const isEnabled = Boolean(switcherShowToggle && switcherShowToggle.checked);
    const chosen = getSelectedSwitcherVersionsFromUI();
    const summary = state.versionsData && state.versionsData.switcherSummary;
    const schoolsText = summary
      ? ` • المدارس: ${summary.schoolsShowingCount}/${summary.totalSchools}`
      : '';
    if (switcherVersionsWrap) {
      switcherVersionsWrap.classList.toggle('is-dimmed', !isEnabled);
    }
    if (!isEnabled || chosen.length === 0) {
      switcherStatusBadge.className = 'badge inactive';
      switcherStatusBadge.textContent = `🙈 الموقع العام: مخفية${schoolsText}`;
    } else {
      switcherStatusBadge.className = 'badge default';
      switcherStatusBadge.textContent = `✓ الموقع العام: ظاهرة (${chosen.length}/3)${schoolsText}`;
    }
  }

  function renderSwitcherControlCard(switcherConfig) {
    const cfg = switcherConfig || {
      show_version_switcher: true,
      visible_theme_versions: [...ALLOWED_THEME_VERSIONS],
    };
    const show = cfg.show_version_switcher !== false;
    const visibleSet = new Set(Array.isArray(cfg.visible_theme_versions) ? cfg.visible_theme_versions : ALLOWED_THEME_VERSIONS);
    if (switcherShowToggle) {
      switcherShowToggle.checked = show;
    }
    if (switcherVersionsChecks) {
      switcherVersionsChecks.querySelectorAll('input[name="visible-version"]').forEach((input) => {
        input.checked = visibleSet.has(input.value);
      });
    }
    updateSwitcherPreviewBadge();
  }

  async function saveVersionSwitcherConfig(overrideShow, overrideVisible, scope = 'site', triggerBtn = null) {
    const showVersionSwitcher = typeof overrideShow === 'boolean'
      ? overrideShow
      : Boolean(switcherShowToggle && switcherShowToggle.checked);
    const visibleThemeVersions = Array.isArray(overrideVisible)
      ? overrideVisible
      : getSelectedSwitcherVersionsFromUI();

    if (triggerBtn) triggerBtn.disabled = true;
    try {
      const data = await apiFetch('/api/admin/versions/switcher', {
        method: 'PUT',
        body: JSON.stringify({
          show_version_switcher: showVersionSwitcher,
          visible_theme_versions: visibleThemeVersions,
          scope,
        }),
      });
      state.versionsData = data;
      renderVersionsTab();
      if (scope === 'all' || scope === 'schools') {
        await loadSchools();
      }
      const hiddenNow = !showVersionSwitcher || visibleThemeVersions.length === 0;
      if (scope === 'all') {
        showToast(
          hiddenNow
            ? `تم إخفاء أيقونة «🎨 الإصدارات» من الموقع العام وجميع المدارس (${data.updatedSchoolsCount || 0} مدرسة).`
            : `تم تفعيل قائمة الإصدارات (${visibleThemeVersions.length} إصدارات) على الموقع العام وجميع المدارس (${data.updatedSchoolsCount || 0} مدرسة).`
        );
      } else {
        showToast(
          hiddenNow
            ? 'تم إخفاء أيقونة «🎨 الإصدارات» من الموقع العام (/) فقط بنجاح.'
            : `تم تحديث قائمة الإصدارات الظاهرة على الموقع العام (${visibleThemeVersions.length} إصدارات) بنجاح.`
        );
      }
    } catch (err) {
      showToast(err.message || 'تعذّر حفظ إعدادات ظهور الإصدارات حاليًا.');
    } finally {
      if (triggerBtn) triggerBtn.disabled = false;
    }
  }

  async function updateSchoolSwitcherDirect(schoolId, schoolName, showVersionSwitcher, visibleThemeVersions, triggerBtn) {
    if (triggerBtn) triggerBtn.disabled = true;
    try {
      const data = await apiFetch(`/api/admin/versions/schools/${schoolId}/switcher`, {
        method: 'PUT',
        body: JSON.stringify({
          show_version_switcher: Boolean(showVersionSwitcher),
          visible_theme_versions: visibleThemeVersions,
        }),
      });
      if (state.versionsData) {
        state.versionsData = {
          ...state.versionsData,
          siteVersion: data.siteVersion,
          switcherConfig: data.switcherConfig,
          switcherSummary: data.switcherSummary,
          schools: data.schools,
          counts: data.counts,
        };
      }
      renderVersionsTab();
      await loadSchools();
      const visibleNow = Boolean(showVersionSwitcher && visibleThemeVersions.length > 0);
      showToast(
        visibleNow
          ? `تم إظهار أيقونة الإصدارات لـ «${schoolName}» (${visibleThemeVersions.length} إصدارات).`
          : `تم إخفاء أيقونة الإصدارات عن «${schoolName}» بنجاح.`
      );
    } catch (err) {
      showToast(err.message || 'تعذّر تحديث إعداد أيقونة الإصدارات للمدرسة.');
    } finally {
      if (triggerBtn) triggerBtn.disabled = false;
    }
  }

  function renderVersionsTab() {
    if (!versionsCatalogGrid || !versionsSchoolsList) return;
    const data = state.versionsData;
    if (!data) return;

    const versions = Array.isArray(data.versions) ? data.versions : [];
    const siteVersion = normalizeThemeVersion(data.siteVersion);
    const counts = data.counts || { v2_diriyah_gate: 0, v1_original: 0, v3_creative: 0, totalSchools: 0 };
    const schools = Array.isArray(data.schools) ? data.schools : [];

    renderSwitcherControlCard(data.switcherConfig);

    if (siteCurrentVersionName) {
      siteCurrentVersionName.textContent = VERSION_FULL_NAMES[siteVersion] || siteVersion;
    }
    if (siteCurrentVersionCounts) {
      siteCurrentVersionCounts.textContent =
        `توزيع المدارس (${counts.totalSchools}): بوابة الدرعية (${counts.v2_diriyah_gate || 0}) • الأصلية (${counts.v1_original || 0}) • الإبداعية (${counts.v3_creative || 0})`;
    }

    versionsCatalogGrid.innerHTML = '';
    for (const ver of versions) {
      const isSiteActive = siteVersion === ver.id;
      const schoolCount = Number(counts[ver.id] || 0);

      const card = document.createElement('article');
      card.className = `version-catalog-card${isSiteActive ? ' is-site-active' : ''}`;

      const head = document.createElement('div');
      head.className = 'version-card-head';

      const titleWrap = document.createElement('div');
      const badge = document.createElement('span');
      badge.className = `badge${isSiteActive ? ' default' : ''}`;
      badge.textContent = isSiteActive ? '✓ مُفعّل على الموقع العام' : (ver.badge || ver.id);
      const title = document.createElement('h4');
      title.textContent = ver.name;
      titleWrap.append(badge, title);

      const countPill = document.createElement('span');
      countPill.className = 'version-count-pill';
      countPill.textContent = `${schoolCount} مدرسة`;

      head.append(titleWrap, countPill);

      const desc = document.createElement('p');
      desc.className = 'version-card-desc';
      desc.textContent = ver.summary || '';

      const list = document.createElement('ul');
      list.className = 'version-highlights';
      (ver.highlights || []).forEach((item) => {
        const li = document.createElement('li');
        li.textContent = item;
        list.appendChild(li);
      });

      const actions = document.createElement('div');
      actions.className = 'version-card-actions';

      const applySiteBtn = document.createElement('button');
      applySiteBtn.type = 'button';
      applySiteBtn.className = `btn ${isSiteActive ? 'ghost' : 'primary'} small`;
      applySiteBtn.textContent = isSiteActive ? '✓ مُفعّل على الموقع العام (/)' : 'تطبيق على الموقع العام (/)';
      applySiteBtn.disabled = isSiteActive;
      applySiteBtn.addEventListener('click', () => applySiteVersion(ver.id, false, applySiteBtn));

      const applyAllBtn = document.createElement('button');
      applyAllBtn.type = 'button';
      applyAllBtn.className = 'btn ghost small';
      applyAllBtn.textContent = 'تطبيق على الموقع كامل + جميع المدارس';
      applyAllBtn.addEventListener('click', () => applySiteVersion(ver.id, true, applyAllBtn));

      const previewLink = document.createElement('a');
      previewLink.className = 'btn ghost small';
      previewLink.href = `/?preview_version=${encodeURIComponent(ver.id)}`;
      previewLink.target = '_blank';
      previewLink.rel = 'noopener';
      previewLink.textContent = '👁️ معاينة مباشرة';

      actions.append(applySiteBtn, applyAllBtn, previewLink);
      card.append(head, desc, list, actions);
      versionsCatalogGrid.appendChild(card);
    }

    versionsSchoolsList.innerHTML = '';
    if (!schools.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'لا توجد مدارس مسجّلة بعد.';
      versionsSchoolsList.appendChild(empty);
      return;
    }

    for (const s of schools) {
      const row = document.createElement('div');
      row.className = 'version-school-row';

      const info = document.createElement('div');
      info.className = 'version-school-info';
      const nameEl = document.createElement('strong');
      nameEl.textContent = s.school_name;
      const slugEl = document.createElement('code');
      slugEl.textContent = `/s/${s.slug}`;
      info.append(nameEl, slugEl);

      const controls = document.createElement('div');
      controls.className = 'version-school-controls';

      const pills = document.createElement('div');
      pills.className = 'version-pills-group';
      ALLOWED_THEME_VERSIONS.forEach((verId) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `version-pill-btn${s.theme_version === verId ? ' is-active' : ''}`;
        btn.textContent = VERSION_LABELS[verId] || verId;
        btn.setAttribute('aria-pressed', String(s.theme_version === verId));
        btn.addEventListener('click', () => {
          if (s.theme_version === verId) return;
          switchSchoolVersionDirect(s.id, s.school_name, verId, btn);
        });
        pills.appendChild(btn);
      });

      const schoolPreview = document.createElement('a');
      schoolPreview.className = 'btn ghost small';
      schoolPreview.href = `/s/${encodeURIComponent(s.slug)}`;
      schoolPreview.target = '_blank';
      schoolPreview.rel = 'noopener';
      schoolPreview.textContent = '👁️ معاينة';

      controls.append(pills, schoolPreview);

      const schoolVisibleList = Array.isArray(s.visible_theme_versions)
        ? s.visible_theme_versions
        : [...ALLOWED_THEME_VERSIONS];
      const schoolSwitcherOn = s.show_version_switcher !== false && schoolVisibleList.length > 0;

      const switcherBar = document.createElement('div');
      switcherBar.className = 'school-switcher-bar';

      const toggleIconBtn = document.createElement('button');
      toggleIconBtn.type = 'button';
      toggleIconBtn.className = `school-switcher-toggle-btn${schoolSwitcherOn ? ' is-on' : ''}`;
      toggleIconBtn.textContent = schoolSwitcherOn
        ? `🎨 أيقونة الإصدارات: ظاهرة (${schoolVisibleList.length}/3)`
        : '🙈 أيقونة الإصدارات: مخفية';
      toggleIconBtn.addEventListener('click', () => {
        const nextShow = !schoolSwitcherOn;
        const nextVisible = nextShow && schoolVisibleList.length === 0
          ? [...ALLOWED_THEME_VERSIONS]
          : schoolVisibleList;
        updateSchoolSwitcherDirect(s.id, s.school_name, nextShow, nextVisible, toggleIconBtn);
      });

      const miniChipsWrap = document.createElement('div');
      miniChipsWrap.className = `school-visible-mini-chips${schoolSwitcherOn ? '' : ' is-dimmed'}`;
      const miniLabel = document.createElement('span');
      miniLabel.className = 'school-visible-mini-label';
      miniLabel.textContent = 'الظاهر في القائمة:';
      miniChipsWrap.appendChild(miniLabel);

      const shortChipNames = {
        v3_creative: 'الإبداعية',
        v2_diriyah_gate: 'الدرعية',
        v1_original: 'الأصلية',
      };
      ALLOWED_THEME_VERSIONS.forEach((verId) => {
        const isIn = schoolVisibleList.includes(verId);
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `school-visible-mini-chip${isIn ? ' is-checked' : ''}`;
        chip.textContent = `${isIn ? '✓' : '+'} ${shortChipNames[verId] || verId}`;
        chip.setAttribute('aria-pressed', String(isIn));
        chip.addEventListener('click', () => {
          const nextVisible = isIn
            ? schoolVisibleList.filter((id) => id !== verId)
            : ALLOWED_THEME_VERSIONS.filter((id) => schoolVisibleList.includes(id) || id === verId);
          updateSchoolSwitcherDirect(s.id, s.school_name, nextVisible.length > 0, nextVisible, chip);
        });
        miniChipsWrap.appendChild(chip);
      });

      switcherBar.append(toggleIconBtn, miniChipsWrap);
      row.append(info, controls, switcherBar);
      versionsSchoolsList.appendChild(row);
    }
  }

  async function loadVersions() {
    const data = await apiFetch('/api/admin/versions');
    state.versionsData = data;
    renderVersionsTab();
  }

  async function loadSchools() {
    const data = await apiFetch('/api/admin/schools');
    state.schools = data.schools || [];
    populateSchoolFilter();
    renderSchools();
  }

  function fillSettingsForm(settings) {
    if (!settings) return;
    settingBrandName.value = settings.brand_name || '';
    settingBrandSubtitle.value = settings.brand_subtitle || '';
    settingWa1Label.value = settings.whatsapp_1_label || '';
    settingWa1Number.value = settings.whatsapp_1_number || '';
    settingWa2Label.value = settings.whatsapp_2_label || '';
    settingWa2Number.value = settings.whatsapp_2_number || '';
    settingWaMessage.value = settings.whatsapp_message || '';
    settingInstagramUrl.value = settings.instagram_url || '';
    settingTwitterUrl.value = settings.twitter_url || '';
    settingTiktokUrl.value = settings.tiktok_url || '';
    settingSnapchatUrl.value = settings.snapchat_url || '';
    settingWebsiteUrl.value = settings.website_url || '';
  }

  async function loadPlatformSettings() {
    const data = await apiFetch('/api/admin/settings');
    fillSettingsForm(data.settings);
  }

  function buildRepliesQuery() {
    const params = new URLSearchParams();
    if (filterSchool.value) params.set('school_id', filterSchool.value);
    if (filterStatus && filterStatus.value) params.set('status', filterStatus.value);
    if (filterRole.value) params.set('role', filterRole.value);
    if (filterSearch.value.trim()) params.set('q', filterSearch.value.trim());
    return params.toString();
  }

  async function loadReplies() {
    const qs = buildRepliesQuery();
    const data = await apiFetch(`/api/admin/replies${qs ? `?${qs}` : ''}`);
    state.replies = data.replies || [];
    const totalPending = Number(data.totalPendingCount !== undefined ? data.totalPendingCount : (data.pendingCount || 0));
    updatePendingBadges(totalPending);
    repliesCountLabel.textContent = `عدد المشاركات المطابقة: ${data.total || 0}` + (totalPending > 0 ? ` • بانتظار الموافقة: ${totalPending}` : '');
    renderReplies();
  }

  async function moderateReplyStatus(reply, targetStatus, triggerBtn) {
    if (triggerBtn) triggerBtn.disabled = true;
    try {
      const res = await apiFetch(`/api/admin/replies/${reply.id}/moderate`, {
        method: 'POST',
        body: JSON.stringify({ status: targetStatus }),
      });
      updatePendingBadges(res.totalPendingCount || 0);
      showToast(
        targetStatus === 'approved'
          ? `تم اعتماد ونشر مشاركة «${reply.name}» في المعرض العام ✅`
          : targetStatus === 'rejected'
            ? `تم رفض وإخفاء مشاركة «${reply.name}» من المعرض.`
            : `تمت إعادة مشاركة «${reply.name}» إلى قائمة الانتظار.`
      );
      await Promise.all([loadStats(), loadReplies()]);
    } catch (err) {
      showToast(err.message || 'تعذّر تحديث حالة المشاركة.');
    } finally {
      if (triggerBtn) triggerBtn.disabled = false;
    }
  }

  async function approveAllPending() {
    if (!window.confirm('هل تريدين اعتماد ونشر جميع المشاركات المعلّقة حاليًا؟')) return;
    if (approveAllPendingBtn) approveAllPendingBtn.disabled = true;
    try {
      const body = {};
      if (filterSchool && filterSchool.value) body.school_id = filterSchool.value;
      const res = await apiFetch('/api/admin/replies/approve-all', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      updatePendingBadges(res.totalPendingCount || 0);
      showToast(`تم اعتماد ونشر ${res.approvedCount || 0} مشاركة بنجاح ✅`);
      await Promise.all([loadStats(), loadReplies()]);
    } catch (err) {
      showToast(err.message || 'تعذّر اعتماد المشاركات.');
    } finally {
      if (approveAllPendingBtn) approveAllPendingBtn.disabled = false;
    }
  }

  function openQrModal({ title, url, filename }) {
    if (!schoolQrModal) return;
    activeQrTarget = { title, url, filename: filename || 'junaih-qr.png' };
    if (qrModalSchoolName) qrModalSchoolName.textContent = title || 'مبادرة جنيه يروي مجد وطن';
    if (qrModalUrl) qrModalUrl.textContent = url || location.origin;
    if (qrOpenUrlLink) qrOpenUrlLink.href = url || '/';
    if (qrPreviewCanvas && window.JunaihQR) {
      try {
        window.JunaihQR.drawQrToCanvas(qrPreviewCanvas, url, { size: 260, quietZone: 4, dark: '#241133', light: '#ffffff' });
      } catch (err) {
        showToast('تعذّر توليد رمز QR لهذا الرابط.');
      }
    }
    schoolQrModal.hidden = false;
  }

  function closeQrModal() {
    if (!schoolQrModal) return;
    schoolQrModal.hidden = true;
  }

  let photoLightbox = null;
  let photoLightboxImg = null;

  function ensurePhotoLightbox() {
    if (photoLightbox) return;
    photoLightbox = document.createElement('div');
    photoLightbox.className = 'admin-photo-lightbox';
    photoLightbox.hidden = true;
    photoLightbox.setAttribute('role', 'dialog');
    photoLightbox.setAttribute('aria-modal', 'true');
    photoLightbox.setAttribute('aria-label', 'معاينة الصورة المرفقة');

    const card = document.createElement('div');
    card.className = 'admin-photo-lightbox-card';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'icon-btn admin-photo-lightbox-close';
    closeBtn.setAttribute('aria-label', 'إغلاق');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', closePhotoLightbox);

    photoLightboxImg = document.createElement('img');
    photoLightboxImg.className = 'admin-photo-lightbox-img';
    photoLightboxImg.alt = 'صورة مرفقة مع المشاركة';

    card.append(closeBtn, photoLightboxImg);
    photoLightbox.appendChild(card);
    photoLightbox.addEventListener('click', (e) => {
      if (e.target === photoLightbox) closePhotoLightbox();
    });
    document.body.appendChild(photoLightbox);
  }

  function openPhotoLightbox(src) {
    ensurePhotoLightbox();
    photoLightboxImg.src = src;
    photoLightbox.hidden = false;
  }

  function closePhotoLightbox() {
    if (!photoLightbox) return;
    photoLightbox.hidden = true;
    if (photoLightboxImg) photoLightboxImg.removeAttribute('src');
  }

  function renderReplies() {
    repliesList.innerHTML = '';
    if (!state.replies.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'لا توجد مشاركات مطابقة للبحث الحالي.';
      repliesList.appendChild(empty);
      return;
    }

    const table = document.createElement('table');
    table.className = 'replies-table';

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    ['الاسم', 'المسمى', 'المصدر / المدرسة', 'الحالة', 'المشاركة', 'التاريخ', 'إجراء'].forEach((text) => {
      const th = document.createElement('th');
      th.textContent = text;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);

    const tbody = document.createElement('tbody');
    for (const r of state.replies) {
      const modStatus = r.moderation_status || 'approved';
      const isPublicReply = Number(r.is_public ?? 1) === 1;
      const tr = document.createElement('tr');
      if (modStatus === 'pending') tr.className = 'is-pending-row';
      else if (modStatus === 'rejected') tr.className = 'is-rejected-row';

      const tdName = document.createElement('td');
      tdName.textContent = r.name;

      const tdRole = document.createElement('td');
      tdRole.textContent = r.role;

      const tdSchool = document.createElement('td');
      tdSchool.textContent = r.school_slug === '__showcase__' ? '🌐 الموقع العام' : r.school_name;

      const tdStatus = document.createElement('td');
      const statusPill = document.createElement('span');
      if (modStatus === 'pending') {
        statusPill.className = 'mod-pill is-pending';
        statusPill.textContent = '⏳ بانتظار الموافقة';
      } else if (modStatus === 'rejected') {
        statusPill.className = 'mod-pill is-rejected';
        statusPill.textContent = '🚫 مرفوضة';
      } else {
        statusPill.className = 'mod-pill is-approved';
        statusPill.textContent = '✓ معتمدة';
      }
      tdStatus.appendChild(statusPill);
      if (!isPublicReply) {
        const privPill = document.createElement('span');
        privPill.className = 'mod-pill is-private';
        privPill.textContent = '🔒 خاصة';
        tdStatus.appendChild(privPill);
      }

      const tdMsg = document.createElement('td');
      tdMsg.className = 'msg-cell';
      const msgText = document.createElement('div');
      msgText.className = 'msg-text';
      msgText.textContent = r.message;
      tdMsg.appendChild(msgText);

      if (typeof r.image_data === 'string' && r.image_data.startsWith('data:image/')) {
        const thumbBtn = document.createElement('button');
        thumbBtn.type = 'button';
        thumbBtn.className = 'reply-thumb-btn';
        thumbBtn.setAttribute('aria-label', 'عرض الصورة المرفقة');
        const thumbImg = document.createElement('img');
        thumbImg.className = 'reply-thumb-img';
        thumbImg.loading = 'lazy';
        thumbImg.alt = 'صورة مرفقة';
        thumbImg.src = r.image_data;
        thumbBtn.appendChild(thumbImg);
        thumbBtn.addEventListener('click', () => openPhotoLightbox(r.image_data));
        tdMsg.appendChild(thumbBtn);
      }

      const tdDate = document.createElement('td');
      tdDate.textContent = formatDate(r.created_at);

      const tdAct = document.createElement('td');
      const actWrap = document.createElement('div');
      actWrap.className = 'reply-actions';

      if (modStatus !== 'approved') {
        const approveBtn = document.createElement('button');
        approveBtn.type = 'button';
        approveBtn.className = 'btn approve small';
        approveBtn.textContent = '✅ اعتماد';
        approveBtn.addEventListener('click', () => moderateReplyStatus(r, 'approved', approveBtn));
        actWrap.appendChild(approveBtn);
      }
      if (modStatus !== 'rejected') {
        const rejectBtn = document.createElement('button');
        rejectBtn.type = 'button';
        rejectBtn.className = 'btn ghost small';
        rejectBtn.textContent = modStatus === 'pending' ? '🚫 رفض' : 'إخفاء';
        rejectBtn.addEventListener('click', () => moderateReplyStatus(r, 'rejected', rejectBtn));
        actWrap.appendChild(rejectBtn);
      }

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn ghost small';
      editBtn.textContent = '✏️ تعديل';
      editBtn.addEventListener('click', () => openReplyModal(r));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn danger small';
      delBtn.textContent = 'حذف';
      delBtn.addEventListener('click', () => deleteReply(r));

      actWrap.append(editBtn, delBtn);
      tdAct.appendChild(actWrap);

      tr.append(tdName, tdRole, tdSchool, tdStatus, tdMsg, tdDate, tdAct);
      tbody.appendChild(tr);
    }

    table.append(thead, tbody);
    repliesList.appendChild(table);
  }

  function updateSlugPreview() {
    const val = schoolSlugInput.value.trim().toLowerCase() || 'auto-generated';
    slugPreview.textContent = `الرابط العام: ${location.origin}/s/${val}`;
  }

  function openSchoolModal(school = null) {
    schoolFormError.hidden = true;
    schoolFormError.textContent = '';
    if (schoolLogoFileInput) {
      schoolLogoFileInput.value = '';
    }

    if (school) {
      schoolModalTitle.textContent = 'تعديل بيانات المدرسة';
      schoolIdInput.value = String(school.id);
      schoolNameInput.value = school.school_name;
      if (schoolTeacherTitleInput) schoolTeacherTitleInput.value = school.teacher_title || 'المعلمة';
      schoolTeacherInput.value = school.teacher_name;
      if (schoolPrincipalTitleInput) schoolPrincipalTitleInput.value = school.principal_title || 'مديرة المدرسة';
      schoolPrincipalInput.value = school.principal_name;
      schoolSlugInput.value = school.slug;
      schoolActiveInput.checked = Boolean(school.is_active);
      schoolDefaultInput.checked = Boolean(school.is_default);
      setSchoolLogoPreview(school.logo_data || null);
      fillSchoolCustomConfig(school.custom_config);
    } else {
      schoolModalTitle.textContent = 'إضافة مدرسة جديدة';
      schoolIdInput.value = '';
      schoolNameInput.value = '';
      if (schoolTeacherTitleInput) schoolTeacherTitleInput.value = 'المعلمة';
      schoolTeacherInput.value = '';
      if (schoolPrincipalTitleInput) schoolPrincipalTitleInput.value = 'مديرة المدرسة';
      schoolPrincipalInput.value = '';
      schoolSlugInput.value = '';
      schoolActiveInput.checked = true;
      schoolDefaultInput.checked = false;
      setSchoolLogoPreview(null);
      fillSchoolCustomConfig(null);
    }

    updateSlugPreview();
    schoolModal.hidden = false;
    schoolNameInput.focus();
  }

  function closeSchoolModal() {
    schoolModal.hidden = true;
  }

  function openReplyModal(reply) {
    if (!replyModal || !reply) return;
    replyFormError.hidden = true;
    replyFormError.textContent = '';
    replyEditIdInput.value = String(reply.id);
    replyEditNameInput.value = reply.name || '';
    replyEditRoleInput.value = reply.role || 'طالبة';
    replyEditMessageInput.value = reply.message || '';

    const hasImage = typeof reply.image_data === 'string' && reply.image_data.startsWith('data:image/');
    if (replyEditRemoveImageInput) replyEditRemoveImageInput.checked = false;
    if (replyEditImageWrap && replyEditImagePreview) {
      if (hasImage) {
        replyEditImagePreview.src = reply.image_data;
        replyEditImageWrap.hidden = false;
      } else {
        replyEditImagePreview.removeAttribute('src');
        replyEditImageWrap.hidden = true;
      }
    }

    replyModal.hidden = false;
    replyEditNameInput.focus();
  }

  function closeReplyModal() {
    if (!replyModal) return;
    replyModal.hidden = true;
  }

  async function copyAdminText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg || 'تم النسخ بنجاح.');
    } catch {
      window.prompt('انسخ النص التالي:', text);
    }
  }

  function buildWhatsAppCredentialsMessage(school, creds) {
    const slug = school.slug;
    const initUrl = `${location.origin}/s/${slug}`;
    const managePath = (creds && creds.managePath) || `/s/${slug}/manage`;
    const manageUrl = `${location.origin}${managePath}`;
    const username = (creds && creds.username) || school.manager_username || slug;
    const password = (creds && creds.password) || '';
    return [
      'مرحبًا بكم في مبادرة «جنيه يروي مجد وطن» ✨',
      `🏫 المدرسة: ${school.school_name}`,
      '',
      '🌐 رابط المبادرة للمشاركات:',
      initUrl,
      '',
      '🔐 رابط لوحة إدارة المدرسة:',
      manageUrl,
      '',
      `👤 اسم المستخدم: ${username}`,
      password ? `🔑 كلمة المرور: ${password}` : '',
      '',
      'يمكنكم من خلال لوحة المدرسة تعديل البيانات والشعار، اختيار التصميم، وإدارة المشاركات بكل خصوصية 💜',
    ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === '')).join('\n');
  }

  function renderCredentialsModalState(school, freshCreds) {
    activeCredSchool = school;
    if (freshCreds !== undefined) {
      activePlaintextCredentials = freshCreds;
    }
    if (!school) return;

    const initPath = `/s/${school.slug}`;
    const managePath = (activePlaintextCredentials && activePlaintextCredentials.managePath) || `/s/${school.slug}/manage`;
    const hasCreds = Boolean(school.has_manager_credentials || (activePlaintextCredentials && activePlaintextCredentials.password));
    const isEnabled = school.manager_enabled !== false && school.manager_enabled !== 0;

    if (credSchoolNameEl) credSchoolNameEl.textContent = school.school_name;
    if (credStatusBadgeEl) {
      if (!hasCreds) {
        credStatusBadgeEl.className = 'badge warn';
        credStatusBadgeEl.textContent = 'غير مُعدّة بعد';
      } else if (!isEnabled) {
        credStatusBadgeEl.className = 'badge inactive';
        credStatusBadgeEl.textContent = 'لوحة المدرسة موقوفة';
      } else {
        credStatusBadgeEl.className = 'badge active';
        credStatusBadgeEl.textContent = 'مفعّلة ونشطة';
      }
    }
    if (credUsernamePillEl) {
      const uname = (activePlaintextCredentials && activePlaintextCredentials.username) || school.manager_username || '—';
      credUsernamePillEl.textContent = `@${uname}`;
    }
    if (credOpenPortalLink) credOpenPortalLink.href = managePath;
    if (credInitUrlEl) credInitUrlEl.textContent = `${location.origin}${initPath}`;
    if (credManageUrlEl) credManageUrlEl.textContent = `${location.origin}${managePath}`;

    if (credToggleEnabledBtn) {
      credToggleEnabledBtn.textContent = isEnabled ? '🔒 إيقاف لوحة المدرسة مؤقتًا' : '🔓 تفعيل لوحة المدرسة';
      credToggleEnabledBtn.className = `btn ${isEnabled ? 'danger' : 'ghost'}`;
    }

    if (credCustomUsernameInput) {
      credCustomUsernameInput.value =
        (activePlaintextCredentials && activePlaintextCredentials.username) || school.manager_username || school.slug || '';
    }
    if (credCustomPasswordInput) {
      credCustomPasswordInput.value = '';
      credCustomPasswordInput.placeholder = hasCreds
        ? 'اتركيه فارغًا للإبقاء على كلمة المرور الحالية'
        : 'أدخلي كلمة مرور جديدة (٦ أحرف فأكثر)';
    }

    if (credRevealBox) {
      const hasPlainPassword = Boolean(activePlaintextCredentials && activePlaintextCredentials.password);
      credRevealBox.hidden = !hasPlainPassword;
      if (hasPlainPassword) {
        if (credRevealUsernameEl) credRevealUsernameEl.textContent = activePlaintextCredentials.username || school.manager_username || '';
        if (credRevealPasswordEl) credRevealPasswordEl.textContent = activePlaintextCredentials.password;
      }
    }
  }

  function openCredentialsModal(school, freshCreds = null) {
    if (!schoolCredentialsModal || !school) return;
    if (credFeedbackEl) {
      credFeedbackEl.hidden = true;
      credFeedbackEl.textContent = '';
    }
    renderCredentialsModalState(school, freshCreds);
    schoolCredentialsModal.hidden = false;
  }

  function closeCredentialsModal() {
    if (!schoolCredentialsModal) return;
    schoolCredentialsModal.hidden = true;
    activePlaintextCredentials = null;
  }

  function syncAdminCreateReplyPublicField() {
    if (!adminCreateReplyPublicNameWrap || !adminCreateReplyPublic) return;
    adminCreateReplyPublicNameWrap.hidden = !adminCreateReplyPublic.checked;
  }

  function clearAdminNewReplyPhoto() {
    adminNewReplyPhotoData = null;
    if (adminCreateReplyPhotoInput) adminCreateReplyPhotoInput.value = '';
    if (adminCreateReplyPhotoWrap) adminCreateReplyPhotoWrap.hidden = true;
    if (adminCreateReplyPhotoPreview) adminCreateReplyPhotoPreview.removeAttribute('src');
  }

  async function compressAdminReplyPhoto(file) {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!file || !allowedTypes.includes(file.type)) {
      throw new Error('يرجى اختيار صورة بصيغة JPG أو PNG أو WebP فقط.');
    }
    const rawDataUrl = await readFileAsDataUrl(file);
    const img = await loadImageElement(rawDataUrl);
    const maxDim = 900;
    let w = img.naturalWidth || img.width;
    let h = img.naturalHeight || img.height;
    if (w > maxDim || h > maxDim) {
      const ratio = Math.min(maxDim / w, maxDim / h);
      w = Math.max(1, Math.round(w * ratio));
      h = Math.max(1, Math.round(h * ratio));
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    let quality = 0.78;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > 340000 && quality > 0.42) {
      quality = Math.max(0.4, quality - 0.12);
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }
    return dataUrl;
  }

  function openCreateReplyModal() {
    if (!adminCreateReplyModal) return;
    if (!state.schools.length) {
      showToast('يرجى إضافة مدرسة أولًا قبل إضافة مشاركة.');
      return;
    }
    if (adminCreateReplyError) {
      adminCreateReplyError.hidden = true;
      adminCreateReplyError.textContent = '';
    }
    clearAdminNewReplyPhoto();
    if (adminCreateReplyForm) adminCreateReplyForm.reset();
    if (adminCreateReplyPublic) adminCreateReplyPublic.checked = false;
    if (adminCreateReplySchool) {
      if (filterSchool && filterSchool.value && filterSchool.value !== 'showcase') {
        adminCreateReplySchool.value = filterSchool.value;
      } else if (state.schools[0]) {
        adminCreateReplySchool.value = String(state.schools[0].id);
      }
    }
    syncAdminCreateReplyPublicField();
    adminCreateReplyModal.hidden = false;
    if (adminCreateReplyName) adminCreateReplyName.focus();
  }

  function closeCreateReplyModal() {
    if (!adminCreateReplyModal) return;
    adminCreateReplyModal.hidden = true;
    clearAdminNewReplyPhoto();
  }

  async function deleteSchool(school) {
    if (!window.confirm(`هل أنت متأكد من حذف مدرسة "${school.school_name}" وجميع مشاركاتها؟`)) {
      return;
    }
    try {
      await apiFetch(`/api/admin/schools/${school.id}`, { method: 'DELETE' });
      showToast('تم حذف المدرسة بنجاح.');
      await Promise.all([loadStats(), loadSchools()]);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function deleteReply(reply) {
    if (!window.confirm(`حذف مشاركة "${reply.name}"؟`)) {
      return;
    }
    try {
      await apiFetch(`/api/admin/replies/${reply.id}`, { method: 'DELETE' });
      showToast('تم حذف المشاركة.');
      await Promise.all([loadStats(), loadSchools(), loadReplies()]);
    } catch (err) {
      showToast(err.message);
    }
  }

  // Executive Impact Report PDF Generator (2200x1556 A4 Landscape -> %PDF-1.4 841.89x595.28 pt)
  function loadImageSafe(src) {
    if (!src) return Promise.resolve(null);
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function truncateCanvasText(ctx, text, maxWidth) {
    const str = String(text || '').trim();
    if (!str) return '—';
    if (ctx.measureText(str).width <= maxWidth) return str;
    let out = str;
    while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
      out = out.slice(0, -1);
    }
    return `${out}…`;
  }

  function drawCircularImage(ctx, img, cx, cy, radius, ringColor, bgFill) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.closePath();
    if (bgFill) {
      ctx.fillStyle = bgFill;
      ctx.fill();
    }
    ctx.clip();
    const imgRatio = (img.naturalWidth || 1) / (img.naturalHeight || 1);
    let drawW = radius * 2;
    let drawH = radius * 2;
    if (imgRatio > 1) {
      drawW = drawH * imgRatio;
    } else if (imgRatio < 1) {
      drawH = drawW / imgRatio;
    }
    ctx.drawImage(img, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = ringColor;
    ctx.stroke();
    ctx.restore();
  }

  function buildA4LandscapePdfFromJpeg(jpegDataUrl, imgWidth, imgHeight) {
    const commaIdx = jpegDataUrl.indexOf(',');
    if (commaIdx === -1) {
      throw new Error('صيغة صورة التقرير غير صالحة.');
    }
    const base64 = jpegDataUrl.slice(commaIdx + 1);
    const binStr = atob(base64);
    const jpegBytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i += 1) {
      jpegBytes[i] = binStr.charCodeAt(i);
    }

    const encoder = new TextEncoder();
    const chunks = [];
    let byteOffset = 0;

    const pushStr = (str) => {
      const bytes = encoder.encode(str);
      chunks.push(bytes);
      byteOffset += bytes.length;
    };
    const pushBytes = (bytes) => {
      chunks.push(bytes);
      byteOffset += bytes.length;
    };

    // PDF 1.4 Header + binary marker
    pushStr('%PDF-1.4\n');
    pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

    const offsets = {};

    // Object 1: Catalog
    offsets[1] = byteOffset;
    pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    // Object 2: Pages
    offsets[2] = byteOffset;
    pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

    // Object 3: Page (A4 Landscape: 841.89 x 595.28 pt)
    offsets[3] = byteOffset;
    pushStr(
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 841.89 595.28] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n'
    );

    // Object 4: JPEG Image XObject
    offsets[4] = byteOffset;
    pushStr(
      `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    );
    pushBytes(jpegBytes);
    pushStr('\nendstream\nendobj\n');

    // Object 5: Page Content Stream
    const contentStream = 'q\n841.89 0 0 595.28 0 0 cm\n/Im0 Do\nQ\n';
    const contentBytes = encoder.encode(contentStream);
    offsets[5] = byteOffset;
    pushStr(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr('endstream\nendobj\n');

    // Exact xref table
    const xrefOffset = byteOffset;
    pushStr('xref\n0 6\n');
    pushStr('0000000000 65535 f \n');
    for (let objNum = 1; objNum <= 5; objNum += 1) {
      pushStr(`${String(offsets[objNum]).padStart(10, '0')} 00000 n \n`);
    }

    pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

    const pdfBytes = new Uint8Array(byteOffset);
    let pos = 0;
    for (const chunk of chunks) {
      pdfBytes.set(chunk, pos);
      pos += chunk.length;
    }
    return pdfBytes;
  }

  async function renderImpactReportCanvas(impact, school) {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const W = 2200;
    const H = 1556;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.direction = 'rtl';

    const schoolMeta = (impact && impact.school) || {};
    const schoolName = schoolMeta.school_name || school.school_name || 'المدرسة';
    const teacherTitle = schoolMeta.teacher_title || school.teacher_title || 'المعلمة';
    const teacherName = schoolMeta.teacher_name || school.teacher_name || '—';
    const principalTitle = schoolMeta.principal_title || school.principal_title || 'مديرة المدرسة';
    const principalName = schoolMeta.principal_name || school.principal_name || '—';
    const logoData = isValidLogoDataUrl(schoolMeta.logo_data)
      ? schoolMeta.logo_data
      : isValidLogoDataUrl(school.logo_data)
        ? school.logo_data
        : null;

    const totalReplies = Number(impact.totalReplies || 0);
    const repliesWithPhotos = Number(impact.repliesWithPhotos || 0);
    const quizCompletions = Number(impact.quizCompletions || 0);
    const avgQuizPercent = Math.round(Number(impact.avgQuizPercent || 0));
    const surveyCount = Number(impact.surveyCount || 0);
    const avgPreRating = Number(impact.avgPreRating || 0);
    const avgPostRating = Number(impact.avgPostRating || 0);
    const knowledgeGrowthPercent = Math.round(Number(impact.knowledgeGrowthPercent || 0));
    const avgSatisfaction = Number(impact.avgSatisfaction || 0);
    const roleBreakdown = impact.roleBreakdown || {};

    const [logoImg, coinImg] = await Promise.all([
      logoData ? loadImageSafe(logoData) : Promise.resolve(null),
      loadImageSafe('/purple.jpeg'),
    ]);

    // 1. Warm Royal Ivory Background
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#fcf9f2');
    bgGrad.addColorStop(0.5, '#f8f2e4');
    bgGrad.addColorStop(1, '#f4ebd8');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Outer & Inner Royal Borders
    ctx.strokeStyle = '#381952';
    ctx.lineWidth = 10;
    ctx.strokeRect(28, 28, W - 56, H - 56);

    ctx.strokeStyle = '#c89d4c';
    ctx.lineWidth = 3;
    ctx.strokeRect(46, 46, W - 92, H - 92);

    // 2. Royal Purple & Gold Header Band
    const headerX = 56;
    const headerY = 56;
    const headerW = W - 112;
    const headerH = 276;

    const headGrad = ctx.createLinearGradient(headerX, headerY, headerX + headerW, headerY + headerH);
    headGrad.addColorStop(0, '#230e36');
    headGrad.addColorStop(0.52, '#3d1c59');
    headGrad.addColorStop(1, '#26103b');
    drawRoundedRectPath(ctx, headerX, headerY, headerW, headerH, 22);
    ctx.fillStyle = headGrad;
    ctx.fill();

    // Gold bottom accent strip inside header
    const goldGrad = ctx.createLinearGradient(headerX, 0, headerX + headerW, 0);
    goldGrad.addColorStop(0, '#a87d35');
    goldGrad.addColorStop(0.5, '#f4d996');
    goldGrad.addColorStop(1, '#a87d35');
    ctx.fillStyle = goldGrad;
    ctx.fillRect(headerX + 24, headerY + headerH - 8, headerW - 48, 5);

    // Optional School Logo (left side of header) & Coin Emblem
    let leftReserved = 100;
    if (coinImg) {
      drawCircularImage(ctx, coinImg, headerX + 112, headerY + headerH / 2, 74, '#f3d897', '#2b133f');
      leftReserved = 225;
    }
    if (logoImg) {
      const logoCx = coinImg ? headerX + 286 : headerX + 124;
      drawCircularImage(ctx, logoImg, logoCx, headerY + headerH / 2, 78, '#f3d897', '#ffffff');
      leftReserved = coinImg ? 400 : 240;
    }

    // Header Titles (right-aligned RTL)
    const textRightX = headerX + headerW - 56;
    const maxHeaderTextW = headerW - leftReserved - 90;

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#f3d897';
    ctx.font = '700 26px "Tajawal", Tahoma, Arial, sans-serif';
    ctx.fillText('✦ مبادرة وطنية تعليمية • توثيق وقياس الأثر التربوي ✦', textRightX, headerY + 62);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 62px "Amiri", Georgia, serif';
    ctx.fillText('تقرير قياس الأثر التنفيذي', textRightX, headerY + 138);

    ctx.fillStyle = '#ead9f6';
    ctx.font = '600 30px "Tajawal", Tahoma, Arial, sans-serif';
    ctx.fillText(
      truncateCanvasText(ctx, `مبادرة «جنيه يروي مجد وطن» — ${schoolName}`, maxHeaderTextW),
      textRightX,
      headerY + 216
    );

    // 3. School Identity & Metadata Strip
    const infoY = 358;
    const infoH = 122;
    drawRoundedRectPath(ctx, 80, infoY, W - 160, infoH, 18);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(200, 157, 76, 0.55)';
    ctx.stroke();

    const dateStr = new Date().toLocaleDateString('ar-SA', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    const infoCols = [
      { label: 'المدرسة', value: schoolName },
      { label: teacherTitle, value: teacherName },
      { label: principalTitle, value: principalName },
      { label: 'تاريخ إصدار التقرير', value: dateStr },
    ];
    const infoColW = (W - 160) / 4;
    infoCols.forEach((col, idx) => {
      // RTL order: index 0 on far right
      const colRightX = W - 80 - idx * infoColW;
      const colLeftX = colRightX - infoColW;
      if (idx > 0) {
        ctx.strokeStyle = 'rgba(200, 157, 76, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(colRightX, infoY + 22);
        ctx.lineTo(colRightX, infoY + infoH - 22);
        ctx.stroke();
      }
      ctx.textAlign = 'right';
      ctx.fillStyle = '#7c5d27';
      ctx.font = '700 22px "Tajawal", Tahoma, Arial, sans-serif';
      ctx.fillText(truncateCanvasText(ctx, col.label, infoColW - 48), colRightX - 26, infoY + 40);

      ctx.fillStyle = '#2a133d';
      ctx.font = '800 27px "Tajawal", Tahoma, Arial, sans-serif';
      ctx.fillText(truncateCanvasText(ctx, col.value, infoColW - 48), colRightX - 26, infoY + 84);
      void colLeftX;
    });

    // 4. Four Executive KPI Cards
    const kpiY = 508;
    const kpiH = 252;
    const kpiGap = 28;
    const kpiTotalW = W - 160;
    const kpiW = (kpiTotalW - kpiGap * 3) / 4;

    const growthPrefix = knowledgeGrowthPercent > 0 ? '+' : '';
    const kpiCards = [
      {
        title: 'إجمالي المشاركات',
        value: String(totalReplies),
        sub: `${repliesWithPhotos} مشاركة موثقة بصور`,
        accent: '#5a2a82',
        valueColor: '#3a1859',
      },
      {
        title: 'متوسط التحدي',
        value: `${avgQuizPercent}%`,
        sub: `${quizCompletions} إكمال للتحدي المعرفي`,
        accent: '#c89236',
        valueColor: '#8d5f12',
      },
      {
        title: 'نسبة نمو المعرفة',
        value: `${growthPrefix}${knowledgeGrowthPercent}%`,
        sub: `القبلي ${avgPreRating.toFixed(1)}/5 • البعدي ${avgPostRating.toFixed(1)}/5`,
        accent: '#2a7b67',
        valueColor: '#1f6453',
      },
      {
        title: 'معدل الرضا',
        value: `${avgSatisfaction.toFixed(1)} / 5`,
        sub: `${surveyCount} تقييم رضا مسجّل`,
        accent: '#8c356c',
        valueColor: '#6f2353',
      },
    ];

    kpiCards.forEach((kpi, idx) => {
      // RTL order: first KPI on far right
      const cardX = W - 80 - (idx + 1) * kpiW - idx * kpiGap;

      ctx.save();
      ctx.shadowColor = 'rgba(35, 14, 54, 0.08)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
      drawRoundedRectPath(ctx, cardX, kpiY, kpiW, kpiH, 20);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();

      drawRoundedRectPath(ctx, cardX, kpiY, kpiW, kpiH, 20);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(200, 157, 76, 0.45)';
      ctx.stroke();

      // Top colored accent bar
      drawRoundedRectPath(ctx, cardX + 24, kpiY + 14, kpiW - 48, 8, 4);
      ctx.fillStyle = kpi.accent;
      ctx.fill();

      const centerX = cardX + kpiW / 2;
      ctx.textAlign = 'center';

      ctx.fillStyle = '#533b66';
      ctx.font = '700 28px "Tajawal", Tahoma, Arial, sans-serif';
      ctx.fillText(kpi.title, centerX, kpiY + 66);

      ctx.fillStyle = kpi.valueColor;
      ctx.font = '700 72px "Amiri", Georgia, serif';
      ctx.fillText(kpi.value, centerX, kpiY + 146);

      ctx.fillStyle = '#6f6478';
      ctx.font = '500 22px "Tajawal", Tahoma, Arial, sans-serif';
      ctx.fillText(truncateCanvasText(ctx, kpi.sub, kpiW - 36), centerX, kpiY + 212);
    });

    // 5. Horizontal Bar Chart Card: Participations by Role
    const chartX = 80;
    const chartY = 790;
    const chartW = W - 160;
    const chartH = 564;

    ctx.save();
    ctx.shadowColor = 'rgba(35, 14, 54, 0.07)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    drawRoundedRectPath(ctx, chartX, chartY, chartW, chartH, 22);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    drawRoundedRectPath(ctx, chartX, chartY, chartW, chartH, 22);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(200, 157, 76, 0.5)';
    ctx.stroke();

    // Chart Header
    ctx.textAlign = 'right';
    ctx.fillStyle = '#2f1447';
    ctx.font = '700 36px "Amiri", Georgia, serif';
    ctx.fillText('توزيع المشاركات حسب الفئة', chartX + chartW - 44, chartY + 56);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#7c5d27';
    ctx.font = '700 24px "Tajawal", Tahoma, Arial, sans-serif';
    ctx.fillText(`إجمالي الفئات: ${totalReplies} مشاركة`, chartX + 44, chartY + 56);

    // Subtle divider under chart title
    ctx.strokeStyle = 'rgba(200, 157, 76, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(chartX + 44, chartY + 92);
    ctx.lineTo(chartX + chartW - 44, chartY + 92);
    ctx.stroke();

    const roles = [
      { key: 'طالبة', color: '#6b3fa0' },
      { key: 'معلمة', color: '#c89236' },
      { key: 'مديرة', color: '#8e356d' },
      { key: 'ولي أمر', color: '#2b7a69' },
      { key: 'ولية أمر', color: '#4d60a8' },
    ];

    const roleCounts = roles.map((r) => Math.max(0, Number(roleBreakdown[r.key] || 0)));
    const maxCount = Math.max(1, ...roleCounts);
    const roleSum = roleCounts.reduce((acc, n) => acc + n, 0);

    const rowStartY = chartY + 132;
    const rowStep = 80;
    const labelRightX = chartX + chartW - 48;
    const trackRightX = chartX + chartW - 230;
    const trackLeftX = chartX + 260;
    const trackW = trackRightX - trackLeftX;
    const barH = 38;

    roles.forEach((role, idx) => {
      const count = roleCounts[idx];
      const pct = roleSum > 0 ? Math.round((count / roleSum) * 100) : 0;
      const cy = rowStartY + idx * rowStep;

      // Role label (right side)
      ctx.textAlign = 'right';
      ctx.fillStyle = '#2d1542';
      ctx.font = '700 27px "Tajawal", Tahoma, Arial, sans-serif';
      ctx.fillText(role.key, labelRightX, cy);

      // Bar track
      drawRoundedRectPath(ctx, trackLeftX, cy - barH / 2, trackW, barH, 19);
      ctx.fillStyle = '#f2ecdf';
      ctx.fill();

      // Filled bar (growing from right to left for RTL feel)
      if (count > 0) {
        const fillW = Math.max(42, Math.round((count / maxCount) * trackW));
        drawRoundedRectPath(ctx, trackRightX - fillW, cy - barH / 2, fillW, barH, 19);
        ctx.fillStyle = role.color;
        ctx.fill();
      }

      // Count & percentage (left side)
      ctx.textAlign = 'left';
      ctx.fillStyle = '#3b244e';
      ctx.font = '700 25px "Tajawal", Tahoma, Arial, sans-serif';
      ctx.fillText(`${count}  (${pct}%)`, chartX + 48, cy);
    });

    if (roleSum === 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7e6c8c';
      ctx.font = '500 22px "Tajawal", Tahoma, Arial, sans-serif';
      ctx.fillText(
        'لم تُسجّل مشاركات مصنّفة بعد — يتحدث التقرير تلقائيًا فور بدء تفاعل المدرسة',
        chartX + chartW / 2,
        chartY + chartH - 26
      );
    }

    // 6. Footer & Official SAMA / SPA Attribution
    const footerY = 1412;
    ctx.strokeStyle = 'rgba(200, 157, 76, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(80, footerY - 26);
    ctx.lineTo(W - 80, footerY - 26);
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#32174a';
    ctx.font = '700 24px "Tajawal", Tahoma, Arial, sans-serif';
    ctx.fillText(
      truncateCanvasText(ctx, `وثيقة قياس أثر رسمية — مبادرة «جنيه يروي مجد وطن» • ${schoolName}`, 1080),
      W - 80,
      footerY + 14
    );

    ctx.fillStyle = '#6f5c7d';
    ctx.font = '500 21px "Tajawal", Tahoma, Arial, sans-serif';
    ctx.fillText(
      'المراجع التراثية والوطنية الرسمية: البنك المركزي السعودي (ساما SAMA) • وكالة الأنباء السعودية (واس SPA)',
      W - 80,
      footerY + 54
    );

    ctx.textAlign = 'left';
    ctx.fillStyle = '#7c5d27';
    ctx.font = '700 22px "Tajawal", Tahoma, Arial, sans-serif';
    ctx.fillText(`تاريخ التوليد: ${dateStr}`, 80, footerY + 14);

    ctx.fillStyle = '#6f5c7d';
    ctx.font = '500 20px "Tajawal", Tahoma, Arial, sans-serif';
    ctx.fillText('A4 Landscape • Executive Impact Report', 80, footerY + 54);

    return canvas;
  }

  async function downloadSchoolImpactPdf(school, triggerBtn) {
    const originalLabel = triggerBtn ? triggerBtn.textContent : '';
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = 'جاري تجهيز PDF...';
    }
    try {
      const impact = await apiFetch(`/api/admin/schools/${school.id}/impact`);
      const canvas = await renderImpactReportCanvas(impact, school);
      const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.92);
      const pdfBytes = buildA4LandscapePdfFromJpeg(jpegDataUrl, canvas.width, canvas.height);

      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `تقرير-قياس-الأثر-${school.slug}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);

      showToast(`تم تحميل تقرير قياس الأثر لمدرسة "${school.school_name}".`);
    } catch (err) {
      if (err.status !== 401) {
        showToast(err.message || 'تعذّر إنشاء تقرير قياس الأثر PDF.');
      }
    } finally {
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = originalLabel || '📊 تقرير الأثر PDF';
      }
    }
  }

  let googleInitialized = false;
  let googleConfigPromise = null;

  async function handleGoogleCredentialResponse(response) {
    loginError.hidden = true;
    if (!response || !response.credential) {
      loginError.textContent = 'تعذّر الحصول على رمز تسجيل الدخول من Google.';
      loginError.hidden = false;
      return;
    }
    try {
      const data = await apiFetch('/api/admin/login/google', {
        method: 'POST',
        body: JSON.stringify({ credential: response.credential }),
      });
      state.admin = data.admin;
      state.csrfToken = data.csrfToken;
      loginForm.reset();
      await bootstrapDashboard();
      showToast('مرحبًا بك في لوحة إدارة المالك.');
    } catch (err) {
      loginError.textContent = err.message;
      loginError.hidden = false;
    }
  }

  function renderGoogleButton(clientId) {
    if (!window.google || !window.google.accounts || !window.google.accounts.id) return;
    if (!googleInitialized) {
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: handleGoogleCredentialResponse,
        auto_select: false,
        cancel_on_tap_outside: true,
      });
      googleInitialized = true;
    }
    googleSigninBtn.innerHTML = '';
    const buttonWidth = Math.min(320, Math.max(200, Math.floor(googleSigninBtn.clientWidth || 320)));
    window.google.accounts.id.renderButton(googleSigninBtn, {
      type: 'standard',
      theme: 'filled_black',
      size: 'large',
      text: 'signin_with',
      shape: 'pill',
      locale: 'ar',
      width: buttonWidth,
    });
  }

  function loadGsiScript(clientId) {
    if (window.google && window.google.accounts && window.google.accounts.id) {
      renderGoogleButton(clientId);
      return;
    }
    const existing = document.querySelector('script[data-google-gsi="1"]');
    if (existing) {
      existing.addEventListener('load', () => renderGoogleButton(clientId), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.googleGsi = '1';
    script.addEventListener('load', () => renderGoogleButton(clientId), { once: true });
    script.addEventListener('error', () => {
      script.remove();
      googleLoginSection.hidden = true;
    }, { once: true });
    document.head.appendChild(script);
  }

  async function initGoogleSignIn() {
    if (!googleLoginSection || !googleSigninBtn) return;
    try {
      if (!googleConfigPromise) {
        googleConfigPromise = apiFetch('/api/admin/auth-config');
      }
      const config = await googleConfigPromise;
      if (config && config.googleEnabled && config.googleClientId) {
        googleLoginSection.hidden = false;
        loadGsiScript(config.googleClientId);
      } else {
        googleLoginSection.hidden = true;
      }
    } catch {
      googleConfigPromise = null;
      googleLoginSection.hidden = true;
    }
  }

  function summarizeUserAgent(ua) {
    if (!ua) return '—';
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    let browser = 'متصفح';
    if (/Edg\//i.test(ua)) browser = 'Edge';
    else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
    else if (/Firefox\//i.test(ua)) browser = 'Firefox';
    else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';
    return `${isMobile ? 'جوال' : 'حاسوب'} • ${browser}`;
  }

  function getStatusMeta(status) {
    switch (status) {
      case 'success':
        return { label: 'نجح', cls: 'active' };
      case 'denied_email':
        return { label: 'بريد مرفوض', cls: 'inactive' };
      case 'invalid_token':
        return { label: 'رمز غير صالح', cls: 'inactive' };
      case 'rate_limited':
        return { label: 'محظور مؤقتًا', cls: 'warn' };
      default:
        return { label: 'بيانات خاطئة', cls: 'inactive' };
    }
  }

  function renderLoginAttempts(attempts) {
    if (!loginAttemptsList) return;
    loginAttemptsList.innerHTML = '';
    if (!attempts || !attempts.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'لا توجد محاولات دخول مسجّلة حتى الآن.';
      loginAttemptsList.appendChild(empty);
      return;
    }

    const table = document.createElement('table');
    table.className = 'replies-table';

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    ['الحالة', 'الحساب / الاسم', 'الطريقة', 'IP / الدولة', 'الجهاز / المتصفح', 'الوقت'].forEach((text) => {
      const th = document.createElement('th');
      th.textContent = text;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);

    const tbody = document.createElement('tbody');
    for (const a of attempts) {
      const tr = document.createElement('tr');

      const tdStatus = document.createElement('td');
      const statusMeta = getStatusMeta(a.status);
      const badge = document.createElement('span');
      badge.className = `badge ${statusMeta.cls}`;
      badge.textContent = statusMeta.label;
      tdStatus.appendChild(badge);
      if (a.reason) {
        const reasonEl = document.createElement('div');
        reasonEl.className = 'attempt-sub';
        reasonEl.textContent = a.reason;
        tdStatus.appendChild(reasonEl);
      }

      const tdIdent = document.createElement('td');
      const identMain = document.createElement('div');
      identMain.textContent = a.identifier || '—';
      tdIdent.appendChild(identMain);
      if (a.display_name && a.display_name !== a.identifier) {
        const nameSub = document.createElement('div');
        nameSub.className = 'attempt-sub';
        nameSub.textContent = a.display_name;
        tdIdent.appendChild(nameSub);
      }

      const tdMethod = document.createElement('td');
      tdMethod.textContent = a.method === 'google' ? 'Google' : 'كلمة المرور';

      const tdIp = document.createElement('td');
      tdIp.className = 'attempt-ip';
      tdIp.textContent = a.country ? `${a.ip_address || '—'} (${a.country})` : (a.ip_address || '—');

      const tdUa = document.createElement('td');
      tdUa.className = 'attempt-ua';
      tdUa.textContent = summarizeUserAgent(a.user_agent);
      if (a.user_agent) tdUa.title = a.user_agent;

      const tdTime = document.createElement('td');
      tdTime.textContent = formatDate(a.created_at);

      tr.append(tdStatus, tdIdent, tdMethod, tdIp, tdUa, tdTime);
      tbody.appendChild(tr);
    }

    table.append(thead, tbody);
    loginAttemptsList.appendChild(table);
  }

  async function loadLoginAttempts() {
    const data = await apiFetch('/api/admin/login-attempts?limit=100');
    renderLoginAttempts(data.attempts || []);
  }

  async function bootstrapDashboard() {
    showDashboard();
    const tasks = [loadStats(), loadSchools(), loadVersions(), loadPlatformSettings()];
    if (state.activeTab === 'replies') {
      tasks.push(loadReplies());
    } else if (state.activeTab === 'security') {
      tasks.push(loadLoginAttempts());
    }
    await Promise.all(tasks);
  }

  // Event Listeners
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.hidden = true;
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;

    try {
      const data = await apiFetch('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      state.admin = data.admin;
      state.csrfToken = data.csrfToken;
      loginForm.reset();
      await bootstrapDashboard();
      showToast('مرحبًا بك في لوحة إدارة المالك.');
    } catch (err) {
      loginError.textContent = err.message;
      loginError.hidden = false;
    }
  });

  logoutBtn.addEventListener('click', async () => {
    try {
      await apiFetch('/api/admin/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    showLogin();
    showToast('تم تسجيل الخروج.');
  });

  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  openCreateSchoolBtn.addEventListener('click', () => openSchoolModal(null));
  closeSchoolModalBtn.addEventListener('click', closeSchoolModal);
  cancelSchoolModalBtn.addEventListener('click', closeSchoolModal);
  schoolModal.addEventListener('click', (e) => {
    if (e.target === schoolModal) closeSchoolModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (photoLightbox && !photoLightbox.hidden) {
        closePhotoLightbox();
      } else if (schoolCredentialsModal && !schoolCredentialsModal.hidden) {
        closeCredentialsModal();
      } else if (adminCreateReplyModal && !adminCreateReplyModal.hidden) {
        closeCreateReplyModal();
      } else if (replyModal && !replyModal.hidden) {
        closeReplyModal();
      } else if (!schoolModal.hidden) {
        closeSchoolModal();
      }
    }
  });

  if (closeCredentialsModalBtn) closeCredentialsModalBtn.addEventListener('click', closeCredentialsModal);
  if (cancelCredentialsModalBtn) cancelCredentialsModalBtn.addEventListener('click', closeCredentialsModal);
  if (schoolCredentialsModal) {
    schoolCredentialsModal.addEventListener('click', (e) => {
      if (e.target === schoolCredentialsModal) closeCredentialsModal();
    });
  }
  if (credCopyInitUrlBtn) {
    credCopyInitUrlBtn.addEventListener('click', () => {
      if (!activeCredSchool) return;
      copyAdminText(`${location.origin}/s/${activeCredSchool.slug}`, 'تم نسخ رابط المبادرة للمدرسة.');
    });
  }
  if (credCopyManageUrlBtn) {
    credCopyManageUrlBtn.addEventListener('click', () => {
      if (!activeCredSchool) return;
      copyAdminText(`${location.origin}/s/${activeCredSchool.slug}/manage`, 'تم نسخ رابط لوحة إدارة المدرسة.');
    });
  }
  if (credCopyUsernameBtn) {
    credCopyUsernameBtn.addEventListener('click', () => {
      const uname = credRevealUsernameEl ? credRevealUsernameEl.textContent.trim() : '';
      if (uname) copyAdminText(uname, 'تم نسخ اسم المستخدم.');
    });
  }
  if (credCopyPasswordBtn) {
    credCopyPasswordBtn.addEventListener('click', () => {
      const pwd = credRevealPasswordEl ? credRevealPasswordEl.textContent.trim() : '';
      if (pwd) copyAdminText(pwd, 'تم نسخ كلمة المرور.');
    });
  }
  if (credCopyWhatsappBtn) {
    credCopyWhatsappBtn.addEventListener('click', () => {
      if (!activeCredSchool || !activePlaintextCredentials) return;
      const msg = buildWhatsAppCredentialsMessage(activeCredSchool, activePlaintextCredentials);
      copyAdminText(msg, 'تم نسخ رسالة بيانات الدخول الجاهزة للواتساب ✨');
    });
  }
  if (credGenerateRandomBtn) {
    credGenerateRandomBtn.addEventListener('click', async () => {
      if (!activeCredSchool) return;
      if (credFeedbackEl) credFeedbackEl.hidden = true;
      credGenerateRandomBtn.disabled = true;
      try {
        const res = await apiFetch(`/api/admin/schools/${activeCredSchool.id}/credentials`, {
          method: 'POST',
          body: JSON.stringify({ mode: 'random' }),
        });
        const updatedSchool = res.school || activeCredSchool;
        renderCredentialsModalState(updatedSchool, res.credentials || null);
        await loadSchools();
        showToast('تم توليد بيانات دخول جديدة للوحة المدرسة بنجاح ✨');
      } catch (err) {
        if (credFeedbackEl) {
          credFeedbackEl.className = 'alert error';
          credFeedbackEl.textContent = err.message;
          credFeedbackEl.hidden = false;
        }
      } finally {
        credGenerateRandomBtn.disabled = false;
      }
    });
  }
  if (credToggleEnabledBtn) {
    credToggleEnabledBtn.addEventListener('click', async () => {
      if (!activeCredSchool) return;
      if (credFeedbackEl) credFeedbackEl.hidden = true;
      const currentlyEnabled = activeCredSchool.manager_enabled !== false && activeCredSchool.manager_enabled !== 0;
      credToggleEnabledBtn.disabled = true;
      try {
        const res = await apiFetch(`/api/admin/schools/${activeCredSchool.id}/credentials`, {
          method: 'POST',
          body: JSON.stringify({ mode: 'toggle', enabled: !currentlyEnabled }),
        });
        const updatedSchool = res.school || { ...activeCredSchool, manager_enabled: !currentlyEnabled };
        renderCredentialsModalState(updatedSchool, activePlaintextCredentials);
        await loadSchools();
        showToast(!currentlyEnabled ? 'تم تفعيل لوحة إدارة المدرسة.' : 'تم إيقاف لوحة إدارة المدرسة وإنهاء الجلسات النشطة.');
      } catch (err) {
        if (credFeedbackEl) {
          credFeedbackEl.className = 'alert error';
          credFeedbackEl.textContent = err.message;
          credFeedbackEl.hidden = false;
        }
      } finally {
        credToggleEnabledBtn.disabled = false;
      }
    });
  }
  if (credCustomForm) {
    credCustomForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!activeCredSchool) return;
      if (credFeedbackEl) credFeedbackEl.hidden = true;
      const username = (credCustomUsernameInput ? credCustomUsernameInput.value : '').trim().toLowerCase();
      const password = credCustomPasswordInput ? credCustomPasswordInput.value : '';
      if (!username) {
        if (credFeedbackEl) {
          credFeedbackEl.className = 'alert error';
          credFeedbackEl.textContent = 'يرجى إدخال اسم مستخدم صالح.';
          credFeedbackEl.hidden = false;
        }
        return;
      }
      const body = { mode: 'custom', username };
      if (password) body.password = password;
      if (credCustomSaveBtn) credCustomSaveBtn.disabled = true;
      try {
        const res = await apiFetch(`/api/admin/schools/${activeCredSchool.id}/credentials`, {
          method: 'POST',
          body: JSON.stringify(body),
        });
        const updatedSchool = res.school || activeCredSchool;
        const freshCreds = res.credentials && res.credentials.password ? res.credentials : null;
        renderCredentialsModalState(updatedSchool, freshCreds);
        await loadSchools();
        if (credFeedbackEl) {
          credFeedbackEl.className = 'alert success';
          credFeedbackEl.textContent = password
            ? 'تم حفظ اسم المستخدم وكلمة المرور المخصّصة بنجاح ✨'
            : 'تم تحديث اسم المستخدم بنجاح ✨';
          credFeedbackEl.hidden = false;
        }
        showToast('تم حفظ بيانات دخول المدرسة بنجاح.');
      } catch (err) {
        if (credFeedbackEl) {
          credFeedbackEl.className = 'alert error';
          credFeedbackEl.textContent = err.message;
          credFeedbackEl.hidden = false;
        }
      } finally {
        if (credCustomSaveBtn) credCustomSaveBtn.disabled = false;
      }
    });
  }

  if (openCreateReplyBtn) openCreateReplyBtn.addEventListener('click', openCreateReplyModal);
  if (closeCreateReplyModalBtn) closeCreateReplyModalBtn.addEventListener('click', closeCreateReplyModal);
  if (cancelCreateReplyModalBtn) cancelCreateReplyModalBtn.addEventListener('click', closeCreateReplyModal);
  if (adminCreateReplyModal) {
    adminCreateReplyModal.addEventListener('click', (e) => {
      if (e.target === adminCreateReplyModal) closeCreateReplyModal();
    });
  }
  if (adminCreateReplyPublic) adminCreateReplyPublic.addEventListener('change', syncAdminCreateReplyPublicField);
  if (adminCreateReplyPhotoClear) adminCreateReplyPhotoClear.addEventListener('click', clearAdminNewReplyPhoto);
  if (adminCreateReplyPhotoInput) {
    adminCreateReplyPhotoInput.addEventListener('change', async (e) => {
      if (adminCreateReplyError) adminCreateReplyError.hidden = true;
      const file = e.target.files && e.target.files[0];
      if (!file) {
        clearAdminNewReplyPhoto();
        return;
      }
      try {
        const compressed = await compressAdminReplyPhoto(file);
        adminNewReplyPhotoData = compressed;
        if (adminCreateReplyPhotoPreview && adminCreateReplyPhotoWrap) {
          adminCreateReplyPhotoPreview.src = compressed;
          adminCreateReplyPhotoWrap.hidden = false;
        }
      } catch (err) {
        clearAdminNewReplyPhoto();
        if (adminCreateReplyError) {
          adminCreateReplyError.textContent = err.message;
          adminCreateReplyError.hidden = false;
        }
      }
    });
  }
  if (adminCreateReplyForm) {
    adminCreateReplyForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (adminCreateReplyError) adminCreateReplyError.hidden = true;
      const schoolId = Number(adminCreateReplySchool ? adminCreateReplySchool.value : 0);
      const name = (adminCreateReplyName ? adminCreateReplyName.value : '').trim();
      const role = adminCreateReplyRole ? adminCreateReplyRole.value : 'طالبة';
      const message = (adminCreateReplyMessage ? adminCreateReplyMessage.value : '').trim();
      const isPublic = adminCreateReplyPublic ? Boolean(adminCreateReplyPublic.checked) : false;
      const publicName = isPublic && adminCreateReplyPublicName ? adminCreateReplyPublicName.value.trim() : '';

      if (!schoolId || !name || !message) {
        if (adminCreateReplyError) {
          adminCreateReplyError.textContent = 'يرجى اختيار المدرسة وتعبئة الاسم ونص المشاركة.';
          adminCreateReplyError.hidden = false;
        }
        return;
      }

      const payload = {
        school_id: schoolId,
        name,
        role,
        message,
        is_public: isPublic,
        public_name: publicName,
      };
      if (adminNewReplyPhotoData) payload.image_data = adminNewReplyPhotoData;

      if (adminCreateReplySaveBtn) adminCreateReplySaveBtn.disabled = true;
      try {
        await apiFetch('/api/admin/replies', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        closeCreateReplyModal();
        showToast('تمت إضافة المشاركة بنجاح ✨');
        await Promise.all([loadStats(), loadSchools(), loadReplies()]);
      } catch (err) {
        if (adminCreateReplyError) {
          adminCreateReplyError.textContent = err.message;
          adminCreateReplyError.hidden = false;
        }
      } finally {
        if (adminCreateReplySaveBtn) adminCreateReplySaveBtn.disabled = false;
      }
    });
  }

  if (closeReplyModalBtn) closeReplyModalBtn.addEventListener('click', closeReplyModal);
  if (cancelReplyModalBtn) cancelReplyModalBtn.addEventListener('click', closeReplyModal);
  if (replyModal) {
    replyModal.addEventListener('click', (e) => {
      if (e.target === replyModal) closeReplyModal();
    });
  }

  if (replyForm) {
    replyForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      replyFormError.hidden = true;
      const id = Number(replyEditIdInput.value);
      if (!id) return;

      const payload = {
        name: replyEditNameInput.value.trim(),
        role: replyEditRoleInput.value,
        message: replyEditMessageInput.value.trim(),
        remove_image: Boolean(replyEditRemoveImageInput && replyEditRemoveImageInput.checked),
      };

      if (replySaveBtn) replySaveBtn.disabled = true;
      try {
        await apiFetch(`/api/admin/replies/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        closeReplyModal();
        showToast('تم تحديث المشاركة بنجاح.');
        await Promise.all([loadStats(), loadReplies()]);
      } catch (err) {
        replyFormError.textContent = err.message;
        replyFormError.hidden = false;
      } finally {
        if (replySaveBtn) replySaveBtn.disabled = false;
      }
    });
  }
  schoolSlugInput.addEventListener('input', updateSlugPreview);

  if (schoolLogoFileInput) {
    schoolLogoFileInput.addEventListener('change', async (e) => {
      schoolFormError.hidden = true;
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      if (schoolLogoStatus) {
        schoolLogoStatus.textContent = 'جاري ضغط وتجهيز الشعار...';
      }
      try {
        const compressed = await compressSchoolLogo(file);
        setSchoolLogoPreview(compressed);
      } catch (err) {
        schoolLogoFileInput.value = '';
        schoolFormError.textContent = err.message || 'تعذّر معالجة صورة الشعار.';
        schoolFormError.hidden = false;
        if (schoolLogoStatus) {
          schoolLogoStatus.textContent = 'اختياري • يُضغط تلقائيًا إلى 256px (PNG/JPEG/WebP)';
        }
      }
    });
  }

  if (schoolLogoRemoveBtn) {
    schoolLogoRemoveBtn.addEventListener('click', () => {
      if (schoolLogoFileInput) schoolLogoFileInput.value = '';
      setSchoolLogoPreview(null);
    });
  }

  if (addCustomSectionBtn) {
    addCustomSectionBtn.addEventListener('click', () => {
      if (currentCustomSections.length >= MAX_CUSTOM_SECTIONS) {
        showToast('الحد الأقصى للأقسام المخصصة هو 6 أقسام.');
        return;
      }
      currentCustomSections.push({ badge: '', title: '', body: '', position: 'top' });
      renderCustomSectionsEditor();
    });
  }

  schoolForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    schoolFormError.hidden = true;

    for (let i = 0; i < currentCustomSections.length; i += 1) {
      const sec = currentCustomSections[i];
      if (!(sec.title || '').trim()) {
        if (schoolAdvancedCms) schoolAdvancedCms.open = true;
        schoolFormError.textContent = `يرجى كتابة عنوان القسم المخصص #${i + 1} أو حذفه.`;
        schoolFormError.hidden = false;
        const badTitle = customSectionsListEl && customSectionsListEl.querySelector(`[data-section-index="${i}"][data-section-field="title"]`);
        if (badTitle) badTitle.focus();
        return;
      }
      if (!(sec.body || '').trim()) {
        if (schoolAdvancedCms) schoolAdvancedCms.open = true;
        schoolFormError.textContent = `يرجى كتابة محتوى القسم المخصص #${i + 1} أو حذفه.`;
        schoolFormError.hidden = false;
        const badBody = customSectionsListEl && customSectionsListEl.querySelector(`[data-section-index="${i}"][data-section-field="body"]`);
        if (badBody) badBody.focus();
        return;
      }
    }

    const id = schoolIdInput.value ? Number(schoolIdInput.value) : null;
    const payload = {
      school_name: schoolNameInput.value.trim(),
      teacher_title: (schoolTeacherTitleInput ? schoolTeacherTitleInput.value.trim() : '') || 'المعلمة',
      teacher_name: schoolTeacherInput.value.trim(),
      principal_title: (schoolPrincipalTitleInput ? schoolPrincipalTitleInput.value.trim() : '') || 'مديرة المدرسة',
      principal_name: schoolPrincipalInput.value.trim(),
      slug: schoolSlugInput.value.trim().toLowerCase(),
      is_active: schoolActiveInput.checked,
      is_default: schoolDefaultInput.checked,
      logo_data: currentSchoolLogoData,
      custom_config: readSchoolCustomConfig(),
    };

    try {
      let createdResult = null;
      if (id) {
        await apiFetch(`/api/admin/schools/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('تم تحديث بيانات المدرسة بنجاح.');
      } else {
        createdResult = await apiFetch('/api/admin/schools', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('تمت إضافة المدرسة وتوليد بيانات دخول لوحتها بنجاح ✨');
      }
      closeSchoolModal();
      await Promise.all([loadStats(), loadSchools()]);
      if (createdResult && createdResult.school && createdResult.generatedCredentials) {
        openCredentialsModal(createdResult.school, createdResult.generatedCredentials);
      }
    } catch (err) {
      schoolFormError.textContent = err.message;
      schoolFormError.hidden = false;
    }
  });

  function triggerLoadReplies() {
    loadReplies().catch((err) => {
      if (err.status !== 401) showToast(err.message);
    });
  }

  filterSchool.addEventListener('change', triggerLoadReplies);
  if (filterStatus) filterStatus.addEventListener('change', triggerLoadReplies);
  filterRole.addEventListener('change', triggerLoadReplies);
  refreshRepliesBtn.addEventListener('click', triggerLoadReplies);

  if (filterPendingQuickBtn) {
    filterPendingQuickBtn.addEventListener('click', () => {
      if (filterStatus) filterStatus.value = 'pending';
      triggerLoadReplies();
    });
  }
  if (approveAllPendingBtn) {
    approveAllPendingBtn.addEventListener('click', approveAllPending);
  }
  if (openPublicQrBtn) {
    openPublicQrBtn.addEventListener('click', () => {
      openQrModal({
        title: 'مبادرة جنيه يروي مجد وطن — الموقع العام',
        url: `${location.origin}/`,
        filename: 'qr-junaih-public.png',
      });
    });
  }
  if (closeQrModalBtn) closeQrModalBtn.addEventListener('click', closeQrModal);
  if (schoolQrModal) {
    schoolQrModal.addEventListener('click', (e) => {
      if (e.target === schoolQrModal) closeQrModal();
    });
  }
  if (qrCopyUrlBtn) {
    qrCopyUrlBtn.addEventListener('click', () => {
      if (activeQrTarget && activeQrTarget.url) {
        copyAdminText(activeQrTarget.url, 'تم نسخ الرابط بنجاح.');
      }
    });
  }
  if (qrDownloadPosterBtn) {
    qrDownloadPosterBtn.addEventListener('click', async () => {
      if (!activeQrTarget || !window.JunaihQR) return;
      try {
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
        const posterCanvas = window.JunaihQR.renderQrPosterCanvas({
          url: activeQrTarget.url,
          title: activeQrTarget.title,
        });
        const a = document.createElement('a');
        a.href = posterCanvas.toDataURL('image/png');
        a.download = activeQrTarget.filename || 'junaih-qr.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        showToast('تم تحميل بطاقة QR جاهزة للطباعة بنجاح 📥');
      } catch (err) {
        showToast('تعذّر إنشاء بطاقة QR، يرجى المحاولة مجددًا.');
      }
    });
  }

  let searchTimer = null;
  filterSearch.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(triggerLoadReplies, 250);
  });

  exportCsvBtn.addEventListener('click', () => {
    const qs = buildRepliesQuery();
    window.location.href = `/api/admin/replies/export.csv${qs ? `?${qs}` : ''}`;
  });

  if (refreshVersionsBtn) {
    refreshVersionsBtn.addEventListener('click', () => {
      loadVersions()
        .then(() => showToast('تم تحديث حالة الإصدارات.'))
        .catch((err) => {
          if (err.status !== 401) showToast(err.message);
        });
    });
  }

  if (switcherShowToggle) {
    switcherShowToggle.addEventListener('change', updateSwitcherPreviewBadge);
  }
  if (switcherVersionsChecks) {
    switcherVersionsChecks.addEventListener('change', updateSwitcherPreviewBadge);
  }
  if (saveSwitcherBtn) {
    saveSwitcherBtn.addEventListener('click', () => {
      saveVersionSwitcherConfig(undefined, undefined, 'site', saveSwitcherBtn);
    });
  }
  if (saveSwitcherAllBtn) {
    saveSwitcherAllBtn.addEventListener('click', () => {
      saveVersionSwitcherConfig(undefined, undefined, 'all', saveSwitcherAllBtn);
    });
  }
  if (hideSwitcherQuickBtn) {
    hideSwitcherQuickBtn.addEventListener('click', () => {
      saveVersionSwitcherConfig(false, getSelectedSwitcherVersionsFromUI(), 'all', hideSwitcherQuickBtn);
    });
  }
  if (showAllVersionsQuickBtn) {
    showAllVersionsQuickBtn.addEventListener('click', () => {
      saveVersionSwitcherConfig(true, [...ALLOWED_THEME_VERSIONS], 'all', showAllVersionsQuickBtn);
    });
  }

  if (refreshAttemptsBtn) {
    refreshAttemptsBtn.addEventListener('click', () => {
      loadLoginAttempts()
        .then(() => showToast('تم تحديث سجل محاولات الدخول.'))
        .catch((err) => {
          if (err.status !== 401) showToast(err.message);
        });
    });
  }

  if (clearAttemptsBtn) {
    clearAttemptsBtn.addEventListener('click', async () => {
      if (!window.confirm('هل أنت متأكد من مسح سجل محاولات الدخول بالكامل؟')) {
        return;
      }
      try {
        await apiFetch('/api/admin/login-attempts', { method: 'DELETE' });
        renderLoginAttempts([]);
        showToast('تم مسح سجل محاولات الدخول.');
      } catch (err) {
        if (err.status !== 401) showToast(err.message);
      }
    });
  }

  changePasswordForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    passwordFeedback.hidden = true;
    passwordFeedback.className = 'alert';

    const currentPassword = document.getElementById('current-password').value;
    const newPassword = document.getElementById('new-password').value;
    const confirmPassword = document.getElementById('confirm-password').value;

    if (newPassword !== confirmPassword) {
      passwordFeedback.classList.add('error');
      passwordFeedback.textContent = 'تأكيد كلمة المرور غير مطابق لكلمة المرور الجديدة.';
      passwordFeedback.hidden = false;
      return;
    }

    try {
      const data = await apiFetch('/api/admin/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (data.csrfToken) {
        state.csrfToken = data.csrfToken;
      }
      changePasswordForm.reset();
      passwordFeedback.classList.add('success');
      passwordFeedback.textContent = 'تم تحديث كلمة المرور بنجاح وإنهاء جميع الجلسات الأخرى.';
      passwordFeedback.hidden = false;
    } catch (err) {
      passwordFeedback.classList.add('error');
      passwordFeedback.textContent = err.message;
      passwordFeedback.hidden = false;
    }
  });

  settingsForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    settingsFeedback.hidden = true;
    settingsFeedback.className = 'alert';

    const payload = {
      brand_name: settingBrandName.value.trim(),
      brand_subtitle: settingBrandSubtitle.value.trim(),
      whatsapp_1_label: settingWa1Label.value.trim(),
      whatsapp_1_number: settingWa1Number.value.trim(),
      whatsapp_2_label: settingWa2Label.value.trim(),
      whatsapp_2_number: settingWa2Number.value.trim(),
      whatsapp_message: settingWaMessage.value.trim(),
      instagram_url: settingInstagramUrl.value.trim(),
      twitter_url: settingTwitterUrl.value.trim(),
      tiktok_url: settingTiktokUrl.value.trim(),
      snapchat_url: settingSnapchatUrl.value.trim(),
      website_url: settingWebsiteUrl.value.trim(),
    };

    settingsSaveBtn.disabled = true;
    try {
      const data = await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      fillSettingsForm(data.settings);
      settingsFeedback.classList.add('success');
      settingsFeedback.textContent = 'تم حفظ إعدادات المنصة والواتساب بنجاح وتحديث صفحة العرض الرئيسية فورًا.';
      settingsFeedback.hidden = false;
      showToast('تم حفظ إعدادات المنصة بنجاح.');
    } catch (err) {
      settingsFeedback.classList.add('error');
      settingsFeedback.textContent = err.message;
      settingsFeedback.hidden = false;
    } finally {
      settingsSaveBtn.disabled = false;
    }
  });

  // Initial auth check
  (async function init() {
    try {
      const me = await apiFetch('/api/admin/me');
      state.admin = me.admin;
      state.csrfToken = me.csrfToken;
      await bootstrapDashboard();
    } catch {
      showLogin();
    }
  })();
})();
