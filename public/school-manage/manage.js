(function () {
  'use strict';

  const body = document.body;
  const slug = (body && body.dataset.schoolSlug) || '';
  const backUrl = (body && body.dataset.backUrl) || (slug ? `/s/${encodeURIComponent(slug)}` : '/');
  const apiBase = `/api/s/${encodeURIComponent(slug)}/manage`;

  const MAX_CUSTOM_SECTIONS = 6;
  const ALLOWED_AUDIO_MODES = ['full', 'welcome_only', 'off'];
  const ALLOWED_GALLERY_MODES = ['choice', 'public_only', 'private_only'];
  const FALLBACK_VERSIONS = [
    {
      id: 'v3_creative',
      badge: 'المعتمدة ✦',
      name: 'النسخة النهائية الإبداعية',
      summary: 'الافتتاحية السينمائية الهادئة، متحف الجنيهين الموحّد، مركز الأنشطة والألعاب التفاعلية، وقسم المشاركات الحيّ.',
      highlights: ['افتتاحية متحركة بلا ازدحام', 'متحف ثلاثي الأنماط + خط زمني ٣٠٠ عام', 'نافذة ألعاب وتفاعل موحّدة'],
    },
    {
      id: 'v2_diriyah_gate',
      badge: 'النسخة ٢',
      name: 'بوابة الدرعية الفاخرة',
      summary: 'التصميم التراثي الفاخر مع بوابة الدرعية النجدية الشفافة وغبار الذهب التفاعلي.',
      highlights: ['بوابة الدرعية الافتتاحية', 'عرض تفاعلي للجنيهين', 'تصميم تراثي دافئ'],
    },
    {
      id: 'v1_original',
      badge: 'النسخة ١',
      name: 'الإصدار الأصلي الأول',
      summary: 'الشاشة الافتتاحية الكلاسيكية والتصميم البنفسجي والذهبي الأصلي للمبادرة.',
      highlights: ['الافتتاحية الأصلية الكلاسيكية', 'بساطة وسرعة عالية', 'جميع المحطات الأساسية'],
    },
  ];

  const state = {
    authenticated: false,
    csrfToken: null,
    school: null,
    stats: null,
    impact: null,
    versions: FALLBACK_VERSIONS,
    replies: [],
    activeTab: 'replies',
    logoData: null,
    customSections: [],
    replyPhotoData: null,
  };

  // DOM References
  const toastEl = document.getElementById('portal-toast');
  const loginView = document.getElementById('school-login-view');
  const dashboardView = document.getElementById('school-dashboard-view');
  const loginSchoolName = document.getElementById('login-school-name');
  const loginDisabledNotice = document.getElementById('login-disabled-notice');
  const loginUnconfiguredNotice = document.getElementById('login-unconfigured-notice');
  const loginForm = document.getElementById('school-login-form');
  const loginUsernameInput = document.getElementById('school-login-username');
  const loginPasswordInput = document.getElementById('school-login-password');
  const loginPasswordToggle = document.getElementById('login-password-toggle');
  const loginError = document.getElementById('school-login-error');
  const loginSubmitBtn = document.getElementById('school-login-submit');

  const dashSchoolName = document.getElementById('dash-school-name');
  const topbarEmblemSlot = document.getElementById('topbar-emblem-slot');
  const topbarViewInit = document.getElementById('topbar-view-initiative');
  const topbarViewResp = document.getElementById('topbar-view-responses');
  const topbarCopyLink = document.getElementById('topbar-copy-link');
  const logoutBtn = document.getElementById('school-logout-btn');

  const kpiVisits = document.getElementById('kpi-visits');
  const kpiReplies = document.getElementById('kpi-replies');
  const kpiRepliesSub = document.getElementById('kpi-replies-sub');
  const kpiQuizzes = document.getElementById('kpi-quizzes');
  const kpiQuizzesSub = document.getElementById('kpi-quizzes-sub');
  const kpiSatisfaction = document.getElementById('kpi-satisfaction');
  const kpiPrideSub = document.getElementById('kpi-pride-sub');

  const openCreateReplyBtn = document.getElementById('open-create-reply-btn');
  const exportCsvBtn = document.getElementById('export-csv-btn');
  const schoolPendingTabBadge = document.getElementById('school-pending-tab-badge');
  const schoolPendingBanner = document.getElementById('school-pending-banner');
  const schoolPendingCountEl = document.getElementById('school-pending-count');
  const schoolFilterPendingBtn = document.getElementById('school-filter-pending-btn');
  const schoolApproveAllBtn = document.getElementById('school-approve-all-btn');
  const repliesSearch = document.getElementById('replies-search');
  const repliesRoleFilter = document.getElementById('replies-role-filter');
  const repliesVisibilityFilter = document.getElementById('replies-visibility-filter');
  const refreshRepliesBtn = document.getElementById('refresh-replies-btn');
  const repliesCountLabel = document.getElementById('replies-count-label');
  const repliesListEl = document.getElementById('school-replies-list');

  const identityForm = document.getElementById('school-identity-form');
  const idSchoolName = document.getElementById('id-school-name');
  const idTeacherTitle = document.getElementById('id-teacher-title');
  const idTeacherName = document.getElementById('id-teacher-name');
  const idPrincipalTitle = document.getElementById('id-principal-title');
  const idPrincipalName = document.getElementById('id-principal-name');
  const idLogoFile = document.getElementById('id-logo-file');
  const idLogoPreviewWrap = document.getElementById('id-logo-preview-wrap');
  const idLogoPreview = document.getElementById('id-logo-preview');
  const idLogoRemove = document.getElementById('id-logo-remove');
  const idLogoStatus = document.getElementById('id-logo-status');

  const cfgHeroTitle = document.getElementById('cfg-hero-title');
  const cfgEventSubtitle = document.getElementById('cfg-event-subtitle');
  const cfgTickerText = document.getElementById('cfg-ticker-text');
  const cfgWelcomeNote = document.getElementById('cfg-welcome-note');
  const cfgCertTitle = document.getElementById('cfg-cert-title');
  const cfgCertText = document.getElementById('cfg-cert-text');
  const cfgFooterNote = document.getElementById('cfg-footer-note');
  const cfgAudioMode = document.getElementById('cfg-audio-mode');
  const cfgGalleryMode = document.getElementById('cfg-gallery-mode');
  const cfgRequireApproval = document.getElementById('cfg-require-approval');
  const cfgMuteVideos = document.getElementById('cfg-mute-videos');
  const cfgAllowPhoto = document.getElementById('cfg-allow-photo');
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
  const cfgShowResponsesLink = document.getElementById('cfg-show-responses-link');
  const addCustomSectionBtn = document.getElementById('add-custom-section-btn');
  const customSectionsListEl = document.getElementById('custom-sections-list');
  const identityFeedback = document.getElementById('identity-feedback');
  const identitySaveBtn = document.getElementById('identity-save-btn');

  const versionsGridEl = document.getElementById('school-versions-grid');
  const linksGridEl = document.getElementById('school-links-grid');
  const schoolQrCanvas = document.getElementById('school-qr-canvas');
  const schoolQrUrlEl = document.getElementById('school-qr-url');
  const schoolQrDownloadBtn = document.getElementById('school-qr-download-btn');
  const schoolQrCopyBtn = document.getElementById('school-qr-copy-btn');

  const changePasswordForm = document.getElementById('school-change-password-form');
  const secCurrentPassword = document.getElementById('sec-current-password');
  const secNewPassword = document.getElementById('sec-new-password');
  const secConfirmPassword = document.getElementById('sec-confirm-password');
  const secPasswordFeedback = document.getElementById('sec-password-feedback');
  const secPasswordSubmit = document.getElementById('sec-password-submit');

  const replyModal = document.getElementById('school-reply-modal');
  const replyModalTitle = document.getElementById('reply-modal-title');
  const replyForm = document.getElementById('school-reply-form');
  const replyIdInput = document.getElementById('reply-id');
  const replyNameInput = document.getElementById('reply-name');
  const replyRoleInput = document.getElementById('reply-role');
  const replyMessageInput = document.getElementById('reply-message');
  const replyIsPublicInput = document.getElementById('reply-is-public');
  const replyPublicNameWrap = document.getElementById('reply-public-name-wrap');
  const replyPublicNameInput = document.getElementById('reply-public-name');
  const replyPhotoUploadWrap = document.getElementById('reply-photo-upload-wrap');
  const replyPhotoFileInput = document.getElementById('reply-photo-file');
  const replyNewPhotoWrap = document.getElementById('reply-new-photo-preview-wrap');
  const replyNewPhotoPreview = document.getElementById('reply-new-photo-preview');
  const replyNewPhotoClear = document.getElementById('reply-new-photo-clear');
  const replyExistingImageWrap = document.getElementById('reply-existing-image-wrap');
  const replyExistingImagePreview = document.getElementById('reply-existing-image-preview');
  const replyRemoveImageInput = document.getElementById('reply-remove-image');
  const replyModalError = document.getElementById('reply-modal-error');
  const replyModalSave = document.getElementById('reply-modal-save');
  const closeReplyModalBtn = document.getElementById('close-reply-modal');
  const cancelReplyModalBtn = document.getElementById('cancel-reply-modal');

  const photoLightbox = document.getElementById('portal-photo-lightbox');
  const photoLightboxImg = document.getElementById('portal-photo-lightbox-img');
  const closePhotoLightboxBtn = document.getElementById('close-photo-lightbox');

  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 3400);
  }

  function toArabicDigits(val) {
    return String(val).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
  }

  function normalizeThemeVersion(raw) {
    if (raw === 'v1_original' || raw === 'classic_v1') return 'v1_original';
    if (raw === 'v2_diriyah_gate') return 'v2_diriyah_gate';
    return 'v3_creative';
  }

  function isValidImageDataUrl(val) {
    return typeof val === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(val);
  }

  function parseCustomConfig(raw) {
    let obj = {};
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      obj = raw;
    } else if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) obj = parsed;
      } catch {
        obj = {};
      }
    }
    const rawAudio = typeof obj.audio_mode === 'string' ? obj.audio_mode : '';
    const audio_mode = ALLOWED_AUDIO_MODES.includes(rawAudio)
      ? rawAudio
      : (obj.allow_audio === false ? 'off' : 'full');
    const gallery_mode = ALLOWED_GALLERY_MODES.includes(obj.gallery_mode) ? obj.gallery_mode : 'choice';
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
      theme_version: normalizeThemeVersion(obj.theme_version),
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
      require_reply_approval: obj.require_reply_approval === true,
      show_version_switcher: obj.show_version_switcher !== false,
      visible_theme_versions: Array.isArray(obj.visible_theme_versions)
        ? obj.visible_theme_versions
        : ['v3_creative', 'v2_diriyah_gate', 'v1_original'],
      custom_sections,
    };
  }

  function formatDate(isoStr) {
    if (!isoStr) return '—';
    const d = new Date(isoStr.includes('T') ? isoStr : `${isoStr.replace(' ', 'T')}Z`);
    if (Number.isNaN(d.getTime())) return isoStr;
    return d.toLocaleString('ar-SA', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  async function copyText(text, successMsg) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      showToast(successMsg || 'تم النسخ بنجاح ✨');
    } catch {
      window.prompt('انسخي النص التالي:', text);
    }
  }

  async function apiFetch(path, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const headers = { ...(options.headers || {}) };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (method !== 'GET' && method !== 'HEAD' && state.csrfToken) {
      headers['X-CSRF-Token'] = state.csrfToken;
    }

    const res = await fetch(`${apiBase}${path}`, {
      ...options,
      method,
      headers,
      credentials: 'same-origin',
      cache: 'no-store',
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && path !== '/login' && path !== '/me' && path !== '/change-password') {
        closeReplyModal();
        showLoginView();
        showToast(data.error || 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجددًا.');
      }
      const err = new Error(data.error || 'تعذّر تنفيذ الطلب حاليًا.');
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function applyLoginNotices(schoolMeta) {
    const enabled = schoolMeta && typeof schoolMeta.manager_enabled === 'boolean'
      ? schoolMeta.manager_enabled
      : body.dataset.managerEnabled !== 'false';
    const hasCreds = schoolMeta && typeof schoolMeta.has_manager_credentials === 'boolean'
      ? schoolMeta.has_manager_credentials
      : body.dataset.hasCredentials !== 'false';

    if (loginDisabledNotice) loginDisabledNotice.hidden = enabled;
    if (loginUnconfiguredNotice) loginUnconfiguredNotice.hidden = !enabled || hasCreds;
    if (loginSubmitBtn) loginSubmitBtn.disabled = !enabled || !hasCreds;
    if (schoolMeta && schoolMeta.school_name && loginSchoolName) {
      loginSchoolName.textContent = schoolMeta.school_name;
    }
  }

  function showLoginView(schoolMeta) {
    state.authenticated = false;
    state.csrfToken = null;
    if (dashboardView) dashboardView.hidden = true;
    if (loginView) loginView.hidden = false;
    applyLoginNotices(schoolMeta || state.school);
  }

  function updateHeaderIdentity() {
    if (!state.school) return;
    if (dashSchoolName) dashSchoolName.textContent = state.school.school_name || '';
    if (loginSchoolName) loginSchoolName.textContent = state.school.school_name || '';
    document.title = `لوحة إدارة المدرسة | ${state.school.school_name || ''}`;

    if (topbarEmblemSlot) {
      const existingMedallion = topbarEmblemSlot.querySelector('.school-logo-medallion');
      if (existingMedallion) existingMedallion.remove();
      if (isValidImageDataUrl(state.school.logo_data)) {
        const wrap = document.createElement('div');
        wrap.className = 'school-logo-medallion';
        const img = document.createElement('img');
        img.src = state.school.logo_data;
        img.alt = 'شعار المدرسة';
        wrap.appendChild(img);
        topbarEmblemSlot.prepend(wrap);
      }
    }

    const baseHref = `/s/${encodeURIComponent(slug)}`;
    if (topbarViewInit) topbarViewInit.href = baseHref;
    if (topbarViewResp) topbarViewResp.href = `${baseHref}/responses`;
  }

  function renderKpis() {
    const stats = state.stats || {};
    const impact = state.impact || {};
    const visits = Number(stats.visits ?? impact.visits ?? 0);
    const totalReplies = Number(impact.totalReplies ?? stats.totalReplies ?? state.replies.length ?? 0);
    const publicReplies = Number(impact.publicReplies ?? stats.publicReplies ?? 0);
    const privateReplies = Math.max(0, totalReplies - publicReplies);
    const quizCompletions = Number(impact.quizCompletions ?? 0);
    const avgQuizPct = impact.avgQuizPercent != null ? Math.round(Number(impact.avgQuizPercent)) : null;
    const avgSat = impact.avgSatisfaction != null && Number(impact.surveyCount || 0) > 0
      ? Number(impact.avgSatisfaction)
      : null;
    const avgPride = impact.avgPrideRating != null && Number(impact.surveyCount || 0) > 0
      ? Number(impact.avgPrideRating)
      : null;

    if (kpiVisits) kpiVisits.textContent = toArabicDigits(visits);
    if (kpiReplies) kpiReplies.textContent = toArabicDigits(totalReplies);
    if (kpiRepliesSub) {
      kpiRepliesSub.textContent = `عام في المعرض: ${toArabicDigits(publicReplies)} • خاص: ${toArabicDigits(privateReplies)}`;
    }
    if (kpiQuizzes) kpiQuizzes.textContent = toArabicDigits(quizCompletions);
    if (kpiQuizzesSub) {
      kpiQuizzesSub.textContent = quizCompletions > 0 && avgQuizPct !== null
        ? `متوسط الدقة: ${toArabicDigits(avgQuizPct)}٪`
        : 'لا توجد محاولات مسجّلة بعد';
    }
    if (kpiSatisfaction) {
      kpiSatisfaction.textContent = avgSat !== null ? `${toArabicDigits(avgSat.toFixed(1))} / ٥` : '—';
    }
    if (kpiPrideSub) {
      kpiPrideSub.textContent = avgPride !== null
        ? `الفخر الوطني: ${toArabicDigits(avgPride.toFixed(1))} / ٥`
        : 'الفخر الوطني: — / ٥';
    }
  }

  function showDashboardView() {
    state.authenticated = true;
    if (loginView) loginView.hidden = true;
    if (dashboardView) dashboardView.hidden = false;
    updateHeaderIdentity();
    renderKpis();
    fillIdentityForm(state.school);
    renderVersionsGrid();
    renderDirectLinks();
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll('.tab').forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    ['replies', 'identity', 'design', 'security'].forEach((id) => {
      const el = document.getElementById(`tab-${id}`);
      if (el) el.hidden = id !== tabName;
    });
    if (tabName === 'replies') {
      loadReplies().catch((err) => { if (err.status !== 401) showToast(err.message); });
    } else if (tabName === 'design') {
      renderVersionsGrid();
    } else if (tabName === 'security') {
      renderDirectLinks();
    }
  }

  // Replies Tab
  function buildRepliesQuery() {
    const params = new URLSearchParams();
    if (repliesSearch && repliesSearch.value.trim()) {
      params.set('search', repliesSearch.value.trim());
    }
    if (repliesRoleFilter && repliesRoleFilter.value) {
      params.set('role', repliesRoleFilter.value);
    }
    return params.toString();
  }

  function updateSchoolPendingUi(pendingCount) {
    const n = Math.max(0, Number(pendingCount || 0));
    if (schoolPendingTabBadge) {
      schoolPendingTabBadge.textContent = toArabicDigits(n);
      schoolPendingTabBadge.hidden = n === 0;
    }
    if (schoolPendingBanner && schoolPendingCountEl) {
      schoolPendingCountEl.textContent = toArabicDigits(n);
      schoolPendingBanner.hidden = n === 0;
    }
  }

  async function loadReplies() {
    const qs = buildRepliesQuery();
    const data = await apiFetch(`/replies${qs ? `?${qs}` : ''}`);
    state.replies = Array.isArray(data.replies) ? data.replies : [];
    const pendingTotal =
      data.pendingCount !== undefined
        ? Number(data.pendingCount || 0)
        : state.replies.filter((r) => (r.moderation_status || 'approved') === 'pending').length;
    updateSchoolPendingUi(pendingTotal);
    renderReplies();
  }

  async function moderateSchoolReply(reply, targetStatus, btn) {
    if (btn) btn.disabled = true;
    try {
      const res = await apiFetch(`/replies/${reply.id}/moderate`, {
        method: 'POST',
        body: JSON.stringify({ status: targetStatus }),
      });
      updateSchoolPendingUi(res.pendingCount || 0);
      showToast(
        targetStatus === 'approved'
          ? `تم اعتماد ونشر مشاركة «${reply.name}» في معرض المدرسة ✅`
          : `تم رفض وإخفاء مشاركة «${reply.name}» من المعرض.`
      );
      await Promise.all([loadReplies(), refreshImpact()]);
    } catch (err) {
      if (err.status !== 401) showToast(err.message);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function approveAllSchoolPending() {
    if (!window.confirm('هل تريدين اعتماد ونشر جميع المشاركات المعلّقة لمدرستكِ؟')) return;
    if (schoolApproveAllBtn) schoolApproveAllBtn.disabled = true;
    try {
      const res = await apiFetch('/replies/approve-all', { method: 'POST' });
      updateSchoolPendingUi(res.pendingCount || 0);
      showToast(`تم اعتماد ونشر ${toArabicDigits(res.approvedCount || 0)} مشاركة بنجاح ✅`);
      await Promise.all([loadReplies(), refreshImpact()]);
    } catch (err) {
      if (err.status !== 401) showToast(err.message);
    } finally {
      if (schoolApproveAllBtn) schoolApproveAllBtn.disabled = false;
    }
  }

  async function refreshImpact() {
    try {
      const imp = await apiFetch('/impact');
      state.impact = imp;
      if (imp && typeof imp.visits === 'number') {
        state.stats = { ...(state.stats || {}), visits: imp.visits, totalReplies: imp.totalReplies, publicReplies: imp.publicReplies };
      }
      renderKpis();
    } catch {
      // keep existing KPIs
    }
  }

  function openPhotoLightbox(src) {
    if (!photoLightbox || !photoLightboxImg) return;
    photoLightboxImg.src = src;
    photoLightbox.hidden = false;
  }

  function closePhotoLightbox() {
    if (!photoLightbox) return;
    photoLightbox.hidden = true;
    if (photoLightboxImg) photoLightboxImg.removeAttribute('src');
  }

  function renderReplies() {
    if (!repliesListEl) return;
    repliesListEl.textContent = '';

    const visFilter = repliesVisibilityFilter ? repliesVisibilityFilter.value : '';
    const filtered = state.replies.filter((r) => {
      const isPub = r.is_public !== false && r.is_public !== 0;
      const mod = r.moderation_status || 'approved';
      if (visFilter === 'pending') return mod === 'pending';
      if (visFilter === 'rejected') return mod === 'rejected';
      if (visFilter === 'public') return isPub && mod === 'approved';
      if (visFilter === 'private') return !isPub;
      return true;
    });

    if (repliesCountLabel) {
      repliesCountLabel.textContent = `عدد المشاركات المعروضة: ${toArabicDigits(filtered.length)} من إجمالي ${toArabicDigits(state.replies.length)}`;
    }

    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'لا توجد مشاركات مطابقة للبحث الحالي.';
      repliesListEl.appendChild(empty);
      return;
    }

    for (const r of filtered) {
      const isPublic = r.is_public !== false && r.is_public !== 0;
      const modStatus = r.moderation_status || 'approved';
      const card = document.createElement('article');
      card.className = `reply-card${modStatus === 'pending' ? ' is-pending' : modStatus === 'rejected' ? ' is-rejected' : ''}`;

      const head = document.createElement('div');
      head.className = 'reply-card-head';

      const author = document.createElement('div');
      author.className = 'reply-author';
      const nameEl = document.createElement('strong');
      nameEl.textContent = r.name || 'مشاركة';
      author.appendChild(nameEl);
      if (r.public_name && r.public_name.trim() && r.public_name.trim() !== r.name) {
        const aliasEl = document.createElement('span');
        aliasEl.className = 'reply-alias';
        aliasEl.textContent = `الاسم بالمعرض: ${r.public_name}`;
        author.appendChild(aliasEl);
      }

      const badges = document.createElement('div');
      badges.className = 'reply-badges';
      const roleBadge = document.createElement('span');
      roleBadge.className = 'badge role';
      roleBadge.textContent = r.role || 'طالبة';
      const visBadge = document.createElement('span');
      visBadge.className = `badge ${isPublic ? 'public' : 'private'}`;
      visBadge.textContent = isPublic ? 'عام في المعرض' : 'خاص بالشهادة فقط';
      badges.append(roleBadge, visBadge);
      if (modStatus === 'pending') {
        const modBadge = document.createElement('span');
        modBadge.className = 'badge pending';
        modBadge.textContent = '⏳ بانتظار الموافقة';
        badges.appendChild(modBadge);
      } else if (modStatus === 'rejected') {
        const modBadge = document.createElement('span');
        modBadge.className = 'badge rejected';
        modBadge.textContent = '🚫 مرفوضة';
        badges.appendChild(modBadge);
      }

      head.append(author, badges);

      const msgEl = document.createElement('p');
      msgEl.className = 'reply-message-text';
      msgEl.textContent = r.message || '';

      card.append(head, msgEl);

      if (isValidImageDataUrl(r.image_data)) {
        const thumbBtn = document.createElement('button');
        thumbBtn.type = 'button';
        thumbBtn.className = 'reply-thumb-btn';
        thumbBtn.setAttribute('aria-label', 'عرض الصورة المرفقة');
        const img = document.createElement('img');
        img.className = 'reply-thumb-img';
        img.src = r.image_data;
        img.alt = 'صورة مرفقة';
        img.loading = 'lazy';
        thumbBtn.appendChild(img);
        thumbBtn.addEventListener('click', () => openPhotoLightbox(r.image_data));
        card.appendChild(thumbBtn);
      }

      const dateEl = document.createElement('div');
      dateEl.className = 'reply-date';
      dateEl.textContent = formatDate(r.created_at);
      card.appendChild(dateEl);

      const actions = document.createElement('div');
      actions.className = 'reply-card-actions';

      if (modStatus !== 'approved') {
        const approveBtn = document.createElement('button');
        approveBtn.type = 'button';
        approveBtn.className = 'btn approve small';
        approveBtn.textContent = '✅ اعتماد ونشر';
        approveBtn.addEventListener('click', () => moderateSchoolReply(r, 'approved', approveBtn));
        actions.appendChild(approveBtn);
      }
      if (modStatus === 'pending') {
        const rejectBtn = document.createElement('button');
        rejectBtn.type = 'button';
        rejectBtn.className = 'btn ghost small';
        rejectBtn.textContent = '🚫 رفض';
        rejectBtn.addEventListener('click', () => moderateSchoolReply(r, 'rejected', rejectBtn));
        actions.appendChild(rejectBtn);
      }

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn ghost small';
      editBtn.textContent = '✏️ تعديل';
      editBtn.addEventListener('click', () => openReplyModal(r));

      const toggleVisBtn = document.createElement('button');
      toggleVisBtn.type = 'button';
      toggleVisBtn.className = 'btn ghost small';
      toggleVisBtn.textContent = isPublic ? '🙈 إخفاء من المعرض' : '👁️ إظهار في المعرض';
      toggleVisBtn.addEventListener('click', () => quickToggleReplyVisibility(r, toggleVisBtn));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn danger small';
      delBtn.textContent = '🗑️ حذف';
      delBtn.addEventListener('click', () => deleteReply(r, delBtn));

      actions.append(editBtn, toggleVisBtn, delBtn);
      card.appendChild(actions);

      repliesListEl.appendChild(card);
    }
  }

  async function quickToggleReplyVisibility(reply, btn) {
    const nextPublic = !(reply.is_public !== false && reply.is_public !== 0);
    if (btn) btn.disabled = true;
    try {
      await apiFetch(`/replies/${reply.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: reply.name,
          role: reply.role,
          message: reply.message,
          is_public: nextPublic,
          public_name: reply.public_name || '',
          remove_image: false,
        }),
      });
      showToast(nextPublic ? 'تم إظهار المشاركة في معرض المدرسة.' : 'تم إخفاء المشاركة من المعرض (بقيت خاصة بالشهادة).');
      await Promise.all([loadReplies(), refreshImpact()]);
    } catch (err) {
      if (err.status !== 401) showToast(err.message);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function deleteReply(reply, btn) {
    if (!window.confirm(`هل تريدين حذف مشاركة «${reply.name}» نهائيًا؟`)) return;
    if (btn) btn.disabled = true;
    try {
      await apiFetch(`/replies/${reply.id}`, { method: 'DELETE' });
      showToast('تم حذف المشاركة بنجاح.');
      await Promise.all([loadReplies(), refreshImpact()]);
    } catch (err) {
      if (err.status !== 401) showToast(err.message);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function syncReplyPublicNameField() {
    if (!replyPublicNameWrap || !replyIsPublicInput) return;
    replyPublicNameWrap.hidden = !replyIsPublicInput.checked;
  }

  function clearNewReplyPhoto() {
    state.replyPhotoData = null;
    if (replyPhotoFileInput) replyPhotoFileInput.value = '';
    if (replyNewPhotoWrap) replyNewPhotoWrap.hidden = true;
    if (replyNewPhotoPreview) replyNewPhotoPreview.removeAttribute('src');
  }

  function openReplyModal(reply = null) {
    if (!replyModal) return;
    if (replyModalError) {
      replyModalError.hidden = true;
      replyModalError.textContent = '';
    }
    clearNewReplyPhoto();

    if (reply) {
      if (replyModalTitle) replyModalTitle.textContent = 'تعديل المشاركة';
      replyIdInput.value = String(reply.id);
      replyNameInput.value = reply.name || '';
      replyRoleInput.value = reply.role || 'طالبة';
      replyMessageInput.value = reply.message || '';
      replyIsPublicInput.checked = reply.is_public !== false && reply.is_public !== 0;
      replyPublicNameInput.value = reply.public_name || '';
      if (replyPhotoUploadWrap) replyPhotoUploadWrap.hidden = true;
      if (replyRemoveImageInput) replyRemoveImageInput.checked = false;
      const hasImg = isValidImageDataUrl(reply.image_data);
      if (replyExistingImageWrap && replyExistingImagePreview) {
        replyExistingImageWrap.hidden = !hasImg;
        if (hasImg) replyExistingImagePreview.src = reply.image_data;
        else replyExistingImagePreview.removeAttribute('src');
      }
      if (replyModalSave) replyModalSave.textContent = 'حفظ التعديلات';
    } else {
      if (replyModalTitle) replyModalTitle.textContent = 'إضافة مشاركة جديدة';
      replyIdInput.value = '';
      replyNameInput.value = '';
      replyRoleInput.value = 'طالبة';
      replyMessageInput.value = '';
      replyIsPublicInput.checked = false;
      replyPublicNameInput.value = '';
      if (replyPhotoUploadWrap) replyPhotoUploadWrap.hidden = false;
      if (replyExistingImageWrap) replyExistingImageWrap.hidden = true;
      if (replyModalSave) replyModalSave.textContent = 'إضافة المشاركة';
    }

    syncReplyPublicNameField();
    replyModal.hidden = false;
    if (replyNameInput) replyNameInput.focus();
  }

  function closeReplyModal() {
    if (!replyModal) return;
    replyModal.hidden = true;
    clearNewReplyPhoto();
  }

  // Image Compression Helpers
  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('تعذّرت قراءة ملف الصورة.'));
      reader.readAsDataURL(file);
    });
  }

  function loadImageEl(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('تعذّر تحميل الصورة المختارة.'));
      img.src = src;
    });
  }

  async function compressImageDataUrl(file, maxSide, maxChars) {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!file || !allowed.includes(file.type)) {
      throw new Error('يرجى اختيار صورة بصيغة JPG أو PNG أو WebP فقط.');
    }
    const raw = await readFileAsDataUrl(file);
    const img = await loadImageEl(raw);
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round((img.naturalWidth || maxSide) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || maxSide) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);

    if (file.type === 'image/png' || file.type === 'image/webp') {
      const pngUrl = canvas.toDataURL('image/png');
      if (pngUrl.length <= maxChars && isValidImageDataUrl(pngUrl)) return pngUrl;
    }

    const drawJpeg = (tw, th, q) => {
      const c = document.createElement('canvas');
      c.width = tw;
      c.height = th;
      const cctx = c.getContext('2d');
      cctx.fillStyle = '#ffffff';
      cctx.fillRect(0, 0, tw, th);
      cctx.imageSmoothingEnabled = true;
      cctx.imageSmoothingQuality = 'high';
      cctx.drawImage(img, 0, 0, tw, th);
      return c.toDataURL('image/jpeg', q);
    };

    for (const q of [0.85, 0.76, 0.66, 0.54]) {
      const j = drawJpeg(w, h, q);
      if (j.length <= maxChars && isValidImageDataUrl(j)) return j;
    }
    throw new Error('حجم الصورة كبير جدًا، يرجى اختيار صورة أصغر حجمًا.');
  }

  // Identity & Customization Tab
  function setLogoPreview(logoData) {
    state.logoData = isValidImageDataUrl(logoData) ? logoData : null;
    if (!idLogoPreviewWrap || !idLogoPreview) return;
    if (state.logoData) {
      idLogoPreview.src = state.logoData;
      idLogoPreviewWrap.hidden = false;
      if (idLogoStatus) idLogoStatus.textContent = 'تم تجهيز شعار المدرسة وجاهز للحفظ.';
    } else {
      idLogoPreview.removeAttribute('src');
      idLogoPreviewWrap.hidden = true;
      if (idLogoStatus) idLogoStatus.textContent = 'اختياري • يُضغط تلقائيًا إلى 256px (PNG/JPG/WebP)';
    }
  }

  function renderCustomSectionsEditor() {
    if (!customSectionsListEl) return;
    customSectionsListEl.textContent = '';

    if (addCustomSectionBtn) {
      addCustomSectionBtn.disabled = state.customSections.length >= MAX_CUSTOM_SECTIONS;
    }

    if (!state.customSections.length) {
      const empty = document.createElement('div');
      empty.className = 'custom-sections-empty';
      empty.textContent = 'لا توجد أقسام مخصّصة بعد. اضغطي «+ إضافة قسم مخصّص» لإضافة كلمة قائدة المدرسة أو إعلان خاص.';
      customSectionsListEl.appendChild(empty);
      return;
    }

    state.customSections.forEach((sec, idx) => {
      const card = document.createElement('div');
      card.className = 'custom-section-editor-card';

      const head = document.createElement('div');
      head.className = 'custom-section-editor-head';
      const num = document.createElement('span');
      num.className = 'custom-section-editor-num';
      num.textContent = `قسم مخصّص #${toArabicDigits(idx + 1)}`;

      const acts = document.createElement('div');
      acts.className = 'custom-section-editor-actions';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'btn ghost small';
      upBtn.textContent = '▲';
      upBtn.setAttribute('aria-label', 'تحريك لأعلى');
      upBtn.disabled = idx === 0;
      upBtn.addEventListener('click', () => {
        if (idx === 0) return;
        const tmp = state.customSections[idx - 1];
        state.customSections[idx - 1] = state.customSections[idx];
        state.customSections[idx] = tmp;
        renderCustomSectionsEditor();
      });

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'btn ghost small';
      downBtn.textContent = '▼';
      downBtn.setAttribute('aria-label', 'تحريك لأسفل');
      downBtn.disabled = idx === state.customSections.length - 1;
      downBtn.addEventListener('click', () => {
        if (idx >= state.customSections.length - 1) return;
        const tmp = state.customSections[idx + 1];
        state.customSections[idx + 1] = state.customSections[idx];
        state.customSections[idx] = tmp;
        renderCustomSectionsEditor();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn danger small';
      delBtn.textContent = '🗑️';
      delBtn.setAttribute('aria-label', 'حذف القسم');
      delBtn.addEventListener('click', () => {
        state.customSections.splice(idx, 1);
        renderCustomSectionsEditor();
      });

      acts.append(upBtn, downBtn, delBtn);
      head.append(num, acts);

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
      badgeInput.addEventListener('input', () => { sec.badge = badgeInput.value; });
      badgeLabel.append(badgeSpan, badgeInput);

      const posLabel = document.createElement('label');
      const posSpan = document.createElement('span');
      posSpan.textContent = 'موضع العرض';
      const posSelect = document.createElement('select');
      const optTop = document.createElement('option');
      optTop.value = 'top';
      optTop.textContent = 'أعلى الصفحة (بعد القيادة)';
      const optBottom = document.createElement('option');
      optBottom.value = 'bottom';
      optBottom.textContent = 'قبل التذييل السفلي';
      posSelect.append(optTop, optBottom);
      posSelect.value = sec.position === 'bottom' ? 'bottom' : 'top';
      posSelect.addEventListener('change', () => { sec.position = posSelect.value === 'bottom' ? 'bottom' : 'top'; });
      posLabel.append(posSpan, posSelect);

      topRow.append(badgeLabel, posLabel);

      const titleLabel = document.createElement('label');
      const titleSpan = document.createElement('span');
      titleSpan.textContent = 'عنوان القسم *';
      const titleInput = document.createElement('input');
      titleInput.type = 'text';
      titleInput.maxLength = 120;
      titleInput.placeholder = 'مثال: كلمة مديرة المدرسة بمناسبة ٣٠٠ عام';
      titleInput.value = sec.title || '';
      titleInput.addEventListener('input', () => { sec.title = titleInput.value; });
      titleLabel.append(titleSpan, titleInput);

      const bodyLabel = document.createElement('label');
      const bodySpan = document.createElement('span');
      bodySpan.textContent = 'محتوى القسم *';
      const bodyArea = document.createElement('textarea');
      bodyArea.rows = 3;
      bodyArea.maxLength = 1200;
      bodyArea.placeholder = 'اكتبي محتوى القسم هنا...';
      bodyArea.value = sec.body || '';
      bodyArea.addEventListener('input', () => { sec.body = bodyArea.value; });
      bodyLabel.append(bodySpan, bodyArea);

      card.append(head, topRow, titleLabel, bodyLabel);
      customSectionsListEl.appendChild(card);
    });
  }

  function fillIdentityForm(school) {
    if (!school) return;
    if (idSchoolName) idSchoolName.value = school.school_name || '';
    if (idTeacherTitle) idTeacherTitle.value = school.teacher_title || 'المعلمة';
    if (idTeacherName) idTeacherName.value = school.teacher_name || '';
    if (idPrincipalTitle) idPrincipalTitle.value = school.principal_title || 'مديرة المدرسة';
    if (idPrincipalName) idPrincipalName.value = school.principal_name || '';
    setLogoPreview(school.logo_data || null);

    const cfg = parseCustomConfig(school.custom_config);
    if (cfgHeroTitle) cfgHeroTitle.value = cfg.hero_title;
    if (cfgEventSubtitle) cfgEventSubtitle.value = cfg.event_subtitle;
    if (cfgTickerText) cfgTickerText.value = cfg.ticker_text;
    if (cfgWelcomeNote) cfgWelcomeNote.value = cfg.welcome_note;
    if (cfgCertTitle) cfgCertTitle.value = cfg.cert_title;
    if (cfgCertText) cfgCertText.value = cfg.cert_text;
    if (cfgFooterNote) cfgFooterNote.value = cfg.footer_note;
    if (cfgAudioMode) cfgAudioMode.value = cfg.audio_mode;
    if (cfgGalleryMode) cfgGalleryMode.value = cfg.gallery_mode;
    if (cfgRequireApproval) cfgRequireApproval.checked = cfg.require_reply_approval === true;
    if (cfgMuteVideos) cfgMuteVideos.checked = cfg.mute_videos;
    if (cfgAllowPhoto) cfgAllowPhoto.checked = cfg.allow_photo_upload;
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
    if (cfgShowResponsesLink) cfgShowResponsesLink.checked = cfg.show_responses_link;

    state.customSections = cfg.custom_sections.map((s) => ({ ...s }));
    renderCustomSectionsEditor();
  }

  function buildSchoolUpdatePayload(overrideThemeVersion) {
    const existingCfg = parseCustomConfig(state.school && state.school.custom_config);
    const audioMode = cfgAudioMode && ALLOWED_AUDIO_MODES.includes(cfgAudioMode.value) ? cfgAudioMode.value : 'full';
    const galleryMode = cfgGalleryMode && ALLOWED_GALLERY_MODES.includes(cfgGalleryMode.value) ? cfgGalleryMode.value : 'choice';
    return {
      school_name: (idSchoolName ? idSchoolName.value.trim() : '') || (state.school && state.school.school_name) || '',
      teacher_title: (idTeacherTitle ? idTeacherTitle.value.trim() : '') || 'المعلمة',
      teacher_name: (idTeacherName ? idTeacherName.value.trim() : '') || (state.school && state.school.teacher_name) || '',
      principal_title: (idPrincipalTitle ? idPrincipalTitle.value.trim() : '') || 'مديرة المدرسة',
      principal_name: (idPrincipalName ? idPrincipalName.value.trim() : '') || (state.school && state.school.principal_name) || '',
      logo_data: state.logoData,
      custom_config: {
        hero_title: cfgHeroTitle ? cfgHeroTitle.value.trim() : '',
        event_subtitle: cfgEventSubtitle ? cfgEventSubtitle.value.trim() : '',
        ticker_text: cfgTickerText ? cfgTickerText.value.trim() : '',
        welcome_note: cfgWelcomeNote ? cfgWelcomeNote.value.trim() : '',
        cert_title: cfgCertTitle ? cfgCertTitle.value.trim() : '',
        cert_text: cfgCertText ? cfgCertText.value.trim() : '',
        footer_note: cfgFooterNote ? cfgFooterNote.value.trim() : '',
        theme_version: overrideThemeVersion ? normalizeThemeVersion(overrideThemeVersion) : existingCfg.theme_version,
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
        show_responses_link: cfgShowResponsesLink ? cfgShowResponsesLink.checked : true,
        allow_photo_upload: cfgAllowPhoto ? cfgAllowPhoto.checked : true,
        allow_audio: audioMode !== 'off',
        require_reply_approval: cfgRequireApproval ? cfgRequireApproval.checked : false,
        show_version_switcher: existingCfg.show_version_switcher !== false,
        visible_theme_versions: Array.isArray(existingCfg.visible_theme_versions)
          ? existingCfg.visible_theme_versions
          : ['v3_creative', 'v2_diriyah_gate', 'v1_original'],
        custom_sections: state.customSections.map((s) => ({
          badge: (s.badge || '').trim(),
          title: (s.title || '').trim(),
          body: (s.body || '').trim(),
          position: s.position === 'bottom' ? 'bottom' : 'top',
        })),
      },
    };
  }

  // Design Tab
  function renderVersionsGrid() {
    if (!versionsGridEl) return;
    versionsGridEl.textContent = '';

    const currentVer = parseCustomConfig(state.school && state.school.custom_config).theme_version;
    const versions = Array.isArray(state.versions) && state.versions.length ? state.versions : FALLBACK_VERSIONS;

    for (const ver of versions) {
      const isActive = currentVer === ver.id;
      const card = document.createElement('article');
      card.className = `version-catalog-card${isActive ? ' is-active' : ''}`;

      const badge = document.createElement('span');
      badge.className = `badge ${isActive ? 'active-ver' : 'role'}`;
      badge.textContent = isActive ? '✓ التصميم المُفعّل حاليًا' : (ver.badge || ver.id);

      const title = document.createElement('h3');
      title.textContent = ver.name || ver.id;

      const desc = document.createElement('p');
      desc.className = 'version-card-desc';
      desc.textContent = ver.summary || '';

      const ul = document.createElement('ul');
      ul.className = 'version-highlights';
      (ver.highlights || []).forEach((h) => {
        const li = document.createElement('li');
        li.textContent = h;
        ul.appendChild(li);
      });

      const actions = document.createElement('div');
      actions.className = 'version-card-actions';

      const applyBtn = document.createElement('button');
      applyBtn.type = 'button';
      applyBtn.className = `btn ${isActive ? 'ghost' : 'primary'} full`;
      applyBtn.textContent = isActive ? '✓ مُفعّل لمدرستكِ' : 'تفعيل هذا التصميم فورًا ✨';
      applyBtn.disabled = isActive;
      applyBtn.addEventListener('click', () => applySchoolThemeVersion(ver.id, ver.name, applyBtn));

      const previewLink = document.createElement('a');
      previewLink.className = 'btn ghost full';
      previewLink.href = `/s/${encodeURIComponent(slug)}?preview_version=${encodeURIComponent(ver.id)}`;
      previewLink.target = '_blank';
      previewLink.rel = 'noopener';
      previewLink.textContent = '👁️ معاينة مباشرة';

      actions.append(applyBtn, previewLink);
      card.append(badge, title, desc, ul, actions);
      versionsGridEl.appendChild(card);
    }
  }

  async function applySchoolThemeVersion(verId, verName, btn) {
    if (btn) btn.disabled = true;
    try {
      const payload = buildSchoolUpdatePayload(verId);
      const data = await apiFetch('/school', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (data.school) {
        state.school = data.school;
        fillIdentityForm(state.school);
      }
      renderVersionsGrid();
      showToast(`تم تفعيل «${verName || verId}» لمدرستكِ بنجاح ✨`);
    } catch (err) {
      if (err.status !== 401) showToast(err.message);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  // Direct Links Tab
  function renderDirectLinks() {
    if (!linksGridEl) return;
    linksGridEl.textContent = '';

    const origin = window.location.origin;
    const base = `/s/${encodeURIComponent(slug)}`;
    const items = [
      { label: '🌐 رابط صفحة المبادرة للمشاركات', path: base },
      { label: '🏆 رابط التحدّي المعرفي الوطني', path: `${base}/quiz` },
      { label: '💬 رابط معرض المشاركات العام', path: `${base}/responses` },
      { label: '🔐 رابط لوحة إدارة المدرسة (هذه الصفحة)', path: `${base}/manage` },
    ];

    for (const item of items) {
      const fullUrl = `${origin}${item.path}`;
      const card = document.createElement('div');
      card.className = 'link-item-card';

      const title = document.createElement('strong');
      title.textContent = item.label;

      const urlCode = document.createElement('code');
      urlCode.className = 'link-item-url';
      urlCode.textContent = fullUrl;

      const actions = document.createElement('div');
      actions.className = 'link-item-actions';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn primary small';
      copyBtn.textContent = '📋 نسخ الرابط';
      copyBtn.addEventListener('click', () => copyText(fullUrl, `تم نسخ ${item.label}`));

      const openLink = document.createElement('a');
      openLink.className = 'btn ghost small';
      openLink.href = item.path;
      openLink.target = '_blank';
      openLink.rel = 'noopener';
      openLink.textContent = 'فتح ↗';

      actions.append(copyBtn, openLink);
      card.append(title, urlCode, actions);
      linksGridEl.appendChild(card);
    }

    const schoolPublicUrl = `${origin}${base}`;
    if (schoolQrUrlEl) schoolQrUrlEl.textContent = schoolPublicUrl;
    if (schoolQrCanvas && window.JunaihQR) {
      try {
        window.JunaihQR.drawQrToCanvas(schoolQrCanvas, schoolPublicUrl, {
          size: 220,
          quietZone: 4,
          dark: '#241133',
          light: '#ffffff',
        });
      } catch {
        // ignore QR draw errors
      }
    }
  }

  // Event Wiring
  if (loginPasswordToggle && loginPasswordInput) {
    loginPasswordToggle.addEventListener('click', () => {
      const show = loginPasswordInput.type === 'password';
      loginPasswordInput.type = show ? 'text' : 'password';
      loginPasswordToggle.setAttribute('aria-pressed', String(show));
      loginPasswordToggle.textContent = show ? '🙈' : '👁️';
    });
  }

  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (loginError) loginError.hidden = true;
      const username = (loginUsernameInput ? loginUsernameInput.value : '').trim();
      const password = loginPasswordInput ? loginPasswordInput.value : '';
      if (!username || !password) {
        if (loginError) {
          loginError.textContent = 'يرجى إدخال اسم المستخدم وكلمة المرور.';
          loginError.hidden = false;
        }
        return;
      }
      if (loginSubmitBtn) loginSubmitBtn.disabled = true;
      try {
        const res = await apiFetch('/login', {
          method: 'POST',
          body: JSON.stringify({ username, password }),
        });
        state.csrfToken = res.csrfToken || null;
        if (res.school) state.school = res.school;
        loginForm.reset();
        await bootstrapSession();
        showToast('أهلًا بكِ في لوحة إدارة المدرسة ✨');
      } catch (err) {
        if (loginError) {
          loginError.textContent = err.message;
          loginError.hidden = false;
        }
      } finally {
        if (loginSubmitBtn) loginSubmitBtn.disabled = false;
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      try {
        await apiFetch('/logout', { method: 'POST' });
      } catch {
        // ignore logout network errors
      }
      showLoginView();
      showToast('تم تسجيل الخروج بنجاح.');
    });
  }

  if (topbarCopyLink) {
    topbarCopyLink.addEventListener('click', () => {
      copyText(`${window.location.origin}/s/${encodeURIComponent(slug)}`, 'تم نسخ رابط مبادرة المدرسة ✨');
    });
  }

  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  if (openCreateReplyBtn) openCreateReplyBtn.addEventListener('click', () => openReplyModal(null));
  if (closeReplyModalBtn) closeReplyModalBtn.addEventListener('click', closeReplyModal);
  if (cancelReplyModalBtn) cancelReplyModalBtn.addEventListener('click', closeReplyModal);
  if (replyModal) {
    replyModal.addEventListener('click', (e) => {
      if (e.target === replyModal) closeReplyModal();
    });
  }
  if (replyIsPublicInput) replyIsPublicInput.addEventListener('change', syncReplyPublicNameField);
  if (replyNewPhotoClear) replyNewPhotoClear.addEventListener('click', clearNewReplyPhoto);

  if (replyPhotoFileInput) {
    replyPhotoFileInput.addEventListener('change', async (e) => {
      if (replyModalError) replyModalError.hidden = true;
      const file = e.target.files && e.target.files[0];
      if (!file) {
        clearNewReplyPhoto();
        return;
      }
      try {
        const compressed = await compressImageDataUrl(file, 900, 340000);
        state.replyPhotoData = compressed;
        if (replyNewPhotoPreview && replyNewPhotoWrap) {
          replyNewPhotoPreview.src = compressed;
          replyNewPhotoWrap.hidden = false;
        }
      } catch (err) {
        clearNewReplyPhoto();
        if (replyModalError) {
          replyModalError.textContent = err.message;
          replyModalError.hidden = false;
        }
      }
    });
  }

  if (replyForm) {
    replyForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (replyModalError) replyModalError.hidden = true;
      const id = replyIdInput && replyIdInput.value ? Number(replyIdInput.value) : null;
      const name = (replyNameInput ? replyNameInput.value : '').trim();
      const role = replyRoleInput ? replyRoleInput.value : 'طالبة';
      const message = (replyMessageInput ? replyMessageInput.value : '').trim();
      const isPublic = replyIsPublicInput ? Boolean(replyIsPublicInput.checked) : false;
      const publicName = isPublic && replyPublicNameInput ? replyPublicNameInput.value.trim() : '';

      if (!name || !message) {
        if (replyModalError) {
          replyModalError.textContent = 'يرجى كتابة الاسم الكامل ونص المشاركة.';
          replyModalError.hidden = false;
        }
        return;
      }

      if (replyModalSave) replyModalSave.disabled = true;
      try {
        if (id) {
          await apiFetch(`/replies/${id}`, {
            method: 'PUT',
            body: JSON.stringify({
              name,
              role,
              message,
              is_public: isPublic,
              public_name: publicName,
              remove_image: Boolean(replyRemoveImageInput && replyRemoveImageInput.checked),
            }),
          });
          showToast('تم تحديث المشاركة بنجاح ✨');
        } else {
          const payload = {
            name,
            role,
            message,
            is_public: isPublic,
            public_name: publicName,
          };
          if (state.replyPhotoData) payload.image_data = state.replyPhotoData;
          await apiFetch('/replies', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          showToast('تمت إضافة المشاركة بنجاح ✨');
        }
        closeReplyModal();
        await Promise.all([loadReplies(), refreshImpact()]);
      } catch (err) {
        if (replyModalError) {
          replyModalError.textContent = err.message;
          replyModalError.hidden = false;
        }
      } finally {
        if (replyModalSave) replyModalSave.disabled = false;
      }
    });
  }

  let searchTimer = null;
  if (repliesSearch) {
    repliesSearch.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        loadReplies().catch((err) => { if (err.status !== 401) showToast(err.message); });
      }, 240);
    });
  }
  if (repliesRoleFilter) {
    repliesRoleFilter.addEventListener('change', () => {
      loadReplies().catch((err) => { if (err.status !== 401) showToast(err.message); });
    });
  }
  if (repliesVisibilityFilter) {
    repliesVisibilityFilter.addEventListener('change', renderReplies);
  }
  if (refreshRepliesBtn) {
    refreshRepliesBtn.addEventListener('click', () => {
      Promise.all([loadReplies(), refreshImpact()])
        .then(() => showToast('تم تحديث المشاركات والمؤشرات.'))
        .catch((err) => { if (err.status !== 401) showToast(err.message); });
    });
  }
  if (exportCsvBtn) {
    exportCsvBtn.addEventListener('click', () => {
      window.location.href = `${apiBase}/replies/export.csv`;
    });
  }
  if (schoolFilterPendingBtn) {
    schoolFilterPendingBtn.addEventListener('click', () => {
      if (repliesVisibilityFilter) repliesVisibilityFilter.value = 'pending';
      renderReplies();
    });
  }
  if (schoolApproveAllBtn) {
    schoolApproveAllBtn.addEventListener('click', approveAllSchoolPending);
  }
  if (schoolQrCopyBtn) {
    schoolQrCopyBtn.addEventListener('click', () => {
      copyText(`${window.location.origin}/s/${encodeURIComponent(slug)}`, 'تم نسخ رابط مبادرة المدرسة ✨');
    });
  }
  if (schoolQrDownloadBtn) {
    schoolQrDownloadBtn.addEventListener('click', async () => {
      if (!window.JunaihQR) return;
      try {
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
        const schoolUrl = `${window.location.origin}/s/${encodeURIComponent(slug)}`;
        const poster = window.JunaihQR.renderQrPosterCanvas({
          url: schoolUrl,
          title: (state.school && state.school.school_name) || 'مبادرة جنيه يروي مجد وطن',
        });
        const a = document.createElement('a');
        a.href = poster.toDataURL('image/png');
        a.download = `qr-${slug || 'school'}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        showToast('تم تحميل بطاقة QR الخاصة بمدرستكِ بنجاح 📥');
      } catch {
        showToast('تعذّر إنشاء بطاقة QR، يرجى المحاولة مجددًا.');
      }
    });
  }

  if (idLogoFile) {
    idLogoFile.addEventListener('change', async (e) => {
      if (identityFeedback) identityFeedback.hidden = true;
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      if (idLogoStatus) idLogoStatus.textContent = 'جاري ضغط وتجهيز الشعار...';
      try {
        const compressed = await compressImageDataUrl(file, 256, 235000);
        setLogoPreview(compressed);
      } catch (err) {
        idLogoFile.value = '';
        if (identityFeedback) {
          identityFeedback.className = 'alert error';
          identityFeedback.textContent = err.message;
          identityFeedback.hidden = false;
        }
        setLogoPreview(state.logoData);
      }
    });
  }
  if (idLogoRemove) {
    idLogoRemove.addEventListener('click', () => {
      if (idLogoFile) idLogoFile.value = '';
      setLogoPreview(null);
    });
  }

  if (addCustomSectionBtn) {
    addCustomSectionBtn.addEventListener('click', () => {
      if (state.customSections.length >= MAX_CUSTOM_SECTIONS) {
        showToast('الحد الأقصى للأقسام المخصّصة هو ٦ أقسام.');
        return;
      }
      state.customSections.push({ badge: '', title: '', body: '', position: 'top' });
      renderCustomSectionsEditor();
    });
  }

  if (identityForm) {
    identityForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (identityFeedback) identityFeedback.hidden = true;

      for (let i = 0; i < state.customSections.length; i += 1) {
        const sec = state.customSections[i];
        if (!(sec.title || '').trim() || !(sec.body || '').trim()) {
          if (identityFeedback) {
            identityFeedback.className = 'alert error';
            identityFeedback.textContent = `يرجى إكمال عنوان ومحتوى القسم المخصّص #${toArabicDigits(i + 1)} أو حذفه.`;
            identityFeedback.hidden = false;
          }
          return;
        }
      }

      const payload = buildSchoolUpdatePayload();
      if (!payload.school_name || !payload.teacher_name || !payload.principal_name) {
        if (identityFeedback) {
          identityFeedback.className = 'alert error';
          identityFeedback.textContent = 'يرجى تعبئة اسم المدرسة واسم المعلمة واسم القيادة المدرسية.';
          identityFeedback.hidden = false;
        }
        return;
      }

      if (identitySaveBtn) identitySaveBtn.disabled = true;
      try {
        const data = await apiFetch('/school', {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (data.school) {
          state.school = data.school;
          updateHeaderIdentity();
          fillIdentityForm(state.school);
        }
        if (identityFeedback) {
          identityFeedback.className = 'alert success';
          identityFeedback.textContent = 'تم حفظ هوية المدرسة وتخصيصات المبادرة بنجاح وتحديث الرابط فورًا ✨';
          identityFeedback.hidden = false;
        }
        showToast('تم حفظ التغييرات بنجاح ✨');
      } catch (err) {
        if (identityFeedback) {
          identityFeedback.className = 'alert error';
          identityFeedback.textContent = err.message;
          identityFeedback.hidden = false;
        }
      } finally {
        if (identitySaveBtn) identitySaveBtn.disabled = false;
      }
    });
  }

  if (changePasswordForm) {
    changePasswordForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (secPasswordFeedback) secPasswordFeedback.hidden = true;
      const currentPassword = secCurrentPassword ? secCurrentPassword.value : '';
      const newPassword = secNewPassword ? secNewPassword.value : '';
      const confirmPassword = secConfirmPassword ? secConfirmPassword.value : '';

      if (newPassword.length < 8) {
        if (secPasswordFeedback) {
          secPasswordFeedback.className = 'alert error';
          secPasswordFeedback.textContent = 'يجب أن تتكون كلمة المرور الجديدة من ٨ أحرف على الأقل.';
          secPasswordFeedback.hidden = false;
        }
        return;
      }
      if (newPassword !== confirmPassword) {
        if (secPasswordFeedback) {
          secPasswordFeedback.className = 'alert error';
          secPasswordFeedback.textContent = 'تأكيد كلمة المرور غير مطابق لكلمة المرور الجديدة.';
          secPasswordFeedback.hidden = false;
        }
        return;
      }

      if (secPasswordSubmit) secPasswordSubmit.disabled = true;
      try {
        const data = await apiFetch('/change-password', {
          method: 'POST',
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        if (data.csrfToken) state.csrfToken = data.csrfToken;
        changePasswordForm.reset();
        if (secPasswordFeedback) {
          secPasswordFeedback.className = 'alert success';
          secPasswordFeedback.textContent = 'تم تحديث كلمة مرور لوحة المدرسة بنجاح وإنهاء الجلسات الأخرى ✨';
          secPasswordFeedback.hidden = false;
        }
        showToast('تم تحديث كلمة المرور بنجاح.');
      } catch (err) {
        if (secPasswordFeedback) {
          secPasswordFeedback.className = 'alert error';
          secPasswordFeedback.textContent = err.message;
          secPasswordFeedback.hidden = false;
        }
      } finally {
        if (secPasswordSubmit) secPasswordSubmit.disabled = false;
      }
    });
  }

  if (closePhotoLightboxBtn) closePhotoLightboxBtn.addEventListener('click', closePhotoLightbox);
  if (photoLightbox) {
    photoLightbox.addEventListener('click', (e) => {
      if (e.target === photoLightbox) closePhotoLightbox();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (photoLightbox && !photoLightbox.hidden) closePhotoLightbox();
      else if (replyModal && !replyModal.hidden) closeReplyModal();
    }
  });

  async function bootstrapSession() {
    const me = await apiFetch('/me');
    if (me && me.school) state.school = me.school;
    if (me && me.authenticated) {
      state.csrfToken = me.csrfToken || state.csrfToken;
      state.stats = me.stats || null;
      state.impact = me.impact || null;
      if (Array.isArray(me.versions) && me.versions.length) {
        state.versions = me.versions;
      }
      showDashboardView();
      await loadReplies();
    } else {
      showLoginView(me && me.school ? me.school : null);
    }
  }

  bootstrapSession().catch((err) => {
    showLoginView(err && err.data && err.data.school ? err.data.school : null);
  });
})();
