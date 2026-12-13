(() => {
  "use strict";

  const STORAGE_KEY = "marsad.v1";
  const APP_VERSION = 2;
  const MAX_COUNTDOWNS = 12;
  const MAX_TRACKERS = 30;
  const MAX_HABITS = 12;
  const MAX_TARGET_DAYS = 365;
  const MAX_IMAGE_CHARS = 460000;
  const MAX_TODOS = 100;
  const MAX_SUBTASKS = 50;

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
      habits: [
        { id: "habit-main", title: "متتبع الالتزام", completed: 0, target: 90 }
      ],
      appearance: {
        image: null,
        blur: 30,
        glow: 60,
        opacity: 42
      },
      todos: [
        { id: "todo-sample", title: "انتهِ من مراجعة الدروس", completed: false, createdAt: null, subtasks: [] }
      ],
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

    const usedHabitIds = new Set();
    const habitSource = Array.isArray(input.habits)
      ? input.habits
      : input.habit && typeof input.habit === "object"
        ? [input.habit]
        : defaults.habits;
    let habits = habitSource.slice(0, MAX_HABITS).map((item, index) => {
      const source = item && typeof item === "object" ? item : {};
      const target = clampInteger(source.target, 1, MAX_TARGET_DAYS, 90);
      return {
        id: ensureSafeId(source.id, "habit", usedHabitIds),
        title: cleanTitle(source.title, `قائمة التزام ${index + 1}`, 50),
        completed: clampInteger(source.completed, 0, target, 0),
        target
      };
    });
    if (!habits.length) {
      habits = defaults.habits.map((habit) => ({ ...habit }));
    }

    const appearanceSource = input.appearance && typeof input.appearance === "object"
      ? input.appearance
      : {};
    const image = typeof appearanceSource.image === "string" &&
      /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(appearanceSource.image) &&
      appearanceSource.image.length <= MAX_IMAGE_CHARS * 1.2
      ? appearanceSource.image
      : null;
    const appearance = {
      image,
      blur: clampInteger(appearanceSource.blur, 0, 80, 30),
      glow: clampInteger(appearanceSource.glow, 0, 100, 60),
      opacity: clampInteger(appearanceSource.opacity, 10, 80, 42)
    };

    const usedTodoIds = new Set();
    const todoSource = Array.isArray(input.todos) ? input.todos : defaults.todos;
    const todos = todoSource.slice(0, MAX_TODOS).map((item, index) => {
      const source = item && typeof item === "object" ? item : {};
      const subtasks = Array.isArray(source.subtasks) ? source.subtasks : [];
      return {
        id: ensureSafeId(source.id, "todo", usedTodoIds),
        title: cleanTitle(source.title, `مهمة ${index + 1}`, 100),
        completed: Boolean(source.completed),
        createdAt: typeof source.createdAt === "string" ? source.createdAt : null,
        subtasks: subtasks.slice(0, MAX_SUBTASKS).map((sub, sIndex) => ({
          id: ensureSafeId(sub && sub.id, "subtask", new Set()),
          title: cleanTitle(sub && sub.title, `الخطوة ${sIndex + 1}`, 100),
          completed: Boolean(sub && sub.completed)
        }))
      };
    });
    if (!todos.length) {
      todos = defaults.todos.map((t) => ({ ...t, subtasks: t.subtasks.map((s) => ({ ...s })) }));
    }

    return {
      version: APP_VERSION,
      theme,
      muted: Boolean(input.muted),
      countdowns,
      trackers,
      habits,
      appearance,
      todos,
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
      habits: source.habits,
      appearance: source.appearance,
      todos: source.todos
    });
    return strip(value) === strip(createDefaultState());
  }

  function stateSignature(value) {
    return JSON.stringify({
      countdowns: value.countdowns,
      trackers: value.trackers,
      habits: value.habits,
      appearance: value.appearance,
      todos: value.todos
    });
  }

  function describeState(value) {
    const trackerText = (value.trackers || [])
      .slice(0, 3)
      .map((tracker) => `${tracker.title} ${tracker.completed}/${tracker.total}`)
      .join(" · ");
    const habitText = (value.habits || [])
      .slice(0, 3)
      .map((habit) => `${habit.title} ${habit.completed}/${habit.target}`)
      .join(" · ");
    const todoText = (value.todos || [])
      .slice(0, 3)
      .map((todo) => `${todo.title} ${todo.completed ? "✓" : "○"}`)
      .join(" · ");
    return [trackerText, habitText, todoText].filter(Boolean).join(" · ") || "بيانات افتراضية";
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
    applyAppearance();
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
    habitsList: $("#habitsList"),
    habitsSummary: $("#habitsSummary"),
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
    habitSettingsList: $("#habitSettingsList"),
    addHabit: $("#addHabit"),
    resetHabit: $("#resetHabit"),
    todosList: $("#todosList"),
    todosSummary: $("#todosSummary"),
    todoSettingsList: $("#todoSettingsList"),
    addTodo: $("#addTodo"),
    appearanceFile: $("#appearanceFile"),
    appearanceUpload: $("#appearanceUpload"),
    appearanceRemove: $("#appearanceRemove"),
    appearancePreview: $("#appearancePreview"),
    appearancePreviewLayer: $("#appearancePreviewLayer"),
    appearancePreviewGlow: $("#appearancePreviewGlow"),
    appearancePreviewEmpty: $("#appearancePreviewEmpty"),
    appearanceBlur: $("#appearanceBlur"),
    appearanceBlurValue: $("#appearanceBlurValue"),
    appearanceGlow: $("#appearanceGlow"),
    appearanceGlowValue: $("#appearanceGlowValue"),
    appearanceOpacity: $("#appearanceOpacity"),
    appearanceOpacityValue: $("#appearanceOpacityValue"),
    backdrop: $("#customBackdrop"),
    backdropImage: $("#customBackdropImage"),
    backdropGlow: $("#customBackdropGlow"),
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

  let appearanceTintToken = 0;

  function extractImageTint(dataUrl) {
    return new Promise((resolve) => {
      if (!dataUrl) {
        resolve(null);
        return;
      }
      const image = new Image();
      image.onload = () => {
        try {
          const size = 28;
          const canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          const context = canvas.getContext("2d", { willReadFrequently: true });
          context.drawImage(image, 0, 0, size, size);
          const pixels = context.getImageData(0, 0, size, size).data;
          let r = 0;
          let g = 0;
          let b = 0;
          let count = 0;
          for (let index = 0; index < pixels.length; index += 4) {
            if (pixels[index + 3] < 40) continue;
            r += pixels[index];
            g += pixels[index + 1];
            b += pixels[index + 2];
            count += 1;
          }
          if (!count) {
            resolve(null);
            return;
          }
          r /= count;
          g /= count;
          b /= count;
          // نرفع الإضاءة قليلاً كي يظهر التوهج خلف الواجهة الداكنة.
          const peak = Math.max(r, g, b, 1);
          const boost = clamp(215 / peak, 1, 2.8);
          resolve(`rgb(${Math.round(clamp(r * boost, 0, 255))} ${Math.round(clamp(g * boost, 0, 255))} ${Math.round(clamp(b * boost, 0, 255))})`);
        } catch (error) {
          resolve(null);
        }
      };
      image.onerror = () => resolve(null);
      image.src = dataUrl;
    });
  }

  function paintAppearance(layer, glow, empty, image, blur, opacity, glowIntensity, tint) {
    if (layer) {
      layer.style.backgroundImage = image ? `url("${image}")` : "none";
      layer.style.setProperty("--bg-blur", `${blur}px`);
      layer.style.setProperty("--bg-opacity", String(opacity / 100));
    }
    if (glow) {
      glow.style.setProperty("--bg-glow", String(glowIntensity / 100));
      glow.style.setProperty("--bg-glow-color", tint || "rgba(255, 255, 255, 0.24)");
    }
    if (empty) empty.hidden = Boolean(image);
  }

  function applyAppearance() {
    const appearance = state.appearance || {};
    const image = appearance.image || null;
    const blur = clampInteger(appearance.blur, 0, 80, 30);
    const glow = clampInteger(appearance.glow, 0, 100, 60);
    const opacity = clampInteger(appearance.opacity, 10, 80, 42);

    dom.html.classList.toggle("has-custom-bg", Boolean(image));

    const token = ++appearanceTintToken;
    paintAppearance(dom.backdropImage, dom.backdropGlow, null, image, blur, opacity, glow, null);
    paintAppearance(
      dom.appearancePreviewLayer,
      dom.appearancePreviewGlow,
      dom.appearancePreviewEmpty,
      image,
      blur,
      opacity,
      glow,
      null
    );

    if (!image) {
      if (dom.appearanceRemove) dom.appearanceRemove.disabled = true;
      [dom.appearanceBlur, dom.appearanceGlow, dom.appearanceOpacity].forEach((input) => {
        if (input) input.disabled = true;
      });
      return;
    }

    if (dom.appearanceRemove) dom.appearanceRemove.disabled = false;
    [dom.appearanceBlur, dom.appearanceGlow, dom.appearanceOpacity].forEach((input) => {
      if (input) input.disabled = false;
    });

    extractImageTint(image).then((tint) => {
      if (!tint || token !== appearanceTintToken || state.appearance.image !== image) return;
      if (dom.backdropGlow) dom.backdropGlow.style.setProperty("--bg-glow-color", tint);
      if (dom.appearancePreviewGlow) dom.appearancePreviewGlow.style.setProperty("--bg-glow-color", tint);
    });
  }

  function renderAppearanceControls() {
    const appearance = state.appearance || {};
    if (dom.appearanceBlur) dom.appearanceBlur.value = String(appearance.blur ?? 30);
    if (dom.appearanceGlow) dom.appearanceGlow.value = String(appearance.glow ?? 60);
    if (dom.appearanceOpacity) dom.appearanceOpacity.value = String(appearance.opacity ?? 42);
    if (dom.appearanceBlurValue) dom.appearanceBlurValue.textContent = String(appearance.blur ?? 30);
    if (dom.appearanceGlowValue) dom.appearanceGlowValue.textContent = String(appearance.glow ?? 60);
    if (dom.appearanceOpacityValue) dom.appearanceOpacityValue.textContent = String(appearance.opacity ?? 42);
    applyAppearance();
  }

  function loadImageFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        URL.revokeObjectURL(url);
        resolve(image);
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("تعذّر قراءة الصورة"));
      };
      image.src = url;
    });
  }

  async function compressImageFile(file) {
    if (!file.type.startsWith("image/")) throw new Error("الملف ليس صورة");
    if (file.size > 25 * 1024 * 1024) throw new Error("الصورة كبيرة جداً");

    const image = await loadImageFile(file);
    const naturalWidth = image.naturalWidth || image.width;
    const naturalHeight = image.naturalHeight || image.height;
    if (!naturalWidth || !naturalHeight) throw new Error("أبعاد الصورة غير صالحة");

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    let scale = Math.min(1, 1500 / Math.max(naturalWidth, naturalHeight));
    let dataUrl = "";

    for (let attempt = 0; attempt < 7; attempt += 1) {
      const width = Math.max(240, Math.round(naturalWidth * scale));
      const height = Math.max(240, Math.round(naturalHeight * scale));
      canvas.width = width;
      canvas.height = height;
      context.fillStyle = "#080808";
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      const quality = Math.max(0.5, 0.82 - attempt * 0.06);
      dataUrl = canvas.toDataURL("image/jpeg", quality);
      if (dataUrl.length <= MAX_IMAGE_CHARS) return dataUrl;
      scale *= 0.82;
    }

    throw new Error("تعذّر ضغط الصورة بما يكفي");
  }

  async function handleAppearanceFile(file) {
    if (!file) return;
    const previousText = dom.appearanceUpload ? dom.appearanceUpload.innerHTML : "";
    if (dom.appearanceUpload) {
      dom.appearanceUpload.disabled = true;
      dom.appearanceUpload.textContent = "جارٍ تجهيز الصورة…";
    }

    try {
      const dataUrl = await compressImageFile(file);
      state.appearance.image = dataUrl;
      saveState();
      renderAppearanceControls();
      showToast("أُضيفت صورة الخلفية. جرّب تعديل الضبابية والتوهج.");
    } catch (error) {
      console.warn("تعذّر تجهيز صورة الخلفية.", error);
      showToast(error && error.message === "الصورة كبيرة جداً"
        ? "حجم الصورة كبير جداً. اختر صورة أصغر."
        : "تعذّر تجهيز الصورة. جرّب صورة بصيغة JPG أو PNG.");
    } finally {
      if (dom.appearanceFile) dom.appearanceFile.value = "";
      if (dom.appearanceUpload) {
        dom.appearanceUpload.disabled = false;
        dom.appearanceUpload.innerHTML = previousText || `${icon("upload")} إضافة صورة`;
      }
    }
  }

  function removeAppearanceImage() {
    if (!state.appearance.image) return;
    state.appearance.image = null;
    saveState();
    renderAppearanceControls();
    showToast("أُزيلت صورة الخلفية.");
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
    renderSettingsLists();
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

  function habitColumns(target) {
    const maxColumns = window.innerWidth <= 760 ? 10 : window.innerWidth <= 1024 ? 15 : 18;
    let preferred = 18;
    if (target <= 7) preferred = Math.max(1, target);
    else if (target <= 14) preferred = 7;
    else if (target <= 35) preferred = 10;
    else if (target <= 70) preferred = 12;
    return Math.min(preferred, maxColumns);
  }

  function habitMessageFor(completed, target) {
    const remaining = Math.max(0, target - completed);
    if (remaining === 0) return "اكتملت القائمة بالكامل. إنجاز يستحق أن تتوقف عنده.";
    if (completed === 0) return "ابدأ السلسلة اليوم — خطوة واحدة تكفي.";
    if (remaining <= 5) return `تبقّى ${arabicStreak(remaining)} فقط. أنت قريب.`;
    return `متبقٍ ${arabicStreak(remaining)} لإكمال القائمة.`;
  }

  function habitCardMarkup(habit, index) {
    const { completed, target } = habit;
    const progress = percentageOf(completed, target);
    const complete = completed >= target;
    const columns = habitColumns(target);
    const gridMax = Math.min(1080, columns * 58);
    const nodes = Array.from({ length: target }, (_, nodeIndex) => {
      const filled = nodeIndex < completed;
      const current = nodeIndex === completed && !complete;
      const title = filled
        ? `اليوم ${nodeIndex + 1} — مكتمل`
        : current
          ? `اليوم ${nodeIndex + 1} — اليوم الحالي`
          : `اليوم ${nodeIndex + 1} — قادم`;
      return `<span class="day-node${filled ? " is-filled" : ""}${current ? " is-current" : ""}" aria-hidden="true" title="${title}"></span>`;
    }).join("");

    return `
      <article class="habit-card${complete ? " is-complete" : ""}" data-habit-id="${habit.id}">
        <div class="habit-top">
          <div class="habit-copy">
            <p class="section-index habit-index">قائمة ${pad2(index + 1)}</p>
            <h3 class="habit-card-title">
              <span data-role="habit-title">${escapeHTML(habit.title)}</span>
              <span class="habit-target-label" data-role="habit-target-label">(${target} يوم)</span>
            </h3>
            <p class="habit-subtitle">سلسلة صغيرة كل يوم، تُصنع منها نسخة مختلفة منك.</p>
            <div class="habit-legend" aria-hidden="true">
              <span><i class="legend-dot legend-dot--filled"></i> مكتمل</span>
              <span><i class="legend-dot legend-dot--current"></i> اليوم الحالي</span>
              <span><i class="legend-dot"></i> قادم</span>
            </div>
          </div>
          <div class="habit-score">
            <div class="habit-score-main">
              <strong data-role="habit-count">${completed}</strong>
              <span data-role="habit-target-text">/ ${target} يوم</span>
            </div>
            <span class="habit-percent" data-role="habit-percent">${formatPercent(progress)}</span>
          </div>
        </div>

        <div class="habit-board">
          <div class="habit-grid" data-role="habit-grid" role="img"
            aria-label="${completed === 0 ? `لم يتم إنجاز أي يوم من أصل ${target} يوماً` : `تم إنجاز ${completed} من ${target} يوماً`}"
            style="grid-template-columns:repeat(${columns}, minmax(0, 1fr));max-width:${gridMax}px">
            ${nodes}
          </div>
        </div>

        <div class="habit-footer">
          <div class="habit-actions">
            <button class="icon-button icon-button--large" type="button" data-action="habit-decrement" aria-label="حذف آخر يوم مكتمل من ${escapeHTML(habit.title)}"${completed <= 0 ? " disabled" : ""}>
              ${icon("minus")}
            </button>
            <button class="button button--primary button--habit" type="button" data-action="habit-increment"${complete ? " disabled" : ""}>
              ${icon("plus")}
              <span>سجّل يوماً</span>
            </button>
          </div>
          <p class="habit-message" data-role="habit-message">${habitMessageFor(completed, target)}</p>
        </div>
      </article>
    `;
  }

  function updateHabitsSummary() {
    if (!dom.habitsSummary) return;
    const totalCompleted = state.habits.reduce((sum, habit) => sum + habit.completed, 0);
    const totalTarget = state.habits.reduce((sum, habit) => sum + habit.target, 0);
    const countLabel = state.habits.length === 1
      ? "قائمة واحدة"
      : state.habits.length === 2
        ? "قائمتان"
        : `${state.habits.length} قوائم`;
    dom.habitsSummary.textContent = `${countLabel} · ${totalCompleted} من ${totalTarget} يوماً`;
  }

  function renderHabits() {
    if (!dom.habitsList) return;
    updateHabitsSummary();

    if (!state.habits.length) {
      dom.habitsList.innerHTML = `
        <div class="empty-state">
          ${icon("plus")}
          <h3>لا قوائم التزام بعد</h3>
          <p>أضف قائمة، وحدد عدد أيامها، وابدأ سلسلتك الأولى.</p>
          <button class="button button--primary" type="button" data-action="empty-add-habit">إضافة قائمة</button>
        </div>
      `;
      return;
    }

    dom.habitsList.innerHTML = state.habits.map(habitCardMarkup).join("");
  }

  function updateHabitCard(habitId, previousCount = null, animate = false) {
    const habit = state.habits.find((item) => item.id === habitId);
    const card = $$(".habit-card", dom.habitsList).find((element) => element.dataset.habitId === habitId);
    if (!habit || !card) {
      renderHabits();
      return;
    }

    const { completed, target } = habit;
    const progress = percentageOf(completed, target);
    const complete = completed >= target;
    const grid = $('[data-role="habit-grid"]', card);
    const nodes = grid ? $$(".day-node", grid) : [];

    const title = $('[data-role="habit-title"]', card);
    const targetLabel = $('[data-role="habit-target-label"]', card);
    const count = $('[data-role="habit-count"]', card);
    const targetText = $('[data-role="habit-target-text"]', card);
    const percent = $('[data-role="habit-percent"]', card);
    const message = $('[data-role="habit-message"]', card);
    const increment = $('[data-action="habit-increment"]', card);
    const decrement = $('[data-action="habit-decrement"]', card);

    if (title) title.textContent = habit.title;
    if (targetLabel) targetLabel.textContent = `(${target} يوم)`;
    if (count) {
      count.textContent = String(completed);
      if (animate) {
        count.classList.remove("is-bumping");
        void count.offsetWidth;
        count.classList.add("is-bumping");
      }
    }
    if (targetText) targetText.textContent = `/ ${target} يوم`;
    if (percent) percent.textContent = formatPercent(progress);
    if (message) message.textContent = habitMessageFor(completed, target);
    if (increment) increment.disabled = complete;
    if (decrement) decrement.disabled = completed <= 0;
    card.classList.toggle("is-complete", complete);

    if (grid) {
      grid.setAttribute(
        "aria-label",
        completed === 0
          ? `لم يتم إنجاز أي يوم من أصل ${target} يوماً`
          : `تم إنجاز ${completed} من ${target} يوماً`
      );
    }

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

    updateHabitsSummary();
  }

  function addHabit() {
    if (state.habits.length >= MAX_HABITS) {
      showToast("وصلت إلى الحد الأقصى لعدد قوائم الالتزام.");
      return;
    }

    const habit = {
      id: makeId("habit"),
      title: "قائمة التزام جديدة",
      completed: 0,
      target: 30
    };
    state.habits.push(habit);
    saveState();
    renderHabits();
    renderHabitSettings();
    requestAnimationFrame(() => {
      const input = dom.habitSettingsList.querySelector(`[data-id="${habit.id}"] [data-field="title"]`);
      if (input) {
        input.focus();
        input.select();
      }
    });
    showToast("أُضيفت قائمة التزام. حدّد اسمها وعدد أيامها.");
  }

  function renderHabitSettings() {
    if (!state.habits.length) {
      dom.habitSettingsList.innerHTML = `
        <p class="edit-empty">لا توجد قوائم التزام حالياً. أضف قائمة لتبدأ سلسلتك.</p>
      `;
      return;
    }

    dom.habitSettingsList.innerHTML = state.habits.map((habit) => `
      <div class="edit-row edit-row--habit" data-id="${habit.id}">
        <label class="field">
          <span>اسم القائمة</span>
          <input type="text" data-field="title" value="${escapeHTML(habit.title)}" maxlength="50" autocomplete="off">
        </label>
        <label class="field">
          <span>عدد الأيام</span>
          <input type="number" data-field="target" value="${habit.target}" min="1" max="${MAX_TARGET_DAYS}" inputmode="numeric">
        </label>
        <label class="field">
          <span>المكتمل</span>
          <input type="number" data-field="completed" value="${habit.completed}" min="0" max="${habit.target}" inputmode="numeric">
        </label>
        <button class="icon-button edit-delete" type="button" data-action="delete-habit"
          aria-label="حذف ${escapeHTML(habit.title)}"${state.habits.length <= 1 ? " disabled" : ""}>
          ${icon("trash")}
        </button>
      </div>
    `).join("");
  }

  function deleteHabit(habitId) {
    const habit = state.habits.find((item) => item.id === habitId);
    if (!habit) return;
    if (state.habits.length <= 1) {
      showToast("أبقِ قائمة واحدة على الأقل.");
      return;
    }
    state.habits = state.habits.filter((item) => item.id !== habitId);
    saveState();
    renderHabits();
    renderHabitSettings();
    showToast(`حُذفت «${habit.title}».`);
  }

  // ── قائمة المهام (To-Do) مع المهمات الفرعية ──────────────────────────────

  function addTodo() {
    if (state.todos.length >= MAX_TODOS) {
      showToast("وصلت إلى الحد الأقصى لعدد المهام.");
      return;
    }

    const todo = {
      id: makeId("todo"),
      title: "مهمة جديدة",
      completed: false,
      createdAt: new Date().toISOString(),
      subtasks: []
    };
    state.todos.push(todo);
    saveState();
    renderTodos();
    renderTodoSettings();
    requestAnimationFrame(() => {
      const input = dom.todoSettingsList.querySelector(`[data-id="${todo.id}"] [data-field="title"]`);
      if (input) {
        input.focus();
        input.select();
      }
    });
    showToast("أُضيفت مهمة جديدة. يمكنك إضافة خطوات فرعية لها.");
  }

  function todoProgress(todo) {
    const total = 1 + (todo.subtasks || []).length;
    const done = (todo.completed ? 1 : 0) + (todo.subtasks || []).filter((s) => s.completed).length;
    return { total, done, percent: total ? Math.round((done / total) * 100) : 0 };
  }

  function renderTodos() {
    if (!dom.todosList) return;

    const completedCount = state.todos.filter((t) => t.completed).length;
    dom.todosSummary.textContent = `${state.todos.length} مهمة · ${completedCount} مكتملة`;

    if (!state.todos.length) {
      dom.todosList.innerHTML = `
        <div class="empty-state">
          ${icon("plus")}
          <h3>لا مهام بعد</h3>
          <p>أضف مهمة من الإعدادات أو من الزر أدناه، وابدأ بتسجيل الإنجاز.</p>
          <button class="button button--primary" type="button" data-action="empty-add-todo">إضافة مهمة</button>
        </div>
      `;
      return;
    }

    dom.todosList.innerHTML = state.todos.map((todo) => {
      const { total, done, percent } = todoProgress(todo);
      const subtasksHtml = (todo.subtasks || []).map((sub) => `
        <div class="subtask-row" data-todo-id="${todo.id}" data-sub-id="${sub.id}">
          <button class="icon-button subtask-toggle" type="button"
            data-action="toggle-subtask"
            aria-label="${sub.completed ? "إلغاء إنجاز الخطوة الفرعية" : "إنجاز الخطوة الفرعية"} ${escapeHTML(sub.title)}"
            ${todo.completed ? "disabled" : ""}>
            ${icon(sub.completed ? "check" : "minus")}
          </button>
          <span class="subtask-title${sub.completed ? " subtask-title--done" : ""}" data-field="subtitle">${escapeHTML(sub.title)}</span>
          <button class="icon-button subtask-delete" type="button" data-action="delete-subtask"
            aria-label="حذف الخطوة الفرعية ${escapeHTML(sub.title)}">${icon("trash")}</button>
        </div>
      `).join("");

      return `
        <article class="todo-card${todo.completed ? " is-complete" : ""}" data-todo-id="${todo.id}">
          <div class="todo-head">
            <button class="icon-button todo-toggle" type="button" data-action="toggle-todo"
              aria-label="${todo.completed ? "إلغاء إنجاز المهمة" : "إنجاز المهمة"} ${escapeHTML(todo.title)}"
              ${todo.completed ? "aria-pressed=\"true\"" : ""}>
              ${icon(todo.completed ? "check" : "minus")}
            </button>
            <div class="todo-copy">
              <h3 class="todo-title" data-field="title">${escapeHTML(todo.title)}</h3>
              <div class="todo-progress">
                <div class="todo-progress-bar" style="width:${percent}%"></div>
              </div>
              <span class="todo-percent">${percent}%</span>
            </div>
            <button class="icon-button todo-delete" type="button" data-action="delete-todo"
              aria-label="حذف المهمة ${escapeHTML(todo.title)}">${icon("trash")}</button>
          </div>

          <div class="todo-subtasks">
            ${subtasksHtml}
            ${!todo.completed ? `
              <div class="subtask-add">
                <input class="subtask-input" type="text" data-field="newsub" placeholder="أضف خطوة فرعية…" maxlength="100">
                <button class="icon-button subtask-add-btn" type="button" data-action="add-subtask">${icon("plus")}</button>
              </div>
            ` : ""}
          </div>
        </article>
      `;
    }).join("");
  }

  function updateTodoCard(todoId) {
    const todo = state.todos.find((item) => item.id === todoId);
    const card = $$(".todo-card", dom.todosList).find((el) => el.dataset.todoId === todoId);
    if (!todo || !card) {
      renderTodos();
      return;
    }

    const { total, done, percent } = todoProgress(todo);
    const toggle = $('[data-action="toggle-todo"]', card);
    const title = $('[data-field="title"]', card);
    const bar = $('.todo-progress-bar', card);
    const pct = $('.todo-percent', card);
    const subtasksContainer = $('.todo-subtasks', card);

    if (toggle) toggle.innerHTML = icon(todo.completed ? "check" : "minus");
    if (title) title.textContent = todo.title;
    if (bar) bar.style.width = `${percent}%`;
    if (pct) pct.textContent = `${percent}%`;
    card.classList.toggle("is-complete", todo.completed);

    const subtasksHtml = (todo.subtasks || []).map((sub) => `
      <div class="subtask-row" data-todo-id="${todo.id}" data-sub-id="${sub.id}">
        <button class="icon-button subtask-toggle" type="button"
          data-action="toggle-subtask"
          aria-label="${sub.completed ? "إلغاء إنجاز الخطوة الفرعية" : "إنجاز الخطوة الفرعية"} ${escapeHTML(sub.title)}"
          ${todo.completed ? "disabled" : ""}>
          ${icon(sub.completed ? "check" : "minus")}
        </button>
        <span class="subtask-title${sub.completed ? " subtask-title--done" : ""}" data-field="subtitle">${escapeHTML(sub.title)}</span>
        <button class="icon-button subtask-delete" type="button" data-action="delete-subtask"
          aria-label="حذف الخطوة الفرعية ${escapeHTML(sub.title)}">${icon("trash")}</button>
      </div>
    `).join("");

    subtasksContainer.innerHTML = subtasksHtml + (!todo.completed ? `
      <div class="subtask-add">
        <input class="subtask-input" type="text" data-field="newsub" placeholder="أضف خطوة فرعية…" maxlength="100">
        <button class="icon-button subtask-add-btn" type="button" data-action="add-subtask">${icon("plus")}</button>
      </div>
    ` : "");

    dom.todosSummary.textContent = `${state.todos.length} مهمة · ${state.todos.filter((t) => t.completed).length} مكتملة`;
  }

  function renderTodoSettings() {
    if (!dom.todoSettingsList) return;

    if (!state.todos.length) {
      dom.todoSettingsList.innerHTML = `
        <p class="edit-empty">لا توجد مهام حالياً. أضف مهمة لتبدأ.</p>
      `;
      return;
    }

    dom.todoSettingsList.innerHTML = state.todos.map((todo) => {
      const subtasksHtml = (todo.subtasks || []).map((sub) => `
        <div class="subtask-row edit-subtask" data-todo-id="${todo.id}" data-sub-id="${sub.id}">
          <span class="subtask-done-indicator">${sub.completed ? "✓" : "○"}</span>
          <label class="field field--wide">
            <span>الخطوة الفرعية</span>
            <input type="text" data-field="subtitle" value="${escapeHTML(sub.title)}" maxlength="100" autocomplete="off">
          </label>
          <button class="icon-button subtask-delete" type="button" data-action="delete-subtask"
            aria-label="حذف الخطوة الفرعية ${escapeHTML(sub.title)}">${icon("trash")}</button>
        </div>
      `).join("");

      return `
        <div class="edit-row edit-row--todo" data-id="${todo.id}">
          <label class="field field--wide">
            <span>عنوان المهمة</span>
            <input type="text" data-field="title" value="${escapeHTML(todo.title)}" maxlength="100" autocomplete="off">
          </label>
          <div class="todo-setting-row">
            <button class="icon-button todo-setting-toggle" type="button" data-action="toggle-todo-setting"
              aria-label="${todo.completed ? "إلغاء إنجاز" : "إنجاز"} المهمة ${escapeHTML(todo.title)}">
              ${icon(todo.completed ? "check" : "minus")}
            </button>
            <button class="icon-button todo-delete-setting" type="button" data-action="delete-todo"
              aria-label="حذف المهمة ${escapeHTML(todo.title)}">${icon("trash")}</button>
          </div>
          <div class="subtasks-editor">
            <div class="subtasks-header">
              <span>المهام الفرعية</span>
              <button class="icon-button subtask-add-setting" type="button" data-action="add-subtask-setting">${icon("plus")}</button>
            </div>
            ${subtasksHtml}
            <div class="subtask-add-setting-row">
              <input class="subtask-input" type="text" data-field="newsub-setting" placeholder="أضف خطوة فرعية…" maxlength="100">
              <button class="icon-button subtask-add-setting-btn" type="button" data-action="add-subtask-setting">${icon("plus")}</button>
            </div>
          </div>
        </div>
      `;
    }).join("");
  }

  function deleteTodo(todoId) {
    const todo = state.todos.find((item) => item.id === todoId);
    if (!todo) return;
    state.todos = state.todos.filter((item) => item.id !== todoId);
    saveState();
    renderTodos();
    renderTodoSettings();
    showToast(`حُذفت «${todo.title}».`);
  }

  function addSubtask(todoId, title) {
    const todo = state.todos.find((item) => item.id === todoId);
    if (!todo) return;
    if (!title || !title.trim()) return;
    if ((todo.subtasks || []).length >= MAX_SUBTASKS) {
      showToast("وصلت إلى الحد الأقصى للخطوات الفرعية لهذه المهمة.");
      return;
    }
    todo.subtasks.push({
      id: makeId("subtask"),
      title: title.trim(),
      completed: false
    });
    saveState();
    renderTodos();
    renderTodoSettings();
  }

  function deleteSubtask(todoId, subId) {
    const todo = state.todos.find((item) => item.id === todoId);
    if (!todo) return;
    todo.subtasks = (todo.subtasks || []).filter((s) => s.id !== subId);
    saveState();
    renderTodos();
    renderTodoSettings();
  }

  function toggleTodo(todoId) {
    const todo = state.todos.find((item) => item.id === todoId);
    if (!todo) return;
    todo.completed = !todo.completed;
    saveState();
    renderTodos();
    renderTodoSettings();
  }

  function toggleSubtask(todoId, subId) {
    const todo = state.todos.find((item) => item.id === todoId);
    if (!todo) return;
    const sub = (todo.subtasks || []).find((s) => s.id === subId);
    if (!sub) return;
    sub.completed = !sub.completed;
    saveState();
    renderTodos();
    renderTodoSettings();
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

  function renderSettingsLists() {
    renderCountdownSettings();
    renderTrackerSettings();
    renderHabitSettings();
    renderTodoSettings();
    renderAppearanceControls();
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
    renderHabits();
    renderTodos();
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
        ["countdowns", "trackers", "habit", "habits", "appearance"].some((key) => key in candidate);

      if (!looksLikeMarsad) throw new Error("نسخة غير معروفة");

      const importedState = normalizeState(candidate);
      const accepted = await showConfirm({
        title: "استيراد نسخة احتياطية؟",
        message: "سيتم استبدال جميع بياناتك الحالية بالمواعيد والمسارات وقوائم الالتزام والمظهر الموجود في الملف. لا يمكن التراجع بعد المتابعة.",
        acceptText: "استيراد واستبدال",
        cancelText: "إلغاء"
      });
      if (!accepted) return;

      state = importedState;
      applyTheme(state.theme);
      applyAppearance();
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
    applyAppearance();
    updateSoundUI();
    saveState();
    renderEverything();
    renderSettingsLists();
    setSettingsTab("data");
    showToast("تمت إعادة اللوحة إلى إعداداتها الافتراضية.");
  }

  async function resetHabitProgress() {
    const accepted = await showConfirm({
      title: "تصفير كل قوائم الالتزام؟",
      message: "ستُحذف الأيام المكتملة من جميع القوائم، مع الاحتفاظ بأسمائها وعدد أيامها.",
      acceptText: "تصفير الأيام",
      cancelText: "إلغاء"
    });
    if (!accepted) return;

    state.habits.forEach((habit) => {
      habit.completed = 0;
    });
    saveState();
    renderHabits();
    renderHabitSettings();
    showToast("أُعيد تعيين تقدّم كل قوائم الالتزام.");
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

  dom.habitsList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;

    const action = button.dataset.action;
    if (action === "empty-add-habit") {
      openSettings("habit");
      addHabit();
      return;
    }
    if (action !== "habit-increment" && action !== "habit-decrement") return;

    const card = button.closest("[data-habit-id]");
    if (!card) return;
    const habit = state.habits.find((item) => item.id === card.dataset.habitId);
    if (!habit) return;

    const previous = habit.completed;
    if (action === "habit-increment") {
      habit.completed = clamp(habit.completed + 1, 0, habit.target);
    } else {
      habit.completed = clamp(habit.completed - 1, 0, habit.target);
    }

    if (habit.completed === previous) return;
    saveState();
    updateHabitCard(habit.id, previous, action === "habit-increment");

    if (action === "habit-increment") {
      playMilestone();
      if (habit.completed === habit.target) {
        showToast(`اكتملت «${habit.title}» بالكامل. إنجاز رائع.`);
      } else if ([7, 30, 60, 90].includes(habit.completed)) {
        showToast(`سلسلة ${habit.completed} أيام في «${habit.title}». حافظ على الإيقاع.`);
      }
    } else {
      playDecrement();
    }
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
  dom.addHabit.addEventListener("click", addHabit);

  dom.habitSettingsList.addEventListener("input", (event) => {
    const input = event.target.closest("[data-field]");
    if (!input || input.dataset.field !== "title") return;
    const row = input.closest("[data-id]");
    if (!row) return;
    const habit = state.habits.find((item) => item.id === row.dataset.id);
    if (!habit) return;

    const value = input.value.slice(0, 50);
    if (value.trim()) {
      habit.title = value;
      saveState();
      updateHabitCard(habit.id);
    }
  });

  dom.habitSettingsList.addEventListener("change", (event) => {
    const input = event.target.closest("[data-field]");
    if (!input) return;
    const field = input.dataset.field;
    if (field !== "target" && field !== "completed") return;
    const row = input.closest("[data-id]");
    if (!row) return;
    const habit = state.habits.find((item) => item.id === row.dataset.id);
    if (!habit) return;

    if (field === "target") {
      const nextTarget = clampInteger(input.value, 1, MAX_TARGET_DAYS, habit.target);
      habit.target = nextTarget;
      if (habit.completed > nextTarget) habit.completed = nextTarget;
      input.value = String(nextTarget);

      const completedInput = row.querySelector('[data-field="completed"]');
      if (completedInput) {
        completedInput.max = String(nextTarget);
        completedInput.value = String(habit.completed);
      }
    } else {
      const nextCompleted = clampInteger(input.value, 0, habit.target, habit.completed);
      habit.completed = nextCompleted;
      input.value = String(nextCompleted);
    }

    saveState();
    renderHabits();
  });

  dom.habitSettingsList.addEventListener("focusout", (event) => {
    const input = event.target.closest("[data-field]");
    if (!input || input.dataset.field !== "title") return;
    const row = input.closest("[data-id]");
    if (!row) return;
    const habit = state.habits.find((item) => item.id === row.dataset.id);
    if (!habit) return;

    const trimmed = input.value.trim();
    if (!trimmed) {
      input.value = habit.title;
    } else {
      habit.title = trimmed.slice(0, 50);
      input.value = habit.title;
      saveState();
      updateHabitCard(habit.id);
    }
  });

  dom.habitSettingsList.addEventListener("click", (event) => {
    const button = event.target.closest('[data-action="delete-habit"]');
    if (!button) return;
    const row = button.closest("[data-id]");
    if (!row) return;
    deleteHabit(row.dataset.id);
  });

  dom.todosList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;

    const action = button.dataset.action;
    if (action === "empty-add-todo") {
      openSettings("todos");
      addTodo();
      return;
    }
    if (action === "toggle-todo") {
      const card = button.closest("[data-todo-id]");
      if (card) toggleTodo(card.dataset.todoId);
      return;
    }
    if (action === "toggle-subtask") {
      const row = button.closest("[data-todo-id]");
      if (row) toggleSubtask(row.dataset.todoId, row.dataset.subId);
      return;
    }
    if (action === "delete-todo") {
      const card = button.closest("[data-todo-id]");
      if (card) deleteTodo(card.dataset.todoId);
      return;
    }
    if (action === "delete-subtask") {
      const row = button.closest("[data-todo-id]");
      if (row) deleteSubtask(row.dataset.todoId, row.dataset.subId);
      return;
    }
    if (action === "add-subtask") {
      const row = button.closest("[data-todo-id]");
      if (!row) return;
      const input = row.querySelector(".subtask-input");
      if (input) addSubtask(row.dataset.todoId, input.value);
      return;
    }
  });

  dom.todosList.addEventListener("input", (event) => {
    const input = event.target.closest(".subtask-input");
    if (!input) return;
    input.value = input.value.slice(0, 100);
  });

  dom.todosList.addEventListener("keypress", (event) => {
    if (event.key !== "Enter") return;
    const input = event.target.closest(".subtask-input");
    if (!input) return;
    event.preventDefault();
    const row = input.closest("[data-todo-id]");
    if (row) addSubtask(row.dataset.todoId, input.value);
  });

  dom.addTodo.addEventListener("click", addTodo);

  dom.todoSettingsList.addEventListener("input", (event) => {
    const input = event.target.closest("[data-field]");
    if (!input) return;
    const field = input.dataset.field;
    if (field !== "title" && field !== "subtitle") return;
    input.value = input.value.slice(0, 100);
  });

  dom.todoSettingsList.addEventListener("change", (event) => {
    const input = event.target.closest("[data-field]");
    if (!input) return;
    const field = input.dataset.field;
    const row = input.closest("[data-id]");
    const subRow = input.closest("[data-todo-id][data-sub-id]");

    if (field === "title") {
      if (!row) return;
      const todo = state.todos.find((item) => item.id === row.dataset.id);
      if (!todo) return;
      const value = input.value.trim();
      if (!value) {
        input.value = todo.title;
        return;
      }
      todo.title = value.slice(0, 100);
      input.value = todo.title;
      saveState();
      renderTodos();
      return;
    }

    if (field === "subtitle") {
      if (!subRow) return;
      const todo = state.todos.find((item) => item.id === subRow.dataset.todoId);
      if (!todo) return;
      const sub = (todo.subtasks || []).find((s) => s.id === subRow.dataset.subId);
      if (!sub) return;
      const value = input.value.trim();
      if (!value) {
        input.value = sub.title;
        return;
      }
      sub.title = value.slice(0, 100);
      input.value = sub.title;
      saveState();
      renderTodos();
    }
  });

  dom.todoSettingsList.addEventListener("focusout", (event) => {
    const input = event.target.closest("[data-field]");
    if (!input || input.dataset.field !== "title") return;
    const row = input.closest("[data-id]");
    if (!row) return;
    const todo = state.todos.find((item) => item.id === row.dataset.id);
    if (!todo) return;
    const trimmed = input.value.trim();
    if (!trimmed) {
      input.value = todo.title;
    } else {
      todo.title = trimmed.slice(0, 100);
      input.value = todo.title;
      saveState();
      renderTodos();
    }
  });

  dom.todoSettingsList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;

    const action = button.dataset.action;
    if (action === "toggle-todo-setting") {
      const row = button.closest("[data-id]");
      if (row) toggleTodo(row.dataset.id);
      return;
    }
    if (action === "delete-todo") {
      const row = button.closest("[data-id]");
      if (row) deleteTodo(row.dataset.id);
      return;
    }
    if (action === "add-subtask-setting") {
      const row = button.closest("[data-id]");
      if (!row) return;
      const input = row.querySelector('[data-field="newsub-setting"]');
      if (input) addSubtask(row.dataset.id, input.value);
      return;
    }
    if (action === "delete-subtask") {
      const row = button.closest("[data-todo-id][data-sub-id]");
      if (row) deleteSubtask(row.dataset.todoId, row.dataset.subId);
      return;
    }
  });

  dom.appearanceUpload.addEventListener("click", () => dom.appearanceFile.click());
  dom.appearanceFile.addEventListener("change", () => handleAppearanceFile(dom.appearanceFile.files?.[0]));
  dom.appearanceRemove.addEventListener("click", removeAppearanceImage);

  [
    ["blur", dom.appearanceBlur, dom.appearanceBlurValue],
    ["glow", dom.appearanceGlow, dom.appearanceGlowValue],
    ["opacity", dom.appearanceOpacity, dom.appearanceOpacityValue]
  ].forEach(([key, input, output]) => {
    if (!input) return;
    input.addEventListener("input", () => {
      state.appearance[key] = Number(input.value);
      if (output) output.textContent = String(input.value);
      applyAppearance();
    });
    input.addEventListener("change", () => saveState());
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
      applyAppearance();
      updateSoundUI();
      renderEverything();
      if (dom.settingsLayer.classList.contains("is-open")) renderSettingsLists();
    } catch (error) {
      console.warn("تعذّرت مزامنة التغييرات بين النوافذ.", error);
    }
  });

  let habitResizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(habitResizeTimer);
    habitResizeTimer = setTimeout(renderHabits, 160);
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
  applyAppearance();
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


