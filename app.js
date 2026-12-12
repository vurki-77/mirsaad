(() => {
  "use strict";

  const STORAGE_KEY = "marsad.v1";
  const APP_VERSION = 1;
  const MAX_COUNTDOWNS = 12;
  const MAX_TRACKERS = 30;
  const MAX_TARGET_DAYS = 365;

  const AR_MONTHS = [
    "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
    "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"
  ];
  const AR_WEEKDAYS = [
    "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"
  ];

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
  const pad2 = (value) => String(value).padStart(2, "0");

  let idCounter = 0;
  const makeId = (prefix = "item") => {
    idCounter += 1;
    return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
  };

  const icon = (name) =>
    `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

  const escapeHTML = (value) =>
    String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[character]);

  function createDefaultState() {
    return {
      version: APP_VERSION,
      theme: "dark",
      muted: false,
      countdowns: [
        { id: "final-exams", title: "الاختبارات النهائية", date: "2027-01-01" },
        { id: "qudrat-exam", title: "اختبار القدرات", date: "2027-01-15" }
      ],
      trackers: [
        { id: "zubdat-almunsif", title: "دورة زبدة المنصف", completed: 10, total: 47 },
        { id: "muhawasab-verbal", title: "دورة المحوسب اللفظي", completed: 88, total: 340 }
      ],
      habit: {
        title: "متتبع الالتزام",
        completed: 0,
        target: 90
      },
      updatedAt: null
    };
  }

  function parseLocalDate(dateString) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateString))) return null;
    const [year, month, day] = String(dateString).split("-").map(Number);
    const date = new Date(year, month - 1, day, 0, 0, 0, 0);
    if (
      Number.isNaN(date.getTime()) ||
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return null;
    }
    return date;
  }

  function toISODate(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function addDays(date, days) {
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    next.setDate(next.getDate() + days);
    return next;
  }

  function formatArabicDate(dateString) {
    const date = parseLocalDate(dateString);
    if (!date) return "تاريخ غير محدد";
    return `${date.getDate()} ${AR_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
  }

  function formatCurrentDate(date = new Date()) {
    return `${AR_WEEKDAYS[date.getDay()]}، ${date.getDate()} ${AR_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
  }

  function clampInteger(value, min, max, fallback) {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? clamp(parsed, min, max) : fallback;
  }

  function cleanTitle(value, fallback, maxLength = 60) {
    const text = typeof value === "string" ? value.trim().slice(0, maxLength) : "";
    return text || fallback;
  }

  function ensureSafeId(value, prefix, usedIds) {
    let id = typeof value === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(value) ? value : makeId(prefix);
    while (usedIds.has(id)) id = makeId(prefix);
    usedIds.add(id);
    return id;
  }

  function normalizeState(input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      throw new Error("بيانات غير صالحة");
    }

    const defaults = createDefaultState();
    const theme = input.theme === "light" ? "light" : "dark";
    const fallbackFutureDate = toISODate(addDays(new Date(), 30));

    const usedCountdownIds = new Set();
    const countdownSource = Array.isArray(input.countdowns) ? input.countdowns : defaults.countdowns;
    const countdowns = countdownSource.slice(0, MAX_COUNTDOWNS).map((item, index) => {
      const source = item && typeof item === "object" ? item : {};
      return {
        id: ensureSafeId(source.id, "countdown", usedCountdownIds),
        title: cleanTitle(source.title, `موعد ${index + 1}`),
        date: parseLocalDate(source.date) ? source.date : fallbackFutureDate
      };
    });

    const usedTrackerIds = new Set();
    const trackerSource = Array.isArray(input.trackers) ? input.trackers : defaults.trackers;
    const trackers = trackerSource.slice(0, MAX_TRACKERS).map((item, index) => {
      const source = item && typeof item === "object" ? item : {};
      const total = clampInteger(source.total, 1, 100000, 10);
      return {
        id: ensureSafeId(source.id, "tracker", usedTrackerIds),
        title: cleanTitle(source.title, `مسار ${index + 1}`),
        completed: clampInteger(source.completed, 0, total, 0),
        total
      };
    });

    const habitSource = input.habit && typeof input.habit === "object" ? input.habit : {};
    const target = clampInteger(habitSource.target, 1, MAX_TARGET_DAYS, 90);
    const habit = {
      title: cleanTitle(habitSource.title, "متتبع الالتزام", 50),
      completed: clampInteger(habitSource.completed, 0, target, 0),
      target
    };

    return {
      version: APP_VERSION,
      theme,
      muted: Boolean(input.muted),
      countdowns,
      trackers,
      habit,
      updatedAt: typeof input.updatedAt === "string" ? input.updatedAt : null
    };
  }

  function readStoredState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      return normalizeState(JSON.parse(raw));
    } catch (error) {
      console.warn("تعذّر قراءة البيانات المحلية.", error);
      return createDefaultState();
    }
  }

  // ── المزامنة الاختيارية بين الأجهزة (Firebase Firestore) ─────────────────
  const SYNC_STORAGE_KEY = "marsad.sync.v1";
  const SYNC_CONFIG_KEY = "marsad.firebase.v1";
  const SYNC_COLLECTION = "rooms";
  const SYNC_FIREBASE_VERSION = "10.12.5";
  const SYNC_PUSH_DELAY = 700;
  const SYNC_RETRY_DELAY = 20000;

  const syncState = {
    enabled: false,
    room: "",
    resolvedRoom: "",
    deviceId: "",
    status: "off",
    lastSyncAt: 0,
    error: "",
    app: null,
    db: null,
    fs: null,
    docRef: null,
    projectId: "",
    unsubscribe: null,
    connecting: false,
    connectTimer: null,
    retryTimer: null,
    pushTimer: null,
    pushing: false,
    pushQueued: false,
    applyingRemote: false,
    initialized: false,
    conflict: null
  };

  const SYNC_STATUS_COPY = {
    off: {
      badge: "متوقفة",
      title: "المزامنة غير مفعّلة",
      text: "بياناتك محفوظة على هذا الجهاز فقط. فعّل المزامنة لتصل التعديلات إلى بقية أجهزتك تلقائياً."
    },
    unconfigured: {
      badge: "تحتاج إعداداً",
      title: "أضف إعدادات Firebase أولاً",
      text: "الصق كائن firebaseConfig من Firebase Console في القسم أدناه، ثم فعّل المزامنة."
    },
    connecting: {
      badge: "جارٍ الاتصال",
      title: "جارٍ الاتصال بالسحابة…",
      text: "نربط هذا الجهاز برمز المزامنة الخاص بك."
    },
    online: {
      badge: "متزامنة",
      title: "المزامنة تعمل",
      text: "أي تعديل تحفظه هنا يصل إلى أجهزتك الأخرى خلال لحظات."
    },
    offline: {
      badge: "دون اتصال",
      title: "لا يوجد اتصال بالإنترنت",
      text: "بياناتك محفوظة محلياً، وستُزامن تلقائياً عند عودة الاتصال."
    },
    conflict: {
      badge: "تعارض",
      title: "يوجد تعارض في البيانات",
      text: "هذا الجهاز والسحابة يحملان نسختين مختلفتين. اختر النسخة المعتمدة أدناه."
    },
    error: {
      badge: "تعذّر الاتصال",
      title: "تعذّرت المزامنة",
      text: "تحقق من إعدادات Firebase واتصالك بالإنترنت، وسنعيد المحاولة تلقائياً."
    }
  };

  function randomToken(length, alphabet = "abcdefghijklmnopqrstuvwxyz0123456789") {
    let token = "";
    if (window.crypto && window.crypto.getRandomValues) {
      const bytes = new Uint8Array(length);
      window.crypto.getRandomValues(bytes);
      for (let index = 0; index < length; index += 1) {
        token += alphabet[bytes[index] % alphabet.length];
      }
      return token;
    }
    for (let index = 0; index < length; index += 1) {
      token += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return token;
  }

  function makeDeviceId() {
    return `device-${randomToken(10)}`;
  }

  function makeRoomCode() {
    const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
    const token = randomToken(20, alphabet);
    const groups = token.match(/.{1,5}/g) || [token];
    return `mrsd-${groups.join("-")}`;
  }

  function normalizeRoomCode(value) {
    const normalized = String(value || "").trim().toLowerCase().replace(/\s+/g, "");
    return /^[a-z0-9][a-z0-9-]{15,63}$/.test(normalized) ? normalized : "";
  }

  function isValidFirebaseConfig(config) {
    return Boolean(config) &&
      typeof config === "object" &&
      typeof config.apiKey === "string" && config.apiKey.trim().length > 10 &&
      typeof config.projectId === "string" && config.projectId.trim().length > 0 &&
      typeof config.appId === "string" && config.appId.trim().length > 0;
  }

  function parseFirebaseConfig(text) {
    const source = String(text || "");
    try {
      const parsed = JSON.parse(source);
      if (isValidFirebaseConfig(parsed)) return parsed;
    } catch (error) {
      // ليس JSON خالصاً — نستخرج الحقول يدوياً أدناه.
    }

    const config = {};
    ["apiKey", "authDomain", "projectId", "storageBucket", "messagingSenderId", "appId", "measurementId"]
      .forEach((key) => {
        const match = source.match(new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"']+)["']`));
        if (match) config[key] = match[1].trim();
      });
    return isValidFirebaseConfig(config) ? config : null;
  }

  function getFirebaseConfig() {
    try {
      const stored = localStorage.getItem(SYNC_CONFIG_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (isValidFirebaseConfig(parsed)) return parsed;
      }
    } catch (error) {
      // نتجاهل الإعدادات التالفة ونعود إلى الملف المضمّن.
    }
    const embedded = window.MARSAD_FIREBASE_CONFIG;
    return isValidFirebaseConfig(embedded) ? embedded : null;
  }

  function readSyncPrefs() {
    let raw = {};
    try {
      raw = JSON.parse(localStorage.getItem(SYNC_STORAGE_KEY) || "{}") || {};
    } catch (error) {
      raw = {};
    }
    return {
      enabled: Boolean(raw.enabled),
      room: normalizeRoomCode(raw.room),
      resolvedRoom: normalizeRoomCode(raw.resolvedRoom),
      deviceId: typeof raw.deviceId === "string" && raw.deviceId ? raw.deviceId : makeDeviceId()
    };
  }

  function writeSyncPrefs() {
    try {
      localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify({
        enabled: syncState.enabled,
        room: syncState.room,
        resolvedRoom: syncState.resolvedRoom,
        deviceId: syncState.deviceId
      }));
    } catch (error) {
      console.warn("تعذّر حفظ إعدادات المزامنة على هذا الجهاز.", error);
    }
  }

  function isPristineDefaults(value) {
    const strip = (source) => JSON.stringify({
      countdowns: source.countdowns,
      trackers: source.trackers,
      habit: source.habit
    });
    return strip(value) === strip(createDefaultState());
  }

  function stateSignature(value) {
    return JSON.stringify({
      countdowns: value.countdowns,
      trackers: value.trackers,
      habit: value.habit
    });
  }

  function describeState(value) {
    const trackerText = (value.trackers || [])
      .slice(0, 3)
      .map((tracker) => `${tracker.title} ${tracker.completed}/${tracker.total}`)
      .join(" · ");
    const habit = value.habit ? `الالتزام ${value.habit.completed}/${value.habit.target}` : "";
    return [trackerText, habit].filter(Boolean).join(" · ") || "بيانات افتراضية";
  }

  function markRoomResolved() {
    if (syncState.room && syncState.resolvedRoom !== syncState.room) {
      syncState.resolvedRoom = syncState.room;
      writeSyncPrefs();
    }
  }

  function clearConflict() {
    syncState.conflict = null;
  }

  function savedLabel() {
    return syncState.enabled && syncState.status === "online"
      ? "محفوظ ومتزامن"
      : "محفوظ محلياً";
  }

  function setSaveLabel(text) {
    dom.savePill.classList.remove("is-saving");
    dom.saveStatusHeader.textContent = text;
    dom.saveStatusFooter.textContent = text;
  }

  function formatLastSync(timestamp) {
    const diff = Math.max(0, Date.now() - timestamp);
    if (diff < 45000) return "آخر مزامنة: الآن";
    const minutes = Math.floor(diff / 60000);
    if (minutes < 60) return `آخر مزامنة: قبل ${minutes} ${minutes === 1 ? "دقيقة" : "دقائق"}`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `آخر مزامنة: قبل ${hours} ${hours === 1 ? "ساعة" : "ساعات"}`;
    return "آخر مزامنة: قبل يوم أو أكثر";
  }

  function setSyncStatus(status, error = "") {
    syncState.status = status;
    syncState.error = error;
    renderSyncPanel();
    if (!dom.savePill.classList.contains("is-saving")) {
      setSaveLabel(savedLabel());
    }
  }

  function renderSyncPanel() {
    if (!dom.syncStatusTitle) return;

    const meta = SYNC_STATUS_COPY[syncState.status] || SYNC_STATUS_COPY.off;
    const configured = Boolean(getFirebaseConfig());

    if (dom.syncBadge) dom.syncBadge.dataset.state = syncState.status;
    if (dom.syncStatus) dom.syncStatus.dataset.state = syncState.status;
    dom.syncBadgeText.textContent = meta.badge;
    dom.syncStatusTitle.textContent = meta.title;
    dom.syncStatusText.textContent = meta.text;
    dom.syncLast.textContent = syncState.lastSyncAt
      ? formatLastSync(syncState.lastSyncAt)
      : "لم تتم أي مزامنة بعد.";

    if (document.activeElement !== dom.syncRoomInput) {
      dom.syncRoomInput.value = syncState.room;
    }

    dom.syncToggle.textContent = syncState.enabled ? "إيقاف المزامنة" : "تفعيل المزامنة";
    dom.syncToggle.classList.toggle("button--primary", !syncState.enabled);
    dom.syncNow.disabled = !syncState.enabled || !configured || Boolean(syncState.conflict);
    dom.syncCopy.disabled = !syncState.room;

    if (dom.syncConflict) {
      const conflict = syncState.conflict;
      dom.syncConflict.hidden = !conflict;
      if (conflict) {
        dom.syncConflictLocal.textContent = describeState(state);
        dom.syncConflictRemote.textContent = describeState(conflict.remoteState);
      }
    }

    if (!configured) {
      dom.syncSetup.open = true;
    }
  }

  function showSyncConfigError(message) {
    if (!dom.syncConfigError) return;
    dom.syncConfigError.textContent = message;
    dom.syncConfigError.hidden = !message;
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (error) {
      const field = document.createElement("textarea");
      field.value = text;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      let copied = false;
      try {
        copied = document.execCommand("copy");
      } catch (fallbackError) {
        copied = false;
      }
      field.remove();
      return copied;
    }
  }

  function disconnectSync() {
    clearTimeout(syncState.retryTimer);
    clearTimeout(syncState.pushTimer);
    clearTimeout(syncState.connectTimer);
    syncState.retryTimer = null;
    syncState.pushTimer = null;
    syncState.connectTimer = null;

    if (syncState.unsubscribe) {
      try {
        syncState.unsubscribe();
      } catch (error) {
        // الاشتراك مغلق مسبقاً.
      }
      syncState.unsubscribe = null;
    }
    syncState.docRef = null;
    syncState.db = null;
  }

  function scheduleSyncRetry() {
    if (!syncState.enabled) return;
    clearTimeout(syncState.retryTimer);
    syncState.retryTimer = setTimeout(() => {
      if (syncState.enabled) connectSync();
    }, SYNC_RETRY_DELAY);
  }

  async function connectSync() {
    if (!syncState.enabled || !syncState.room) return;
    const config = getFirebaseConfig();
    if (!config) {
      setSyncStatus("unconfigured");
      return;
    }
    if (syncState.connecting) return;
    if (!navigator.onLine) {
      setSyncStatus("offline");
      return;
    }

    syncState.connecting = true;
    setSyncStatus("connecting");

    try {
      const version = SYNC_FIREBASE_VERSION;
      const [appModule, firestoreModule] = await Promise.all([
        import(`https://www.gstatic.com/firebasejs/${version}/firebase-app.js`),
        import(`https://www.gstatic.com/firebasejs/${version}/firebase-firestore.js`)
      ]);

      if (syncState.unsubscribe) {
        try {
          syncState.unsubscribe();
        } catch (error) {
          // الاشتراك مغلق مسبقاً.
        }
        syncState.unsubscribe = null;
      }

      if (syncState.app && syncState.projectId !== config.projectId) {
        try {
          await appModule.deleteApp(syncState.app);
        } catch (error) {
          // تجاهل فشل الحذف؛ سننشئ تطبيقاً جديداً.
        }
        syncState.app = null;
        syncState.db = null;
        syncState.docRef = null;
      }

      if (!syncState.app) {
        syncState.app = appModule.initializeApp(config);
      }

      syncState.projectId = config.projectId;
      syncState.fs = firestoreModule;
      syncState.db = firestoreModule.getFirestore(syncState.app);
      syncState.docRef = firestoreModule.doc(syncState.db, SYNC_COLLECTION, syncState.room);
      syncState.initialized = false;

      syncState.unsubscribe = firestoreModule.onSnapshot(
        syncState.docRef,
        (snapshot) => handleRemoteSnapshot(snapshot),
        (error) => {
          console.warn("تعذّرت مزامنة البيانات.", error);
          setSyncStatus(navigator.onLine ? "error" : "offline", error && error.message ? error.message : "");
          scheduleSyncRetry();
        }
      );

      // إن لم يصل رد الخادم خلال 12 ثانية نُظهر حالة الخطأ بدل «جارٍ الاتصال» إلى الأبد.
      clearTimeout(syncState.connectTimer);
      syncState.connectTimer = setTimeout(() => {
        if (syncState.enabled && syncState.status === "connecting") {
          setSyncStatus(navigator.onLine ? "error" : "offline");
        }
      }, 12000);
    } catch (error) {
      console.warn("تعذّر الاتصال بخدمة المزامنة.", error);
      setSyncStatus(navigator.onLine ? "error" : "offline", error && error.message ? error.message : "");
      scheduleSyncRetry();
    } finally {
      syncState.connecting = false;
    }
  }

  function scheduleSyncPush() {
    if (!syncState.enabled || !syncState.docRef) return;
    clearTimeout(syncState.pushTimer);
    syncState.pushTimer = setTimeout(() => pushSyncState(), SYNC_PUSH_DELAY);
  }

  async function pushSyncState() {
    if (!syncState.enabled || !syncState.docRef || !syncState.fs || syncState.applyingRemote) return;
    clearTimeout(syncState.pushTimer);
    syncState.pushTimer = null;

    if (!navigator.onLine) {
      setSyncStatus("offline");
      return;
    }
    if (syncState.pushing) {
      syncState.pushQueued = true;
      return;
    }

    syncState.pushing = true;
    try {
      const updatedAt = Date.now();
      await syncState.fs.setDoc(syncState.docRef, {
        payload: JSON.stringify(state),
        updatedAt,
        deviceId: syncState.deviceId,
        app: "marsad",
        schema: APP_VERSION
      });
      syncState.lastSyncAt = updatedAt;
      setSyncStatus("online");
    } catch (error) {
      console.warn("تعذّر رفع البيانات إلى السحابة.", error);
      setSyncStatus(navigator.onLine ? "error" : "offline", error && error.message ? error.message : "");
      scheduleSyncRetry();
    } finally {
      syncState.pushing = false;
      if (syncState.pushQueued) {
        syncState.pushQueued = false;
        pushSyncState();
      }
    }
  }

  function applyRemoteState(remoteState, remoteAt) {
    syncState.applyingRemote = true;
    state = normalizeState(remoteState);
    if (remoteAt > 0) {
      state.updatedAt = new Date(remoteAt).toISOString();
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.warn("تعذّر حفظ البيانات الواردة من السحابة محلياً.", error);
    }

    applyTheme(state.theme);
    updateSoundUI();
    renderEverything();

    const active = document.activeElement;
    const editing = active && dom.settingsLayer.contains(active) &&
      /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName);
    if (dom.settingsLayer.classList.contains("is-open") && !editing) {
      renderSettingsLists();
    }

    syncState.applyingRemote = false;
    setSaveLabel(savedLabel());
    renderSyncPanel();
    showToast("تمت مزامنة بياناتك من جهاز آخر.");
  }

  async function handleRemoteSnapshot(snapshot, { manual = false } = {}) {
    if (!syncState.enabled) return;

    // لا نعتمد على النسخة المحلية المؤقتة: قد تكون فارغة قبل رد الخادم،
    // والرفع بناءً عليها قد يمحو بيانات سحابية حقيقية.
    const fromCache = Boolean(snapshot.metadata && snapshot.metadata.fromCache);
    if (fromCache) {
      if (!navigator.onLine) setSyncStatus("offline");
      return;
    }

    clearTimeout(syncState.connectTimer);
    syncState.connectTimer = null;

    if (!snapshot.exists()) {
      syncState.lastSyncAt = Date.now();
      setSyncStatus("online");
      markRoomResolved();
      if (manual) showToast("لا توجد بيانات سحابية بعد — نرفع بيانات هذا الجهاز.");
      pushSyncState();
      return;
    }

    const data = snapshot.data() || {};
    const remoteAt = Number(data.updatedAt) || 0;

    if (data.deviceId === syncState.deviceId) {
      syncState.lastSyncAt = Math.max(syncState.lastSyncAt, remoteAt);
      syncState.initialized = true;
      markRoomResolved();
      setSyncStatus("online");
      return;
    }

    let remoteState = null;
    if (typeof data.payload === "string") {
      try {
        remoteState = normalizeState(JSON.parse(data.payload));
      } catch (error) {
        remoteState = null;
      }
    }

    if (!remoteState) {
      setSyncStatus("online");
      pushSyncState();
      return;
    }

    // إن كان هناك تعارض بانتظار قرار المستخدم، نحدّث نسخة السحابة المعروضة فقط.
    if (syncState.conflict) {
      syncState.conflict.remoteState = remoteState;
      syncState.conflict.remoteAt = remoteAt;
      syncState.lastSyncAt = Date.now();
      setSyncStatus("conflict");
      return;
    }

    const localAt = Date.parse(state.updatedAt) || 0;
    const firstSnapshot = !syncState.initialized;
    syncState.initialized = true;

    // جهازان يحملان بيانات حقيقية مختلفة: لا نستبدل أحدهما بالآخر بصمت.
    const divergent =
      firstSnapshot &&
      syncState.resolvedRoom !== syncState.room &&
      !isPristineDefaults(state) &&
      !isPristineDefaults(remoteState) &&
      stateSignature(state) !== stateSignature(remoteState);

    if (divergent) {
      syncState.conflict = { remoteState, remoteAt };
      syncState.lastSyncAt = Date.now();
      setSyncStatus("conflict");
      openSettings("sync");
      showToast("يوجد تعارض في البيانات — اختر النسخة المعتمدة.");
      return;
    }

    if (firstSnapshot) markRoomResolved();

    // المقارنة دقيقة بالمللي ثانية: تعديلان متتاليان خلال أقل من ثانية
    // يجب أن ينتقل أحدهما للجهاز الآخر، وإلا بقيت النسختان مختلفتين.
    let action = "none";
    const samePayload = stateSignature(state) === stateSignature(remoteState);
    if (firstSnapshot && isPristineDefaults(state)) {
      action = "pull";
    } else if (samePayload) {
      action = "none";
    } else if (remoteAt > localAt) {
      action = "pull";
    } else if (localAt > remoteAt) {
      action = "push";
    } else if (remoteAt === localAt) {
      // نادر: نفس الطابع الزمني ببيانات مختلفة — نفصل بالمعرّف بشكل ثابت.
      action = String(data.deviceId || "") > String(syncState.deviceId || "") ? "pull" : "push";
    }

    syncState.lastSyncAt = Date.now();
    setSyncStatus("online");

    if (action === "pull") {
      applyRemoteState(remoteState, remoteAt);
    } else if (action === "push") {
      pushSyncState();
    } else if (manual) {
      showToast("بياناتك محدّثة بالفعل.");
    }
  }

  function resolveConflict(useRemote) {
    const conflict = syncState.conflict;
    if (!conflict) return;

    clearConflict();
    markRoomResolved();
    renderSyncPanel();

    if (useRemote) {
      syncState.lastSyncAt = Date.now();
      setSyncStatus("online");
      applyRemoteState(conflict.remoteState, conflict.remoteAt);
    } else {
      // نرفع طابع الوقت كي تبقى أولوية هذا الاختيار حتى لو فشل الرفع مؤقتاً.
      state.updatedAt = new Date().toISOString();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (error) {
        // تجاهل فشل الحفظ المحلي؛ الرفع سيحاول مجدداً.
      }
      syncState.lastSyncAt = Date.now();
      setSyncStatus("connecting");
      pushSyncState();
      showToast("سنعتمد بيانات هذا الجهاز على كل أجهزتك.");
    }
  }

  async function syncNow() {
    if (!syncState.enabled) {
      await enableSync();
      return;
    }
    if (syncState.conflict) {
      showToast("اختر النسخة المعتمدة في بطاقة التعارض أولاً.");
      return;
    }
    if (!syncState.docRef) {
      await connectSync();
      return;
    }

    showToast("جارٍ المزامنة…");
    try {
      const snapshot = await syncState.fs.getDoc(syncState.docRef);
      if (snapshot.metadata && snapshot.metadata.fromCache) {
        setSyncStatus(navigator.onLine ? "error" : "offline");
        showToast(navigator.onLine ? "تعذّر الوصول إلى السحابة الآن." : "لا يوجد اتصال بالإنترنت.");
        return;
      }
      handleRemoteSnapshot(snapshot, { manual: true });
    } catch (error) {
      console.warn("تعذّرت المزامنة اليدوية.", error);
      setSyncStatus(navigator.onLine ? "error" : "offline", error && error.message ? error.message : "");
      scheduleSyncRetry();
    }
  }

  async function enableSync() {
    const rawRoom = dom.syncRoomInput.value.trim();
    const inputRoom = normalizeRoomCode(rawRoom);
    if (rawRoom && !inputRoom) {
      showToast("رمز المزامنة غير صالح. استخدم الرمز المنسوخ من جهاز آخر.");
      return;
    }

    syncState.room = inputRoom || syncState.room || makeRoomCode();
    if (inputRoom && inputRoom !== syncState.resolvedRoom) {
      syncState.resolvedRoom = "";
    }
    clearConflict();
    syncState.enabled = true;
    writeSyncPrefs();

    if (!getFirebaseConfig()) {
      setSyncStatus("unconfigured");
      dom.syncSetup.open = true;
      dom.syncConfigInput.focus();
      showToast("أضف إعدادات Firebase أولاً لتفعيل المزامنة.");
      return;
    }

    await connectSync();
    showToast("تم تفعيل المزامنة على هذا الجهاز.");
  }

  function disableSync() {
    syncState.enabled = false;
    syncState.initialized = false;
    clearConflict();
    disconnectSync();
    writeSyncPrefs();
    setSyncStatus("off");
    showToast("أوقفت المزامنة على هذا الجهاز. بياناتك المحلية كما هي.");
  }

  async function generateRoom() {
    if (syncState.room) {
      const accepted = await showConfirm({
        title: "توليد رمز مزامنة جديد؟",
        message: "سيُنشأ رابط سحابي جديد لهذا الجهاز، وتبقى الغرفة السابقة كما هي. ستحتاج إلى الرمز الجديد في أجهزتك الأخرى.",
        acceptText: "توليد رمز",
        cancelText: "إلغاء"
      });
      if (!accepted) return;
    }

    syncState.room = makeRoomCode();
    syncState.resolvedRoom = "";
    syncState.initialized = false;
    clearConflict();
    writeSyncPrefs();
    renderSyncPanel();

    if (syncState.enabled) {
      await connectSync();
    }
    showToast("رمز مزامنة جديد جاهز. انسخه إلى أجهزتك.");
  }

  async function copyRoom() {
    if (!syncState.room) {
      showToast("لا يوجد رمز مزامنة بعد.");
      return;
    }
    const copied = await copyText(syncState.room);
    if (!copied) {
      dom.syncRoomInput.focus();
      dom.syncRoomInput.select();
    }
    showToast(copied
      ? "نُسخ رمز المزامنة. الصقه في جهازك الآخر."
      : "تعذّر النسخ التلقائي؛ حُدّد الرمز لتنسخه يدوياً.");
  }

  async function saveFirebaseConfigFromUI() {
    const config = parseFirebaseConfig(dom.syncConfigInput.value);
    if (!config) {
      showSyncConfigError("لم أتعرّف على الإعدادات. الصق كائن firebaseConfig كاملاً من Firebase Console.");
      return;
    }

    try {
      localStorage.setItem(SYNC_CONFIG_KEY, JSON.stringify(config));
    } catch (error) {
      showSyncConfigError("تعذّر حفظ الإعدادات على هذا المتصفح.");
      return;
    }

    showSyncConfigError("");
    dom.syncConfigInput.value = "";
    dom.syncSetup.open = false;
    showToast("حُفظت إعدادات Firebase على هذا الجهاز.");

    if (syncState.enabled) {
      await connectSync();
    } else {
      renderSyncPanel();
    }
  }

  function bindSyncUI() {
    if (!dom.syncToggle) return;

    dom.syncToggle.addEventListener("click", () => {
      if (syncState.enabled) {
        disableSync();
      } else {
        enableSync();
      }
    });

    dom.syncNow.addEventListener("click", syncNow);
    dom.syncGenerate.addEventListener("click", generateRoom);
    dom.syncCopy.addEventListener("click", copyRoom);
    dom.syncSaveConfig.addEventListener("click", saveFirebaseConfigFromUI);
    dom.syncUseRemote.addEventListener("click", () => resolveConflict(true));
    dom.syncUseLocal.addEventListener("click", () => resolveConflict(false));

    dom.syncRoomInput.addEventListener("change", () => {
      const room = normalizeRoomCode(dom.syncRoomInput.value);
      if (!room) {
        dom.syncRoomInput.value = syncState.room;
        showToast("رمز المزامنة غير صالح.");
        return;
      }
      if (room === syncState.room) {
        dom.syncRoomInput.value = room;
        return;
      }

      syncState.room = room;
      if (room !== syncState.resolvedRoom) syncState.resolvedRoom = "";
      clearConflict();
      syncState.initialized = false;
      writeSyncPrefs();
      if (syncState.enabled) connectSync();
      renderSyncPanel();
      showToast("تم تحديث رمز المزامنة على هذا الجهاز.");
    });
  }

  function initSync() {
    const prefs = readSyncPrefs();
    syncState.enabled = prefs.enabled;
    syncState.room = prefs.room;
    syncState.resolvedRoom = prefs.resolvedRoom;
    syncState.deviceId = prefs.deviceId;
    writeSyncPrefs();

    bindSyncUI();
    renderSyncPanel();

    window.addEventListener("online", () => {
      if (syncState.enabled) connectSync();
    });
    window.addEventListener("offline", () => {
      if (syncState.enabled) setSyncStatus("offline");
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" &&
        syncState.enabled &&
        (syncState.status === "error" || syncState.status === "offline")) {
        connectSync();
      }
    });

    if (!syncState.enabled) {
      setSyncStatus("off");
      return;
    }
    if (!syncState.room) {
      syncState.enabled = false;
      writeSyncPrefs();
      setSyncStatus("off");
      return;
    }
    if (!getFirebaseConfig()) {
      setSyncStatus("unconfigured");
      return;
    }
    connectSync();
  }

  function percentageOf(completed, total) {
    if (!total) return 0;
    return clamp((completed / total) * 100, 0, 100);
  }

  function formatPercent(value) {
    return `${value.toFixed(1)}%`;
  }

  function arabicStreak(days) {
    if (days === 1) return "يوم واحد";
    if (days === 2) return "يومان";
    if (days >= 3 && days <= 10) return `${days} أيام`;
    return `${days} يوماً`;
  }

  function arabicTrackersCount(count) {
    if (count === 0) return "لا مسارات بعد";
    if (count === 1) return "مسار واحد";
    if (count === 2) return "مساران";
    if (count >= 3 && count <= 10) return `${count} مسارات`;
    return `${count} مساراً`;
  }

  const dom = {
    html: document.documentElement,
    metaTheme: $('meta[name="theme-color"]'),
    currentDate: $("#currentDate"),
    countdownsGrid: $("#countdownsGrid"),
    trackersGrid: $("#trackersGrid"),
    trackersSummary: $("#trackersSummary"),
    habitCard: $("#habitCard"),
    habitTitleText: $("#habitTitleText"),
    habitTargetLabel: $("#habitTargetLabel"),
    habitCount: $("#habitCount"),
    habitTargetText: $("#habitTargetText"),
    habitPercent: $("#habitPercent"),
    habitGrid: $("#habitGrid"),
    habitMessage: $("#habitMessage"),
    habitPlus: $("#habitPlus"),
    habitMinus: $("#habitMinus"),
    themeToggle: $("#themeToggle"),
    soundToggle: $("#soundToggle"),
    openSettings: $("#openSettings"),
    closeSettings: $("#closeSettings"),
    doneSettings: $("#doneSettings"),
    settingsLayer: $("#settingsLayer"),
    settingsModal: $(".settings-modal"),
    settingsTabs: $$(".settings-tab"),
    settingsPanels: $$(".settings-panel"),
    countdownSettingsList: $("#countdownSettingsList"),
    trackerSettingsList: $("#trackerSettingsList"),
    addCountdown: $("#addCountdown"),
    addTracker: $("#addTracker"),
    habitTitleInput: $("#habitTitleInput"),
    habitTargetInput: $("#habitTargetInput"),
    habitDoneInput: $("#habitDoneInput"),
    resetHabit: $("#resetHabit"),
    exportData: $("#exportData"),
    importData: $("#importData"),
    importFile: $("#importFile"),
    resetAll: $("#resetAll"),
    syncBadge: $("#syncBadge"),
    syncBadgeText: $("#syncBadgeText"),
    syncStatus: $("#syncStatus"),
    syncStatusTitle: $("#syncStatusTitle"),
    syncStatusText: $("#syncStatusText"),
    syncLast: $("#syncLast"),
    syncRoomInput: $("#syncRoomInput"),
    syncToggle: $("#syncToggle"),
    syncNow: $("#syncNow"),
    syncGenerate: $("#syncGenerate"),
    syncCopy: $("#syncCopy"),
    syncSetup: $("#syncSetup"),
    syncConfigInput: $("#syncConfigInput"),
    syncSaveConfig: $("#syncSaveConfig"),
    syncConfigError: $("#syncConfigError"),
    syncConflict: $("#syncConflict"),
    syncConflictLocal: $("#syncConflictLocal"),
    syncConflictRemote: $("#syncConflictRemote"),
    syncUseRemote: $("#syncUseRemote"),
    syncUseLocal: $("#syncUseLocal"),
    confirmLayer: $("#confirmLayer"),
    confirmTitle: $("#confirmTitle"),
    confirmMessage: $("#confirmMessage"),
    confirmAccept: $("#confirmAccept"),
    confirmCancel: $("#confirmCancel"),
    toast: $("#toast"),
    toastText: $("#toastText"),
    savePill: $("#savePill"),
    saveStatusHeader: $("#saveStatusHeader"),
    saveStatusFooter: $("#saveStatusFooter")
  };

  // محرك الصوت الإجرائي — دون أي ملفات خارجية
  const soundEngine = (() => {
    let context = null;
    let master = null;
    let contextFailed = false;

    function getContext() {
      if (contextFailed) return null;
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        contextFailed = true;
        return null;
      }

      try {
        if (!context) {
          context = new AudioContextClass();
          master = context.createGain();
          master.gain.value = 0.68;

          const limiter = context.createDynamicsCompressor();
          limiter.threshold.value = -18;
          limiter.knee.value = 22;
          limiter.ratio.value = 4;
          limiter.attack.value = 0.003;
          limiter.release.value = 0.28;

          master.connect(limiter);
          limiter.connect(context.destination);
        }

        if (context.state === "suspended") {
          context.resume().catch(() => {});
        }
        return context;
      } catch (error) {
        contextFailed = true;
        console.warn("تعذّر تشغيل محرك الصوت.", error);
        return null;
      }
    }

    function tone({
      frequency,
      endFrequency = frequency,
      type = "sine",
      duration = 0.4,
      gain = 0.08,
      attack = 0.004,
      delay = 0
    }) {
      const ctx = getContext();
      if (!ctx) return;

      const startAt = ctx.currentTime + delay;
      const endAt = startAt + duration;
      const oscillator = ctx.createOscillator();
      const envelope = ctx.createGain();

      oscillator.type = type;
      oscillator.frequency.setValueAtTime(Math.max(1, frequency), startAt);
      if (endFrequency !== frequency) {
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), startAt + duration * 0.72);
      }

      envelope.gain.setValueAtTime(0.0001, startAt);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), startAt + Math.max(0.002, attack));
      envelope.gain.exponentialRampToValueAtTime(0.0001, endAt);

      oscillator.connect(envelope);
      envelope.connect(master);
      oscillator.start(startAt);
      oscillator.stop(endAt + 0.04);
    }

    function softClick(delay = 0) {
      const ctx = getContext();
      if (!ctx) return;

      const length = Math.max(1, Math.floor(ctx.sampleRate * 0.036));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let index = 0; index < length; index += 1) {
        data[index] = (Math.random() * 2 - 1) * Math.pow(1 - index / length, 2.8);
      }

      const source = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const envelope = ctx.createGain();
      const startAt = ctx.currentTime + delay;

      source.buffer = buffer;
      filter.type = "bandpass";
      filter.frequency.value = 1650;
      filter.Q.value = 0.85;
      envelope.gain.setValueAtTime(0.045, startAt);
      envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.038);

      source.connect(filter);
      filter.connect(envelope);
      envelope.connect(master);
      source.start(startAt);
      source.stop(startAt + 0.045);
    }

    function increment() {
      // ضربة دافئة في الترددات المنخفضة + رنّة معدنية رقيقة
      tone({ frequency: 152, endFrequency: 58, duration: 0.5, gain: 0.21, attack: 0.004, type: "sine" });
      tone({ frequency: 228, endFrequency: 112, duration: 0.34, gain: 0.055, attack: 0.005, type: "triangle", delay: 0.008 });
      tone({ frequency: 1567.98, duration: 0.62, gain: 0.024, attack: 0.002, type: "sine", delay: 0.012 });
      tone({ frequency: 2093, duration: 0.5, gain: 0.012, attack: 0.002, type: "sine", delay: 0.02 });
      tone({ frequency: 3135.96, duration: 0.35, gain: 0.006, attack: 0.002, type: "sine", delay: 0.024 });
    }

    function decrement() {
      softClick();
      tone({ frequency: 360, endFrequency: 210, duration: 0.055, gain: 0.032, attack: 0.001, type: "sine" });
    }

    function milestone() {
      // كورد دافئ وممتد عند الإنجاز
      const notes = [146.83, 220, 293.66, 369.99];
      notes.forEach((frequency, index) => {
        tone({
          frequency,
          duration: 2.25,
          gain: index === 0 ? 0.062 : 0.046,
          attack: 0.028,
          type: "sine",
          delay: index * 0.042
        });
        tone({
          frequency: frequency * 2,
          duration: 1.45,
          gain: 0.012,
          attack: 0.02,
          type: "triangle",
          delay: 0.03 + index * 0.042
        });
      });

      tone({ frequency: 73.42, duration: 2.65, gain: 0.075, attack: 0.035, type: "sine" });
      tone({ frequency: 587.33, duration: 1.7, gain: 0.014, attack: 0.012, type: "sine", delay: 0.09 });
      tone({ frequency: 1174.66, duration: 1.15, gain: 0.006, attack: 0.008, type: "sine", delay: 0.13 });
    }

    return { increment, decrement, milestone };
  })();

  function haptic(pattern = 7) {
    try {
      if ("vibrate" in navigator && navigator.userActivation?.isActive) {
        navigator.vibrate(pattern);
      }
    } catch (error) {
      // تجاهل الأجهزة التي لا تدعم الاهتزاز
    }
  }

  let state = readStoredState();
  let saveStatusTimer = null;
  let toastTimer = null;
  let toastCleanupTimer = null;
  let lastSettingsFocus = null;
  let lastConfirmFocus = null;
  let activeSettingsTab = "countdowns";
  let confirmResolver = null;

  function applyTheme(theme) {
    dom.html.dataset.theme = theme;
    if (dom.metaTheme) dom.metaTheme.setAttribute("content", theme === "light" ? "#ffffff" : "#000000");
    dom.themeToggle.setAttribute(
      "aria-label",
      theme === "light" ? "التبديل إلى الوضع الداكن" : "التبديل إلى الوضع الفاتح"
    );
  }

  function updateSoundUI() {
    dom.soundToggle.dataset.muted = state.muted ? "true" : "false";
    dom.soundToggle.setAttribute("aria-pressed", state.muted ? "true" : "false");
    dom.soundToggle.setAttribute("aria-label", state.muted ? "تشغيل الصوت" : "كتم الصوت");
  }

  function playIncrement() {
    if (!state.muted) {
      soundEngine.increment();
      haptic(8);
    }
  }

  function playDecrement() {
    if (!state.muted) {
      soundEngine.decrement();
      haptic(4);
    }
  }

  function playMilestone() {
    if (!state.muted) {
      soundEngine.milestone();
      haptic([12, 30, 18]);
    }
  }

  function showToast(message) {
    dom.toastText.textContent = message;
    dom.toast.hidden = false;
    clearTimeout(toastTimer);
    clearTimeout(toastCleanupTimer);

    requestAnimationFrame(() => dom.toast.classList.add("is-visible"));
    toastTimer = setTimeout(() => {
      dom.toast.classList.remove("is-visible");
      toastCleanupTimer = setTimeout(() => {
        dom.toast.hidden = true;
      }, 260);
    }, 3000);
  }

  function setSaveStatus() {
    dom.savePill.classList.add("is-saving");
    dom.saveStatusHeader.textContent = "جارٍ الحفظ…";
    dom.saveStatusFooter.textContent = "جارٍ الحفظ…";
    clearTimeout(saveStatusTimer);
    saveStatusTimer = setTimeout(() => {
      setSaveLabel(savedLabel());
    }, 620);
  }

  let storageFailed = false;
  function saveState({ silent = false } = {}) {
    state.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (!silent) setSaveStatus();
    } catch (error) {
      console.warn("تعذّر حفظ البيانات.", error);
      if (!storageFailed) {
        storageFailed = true;
        showToast("تعذّر الحفظ على هذا الجهاز. تحقق من إعدادات التخزين.");
      }
    }

    if (!silent) scheduleSyncPush();
  }

  function updateBodyLock() {
    const hasOpenLayer = dom.settingsLayer.classList.contains("is-open") ||
      dom.confirmLayer.classList.contains("is-open");
    document.body.classList.toggle("modal-open", hasOpenLayer);
  }

  function trapFocus(event, container) {
    const focusable = $$(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      container
    ).filter((element) => element.offsetParent !== null && element.getClientRects().length > 0);

    if (!focusable.length) {
      event.preventDefault();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function showConfirm({
    title,
    message,
    acceptText = "تأكيد",
    cancelText = "إلغاء"
  }) {
    if (confirmResolver) {
      const previous = confirmResolver;
      confirmResolver = null;
      previous(false);
    }

    lastConfirmFocus = document.activeElement;
    dom.confirmTitle.textContent = title;
    dom.confirmMessage.textContent = message;
    dom.confirmAccept.textContent = acceptText;
    dom.confirmCancel.textContent = cancelText;
    dom.confirmLayer.classList.add("is-open");
    dom.confirmLayer.setAttribute("aria-hidden", "false");
    updateBodyLock();
    dom.confirmAccept.focus({ preventScroll: true });
    setTimeout(() => {
      if (dom.confirmLayer.classList.contains("is-open")) {
        dom.confirmAccept.focus({ preventScroll: true });
      }
    }, 120);

    return new Promise((resolve) => {
      confirmResolver = resolve;
    });
  }

  function settleConfirm(accepted) {
    if (!confirmResolver) return;
    const resolve = confirmResolver;
    confirmResolver = null;
    dom.confirmLayer.classList.remove("is-open");
    dom.confirmLayer.setAttribute("aria-hidden", "true");
    updateBodyLock();
    resolve(Boolean(accepted));

    if (lastConfirmFocus && document.contains(lastConfirmFocus)) {
      lastConfirmFocus.focus({ preventScroll: true });
    }
    lastConfirmFocus = null;
  }

  function setSettingsTab(tabName) {
    activeSettingsTab = tabName;
    dom.settingsTabs.forEach((tab) => {
      const isActive = tab.dataset.tab === tabName;
      tab.setAttribute("aria-selected", isActive ? "true" : "false");
      tab.tabIndex = isActive ? 0 : -1;
      if (isActive && dom.settingsLayer.classList.contains("is-open")) {
        tab.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    });
    dom.settingsPanels.forEach((panel) => {
      panel.hidden = panel.id !== `panel-${tabName}`;
    });
  }

  function openSettings(tabName = "countdowns") {
    lastSettingsFocus = document.activeElement;
    setSettingsTab(tabName);
    renderCountdownSettings();
    renderTrackerSettings();
    syncHabitSettings();
    dom.settingsLayer.classList.add("is-open");
    dom.settingsLayer.setAttribute("aria-hidden", "false");
    dom.openSettings.setAttribute("aria-expanded", "true");
    updateBodyLock();

    const activeTab = dom.settingsTabs.find((tab) => tab.dataset.tab === tabName);
    if (activeTab) {
      activeTab.scrollIntoView({ block: "nearest", inline: "nearest" });
    }

    dom.closeSettings.focus({ preventScroll: true });
    setTimeout(() => {
      if (dom.settingsLayer.classList.contains("is-open")) {
        dom.closeSettings.focus({ preventScroll: true });
      }
    }, 120);
  }

  function closeSettings() {
    if (!dom.settingsLayer.classList.contains("is-open")) return;
    dom.settingsLayer.classList.remove("is-open");
    dom.settingsLayer.setAttribute("aria-hidden", "true");
    dom.openSettings.setAttribute("aria-expanded", "false");
    updateBodyLock();
    if (lastSettingsFocus && document.contains(lastSettingsFocus)) {
      lastSettingsFocus.focus({ preventScroll: true });
    }
    lastSettingsFocus = null;
  }

  function getCountdownParts(countdown) {
    const target = parseLocalDate(countdown.date);
    if (!target) {
      return { days: 0, hours: 0, minutes: 0, expired: true };
    }

    const diff = target.getTime() - Date.now();
    if (diff <= 0) {
      return { days: 0, hours: 0, minutes: 0, expired: true };
    }

    const totalMinutes = Math.floor(diff / 60000);
    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    const minutes = totalMinutes % 60;
    return { days, hours, minutes, expired: false };
  }

  function updateCountdownValues() {
    if (!dom.countdownsGrid) return;
    $$(".countdown-card", dom.countdownsGrid).forEach((card) => {
      const countdown = state.countdowns.find((item) => item.id === card.dataset.countdownId);
      if (!countdown) return;

      const remaining = getCountdownParts(countdown);
      const daysElement = $('[data-role="days"]', card);
      const hoursElement = $('[data-role="hours"]', card);
      const minutesElement = $('[data-role="minutes"]', card);
      const statusElement = $('[data-role="status"]', card);
      const label = remaining.expired
        ? "انتهى الموعد"
        : remaining.days > 0
          ? `متبقٍ ${arabicStreak(remaining.days)}`
          : remaining.hours > 0
            ? `متبقٍ ${remaining.hours} ساعة و${remaining.minutes} دقيقة`
            : `متبقٍ ${remaining.minutes} دقيقة`;

      const remainingSummary = remaining.days > 0
        ? `متبقٍ ${arabicStreak(remaining.days)} و${remaining.hours} ساعة و${remaining.minutes} دقيقة`
        : `متبقٍ ${remaining.hours} ساعة و${remaining.minutes} دقيقة`;

      if (daysElement) daysElement.textContent = String(remaining.days);
      if (hoursElement) hoursElement.textContent = pad2(remaining.hours);
      if (minutesElement) minutesElement.textContent = pad2(remaining.minutes);
      if (statusElement) statusElement.textContent = label;
      card.classList.toggle("is-expired", remaining.expired);
      card.setAttribute(
        "aria-label",
        remaining.expired
          ? `${countdown.title} — انتهى الموعد`
          : `${countdown.title} — ${remainingSummary}`
      );
    });
  }

  function renderCountdowns() {
    if (!dom.countdownsGrid) return;

    const now = Date.now();
    const sorted = [...state.countdowns].sort((left, right) => {
      const leftTime = parseLocalDate(left.date)?.getTime() ?? 0;
      const rightTime = parseLocalDate(right.date)?.getTime() ?? 0;
      const leftUpcoming = leftTime > now;
      const rightUpcoming = rightTime > now;

      // المواعيد القادمة أولاً، ثم المنتهية من الأحدث إلى الأقدم.
      if (leftUpcoming !== rightUpcoming) return leftUpcoming ? -1 : 1;
      return leftUpcoming ? leftTime - rightTime : rightTime - leftTime;
    });

    if (!sorted.length) {
      dom.countdownsGrid.innerHTML = `
        <div class="empty-state">
          ${icon("calendar")}
          <h3>لا مواعيد بعد</h3>
          <p>أضف موعدك المهم القادم، وسيظهر عدّه التنازلي هنا مباشرة.</p>
          <button class="button button--primary" type="button" data-action="empty-add-countdown">إضافة موعد</button>
        </div>
      `;
      return;
    }

    dom.countdownsGrid.innerHTML = sorted.map((countdown, index) => {
      const featured = index === 0 ? " is-featured" : "";
      const isExpired = getCountdownParts(countdown).expired;
      const kicker = index === 0
        ? (isExpired ? "آخر موعد" : "الموعد الأقرب")
        : "عدّ تنازلي";
      return `
        <article class="countdown-card${featured}" data-countdown-id="${countdown.id}">
          <div class="countdown-top">
            <div>
              <span class="countdown-kicker"><span class="live-dot" aria-hidden="true"></span> ${kicker}</span>
              <h3 class="countdown-title">${escapeHTML(countdown.title)}</h3>
            </div>
            <span class="countdown-date">${icon("calendar")} ${escapeHTML(formatArabicDate(countdown.date))}</span>
          </div>
          <div class="countdown-main">
            <div class="countdown-days">
              <span class="days-number" data-role="days">0</span>
              <span class="days-label">يوم</span>
            </div>
            <div class="countdown-time">
              <div class="time-unit">
                <strong data-role="hours">00</strong>
                <small>ساعة</small>
              </div>
              <div class="time-unit">
                <strong data-role="minutes">00</strong>
                <small>دقيقة</small>
              </div>
            </div>
          </div>
          <div class="countdown-footer">
            <span data-role="status">—</span>
            <span class="countdown-live"><span class="live-dot" aria-hidden="true"></span> يتحدّث الآن</span>
          </div>
        </article>
      `;
    }).join("");

    updateCountdownValues();
  }

  function updateTrackersSummary() {
    if (!dom.trackersSummary) return;
    const completed = state.trackers.reduce((sum, tracker) => sum + tracker.completed, 0);
    const total = state.trackers.reduce((sum, tracker) => sum + tracker.total, 0);
    dom.trackersSummary.textContent = state.trackers.length
      ? `${arabicTrackersCount(state.trackers.length)} · ${completed} من ${total} عنصراً`
      : "لا مسارات بعد";
  }

  function trackerCardMarkup(tracker, index) {
    const progress = percentageOf(tracker.completed, tracker.total);
    const remaining = Math.max(0, tracker.total - tracker.completed);
    const isComplete = remaining === 0;
    return `
      <article class="tracker-card${isComplete ? " is-complete" : ""}" data-tracker-id="${tracker.id}">
        <div class="tracker-top">
          <span class="tracker-number">${pad2(index + 1)}</span>
          <div class="tracker-heading">
            <h3 class="tracker-title">${escapeHTML(tracker.title)}</h3>
            <p class="tracker-subtitle">دورة دراسية</p>
          </div>
          <button class="icon-button tracker-edit" type="button" data-action="edit-tracker" aria-label="تعديل ${escapeHTML(tracker.title)}">
            ${icon("settings")}
          </button>
        </div>
        <div class="tracker-stats">
          <div class="tracker-count">
            <strong data-role="tracker-completed">${tracker.completed}</strong>
            <span data-role="tracker-total">/ ${tracker.total} عنصراً</span>
          </div>
          <span class="tracker-percent" data-role="tracker-percent">${formatPercent(progress)}</span>
        </div>
        <div class="tracker-progress" role="progressbar" aria-label="تقدّم ${escapeHTML(tracker.title)}" aria-valuemin="0" aria-valuemax="${tracker.total}" aria-valuenow="${tracker.completed}" data-role="tracker-progress">
          <span class="tracker-progress-fill" data-role="tracker-fill" style="width:${progress}%"></span>
        </div>
        <div class="tracker-footer">
          <div class="stepper">
            <button class="stepper-button stepper-button--primary" type="button" data-action="tracker-increment" aria-label="زيادة التقدم في ${escapeHTML(tracker.title)}"${isComplete ? " disabled" : ""}>
              ${icon("plus")}
            </button>
            <button class="stepper-button" type="button" data-action="tracker-decrement" aria-label="إنقاص التقدم في ${escapeHTML(tracker.title)}"${tracker.completed === 0 ? " disabled" : ""}>
              ${icon("minus")}
            </button>
          </div>
          <span class="tracker-remaining" data-role="tracker-remaining">${isComplete ? "اكتملت الدورة" : `متبقٍ ${remaining} عنصراً`}</span>
        </div>
      </article>
    `;
  }

  function renderTrackers() {
    if (!dom.trackersGrid) return;
    updateTrackersSummary();

    if (!state.trackers.length) {
      dom.trackersGrid.innerHTML = `
        <div class="empty-state">
          ${icon("plus")}
          <h3>لا مسارات دراسية بعد</h3>
          <p>أضف أول دورة أو كتاب، وابدأ بتسجيل تقدّمك عنصراً بعد عنصر.</p>
          <button class="button button--primary" type="button" data-action="empty-add-tracker">إضافة مسار</button>
        </div>
      `;
      return;
    }

    dom.trackersGrid.innerHTML = state.trackers.map(trackerCardMarkup).join("");
  }

  function updateTrackerCard(trackerId, animate = false) {
    const tracker = state.trackers.find((item) => item.id === trackerId);
    const card = $$(".tracker-card", dom.trackersGrid).find((element) => element.dataset.trackerId === trackerId);
    if (!tracker || !card) {
      renderTrackers();
      return;
    }

    const progress = percentageOf(tracker.completed, tracker.total);
    const remaining = Math.max(0, tracker.total - tracker.completed);
    const isComplete = remaining === 0;
    const completedElement = $('[data-role="tracker-completed"]', card);
    const totalElement = $('[data-role="tracker-total"]', card);
    const percentElement = $('[data-role="tracker-percent"]', card);
    const fillElement = $('[data-role="tracker-fill"]', card);
    const progressElement = $('[data-role="tracker-progress"]', card);
    const remainingElement = $('[data-role="tracker-remaining"]', card);
    const incrementButton = $('[data-action="tracker-increment"]', card);
    const decrementButton = $('[data-action="tracker-decrement"]', card);

    if (completedElement) {
      completedElement.textContent = String(tracker.completed);
      if (animate) {
        completedElement.classList.remove("is-bumping");
        void completedElement.offsetWidth;
        completedElement.classList.add("is-bumping");
      }
    }
    if (totalElement) totalElement.textContent = `/ ${tracker.total} عنصراً`;
    if (percentElement) percentElement.textContent = formatPercent(progress);
    if (fillElement) fillElement.style.width = `${progress}%`;
    if (progressElement) {
      progressElement.setAttribute("aria-valuemax", String(tracker.total));
      progressElement.setAttribute("aria-valuenow", String(tracker.completed));
    }
    if (remainingElement) {
      remainingElement.textContent = isComplete ? "اكتملت الدورة" : `متبقٍ ${remaining} عنصراً`;
    }
    if (incrementButton) incrementButton.disabled = isComplete;
    if (decrementButton) decrementButton.disabled = tracker.completed <= 0;
    card.classList.toggle("is-complete", isComplete);
    updateTrackersSummary();
  }

  function renderHabitGrid() {
    const { target } = state.habit;
    dom.habitGrid.innerHTML = Array.from({ length: target }, (_, index) =>
      `<span class="day-node" aria-hidden="true" title="اليوم ${index + 1}"></span>`
    ).join("");
    updateHabitDisplay(null, false);
  }

  function updateHabitDisplay(previousCount = null, animate = false) {
    const { completed, target } = state.habit;
    const nodes = $$(".day-node", dom.habitGrid);
    const progress = percentageOf(completed, target);
    const remaining = Math.max(0, target - completed);
    const complete = remaining === 0;

    dom.habitTitleText.textContent = state.habit.title;
    dom.habitTargetLabel.textContent = `(${target} يوم)`;
    dom.habitCount.textContent = String(completed);
    dom.habitTargetText.textContent = `/ ${target} يوم`;
    dom.habitPercent.textContent = formatPercent(progress);
    dom.habitPlus.disabled = complete;
    dom.habitMinus.disabled = completed <= 0;
    dom.habitCard.classList.toggle("is-complete", complete);

    dom.habitGrid.setAttribute(
      "aria-label",
      completed === 0
        ? `لم يتم إنجاز أي يوم من أصل ${target} يوماً`
        : `تم إنجاز ${completed} من ${target} يوماً`
    );

    nodes.forEach((node, index) => {
      const filled = index < completed;
      node.classList.toggle("is-filled", filled);
      node.classList.toggle("is-current", index === completed && !complete);
      node.title = filled
        ? `اليوم ${index + 1} — مكتمل`
        : index === completed && !complete
          ? `اليوم ${index + 1} — اليوم الحالي`
          : `اليوم ${index + 1} — قادم`;
    });

    if (animate && previousCount !== null && completed > previousCount && nodes[completed - 1]) {
      const newest = nodes[completed - 1];
      newest.classList.add("is-fresh");
      setTimeout(() => newest.classList.remove("is-fresh"), 620);
    }

    if (animate) {
      dom.habitCount.classList.remove("is-bumping");
      void dom.habitCount.offsetWidth;
      dom.habitCount.classList.add("is-bumping");
    }

    if (complete) {
      dom.habitMessage.textContent = "اكتمل المسار بالكامل. إنجاز يستحق أن تتوقف عنده.";
    } else if (completed === 0) {
      dom.habitMessage.textContent = "ابدأ السلسلة اليوم — خطوة واحدة تكفي.";
    } else if (remaining <= 5) {
      dom.habitMessage.textContent = `تبقّى ${arabicStreak(remaining)} فقط. أنت قريب.`;
    } else {
      dom.habitMessage.textContent = `متبقٍ ${arabicStreak(remaining)} لإكمال المسار.`;
    }
  }

  function renderHabit() {
    dom.habitTitleText.textContent = state.habit.title;
    renderHabitGrid();
  }

  function addTracker() {
    if (state.trackers.length >= MAX_TRACKERS) {
      showToast("وصلت إلى الحد الأقصى لعدد المسارات.");
      return;
    }

    const tracker = {
      id: makeId("tracker"),
      title: "مسار جديد",
      completed: 0,
      total: 10
    };
    state.trackers.push(tracker);
    saveState();
    renderTrackers();
    renderTrackerSettings();
    requestAnimationFrame(() => {
      const input = dom.trackerSettingsList.querySelector(`[data-id="${tracker.id}"] [data-field="title"]`);
      if (input) {
        input.focus();
        input.select();
      }
    });
    showToast("أُضيف مسار جديد. عدّل اسمه وهدفه.");
  }

  function addCountdown() {
    if (state.countdowns.length >= MAX_COUNTDOWNS) {
      showToast("وصلت إلى الحد الأقصى لعدد المواعيد.");
      return;
    }

    const countdown = {
      id: makeId("countdown"),
      title: "موعد جديد",
      date: toISODate(addDays(new Date(), 30))
    };
    state.countdowns.push(countdown);
    saveState();
    renderCountdowns();
    renderCountdownSettings();
    requestAnimationFrame(() => {
      const input = dom.countdownSettingsList.querySelector(`[data-id="${countdown.id}"] [data-field="title"]`);
      if (input) {
        input.focus();
        input.select();
      }
    });
    showToast("أُضيف موعد جديد. اختر تاريخه.");
  }

  function renderCountdownSettings() {
    if (!state.countdowns.length) {
      dom.countdownSettingsList.innerHTML = `
        <p class="edit-empty">لا توجد مواعيد حالياً. أضف موعداً ليظهر العدّ التنازلي في الصفحة.</p>
      `;
      return;
    }

    dom.countdownSettingsList.innerHTML = state.countdowns.map((countdown) => `
      <div class="edit-row" data-id="${countdown.id}">
        <label class="field">
          <span>عنوان الموعد</span>
          <input type="text" data-field="title" value="${escapeHTML(countdown.title)}" maxlength="60" autocomplete="off">
        </label>
        <label class="field">
          <span>التاريخ المستهدف</span>
          <input type="date" data-field="date" value="${countdown.date}">
        </label>
        <button class="icon-button edit-delete" type="button" data-action="delete-countdown" aria-label="حذف ${escapeHTML(countdown.title)}">
          ${icon("trash")}
        </button>
      </div>
    `).join("");
  }

  function renderTrackerSettings() {
    if (!state.trackers.length) {
      dom.trackerSettingsList.innerHTML = `
        <p class="edit-empty">لا توجد مسارات حالياً. أضف مساراً لتبدأ متابعة إنجازك.</p>
      `;
      return;
    }

    dom.trackerSettingsList.innerHTML = state.trackers.map((tracker) => `
      <div class="edit-row edit-row--tracker" data-id="${tracker.id}">
        <label class="field">
          <span>اسم المسار</span>
          <input type="text" data-field="title" value="${escapeHTML(tracker.title)}" maxlength="60" autocomplete="off">
        </label>
        <label class="field">
          <span>المكتمل</span>
          <input type="number" data-field="completed" value="${tracker.completed}" min="0" max="${tracker.total}" inputmode="numeric">
        </label>
        <label class="field">
          <span>الإجمالي</span>
          <input type="number" data-field="total" value="${tracker.total}" min="1" max="100000" inputmode="numeric">
        </label>
        <button class="icon-button edit-delete" type="button" data-action="delete-tracker" aria-label="حذف ${escapeHTML(tracker.title)}">
          ${icon("trash")}
        </button>
      </div>
    `).join("");
  }

  function syncHabitSettings() {
    dom.habitTitleInput.value = state.habit.title;
    dom.habitTargetInput.value = String(state.habit.target);
    dom.habitDoneInput.value = String(state.habit.completed);
    dom.habitDoneInput.max = String(state.habit.target);
  }

  function renderSettingsLists() {
    renderCountdownSettings();
    renderTrackerSettings();
    syncHabitSettings();
  }

  function deleteCountdown(countdownId) {
    const countdown = state.countdowns.find((item) => item.id === countdownId);
    if (!countdown) return;
    state.countdowns = state.countdowns.filter((item) => item.id !== countdownId);
    saveState();
    renderCountdowns();
    renderCountdownSettings();
    showToast(`حُذف «${countdown.title}».`);
  }

  function deleteTracker(trackerId) {
    const tracker = state.trackers.find((item) => item.id === trackerId);
    if (!tracker) return;
    state.trackers = state.trackers.filter((item) => item.id !== trackerId);
    saveState();
    renderTrackers();
    renderTrackerSettings();
    showToast(`حُذف «${tracker.title}».`);
  }

  function renderEverything() {
    dom.currentDate.textContent = formatCurrentDate(new Date());
    renderCountdowns();
    renderTrackers();
    renderHabit();
  }

  function exportData() {
    const now = new Date();
    const dateStamp = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
    const payload = {
      app: "marsad",
      schemaVersion: APP_VERSION,
      exportedAt: now.toISOString(),
      data: state
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `marsad-backup-${dateStamp}.json`;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    showToast("تم تصدير نسختك الاحتياطية.");
  }

  async function importDataFile(file) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast("حجم الملف أكبر من الحد المسموح (2 ميغابايت).");
      dom.importFile.value = "";
      return;
    }

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const candidate = parsed && typeof parsed === "object" && parsed.data ? parsed.data : parsed;
      const looksLikeMarsad = candidate && typeof candidate === "object" &&
        ["countdowns", "trackers", "habit"].some((key) => key in candidate);

      if (!looksLikeMarsad) throw new Error("نسخة غير معروفة");

      const importedState = normalizeState(candidate);
      const accepted = await showConfirm({
        title: "استيراد نسخة احتياطية؟",
        message: "سيتم استبدال جميع بياناتك الحالية بالمواعيد والمسارات الموجودة في الملف. لا يمكن التراجع بعد المتابعة.",
        acceptText: "استيراد واستبدال",
        cancelText: "إلغاء"
      });
      if (!accepted) return;

      state = importedState;
      applyTheme(state.theme);
      updateSoundUI();
      saveState();
      renderEverything();
      renderSettingsLists();
      setSettingsTab("data");
      showToast("تم استيراد البيانات بنجاح.");
    } catch (error) {
      console.warn("فشل الاستيراد", error);
      showToast("تعذّر قراءة الملف. تأكد من أنه نسخة احتياطية صالحة.");
    } finally {
      dom.importFile.value = "";
    }
  }

  async function resetAllData() {
    const accepted = await showConfirm({
      title: "إعادة التعيين الكاملة؟",
      message: "ستُحذف كل المواعيد والمسارات والتعديلات، وتعود اللوحة إلى بياناتها الافتراضية.",
      acceptText: "إعادة التعيين",
      cancelText: "إلغاء"
    });
    if (!accepted) return;

    state = createDefaultState();
    applyTheme(state.theme);
    updateSoundUI();
    saveState();
    renderEverything();
    renderSettingsLists();
    setSettingsTab("data");
    showToast("تمت إعادة اللوحة إلى إعداداتها الافتراضية.");
  }

  async function resetHabitProgress() {
    const accepted = await showConfirm({
      title: "تصفير أيام الالتزام؟",
      message: "سيُحذف تقدّم السلسلة الحالية، مع الاحتفاظ بالعنوان والهدف.",
      acceptText: "تصفير الأيام",
      cancelText: "إلغاء"
    });
    if (!accepted) return;

    state.habit.completed = 0;
    saveState();
    updateHabitDisplay(null, false);
    syncHabitSettings();
    showToast("أُعيد تعيين تقدّم الالتزام.");
  }

  dom.themeToggle.addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    applyTheme(state.theme);
    saveState();
  });

  dom.soundToggle.addEventListener("click", () => {
    state.muted = !state.muted;
    updateSoundUI();
    saveState();
    if (state.muted) {
      showToast("تم كتم الصوت.");
    } else {
      playIncrement();
      showToast("تم تشغيل الصوت.");
    }
  });

  dom.openSettings.addEventListener("click", () => openSettings("countdowns"));
  dom.closeSettings.addEventListener("click", closeSettings);
  dom.doneSettings.addEventListener("click", closeSettings);
  dom.settingsLayer.addEventListener("click", (event) => {
    if (event.target === dom.settingsLayer) closeSettings();
  });

  dom.settingsTabs.forEach((tab, index) => {
    tab.addEventListener("click", () => setSettingsTab(tab.dataset.tab));
    tab.addEventListener("keydown", (event) => {
      const key = event.key;
      if (!["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "Home", "End"].includes(key)) return;
      event.preventDefault();

      let nextIndex = index;
      // الواجهة عربية RTL: السهم الأيسر ينتقل إلى التبويب التالي بصرياً.
      if (key === "ArrowLeft" || key === "ArrowDown") nextIndex = (index + 1) % dom.settingsTabs.length;
      if (key === "ArrowRight" || key === "ArrowUp") nextIndex = (index - 1 + dom.settingsTabs.length) % dom.settingsTabs.length;
      if (key === "Home") nextIndex = 0;
      if (key === "End") nextIndex = dom.settingsTabs.length - 1;

      const nextTab = dom.settingsTabs[nextIndex];
      setSettingsTab(nextTab.dataset.tab);
      nextTab.focus();
    });
  });

  document.addEventListener("keydown", (event) => {
    if (dom.confirmLayer.classList.contains("is-open")) {
      if (event.key === "Escape") {
        event.preventDefault();
        settleConfirm(false);
      } else if (event.key === "Tab") {
        trapFocus(event, dom.confirmLayer.querySelector(".confirm-card"));
      }
      return;
    }

    if (dom.settingsLayer.classList.contains("is-open")) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeSettings();
      } else if (event.key === "Tab") {
        trapFocus(event, dom.settingsModal);
      }
    }
  });

  dom.confirmAccept.addEventListener("click", () => settleConfirm(true));
  dom.confirmCancel.addEventListener("click", () => settleConfirm(false));
  dom.confirmLayer.addEventListener("click", (event) => {
    if (event.target === dom.confirmLayer) settleConfirm(false);
  });

  dom.countdownsGrid.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    if (button.dataset.action === "empty-add-countdown") {
      openSettings("countdowns");
      addCountdown();
    }
  });

  dom.trackersGrid.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;

    const action = button.dataset.action;
    if (action === "empty-add-tracker") {
      openSettings("trackers");
      addTracker();
      return;
    }
    if (action === "edit-tracker") {
      openSettings("trackers");
      return;
    }
    if (action !== "tracker-increment" && action !== "tracker-decrement") return;

    const card = button.closest("[data-tracker-id]");
    if (!card) return;
    const tracker = state.trackers.find((item) => item.id === card.dataset.trackerId);
    if (!tracker) return;

    const previous = tracker.completed;
    if (action === "tracker-increment") {
      tracker.completed = clamp(tracker.completed + 1, 0, tracker.total);
    } else {
      tracker.completed = clamp(tracker.completed - 1, 0, tracker.total);
    }

    if (tracker.completed === previous) return;
    saveState();
    updateTrackerCard(tracker.id, true);

    if (action === "tracker-increment") {
      if (tracker.completed >= tracker.total) {
        playMilestone();
        showToast(`اكتملت «${tracker.title}». إنجاز مميز.`);
      } else {
        playIncrement();
      }
    } else {
      playDecrement();
    }
  });

  dom.habitPlus.addEventListener("click", () => {
    const previous = state.habit.completed;
    if (previous >= state.habit.target) return;
    state.habit.completed = previous + 1;
    saveState();
    updateHabitDisplay(previous, true);
    playMilestone();

    if (state.habit.completed === state.habit.target) {
      showToast("اكتمل مسار الالتزام بالكامل. إنجاز رائع.");
    } else if ([7, 30, 60].includes(state.habit.completed)) {
      showToast(`سلسلة ${state.habit.completed} أيام. حافظ على الإيقاع.`);
    }
  });

  dom.habitMinus.addEventListener("click", () => {
    if (state.habit.completed <= 0) return;
    state.habit.completed -= 1;
    saveState();
    updateHabitDisplay(null, false);
    playDecrement();
  });

  dom.countdownSettingsList.addEventListener("input", (event) => {
    const input = event.target.closest("[data-field]");
    if (!input) return;
    const row = input.closest("[data-id]");
    if (!row) return;
    const countdown = state.countdowns.find((item) => item.id === row.dataset.id);
    if (!countdown) return;

    if (input.dataset.field === "title") {
      const value = input.value.slice(0, 60);
      if (value.trim()) {
        countdown.title = value;
        saveState();
        renderCountdowns();
      }
    }
  });

  dom.countdownSettingsList.addEventListener("change", (event) => {
    const input = event.target.closest("[data-field]");
    if (!input || input.dataset.field !== "date") return;
    const row = input.closest("[data-id]");
    if (!row) return;
    const countdown = state.countdowns.find((item) => item.id === row.dataset.id);
    if (!countdown) return;

    if (parseLocalDate(input.value)) {
      countdown.date = input.value;
      saveState();
      renderCountdowns();
    } else {
      input.value = countdown.date;
    }
  });

  dom.countdownSettingsList.addEventListener("focusout", (event) => {
    const input = event.target.closest("[data-field]");
    if (!input || input.dataset.field !== "title") return;
    const row = input.closest("[data-id]");
    if (!row) return;
    const countdown = state.countdowns.find((item) => item.id === row.dataset.id);
    if (!countdown) return;

    const trimmed = input.value.trim();
    if (!trimmed) {
      input.value = countdown.title;
    } else {
      countdown.title = trimmed.slice(0, 60);
      input.value = countdown.title;
      saveState();
      renderCountdowns();
    }
  });

  dom.countdownSettingsList.addEventListener("click", (event) => {
    const button = event.target.closest('[data-action="delete-countdown"]');
    if (!button) return;
    const row = button.closest("[data-id]");
    if (!row) return;
    deleteCountdown(row.dataset.id);
  });

  dom.trackerSettingsList.addEventListener("input", (event) => {
    const input = event.target.closest("[data-field]");
    if (!input || input.dataset.field !== "title") return;
    const row = input.closest("[data-id]");
    if (!row) return;
    const tracker = state.trackers.find((item) => item.id === row.dataset.id);
    if (!tracker) return;

    const value = input.value.slice(0, 60);
    if (value.trim()) {
      tracker.title = value;
      saveState();
      renderTrackers();
    }
  });

  dom.trackerSettingsList.addEventListener("change", (event) => {
    const input = event.target.closest("[data-field]");
    if (!input) return;
    const field = input.dataset.field;
    if (field !== "completed" && field !== "total") return;
    const row = input.closest("[data-id]");
    if (!row) return;
    const tracker = state.trackers.find((item) => item.id === row.dataset.id);
    if (!tracker) return;

    if (field === "total") {
      const nextTotal = clampInteger(input.value, 1, 100000, tracker.total);
      tracker.total = nextTotal;
      if (tracker.completed > nextTotal) tracker.completed = nextTotal;
      input.value = String(nextTotal);

      const completedInput = row.querySelector('[data-field="completed"]');
      if (completedInput) {
        completedInput.max = String(nextTotal);
        completedInput.value = String(tracker.completed);
      }
    } else {
      const nextCompleted = clampInteger(input.value, 0, tracker.total, tracker.completed);
      tracker.completed = nextCompleted;
      input.value = String(nextCompleted);
    }

    saveState();
    updateTrackerCard(tracker.id, true);
  });

  dom.trackerSettingsList.addEventListener("focusout", (event) => {
    const input = event.target.closest("[data-field]");
    if (!input || input.dataset.field !== "title") return;
    const row = input.closest("[data-id]");
    if (!row) return;
    const tracker = state.trackers.find((item) => item.id === row.dataset.id);
    if (!tracker) return;

    const trimmed = input.value.trim();
    if (!trimmed) {
      input.value = tracker.title;
    } else {
      tracker.title = trimmed.slice(0, 60);
      input.value = tracker.title;
      saveState();
      renderTrackers();
    }
  });

  dom.trackerSettingsList.addEventListener("click", (event) => {
    const button = event.target.closest('[data-action="delete-tracker"]');
    if (!button) return;
    const row = button.closest("[data-id]");
    if (!row) return;
    deleteTracker(row.dataset.id);
  });

  dom.addCountdown.addEventListener("click", addCountdown);
  dom.addTracker.addEventListener("click", addTracker);

  dom.habitTitleInput.addEventListener("input", () => {
    const value = dom.habitTitleInput.value.slice(0, 50);
    if (value.trim()) {
      state.habit.title = value;
      dom.habitTitleText.textContent = value;
      saveState();
    }
  });

  dom.habitTitleInput.addEventListener("focusout", () => {
    const value = dom.habitTitleInput.value.trim();
    if (!value) {
      dom.habitTitleInput.value = state.habit.title;
      return;
    }
    state.habit.title = value.slice(0, 50);
    dom.habitTitleInput.value = state.habit.title;
    dom.habitTitleText.textContent = state.habit.title;
    saveState();
  });

  dom.habitTargetInput.addEventListener("change", () => {
    const nextTarget = clampInteger(dom.habitTargetInput.value, 1, MAX_TARGET_DAYS, state.habit.target);
    state.habit.target = nextTarget;
    if (state.habit.completed > nextTarget) state.habit.completed = nextTarget;
    dom.habitTargetInput.value = String(nextTarget);
    dom.habitDoneInput.max = String(nextTarget);
    dom.habitDoneInput.value = String(state.habit.completed);
    saveState();
    renderHabit();
  });

  dom.habitDoneInput.addEventListener("change", () => {
    const nextCompleted = clampInteger(dom.habitDoneInput.value, 0, state.habit.target, state.habit.completed);
    state.habit.completed = nextCompleted;
    dom.habitDoneInput.value = String(nextCompleted);
    saveState();
    updateHabitDisplay(null, false);
  });

  dom.resetHabit.addEventListener("click", resetHabitProgress);
  dom.exportData.addEventListener("click", exportData);
  dom.importData.addEventListener("click", () => dom.importFile.click());
  dom.importFile.addEventListener("change", () => importDataFile(dom.importFile.files?.[0]));
  dom.resetAll.addEventListener("click", resetAllData);

  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      state = normalizeState(JSON.parse(event.newValue));
      applyTheme(state.theme);
      updateSoundUI();
      renderEverything();
      if (dom.settingsLayer.classList.contains("is-open")) renderSettingsLists();
    } catch (error) {
      console.warn("تعذّرت مزامنة التغييرات بين النوافذ.", error);
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      updateCountdownValues();
      dom.currentDate.textContent = formatCurrentDate(new Date());
    }
  });

  let lastKnownDay = toISODate(new Date());
  setInterval(() => {
    updateCountdownValues();
    const today = toISODate(new Date());
    if (today !== lastKnownDay) {
      lastKnownDay = today;
      dom.currentDate.textContent = formatCurrentDate(new Date());
    }
  }, 1000);

  try {
    if (!localStorage.getItem(STORAGE_KEY)) saveState({ silent: true });
  } catch (error) {
    // تجاهل حالات المتصفح التي تمنع الوصول إلى التخزين المحلي.
  }

  applyTheme(state.theme);
  updateSoundUI();
  renderEverything();
  renderSettingsLists();
  setSettingsTab("countdowns");
  initSync();

  if ("serviceWorker" in navigator && /^https?:$/.test(window.location.protocol)) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).catch((error) => {
        console.warn("تعذّر تسجيل التطبيق للعمل دون اتصال.", error);
      });
    });
  }
})();


