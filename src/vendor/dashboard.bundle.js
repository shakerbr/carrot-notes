(() => {
  // src/js/dashboard/state.js
  var tauriGlobal = typeof window !== "undefined" ? window.__TAURI__ : null;
  var invoke = tauriGlobal ? tauriGlobal.core.invoke : null;
  var listen = tauriGlobal ? tauriGlobal.event.listen : null;
  var emit = tauriGlobal ? tauriGlobal.event.emit : null;
  var getCurrentWindow = tauriGlobal ? tauriGlobal.window.getCurrentWindow : null;
  var appWindow = getCurrentWindow ? getCurrentWindow() : null;
  var DEFAULT_COLORS = [
    { id: "theme-orange", name: "Carrot Orange", bg: "#FFF2E6", text: "#5C2D00", dot: "#FF9E42", isBuiltIn: true, enabled: true },
    { id: "theme-yellow", name: "Soft Yellow", bg: "#FFFDE6", text: "#4A4000", dot: "#E6D33C", isBuiltIn: true, enabled: true },
    { id: "theme-green", name: "Mint Green", bg: "#EAFDF5", text: "#034A2E", dot: "#3CD69E", isBuiltIn: true, enabled: true },
    { id: "theme-blue", name: "Ice Blue", bg: "#EAF9FF", text: "#003F5C", dot: "#3CB8E6", isBuiltIn: true, enabled: true },
    { id: "theme-lavender", name: "Lavender Purple", bg: "#F9EFFF", text: "#38006E", dot: "#B069F5", isBuiltIn: true, enabled: true },
    { id: "theme-dark", name: "Clean Dark Gray", bg: "#2D2D35", text: "#E2E2EA", dot: "#5C5C6B", isBuiltIn: true, enabled: true }
  ];
  var state = {
    notes: [],
    currentSearchQuery: "",
    activeTagFilter: null,
    showArchived: false,
    localSyncTimer: null,
    cloudSyncTimer: null,
    webdavSyncTimer: null,
    syncHealth: {
      local: "untested",
      webdav: "untested",
      cloud: "untested"
    },
    reminderTimer: null,
    latestUpdateInfo: null,
    settings: {
      theme: "system",
      dashboardAlwaysOnTop: false,
      startOnBoot: false,
      startInTray: false,
      startInTrayMode: "both",
      notesInTaskbar: true,
      defaultAlwaysOnTop: false,
      enableShadeMode: true,
      enableSelectionToolbar: true,
      enableChecklistProgress: true,
      defaultChecklistProgress: true,
      showArchiveInNoteMenu: true,
      closeNoteOnArchive: true,
      globalShortcut: {
        enabled: false,
        shortcut: "Alt+Shift+N",
        action: "create_note"
      },
      defaultSize: { width: 280, height: 300 },
      defaultFont: { family: "Caveat", size: "20px" },
      defaultColor: "theme-orange",
      autosave: true,
      autosaveInterval: 5,
      readOnlyMode: false,
      defaultReadOnly: false,
      customFonts: [],
      customFontSizes: [],
      colors: DEFAULT_COLORS.map((c) => ({ ...c })),
      localSync: {
        enabled: false,
        dir: "",
        mode: "manual",
        interval: 60
      },
      localSnapshots: {
        enabled: true,
        intervalMinutes: 5,
        maxCount: 25,
        onDelete: true
      },
      cloudSync: {
        enabled: false,
        endpoint: "",
        token: "",
        mode: "manual",
        interval: 60
      },
      webdavSync: {
        enabled: false,
        url: "",
        username: "",
        password: "",
        mode: "manual",
        interval: 60
      }
    }
  };
  function escapeHtml(text) {
    return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // src/js/shared/window-resize.js
  function setupWindowResizeHandles(appWindow2) {
    if (!appWindow2) return;
    document.querySelectorAll(".window-resize-handle").forEach((handle) => {
      handle.addEventListener("mousedown", (e) => {
        if (e.buttons !== 1) return;
        e.preventDefault();
        e.stopPropagation();
        const direction = handle.getAttribute("data-direction");
        appWindow2.startResizeDragging(direction).catch(console.error);
      });
    });
  }

  // src/js/shared/pointer-scroll.js
  function isTextInputOrEditor(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
    if (el.isContentEditable) return true;
    return !!el.closest?.('[contenteditable="true"]');
  }
  function findScrollableAncestor(startNode, dy = 1, dx = 0) {
    let el = startNode && startNode.nodeType === 1 ? startNode : startNode?.parentElement;
    while (el && el !== document.documentElement && el !== document.body) {
      const style = window.getComputedStyle(el);
      const canScrollY = dy !== 0 && (style.overflowY === "auto" || style.overflowY === "scroll" || style.overflowY === "overlay") && el.scrollHeight > el.clientHeight + 1;
      const canScrollX = dx !== 0 && (style.overflowX === "auto" || style.overflowX === "scroll" || style.overflowX === "overlay") && el.scrollWidth > el.clientWidth + 1;
      if (canScrollY || canScrollX) {
        return el;
      }
      el = el.parentElement;
    }
    return null;
  }
  function focusScrollerSilently(scroller) {
    if (!scroller || scroller === document.activeElement) return;
    if (!scroller.hasAttribute("tabindex")) {
      scroller.setAttribute("tabindex", "-1");
    }
    scroller.setAttribute("data-pointer-scroll-focus", "true");
    try {
      scroller.focus({ preventScroll: true });
    } catch (_) {
    }
  }
  function normalizeWheelDelta(delta, deltaMode, pageSize) {
    if (deltaMode === 1) return delta * 32;
    if (deltaMode === 2) return delta * pageSize;
    return delta;
  }
  var pointerScrollInitialized = false;
  function initPointerScroll() {
    if (pointerScrollInitialized) return;
    pointerScrollInitialized = true;
    let lastPointerX = null;
    let lastPointerY = null;
    let lastSyncedScroller = null;
    const syncFocusToHoveredScroller = (x, y) => {
      const active = document.activeElement;
      if (isTextInputOrEditor(active)) return;
      const hoveredEl = document.elementFromPoint(x, y);
      if (!hoveredEl) return;
      const hoveredScroller = findScrollableAncestor(hoveredEl, 1, 1);
      if (!hoveredScroller) return;
      if (hoveredScroller === lastSyncedScroller && hoveredScroller === active) return;
      if (active && hoveredScroller.contains(active) && active !== document.body) {
        lastSyncedScroller = hoveredScroller;
        return;
      }
      lastSyncedScroller = hoveredScroller;
      focusScrollerSilently(hoveredScroller);
    };
    const trackPointer = (e) => {
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      syncFocusToHoveredScroller(e.clientX, e.clientY);
    };
    document.addEventListener("pointermove", trackPointer, { passive: true, capture: true });
    document.addEventListener("mousemove", trackPointer, { passive: true, capture: true });
    document.addEventListener(
      "click",
      () => {
        requestAnimationFrame(() => {
          if (lastPointerX !== null && lastPointerY !== null) {
            syncFocusToHoveredScroller(lastPointerX, lastPointerY);
          }
        });
      },
      { passive: true, capture: true }
    );
    window.addEventListener(
      "wheel",
      (e) => {
        if (e.defaultPrevented || e.ctrlKey) return;
        if (e.deltaY === 0 && e.deltaX === 0) return;
        const x = lastPointerX !== null ? lastPointerX : e.clientX;
        const y = lastPointerY !== null ? lastPointerY : e.clientY;
        if (typeof x !== "number" || typeof y !== "number") return;
        const hoveredEl = document.elementFromPoint(x, y);
        if (!hoveredEl) return;
        const hoveredScroller = findScrollableAncestor(hoveredEl, e.deltaY, e.deltaX);
        if (!hoveredScroller) return;
        const targetScroller = findScrollableAncestor(e.target, e.deltaY, e.deltaX);
        if (hoveredScroller === targetScroller) return;
        const dy = normalizeWheelDelta(e.deltaY, e.deltaMode, hoveredScroller.clientHeight || 400);
        const dx = normalizeWheelDelta(e.deltaX, e.deltaMode, hoveredScroller.clientWidth || 400);
        e.preventDefault();
        hoveredScroller.scrollBy({ top: dy, left: dx, behavior: "instant" });
      },
      { passive: false, capture: true }
    );
  }

  // src/js/shared/platform.js
  function detectInitialPlatform() {
    const ua = (navigator.userAgent || "").toLowerCase();
    const plat = (navigator.platform || "").toLowerCase();
    if (plat.includes("win") || ua.includes("windows")) {
      return {
        os: "windows",
        superKeyLabel: "Win",
        altKeyLabel: "Alt",
        primaryModLabel: "Ctrl",
        primaryModSymbol: "Ctrl+",
        pathSep: "\\",
        sampleSyncDir: "C:\\Users\\You\\Documents\\CarrotNotes",
        dataDir: "%APPDATA%\\com.shakerbr.carrotnotes"
      };
    }
    if (plat.includes("mac") || ua.includes("macintosh") || ua.includes("mac os")) {
      return {
        os: "macos",
        superKeyLabel: "Cmd",
        altKeyLabel: "Option",
        primaryModLabel: "Cmd",
        primaryModSymbol: "\u2318",
        pathSep: "/",
        sampleSyncDir: "~/Documents/CarrotNotes",
        dataDir: "~/Library/Application Support/com.shakerbr.carrotnotes"
      };
    }
    return {
      os: "linux",
      superKeyLabel: "Super",
      altKeyLabel: "Alt",
      primaryModLabel: "Ctrl",
      primaryModSymbol: "Ctrl+",
      pathSep: "/",
      sampleSyncDir: "~/Documents/CarrotNotes",
      dataDir: "~/.config/com.shakerbr.carrotnotes"
    };
  }
  var platformInfo = detectInitialPlatform();
  function getPlatformInfo() {
    return platformInfo;
  }
  async function hydratePlatformInfo(invoke2) {
    if (!invoke2) return platformInfo;
    try {
      const info = await invoke2("get_platform_info");
      if (info && typeof info === "object") {
        platformInfo = { ...platformInfo, ...info };
      }
    } catch (_) {
    }
    return platformInfo;
  }
  function formatShortcutForDisplay(combo) {
    if (!combo) return "";
    const info = platformInfo;
    return String(combo).split("+").map((part) => {
      const p = part.trim();
      if (p === "Super" || p === "Meta" || p === "Cmd" || p === "Command") {
        return info.superKeyLabel;
      }
      if (p === "Alt") {
        return info.altKeyLabel;
      }
      return p;
    }).join("+");
  }
  function formatInAppShortcut(label) {
    if (!label || platformInfo.os !== "macos") return label;
    return String(label).replace(/\bCtrl\+/g, "\u2318");
  }
  function applyPlatformLabelsToDOM() {
    const info = platformInfo;
    const searchInput = document.getElementById("notes-search-input");
    if (searchInput) {
      searchInput.placeholder = `Search notes\u2026 (${formatInAppShortcut("Ctrl+F")})`;
    }
    const syncDirLabel = document.getElementById("local-sync-dir-label");
    if (syncDirLabel) {
      syncDirLabel.textContent = `SYNC DIRECTORY PATH (e.g. ${info.sampleSyncDir})`;
    }
    const syncDirInput = document.getElementById("local-sync-dir");
    if (syncDirInput) {
      syncDirInput.placeholder = info.sampleSyncDir;
    }
    const modPillsWrap = document.getElementById("shortcut-mod-pills");
    if (modPillsWrap) {
      modPillsWrap.title = `Toggle modifiers (helpful when OS intercepts ${info.superKeyLabel} key)`;
    }
    const superPill = document.querySelector('#shortcut-mod-pills .shortcut-mod-pill[data-mod="Super"]');
    if (superPill) {
      superPill.textContent = info.superKeyLabel;
    }
    const altPill = document.querySelector('#shortcut-mod-pills .shortcut-mod-pill[data-mod="Alt"]');
    if (altPill) {
      altPill.textContent = info.altKeyLabel;
    }
    const resetBtn = document.getElementById("global-shortcut-reset");
    if (resetBtn) {
      resetBtn.title = `Reset to default (${formatShortcutForDisplay("Alt+Shift+N")})`;
    }
    const recorder = document.getElementById("global-shortcut-recorder");
    if (recorder && !recorder.classList.contains("recording")) {
      const raw = recorder.dataset.shortcut || "Alt+Shift+N";
      recorder.textContent = formatShortcutForDisplay(raw);
    }
    const aboutDataDir = document.getElementById("about-data-dir");
    if (aboutDataDir && (!aboutDataDir.dataset.hydrated || aboutDataDir.dataset.hydrated !== "true")) {
      aboutDataDir.textContent = info.dataDir;
    }
    if (info.os === "macos") {
      document.querySelectorAll(".shortcut, .note-ctx-shortcut").forEach((el) => {
        el.textContent = formatInAppShortcut(el.textContent);
      });
      document.querySelectorAll('[title*="Ctrl+"]').forEach((el) => {
        el.title = formatInAppShortcut(el.title);
      });
    }
  }

  // src/js/dashboard/theme.js
  var themeMediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
  function normalizeThemeSetting(theme) {
    if (theme === "dark" || theme === "light" || theme === "system") return theme;
    return "system";
  }
  function resolveEffectiveTheme(theme) {
    const mode = normalizeThemeSetting(theme ?? state.settings.theme);
    if (mode === "system") {
      return themeMediaQuery.matches ? "dark" : "light";
    }
    return mode;
  }
  function applyDashboardTheme(themeSetting) {
    document.body.classList.toggle("dark-mode", resolveEffectiveTheme(themeSetting) === "dark");
  }
  function updateThemeSegmentedUI() {
    const mode = normalizeThemeSetting(state.settings.theme);
    const container = document.getElementById("theme-mode-segmented");
    if (!container) return;
    container.dataset.theme = mode;
    container.querySelectorAll(".theme-segment").forEach((btn) => {
      const active = btn.dataset.theme === mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-checked", active ? "true" : "false");
    });
  }
  function setupThemeSystemListener() {
    const onSystemThemeChange = () => {
      if (normalizeThemeSetting(state.settings.theme) === "system") {
        applyDashboardTheme("system");
      }
    };
    if (themeMediaQuery.addEventListener) {
      themeMediaQuery.addEventListener("change", onSystemThemeChange);
    } else {
      themeMediaQuery.addListener(onSystemThemeChange);
    }
  }

  // src/js/dashboard/dialogs.js
  function resetCustomDialogInput() {
    const inputWrap = document.getElementById("custom-dialog-input-wrap");
    const input = document.getElementById("custom-dialog-input");
    const okBtn = document.getElementById("custom-dialog-ok");
    if (inputWrap) inputWrap.classList.remove("show");
    if (input) {
      input.value = "";
      input.oninput = null;
      input.onkeydown = null;
    }
    if (okBtn) {
      okBtn.className = "btn-dialog-primary";
      okBtn.textContent = "OK";
      okBtn.disabled = false;
    }
  }
  function showCustomAlert(message, title = "Alert") {
    return new Promise((resolve) => {
      const overlay = document.getElementById("custom-dialog-overlay");
      const titleEl = document.getElementById("custom-dialog-title");
      const msgEl = document.getElementById("custom-dialog-message");
      const okBtn = document.getElementById("custom-dialog-ok");
      const cancelBtn = document.getElementById("custom-dialog-cancel");
      resetCustomDialogInput();
      titleEl.innerText = title;
      msgEl.innerText = message;
      cancelBtn.style.display = "none";
      overlay.style.display = "flex";
      const onOk = () => {
        okBtn.removeEventListener("click", onOk);
        overlay.style.display = "none";
        resetCustomDialogInput();
        resolve();
      };
      okBtn.addEventListener("click", onOk);
    });
  }
  function showCustomConfirm(message, title = "Confirm") {
    return new Promise((resolve) => {
      const overlay = document.getElementById("custom-dialog-overlay");
      const titleEl = document.getElementById("custom-dialog-title");
      const msgEl = document.getElementById("custom-dialog-message");
      const okBtn = document.getElementById("custom-dialog-ok");
      const cancelBtn = document.getElementById("custom-dialog-cancel");
      resetCustomDialogInput();
      titleEl.innerText = title;
      msgEl.innerText = message;
      cancelBtn.style.display = "inline-block";
      overlay.style.display = "flex";
      const onOk = () => {
        okBtn.removeEventListener("click", onOk);
        cancelBtn.removeEventListener("click", onCancel);
        overlay.style.display = "none";
        resetCustomDialogInput();
        resolve(true);
      };
      const onCancel = () => {
        okBtn.removeEventListener("click", onOk);
        cancelBtn.removeEventListener("click", onCancel);
        overlay.style.display = "none";
        resetCustomDialogInput();
        resolve(false);
      };
      okBtn.addEventListener("click", onOk);
      cancelBtn.addEventListener("click", onCancel);
    });
  }
  function showTypedConfirm(message, title, requiredWord) {
    return new Promise((resolve) => {
      const overlay = document.getElementById("custom-dialog-overlay");
      const titleEl = document.getElementById("custom-dialog-title");
      const msgEl = document.getElementById("custom-dialog-message");
      const okBtn = document.getElementById("custom-dialog-ok");
      const cancelBtn = document.getElementById("custom-dialog-cancel");
      const inputWrap = document.getElementById("custom-dialog-input-wrap");
      const inputLabel = document.getElementById("custom-dialog-input-label");
      const input = document.getElementById("custom-dialog-input");
      resetCustomDialogInput();
      titleEl.innerText = title;
      msgEl.innerText = message;
      cancelBtn.style.display = "inline-block";
      inputWrap.classList.add("show");
      inputLabel.textContent = `Type "${requiredWord}" to confirm`;
      input.value = "";
      okBtn.textContent = "Confirm";
      okBtn.className = "btn-dialog-danger";
      okBtn.disabled = true;
      overlay.style.display = "flex";
      const cleanup = () => {
        okBtn.removeEventListener("click", onOk);
        cancelBtn.removeEventListener("click", onCancel);
        input.removeEventListener("input", checkInput);
        input.removeEventListener("keydown", onKeydown);
        overlay.style.display = "none";
        resetCustomDialogInput();
      };
      const checkInput = () => {
        okBtn.disabled = input.value.trim() !== requiredWord;
      };
      const onKeydown = (e) => {
        if (e.key === "Enter" && !okBtn.disabled) {
          e.preventDefault();
          onOk();
        } else if (e.key === "Escape") {
          e.preventDefault();
          onCancel();
        }
      };
      const onOk = () => {
        if (input.value.trim() !== requiredWord) return;
        cleanup();
        resolve(true);
      };
      const onCancel = () => {
        cleanup();
        resolve(false);
      };
      input.addEventListener("input", checkInput);
      input.addEventListener("keydown", onKeydown);
      okBtn.addEventListener("click", onOk);
      cancelBtn.addEventListener("click", onCancel);
      setTimeout(() => input.focus(), 0);
    });
  }
  var customSelectDocListenerAttached = false;
  function initCustomSelects() {
    if (!customSelectDocListenerAttached) {
      customSelectDocListenerAttached = true;
      document.addEventListener("click", () => {
        document.querySelectorAll(".custom-select-options.show").forEach((el) => el.classList.remove("show"));
        document.querySelectorAll(".custom-select-container.active").forEach((el) => el.classList.remove("active"));
      });
    }
    const selects = document.querySelectorAll(".form-group select");
    selects.forEach((select) => {
      let container = select.nextElementSibling;
      if (!container || !container.classList.contains("custom-select-container")) {
        container = document.createElement("div");
        container.className = "custom-select-container";
        select.parentNode.insertBefore(container, select.nextSibling);
      }
      container.innerHTML = "";
      const trigger = document.createElement("div");
      trigger.className = "custom-select-trigger";
      const selectedOpt = select.options[select.selectedIndex];
      trigger.textContent = selectedOpt ? selectedOpt.textContent : "";
      if (selectedOpt && selectedOpt.disabled) {
        trigger.classList.add("is-placeholder");
      }
      const optionsList = document.createElement("div");
      optionsList.className = "custom-select-options";
      Array.from(select.options).forEach((opt) => {
        const customOpt = document.createElement("div");
        customOpt.className = "custom-select-option";
        if (opt.disabled) {
          customOpt.classList.add("disabled");
          customOpt.setAttribute("aria-disabled", "true");
        }
        if (opt.value === select.value && !opt.disabled) {
          customOpt.classList.add("selected");
        }
        customOpt.textContent = opt.textContent;
        customOpt.setAttribute("data-value", opt.value);
        customOpt.addEventListener("click", (e) => {
          e.stopPropagation();
          if (select.disabled || opt.disabled) return;
          select.value = opt.value;
          trigger.textContent = opt.textContent;
          trigger.classList.remove("is-placeholder");
          optionsList.querySelectorAll(".custom-select-option").forEach((el) => {
            el.classList.toggle("selected", el === customOpt);
          });
          optionsList.classList.remove("show");
          container.classList.remove("active");
          select.dispatchEvent(new Event("change", { bubbles: true }));
        });
        optionsList.appendChild(customOpt);
      });
      trigger.addEventListener("click", (e) => {
        e.stopPropagation();
        if (select.disabled) return;
        const isShow = optionsList.classList.contains("show");
        document.querySelectorAll(".custom-select-options").forEach((el) => {
          if (el !== optionsList) el.classList.remove("show");
        });
        document.querySelectorAll(".custom-select-container").forEach((el) => {
          if (el !== container) el.classList.remove("active");
        });
        if (!isShow) {
          optionsList.classList.add("show");
          container.classList.add("active");
        } else {
          optionsList.classList.remove("show");
          container.classList.remove("active");
        }
      });
      container.appendChild(trigger);
      container.appendChild(optionsList);
      if (select.disabled) {
        container.classList.add("disabled");
      } else {
        container.classList.remove("disabled");
      }
    });
  }

  // src/js/dashboard/shortcuts.js
  var SHORTCUT_MOD_ORDER = ["Ctrl", "Alt", "Shift", "Super"];
  function mapKeyboardEventToShortcutKey(e) {
    const code = e.code || "";
    if (/^Key[A-Z]$/.test(code)) return code.slice(3);
    if (/^Digit[0-9]$/.test(code)) return code.slice(5);
    if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code;
    const directMap = {
      Space: "Space",
      Enter: "Enter",
      Tab: "Tab",
      Backspace: "Backspace",
      Delete: "Delete",
      Insert: "Insert",
      Home: "Home",
      End: "End",
      PageUp: "PageUp",
      PageDown: "PageDown",
      ArrowUp: "ArrowUp",
      ArrowDown: "ArrowDown",
      ArrowLeft: "ArrowLeft",
      ArrowRight: "ArrowRight",
      Minus: "Minus",
      Equal: "Equal",
      BracketLeft: "BracketLeft",
      BracketRight: "BracketRight",
      Backslash: "Backslash",
      Semicolon: "Semicolon",
      Quote: "Quote",
      Backquote: "Backquote",
      Comma: "Comma",
      Period: "Period",
      Slash: "Slash"
    };
    return directMap[code] || null;
  }
  function parseShortcutParts(combo) {
    const parts = String(combo || "Alt+Shift+N").split("+").map((p) => p.trim()).filter(Boolean);
    const mods = /* @__PURE__ */ new Set();
    let key = "N";
    parts.forEach((p) => {
      if (p === "Control" || p === "Ctrl") mods.add("Ctrl");
      else if (p === "Alt") mods.add("Alt");
      else if (p === "Shift") mods.add("Shift");
      else if (p === "Super" || p === "Meta" || p === "Cmd" || p === "Command") mods.add("Super");
      else key = p;
    });
    return { mods, key };
  }
  function formatShortcutCombo(modsSet, key) {
    const ordered = SHORTCUT_MOD_ORDER.filter((m) => modsSet.has(m));
    return [...ordered, key].join("+");
  }
  function syncShortcutModPills(combo) {
    const { mods } = parseShortcutParts(combo);
    document.querySelectorAll("#shortcut-mod-pills .shortcut-mod-pill").forEach((pill) => {
      pill.classList.toggle("active", mods.has(pill.dataset.mod));
    });
  }
  async function updateGlobalShortcutSetting() {
    const gsToggle = document.getElementById("global-shortcut-toggle");
    const gsRecorder = document.getElementById("global-shortcut-recorder");
    const gsAction = document.getElementById("global-shortcut-action");
    const gsConfig = document.getElementById("global-shortcut-config");
    const gsStatus = document.getElementById("global-shortcut-status");
    if (!gsToggle || !gsRecorder || !gsAction) return;
    const enabled = gsToggle.checked;
    const shortcut = gsRecorder.dataset.shortcut || "Alt+Shift+N";
    const action = gsAction.value;
    if (gsConfig) gsConfig.style.display = enabled ? "flex" : "none";
    if (invoke) {
      try {
        await invoke("apply_global_shortcut", { enabled, shortcut, action });
        if (gsStatus) {
          gsStatus.textContent = "";
          gsStatus.className = "global-shortcut-status";
        }
      } catch (e) {
        console.error("Failed to apply global shortcut:", e);
        if (gsStatus) {
          gsStatus.textContent = String(e);
          gsStatus.className = "global-shortcut-status error";
        }
      }
    }
    saveSettings();
  }
  function initGlobalShortcutRecorder() {
    const recorder = document.getElementById("global-shortcut-recorder");
    const resetBtn = document.getElementById("global-shortcut-reset");
    const statusEl = document.getElementById("global-shortcut-status");
    const modPills = document.querySelectorAll("#shortcut-mod-pills .shortcut-mod-pill");
    if (!recorder) return;
    let isRecording = false;
    let superHeld = false;
    const applyCombo = (combo) => {
      recorder.dataset.shortcut = combo;
      recorder.textContent = formatShortcutForDisplay(combo);
      syncShortcutModPills(combo);
      updateGlobalShortcutSetting();
    };
    const stopRecording = (restoreLabel = true) => {
      isRecording = false;
      superHeld = false;
      recorder.classList.remove("recording");
      if (restoreLabel) {
        recorder.textContent = formatShortcutForDisplay(recorder.dataset.shortcut || "Alt+Shift+N");
      }
      if (statusEl && !statusEl.classList.contains("error")) {
        statusEl.textContent = "";
      }
    };
    syncShortcutModPills(recorder.dataset.shortcut || "Alt+Shift+N");
    modPills.forEach((pill) => {
      pill.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const mod = pill.dataset.mod;
        const current = parseShortcutParts(recorder.dataset.shortcut || "Alt+Shift+N");
        if (current.mods.has(mod)) {
          if (current.mods.size <= 1) {
            if (statusEl) {
              statusEl.textContent = "At least one modifier is required";
              statusEl.className = "global-shortcut-status error";
            }
            return;
          }
          current.mods.delete(mod);
        } else {
          current.mods.add(mod);
        }
        const combo = formatShortcutCombo(current.mods, current.key);
        if (isRecording) {
          recorder.dataset.shortcut = combo;
          syncShortcutModPills(combo);
          const modPreview = formatShortcutForDisplay(
            SHORTCUT_MOD_ORDER.filter((m) => current.mods.has(m)).join("+")
          );
          recorder.textContent = `${modPreview}+\u2026`;
        } else {
          applyCombo(combo);
        }
      });
    });
    recorder.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (isRecording) {
        stopRecording(true);
        return;
      }
      isRecording = true;
      recorder.classList.add("recording");
      recorder.textContent = "Press shortcut\u2026";
      if (statusEl) {
        const { superKeyLabel } = getPlatformInfo();
        statusEl.textContent = `Press keys (or toggle ${superKeyLabel} pill + press a key; Esc cancels)`;
        statusEl.className = "global-shortcut-status";
      }
    });
    document.addEventListener("keyup", (e) => {
      if (e.code === "MetaLeft" || e.code === "MetaRight" || e.key === "Meta" || e.key === "Super" || e.key === "OS") {
        superHeld = false;
      }
    }, true);
    document.addEventListener("keydown", (e) => {
      if (!isRecording) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        stopRecording(true);
        if (statusEl) statusEl.textContent = "";
        return;
      }
      if (e.code === "MetaLeft" || e.code === "MetaRight" || e.key === "Meta" || e.key === "Super" || e.key === "OS") {
        superHeld = true;
        return;
      }
      if (["Control", "Alt", "Shift"].includes(e.key)) {
        return;
      }
      const keyName = mapKeyboardEventToShortcutKey(e);
      if (!keyName) {
        if (statusEl) {
          statusEl.textContent = `Unsupported key: ${e.code || e.key}`;
          statusEl.className = "global-shortcut-status error";
        }
        return;
      }
      const mods = /* @__PURE__ */ new Set();
      if (e.ctrlKey || e.getModifierState && e.getModifierState("Control")) mods.add("Ctrl");
      if (e.altKey || e.getModifierState && e.getModifierState("Alt")) mods.add("Alt");
      if (e.shiftKey || e.getModifierState && e.getModifierState("Shift")) mods.add("Shift");
      if (superHeld || e.metaKey || e.getModifierState && (e.getModifierState("Meta") || e.getModifierState("Super") || e.getModifierState("OS"))) {
        mods.add("Super");
      }
      if (mods.size === 0) {
        modPills.forEach((pill) => {
          if (pill.classList.contains("active")) mods.add(pill.dataset.mod);
        });
      }
      if (mods.size === 0) {
        if (statusEl) {
          const { altKeyLabel, superKeyLabel } = getPlatformInfo();
          statusEl.textContent = `Include at least one modifier (Ctrl, ${altKeyLabel}, Shift, or ${superKeyLabel})`;
          statusEl.className = "global-shortcut-status error";
        }
        return;
      }
      const combo = formatShortcutCombo(mods, keyName);
      stopRecording(false);
      applyCombo(combo);
    }, true);
    document.addEventListener("click", (e) => {
      if (isRecording && e.target !== recorder && !e.target.closest("#shortcut-mod-pills")) {
        stopRecording(true);
      }
    });
    resetBtn?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      stopRecording(false);
      applyCombo("Alt+Shift+N");
    });
  }

  // src/js/dashboard/notes.js
  var cardImageCache = /* @__PURE__ */ new Map();
  function highlightSearchTerms(escapedText, terms) {
    if (!terms || terms.length === 0) return escapedText;
    const escapedPatterns = terms.map((t) => escapeHtml(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const regex = new RegExp(`(${escapedPatterns.join("|")})`, "gi");
    return escapedText.replace(regex, '<mark class="search-highlight">$1</mark>');
  }
  function highlightSearchTermsInElement(rootEl, terms) {
    if (!rootEl || !terms || terms.length === 0) return;
    const escapedPatterns = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const regex = new RegExp(`(${escapedPatterns.join("|")})`, "gi");
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    let node;
    while (node = walker.nextNode()) {
      if (node.nodeValue && regex.test(node.nodeValue)) {
        textNodes.push(node);
      }
      regex.lastIndex = 0;
    }
    for (const textNode of textNodes) {
      const frag = document.createDocumentFragment();
      const parts = textNode.nodeValue.split(regex);
      for (let i = 0; i < parts.length; i++) {
        if (!parts[i]) continue;
        if (i % 2 === 1) {
          const mark = document.createElement("mark");
          mark.className = "search-highlight";
          mark.textContent = parts[i];
          frag.appendChild(mark);
        } else {
          frag.appendChild(document.createTextNode(parts[i]));
        }
      }
      textNode.parentNode?.replaceChild(frag, textNode);
    }
  }
  function applyCardTypography(el, note) {
    if (!el) return;
    const family = note && note.fontFamily || state.settings?.defaultFont?.family || "Caveat";
    if (family === "Caveat") {
      el.style.fontFamily = "var(--font-hand)";
      el.style.fontSize = "16px";
      el.style.lineHeight = "1.38";
    } else if (family === "Inter") {
      el.style.fontFamily = "var(--font-ui)";
      el.style.fontSize = "13px";
      el.style.lineHeight = "1.45";
    } else if (family === "Roboto") {
      el.style.fontFamily = "'Roboto', sans-serif";
      el.style.fontSize = "13px";
      el.style.lineHeight = "1.45";
    } else if (family === "Courier Prime") {
      el.style.fontFamily = "'Courier Prime', monospace";
      el.style.fontSize = "12.5px";
      el.style.lineHeight = "1.45";
    } else {
      el.style.fontFamily = `'${family.replace(/'/g, "\\'")}', sans-serif`;
      el.style.fontSize = "13px";
      el.style.lineHeight = "1.45";
    }
  }
  function renderCardBodyHtml(content) {
    if (!content || !content.trim()) {
      return '<span class="preview-empty-text">Empty note...</span>';
    }
    if (window.CarrotMarkdown && typeof window.CarrotMarkdown.renderCardPreviewHtml === "function") {
      const html = window.CarrotMarkdown.renderCardPreviewHtml(content);
      if (html) return html;
    }
    return escapeHtml(content).replace(/\r?\n/g, "<br>");
  }
  function hydrateCardImages(cardEl, noteId) {
    if (!invoke || !cardEl || !noteId) return;
    const imgs = cardEl.querySelectorAll("img[data-carrot-img]");
    imgs.forEach((img) => {
      const rawRef = img.getAttribute("data-carrot-img") || "";
      const filename = rawRef.replace(/^(\.\/)?images\//, "").trim();
      if (!filename) {
        img.remove();
        return;
      }
      const cacheKey = `${noteId}:${filename}`;
      if (cardImageCache.has(cacheKey)) {
        img.src = cardImageCache.get(cacheKey);
        img.classList.remove("pending");
        return;
      }
      invoke("read_note_attachment", { noteId, filename }).then((dataUrl) => {
        if (typeof dataUrl === "string" && dataUrl.startsWith("data:")) {
          cardImageCache.set(cacheKey, dataUrl);
          img.src = dataUrl;
          img.classList.remove("pending");
        } else {
          img.remove();
        }
      }).catch(() => {
        img.remove();
      });
    });
  }
  function formatShortReminder(ts) {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return "";
    const now = /* @__PURE__ */ new Date();
    const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    const timeStr = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    if (sameDay) return timeStr;
    return `${d.toLocaleDateString([], { month: "short", day: "numeric" })} ${timeStr}`;
  }
  function renderTagFilterBar() {
    const bar = document.getElementById("notes-tag-filter-bar");
    if (!bar) return;
    const tagCounts = /* @__PURE__ */ new Map();
    for (const n of state.notes) {
      if (Boolean(n.archived) !== Boolean(state.showArchived)) continue;
      if (!Array.isArray(n.tags)) continue;
      for (const raw of n.tags) {
        const t = String(raw || "").trim().toLowerCase();
        if (!t) continue;
        tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
      }
    }
    if (tagCounts.size === 0) {
      state.activeTagFilter = null;
      bar.style.display = "none";
      bar.innerHTML = "";
      return;
    }
    if (state.activeTagFilter && !tagCounts.has(state.activeTagFilter)) {
      state.activeTagFilter = null;
    }
    const sortedTags = Array.from(tagCounts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    bar.innerHTML = "";
    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.className = `tag-filter-pill${state.activeTagFilter === null ? " active" : ""}`;
    allBtn.textContent = "All";
    allBtn.addEventListener("click", () => {
      state.activeTagFilter = null;
      renderNotesList();
    });
    bar.appendChild(allBtn);
    for (const [tag, count] of sortedTags) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `tag-filter-pill${state.activeTagFilter === tag ? " active" : ""}`;
      btn.textContent = `#${tag}`;
      btn.title = `${count} note${count === 1 ? "" : "s"}`;
      btn.addEventListener("click", () => {
        state.activeTagFilter = state.activeTagFilter === tag ? null : tag;
        renderNotesList();
      });
      bar.appendChild(btn);
    }
    bar.style.display = "flex";
  }
  function renderNotesList() {
    const pinnedListEl = document.getElementById("pinned-notes-list");
    const recentListEl = document.getElementById("notes-list");
    const pinnedSection = document.getElementById("pinned-section");
    const recentSection = document.getElementById("recent-section");
    const emptyState = document.getElementById("empty-state");
    const searchEmptyState = document.getElementById("search-empty-state");
    const searchEmptySubtitle = document.getElementById("search-empty-subtitle");
    const statsBar = document.getElementById("notes-stats-bar");
    const toolbar = document.getElementById("notes-toolbar");
    const pinnedCountBadge = document.getElementById("pinned-count-badge");
    const recentCountBadge = document.getElementById("recent-count-badge");
    pinnedListEl.innerHTML = "";
    recentListEl.innerHTML = "";
    if (state.notes.length === 0) {
      pinnedSection.style.display = "none";
      if (recentSection) recentSection.style.display = "none";
      if (searchEmptyState) searchEmptyState.style.display = "none";
      if (toolbar) toolbar.style.display = "none";
      emptyState.style.display = "flex";
      return;
    }
    emptyState.style.display = "none";
    if (toolbar) toolbar.style.display = "flex";
    renderTagFilterBar();
    const query = state.currentSearchQuery.trim();
    const terms = query ? query.toLowerCase().split(/\s+/).filter(Boolean) : [];
    const activeTag = state.activeTagFilter;
    const archivedCount = state.notes.filter((n) => !!n.archived).length;
    if (state.showArchived && archivedCount === 0) {
      state.showArchived = false;
    }
    const viewNotes = state.showArchived ? state.notes.filter((n) => !!n.archived) : state.notes.filter((n) => !n.archived);
    const isFiltered = terms.length > 0 || activeTag !== null;
    const filteredNotes = isFiltered ? viewNotes.filter((n) => {
      if (activeTag) {
        const noteTags = Array.isArray(n.tags) ? n.tags.map((t) => String(t).trim().toLowerCase()) : [];
        if (!noteTags.includes(activeTag)) return false;
      }
      if (terms.length > 0) {
        const tagsText = Array.isArray(n.tags) ? n.tags.map((t) => `#${t}`).join(" ") : "";
        const haystack = `${n.title || "Untitled Note"}
${n.content || ""}
${tagsText}`.toLowerCase();
        return terms.every((term) => haystack.includes(term));
      }
      return true;
    }) : viewNotes;
    if (statsBar) {
      const floatingCount = viewNotes.filter((n) => n.isOpen).length;
      const pinnedTotal = viewNotes.filter((n) => n.pinned).length;
      const pills = [];
      const archiveIconSvg = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="21 8 21 21 3 21 3 8"></polyline><rect x="1" y="3" width="22" height="5"></rect><line x1="10" y1="12" x2="14" y2="12"></line></svg>';
      if (state.showArchived) {
        pills.push(`<span class="notes-stat-pill">${filteredNotes.length} archived</span>`);
        pills.push(`<button type="button" id="archive-filter-pill" class="archive-view-btn active" title="Return to active notes">\u2190 Active (${state.notes.length - archivedCount})</button>`);
      } else if (isFiltered) {
        pills.push(`<span class="notes-stat-pill accent">${filteredNotes.length} of ${viewNotes.length} match${filteredNotes.length === 1 ? "" : "es"}</span>`);
      } else {
        pills.push(`<span class="notes-stat-pill">${viewNotes.length} ${viewNotes.length === 1 ? "note" : "notes"}</span>`);
        if (floatingCount > 0) {
          pills.push(`<span class="notes-stat-pill accent">${floatingCount} floating</span>`);
        }
        if (pinnedTotal > 0) {
          pills.push(`<span class="notes-stat-pill">${pinnedTotal} pinned</span>`);
        }
      }
      if (!state.showArchived && archivedCount > 0) {
        pills.push(`<button type="button" id="archive-filter-pill" class="archive-view-btn" title="View archived notes">${archiveIconSvg}<span>Archive (${archivedCount})</span></button>`);
      }
      statsBar.innerHTML = pills.join("");
      statsBar.style.display = "flex";
      document.getElementById("archive-filter-pill")?.addEventListener("click", () => {
        state.showArchived = !state.showArchived;
        state.activeTagFilter = null;
        renderNotesList();
      });
    }
    if (filteredNotes.length === 0) {
      pinnedSection.style.display = "none";
      if (recentSection) recentSection.style.display = "none";
      if (searchEmptySubtitle) {
        if (activeTag && query) {
          searchEmptySubtitle.textContent = `No notes in #${activeTag} matching "${query}".`;
        } else if (activeTag) {
          searchEmptySubtitle.textContent = `No notes tagged #${activeTag}.`;
        } else if (query) {
          searchEmptySubtitle.textContent = `No notes matching "${query}".`;
        } else if (!state.showArchived && archivedCount > 0) {
          searchEmptySubtitle.textContent = `All ${archivedCount} note${archivedCount === 1 ? " is" : "s are"} archived. Click "${archivedCount} archived" above to view them.`;
        } else {
          searchEmptySubtitle.textContent = "No notes to display.";
        }
      }
      if (searchEmptyState) searchEmptyState.style.display = "flex";
      return;
    }
    if (searchEmptyState) searchEmptyState.style.display = "none";
    const pinnedNotes = filteredNotes.filter((n) => n.pinned);
    const recentNotes = filteredNotes.filter((n) => !n.pinned);
    const sortedPinned = [...pinnedNotes].reverse();
    const sortedRecent = [...recentNotes].reverse();
    if (pinnedCountBadge) pinnedCountBadge.textContent = String(sortedPinned.length);
    if (recentCountBadge) recentCountBadge.textContent = String(sortedRecent.length);
    pinnedSection.style.display = sortedPinned.length > 0 ? "block" : "none";
    if (recentSection) {
      recentSection.style.display = sortedRecent.length > 0 ? "block" : "none";
    }
    const renderNoteCard = (note, container) => {
      const previewCard = document.createElement("div");
      previewCard.className = "note-card-preview";
      const colorObj = state.settings.colors.find((c) => c.id === note.theme) || { id: note.theme, isBuiltIn: true };
      let noteAreaClass = "preview-note-area";
      let noteAreaStyle = "";
      if (colorObj.isBuiltIn) {
        const themeId = colorObj.id || "theme-orange";
        previewCard.classList.add(themeId);
        noteAreaClass += ` ${themeId}`;
      } else {
        noteAreaStyle = `background-color:${colorObj.bg};color:${colorObj.text};`;
        previewCard.style.borderLeftColor = colorObj.dot || colorObj.bg;
      }
      const isOpen = note.isOpen || false;
      const textContent = renderCardBodyHtml(note.content);
      const statusLabel = note.archived ? "Archived" : isOpen ? "Floating" : "Saved";
      const statusClass = note.archived ? "archived" : isOpen ? "active" : "archived";
      const statusHtml = `<span class="status-badge ${statusClass}">${statusLabel}</span>`;
      const tempHtml = note.isTemporary ? '<span class="status-badge" style="background:#ff7a00; color:white; margin-left:4px;">Temporary</span>' : "";
      let reminderHtml = "";
      const remList = Array.isArray(note.reminders) ? note.reminders.filter((r) => r && typeof r.at === "number").sort((a, b) => a.at - b.at) : typeof note.reminderAt === "number" ? [{ id: "rem_legacy", at: note.reminderAt, fired: Boolean(note.reminderFired) }] : [];
      if (remList.length > 0) {
        const now = Date.now();
        const upcoming = remList.find((r) => !r.fired && r.at > now);
        const primary = upcoming || remList[remList.length - 1];
        const isOverdue = !upcoming && (Boolean(primary.fired) || primary.at <= now);
        const label = formatShortReminder(primary.at);
        const extraCount = remList.length > 1 ? ` +${remList.length - 1}` : "";
        const clearBtnHtml = isOverdue ? `<button type="button" class="reminder-badge-clear no-drag" data-action="clear-reminder" title="Clear outdated reminder${remList.length > 1 ? "s" : ""}" aria-label="Clear outdated reminder"><svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>` : "";
        reminderHtml = `<span class="status-badge reminder${isOverdue ? " overdue" : ""}" title="${isOverdue ? "Outdated reminder" : "Reminder"}: ${escapeHtml(label)}${extraCount}"><svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg><span class="reminder-badge-text">${escapeHtml(label)}${escapeHtml(extraCount)}</span>${clearBtnHtml}</span>`;
      }
      const noteTitle = highlightSearchTerms(escapeHtml(note.title || "Untitled Note"), terms);
      const noteTags = Array.isArray(note.tags) ? note.tags.filter(Boolean) : [];
      const tagsHtml = noteTags.length > 0 ? `<div class="preview-tags-row">${noteTags.slice(0, 3).map((t) => `<span class="preview-tag-pill">#${escapeHtml(t)}</span>`).join("")}${noteTags.length > 3 ? `<span class="preview-tag-pill more">+${noteTags.length - 3}</span>` : ""}</div>` : "";
      const isNotePinned = note.pinned || false;
      const pinIconHtml = `
      <button class="preview-action-btn no-drag pin-card-btn ${isNotePinned ? "pinned" : ""}" data-action="pin" title="${isNotePinned ? "Unpin Note" : "Pin Note"}">
        <svg viewBox="0 0 24 24" width="13" height="13" fill="${isNotePinned ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2.5">
          <line x1="12" y1="17" x2="12" y2="22"></line>
          <path d="M5 17h14v-1.76a2 2 0 0 0-.44-1.24l-2.78-3.55A2 2 0 0 1 15 9.21V5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v4.21a2 2 0 0 1-.78 1.24L5.44 14a2 2 0 0 0-.44 1.24V17z"></path>
        </svg>
      </button>
    `;
      previewCard.innerHTML = `
      <div class="preview-header">
        <div class="preview-badges">
          ${statusHtml}
          ${tempHtml}
          ${reminderHtml}
        </div>
        <div style="display: flex; align-items: center; gap: 6px;">
          ${pinIconHtml}
          <button class="preview-action-btn no-drag" data-action="rename" title="Rename Note">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
            </svg>
          </button>
        </div>
      </div>
      <div class="${noteAreaClass}"${noteAreaStyle ? ` style="${noteAreaStyle}"` : ""}>
        <div class="preview-title" style="font-size: 11px; font-weight:700; opacity:0.8;">${noteTitle}</div>
        <div class="preview-body">${textContent}</div>
        ${tagsHtml}
      </div>
      <div class="preview-footer">
        <button class="preview-action-btn no-drag" data-action="toggle-window" title="${isOpen ? "Close Note Window" : "Float Note"}">
          ${isOpen ? `
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="9" y1="9" x2="15" y2="15"></line>
              <line x1="15" y1="9" x2="9" y2="15"></line>
            </svg>
          ` : `
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
              <polyline points="15 3 21 3 21 9"></polyline>
              <line x1="10" y1="14" x2="21" y2="3"></line>
            </svg>
          `}
        </button>
        <button class="preview-action-btn no-drag" data-action="duplicate" title="Duplicate Note">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
          </svg>
        </button>
        <button class="preview-action-btn no-drag ${note.archived ? "archived-active" : ""}" data-action="archive" title="${note.archived ? "Unarchive Note" : "Archive Note"}">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="21 8 21 21 3 21 3 8"></polyline>
            <rect x="1" y="3" width="22" height="5"></rect>
            <line x1="10" y1="12" x2="14" y2="12"></line>
          </svg>
        </button>
        <button class="preview-action-btn delete-btn no-drag" data-action="delete" title="Delete Note">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            <line x1="10" y1="11" x2="10" y2="17"></line>
            <line x1="14" y1="11" x2="14" y2="17"></line>
          </svg>
        </button>
      </div>
    `;
      previewCard.dataset.noteId = note.id;
      const previewBodyEl = previewCard.querySelector(".preview-body");
      if (previewBodyEl) {
        applyCardTypography(previewBodyEl, note);
        if (terms.length > 0 && note.content) {
          highlightSearchTermsInElement(previewBodyEl, terms);
        }
        hydrateCardImages(previewBodyEl, note.id);
        requestAnimationFrame(() => {
          if (previewBodyEl.scrollHeight > previewBodyEl.clientHeight + 2) {
            previewBodyEl.classList.add("is-overflowing");
          }
        });
      }
      previewCard.querySelector('[data-action="clear-reminder"]')?.addEventListener("click", (e) => clearNoteReminder(e, note.id));
      previewCard.querySelector('[data-action="pin"]')?.addEventListener("click", (e) => togglePinStickyNote(e, note.id));
      previewCard.querySelector('[data-action="rename"]')?.addEventListener("click", (e) => renameStickyNoteInline(e, note.id));
      previewCard.querySelector('[data-action="toggle-window"]')?.addEventListener("click", (e) => toggleStickyWindowState(e, note.id));
      previewCard.querySelector('[data-action="duplicate"]')?.addEventListener("click", (e) => duplicateStickyNote(e, note.id));
      previewCard.querySelector('[data-action="archive"]')?.addEventListener("click", (e) => toggleArchiveStickyNote(e, note.id));
      previewCard.querySelector('[data-action="delete"]')?.addEventListener("click", (e) => deleteStickyNote(e, note.id));
      previewCard.addEventListener("click", (e) => {
        if (e.target.closest(".no-drag") || e.target.closest("input") || e.target.closest("button")) {
          return;
        }
        openStickyWindow(note.id);
      });
      container.appendChild(previewCard);
    };
    sortedPinned.forEach((note) => renderNoteCard(note, pinnedListEl));
    sortedRecent.forEach((note) => renderNoteCard(note, recentListEl));
  }
  function loadAllNotes(openPrevious = false) {
    const render = (jsonString) => {
      try {
        state.notes = JSON.parse(jsonString || "[]");
        renderNotesList();
        if (openPrevious) {
          const trayMode = state.settings.startInTrayMode || "both";
          const suppressOnTrayStart = Boolean(
            state.settings.startInTray && (trayMode === "notes" || trayMode === "both")
          );
          if (suppressOnTrayStart) {
            let changed = false;
            state.notes.forEach((note) => {
              if (note.isOpen) {
                note.isOpen = false;
                changed = true;
              }
            });
            if (changed) {
              renderNotesList();
              persistNotes();
            }
          } else {
            state.notes.forEach((note) => {
              if (note.isOpen) {
                openStickyWindow(note.id, false);
              }
            });
          }
        }
      } catch (e) {
        console.error(e);
      }
    };
    if (invoke) {
      invoke("load_notes").then(render).catch((err) => {
        console.error(err);
        render(localStorage.getItem("carrotnotes_notes"));
      });
    } else {
      render(localStorage.getItem("carrotnotes_notes"));
    }
  }
  function persistNotes() {
    const notesJson = JSON.stringify(state.notes);
    localStorage.setItem("carrotnotes_notes", notesJson);
    triggerSyncIfOnSave(notesJson);
    if (invoke) {
      invoke("save_notes", { notesJson }).then(() => {
        if (emit) {
          emit("notes-changed");
        }
      }).catch(console.error);
    }
  }
  function openStickyWindow(id) {
    const note = state.notes.find((n) => n.id === id);
    if (note) {
      note.isOpen = true;
      persistNotes();
      loadAllNotes(false);
      if (invoke) {
        invoke("open_note_window", {
          id: note.id,
          x: note.x ?? null,
          y: note.y ?? null,
          width: note.width || state.settings.defaultSize.width,
          height: note.height || state.settings.defaultSize.height,
          alwaysOnTop: note.alwaysOnTop || false
        }).catch(console.error);
      }
    }
  }
  function togglePinStickyNote(e, id) {
    if (e) e.stopPropagation();
    const note = state.notes.find((n) => n.id === id);
    if (note) {
      note.pinned = !note.pinned;
      persistNotes();
      loadAllNotes(false);
    }
  }
  function toggleArchiveStickyNote(e, id) {
    if (e) e.stopPropagation();
    const note = state.notes.find((n) => n.id === id);
    if (!note) return;
    note.archived = !note.archived;
    if (note.archived) {
      note.pinned = false;
      if (note.isOpen && state.settings.closeNoteOnArchive !== false) {
        note.isOpen = false;
        if (invoke) {
          invoke("close_note_window", { id }).catch(console.error);
        }
      }
    }
    persistNotes();
    loadAllNotes(false);
  }
  function clearNoteReminder(e, id) {
    if (e) e.stopPropagation();
    const note = state.notes.find((n) => n.id === id);
    if (note) {
      note.reminders = [];
      delete note.reminderAt;
      delete note.reminderFired;
      persistNotes();
      loadAllNotes(false);
    }
  }
  function createNewNote() {
    const defaultColor = state.settings.defaultColor || "theme-orange";
    const noteId = "note_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9);
    let n = 1;
    while (state.notes.some((note) => note.title.trim().toLowerCase() === `note ${n}`)) {
      n++;
    }
    const defaultTitle = `Note ${n}`;
    const newNote = {
      id: noteId,
      title: defaultTitle,
      content: "",
      theme: defaultColor,
      rotation: (Math.random() * 3 - 1.5).toFixed(2),
      pinned: false,
      alwaysOnTop: Boolean(state.settings.defaultAlwaysOnTop),
      isOpen: true,
      isTemporary: true,
      showChecklistProgress: state.settings.defaultChecklistProgress !== false,
      tags: [],
      fontFamily: state.settings.defaultFont.family,
      fontSize: state.settings.defaultFont.size,
      width: state.settings.defaultSize.width,
      height: state.settings.defaultSize.height
    };
    state.notes.push(newNote);
    persistNotes();
    openStickyWindow(noteId);
  }
  function toggleStickyWindowState(e, id) {
    if (e) e.stopPropagation();
    const note = state.notes.find((n) => n.id === id);
    if (note) {
      note.isOpen = !note.isOpen;
      persistNotes();
      if (note.isOpen) {
        openStickyWindow(id);
      } else if (invoke) {
        invoke("close_note_window", { id }).catch(console.error);
      } else if (window.__TAURI__) {
        const win = window.__TAURI__.window.WebviewWindow.getByLabel(`note_${id}`);
        if (win) win.close();
      }
      loadAllNotes(false);
    }
  }
  function generateDuplicateTitle(sourceTitle) {
    const base = (sourceTitle || "Untitled Note").replace(/\s*\(Copy(?:\s+\d+)?\)\s*$/i, "").trim() || "Untitled Note";
    let candidate = `${base} (Copy)`;
    let n = 2;
    while (state.notes.some((note) => note.title.trim().toLowerCase() === candidate.toLowerCase())) {
      candidate = `${base} (Copy ${n})`;
      n++;
    }
    return candidate;
  }
  function duplicateStickyNote(e, id) {
    if (e) e.stopPropagation();
    const source = state.notes.find((n) => n.id === id);
    if (!source) return;
    const noteId = "note_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9);
    const duplicate = {
      id: noteId,
      title: generateDuplicateTitle(source.title),
      content: source.content || "",
      theme: source.theme || state.settings.defaultColor || "theme-orange",
      rotation: source.rotation || 0,
      pinned: false,
      alwaysOnTop: false,
      isOpen: false,
      isTemporary: false,
      tags: Array.isArray(source.tags) ? [...source.tags] : [],
      readOnly: source.readOnly || false,
      fontFamily: source.fontFamily || state.settings.defaultFont.family,
      fontSize: source.fontSize || state.settings.defaultFont.size,
      width: source.width || state.settings.defaultSize.width,
      height: source.height || state.settings.defaultSize.height
    };
    if (typeof source.x === "number") duplicate.x = source.x + 24;
    if (typeof source.y === "number") duplicate.y = source.y + 24;
    state.notes.push(duplicate);
    persistNotes();
    loadAllNotes(false);
  }
  async function deleteStickyNote(e, id) {
    if (e) e.stopPropagation();
    if (await showCustomConfirm("Delete this sticky note permanently?", "Delete Note")) {
      state.notes = state.notes.filter((n) => n.id !== id);
      persistNotes();
      if (invoke) {
        invoke("close_note_window", { id }).catch(console.error);
      } else if (window.__TAURI__) {
        const win = window.__TAURI__.window.WebviewWindow.getByLabel(`note_${id}`);
        if (win) win.close();
      }
      loadAllNotes(false);
    }
  }
  function renameStickyNoteInline(e, id) {
    if (e) e.stopPropagation();
    const card = e.currentTarget.closest(".note-card-preview");
    const titleEl = card.querySelector(".preview-title");
    const oldTitle = titleEl.innerText;
    const input = document.createElement("input");
    input.type = "text";
    input.value = oldTitle;
    input.className = "inline-rename-input";
    titleEl.replaceWith(input);
    input.focus();
    input.select();
    const finishRename = () => {
      const newTitle = input.value.trim() || oldTitle;
      const note = state.notes.find((n) => n.id === id);
      if (note) {
        note.title = newTitle;
        note.isTemporary = false;
        persistNotes();
        if (emit) {
          emit("notes-changed");
        }
      }
      loadAllNotes(false);
    };
    input.addEventListener("keydown", (evt) => {
      if (evt.key === "Enter") {
        finishRename();
      } else if (evt.key === "Escape") {
        loadAllNotes(false);
      }
    });
    input.addEventListener("blur", finishRename);
    input.addEventListener("click", (evt) => evt.stopPropagation());
  }
  function initNotesSearch(switchTabFn) {
    const input = document.getElementById("notes-search-input");
    const clearBtn = document.getElementById("notes-search-clear");
    const emptyClearBtn = document.getElementById("search-empty-clear-btn");
    if (!input) return;
    if (navigator.platform && /mac/i.test(navigator.platform)) {
      input.placeholder = "Search notes\u2026 (\u2318F)";
    }
    const clearSearch = () => {
      state.currentSearchQuery = "";
      state.activeTagFilter = null;
      input.value = "";
      if (clearBtn) clearBtn.style.display = "none";
      renderNotesList();
      input.focus();
    };
    input.addEventListener("input", () => {
      state.currentSearchQuery = input.value;
      if (clearBtn) clearBtn.style.display = state.currentSearchQuery.length > 0 ? "inline-flex" : "none";
      renderNotesList();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && state.currentSearchQuery) {
        e.preventDefault();
        clearSearch();
      }
    });
    clearBtn?.addEventListener("click", clearSearch);
    emptyClearBtn?.addEventListener("click", clearSearch);
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        if (!document.getElementById("tab-notes")?.classList.contains("active")) {
          switchTabFn("tab-notes");
        }
        input.focus();
        input.select();
      }
    });
  }

  // src/js/dashboard/conflicts.js
  function normalizeText(value) {
    return String(value ?? "").replace(/\r\n/g, "\n").trim();
  }
  function normalizeTags(tags) {
    if (!Array.isArray(tags)) return [];
    return [...new Set(tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean))].sort();
  }
  function notesDiffer(localNote, remoteNote) {
    if (normalizeText(localNote.title) !== normalizeText(remoteNote.title)) return true;
    if (normalizeText(localNote.content) !== normalizeText(remoteNote.content)) return true;
    const lt = normalizeTags(localNote.tags).join(",");
    const rt = normalizeTags(remoteNote.tags).join(",");
    return lt !== rt;
  }
  function buildSnippet(content) {
    const clean = normalizeText(content).replace(/\s+/g, " ");
    if (!clean) return "(Empty note)";
    return clean.length > 180 ? `${clean.slice(0, 177)}...` : clean;
  }
  function reconcileRemoteNotes(localNotes, remoteNotes) {
    const safeLocal = Array.isArray(localNotes) ? localNotes.map((n) => ({ ...n })) : [];
    const safeRemote = Array.isArray(remoteNotes) ? remoteNotes : [];
    const localById = /* @__PURE__ */ new Map();
    safeLocal.forEach((n) => {
      if (n && typeof n.id === "string" && n.id) {
        localById.set(n.id, n);
      }
    });
    const merged = [...safeLocal];
    const conflicts = [];
    let remoteAddedCount = 0;
    for (const remote of safeRemote) {
      if (!remote || typeof remote !== "object" || !remote.id || remote.isTemporary) {
        continue;
      }
      const existing = localById.get(remote.id);
      if (!existing) {
        merged.push({ ...remote, isOpen: false, isTemporary: false });
        localById.set(remote.id, remote);
        remoteAddedCount++;
      } else if (!existing.isTemporary && notesDiffer(existing, remote)) {
        conflicts.push({
          id: remote.id,
          local: existing,
          remote
        });
      }
    }
    return { merged, conflicts, remoteAddedCount };
  }
  function applyConflictResolutions(merged, conflicts, choices) {
    const result = merged.map((n) => ({ ...n }));
    let changedLocal = false;
    const now = Date.now();
    conflicts.forEach((conflict, idx) => {
      const choice = choices.get(conflict.id) || "local";
      if (choice === "local") return;
      const existingIdx = result.findIndex((n) => n.id === conflict.id);
      if (choice === "remote") {
        const wasOpen = existingIdx >= 0 ? Boolean(result[existingIdx].isOpen) : false;
        const replacement = { ...conflict.remote, isOpen: wasOpen, isTemporary: false };
        if (existingIdx >= 0) {
          result[existingIdx] = replacement;
        } else {
          result.push(replacement);
        }
        changedLocal = true;
      } else if (choice === "both") {
        const baseTitle = (conflict.remote.title || "Untitled Note").trim();
        const copyTitle = baseTitle.endsWith("(Remote Copy)") ? baseTitle : `${baseTitle} (Remote Copy)`;
        result.push({
          ...conflict.remote,
          id: `note_${now}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
          title: copyTitle,
          isOpen: false,
          isTemporary: false
        });
        changedLocal = true;
      }
    });
    return { notes: result, changedLocal };
  }
  function resolveConflictsModal(conflicts, sourceLabel = "Remote") {
    return new Promise((resolve) => {
      const overlay = document.getElementById("conflict-modal-overlay");
      const listEl = document.getElementById("conflict-list");
      const subtitleEl = document.getElementById("conflict-modal-subtitle");
      const cancelBtn = document.getElementById("conflict-cancel-btn");
      const applyBtn = document.getElementById("conflict-apply-btn");
      if (!overlay || !listEl || !cancelBtn || !applyBtn) {
        resolve(null);
        return;
      }
      const choices = /* @__PURE__ */ new Map();
      conflicts.forEach((c) => choices.set(c.id, "local"));
      if (subtitleEl) {
        const count = conflicts.length;
        subtitleEl.textContent = `${count} note${count === 1 ? "" : "s"} differ between this device and ${sourceLabel}. Choose which version to keep.`;
      }
      listEl.innerHTML = conflicts.map((c) => {
        const localTitle = escapeHtml(c.local.title || "Untitled Note");
        const remoteTitle = escapeHtml(c.remote.title || "Untitled Note");
        const localSnippet = escapeHtml(buildSnippet(c.local.content));
        const remoteSnippet = escapeHtml(buildSnippet(c.remote.content));
        const safeId = escapeHtml(c.id);
        return `
          <div class="conflict-card" data-conflict-id="${safeId}">
            <div class="conflict-card-header">${localTitle}</div>
            <div class="conflict-columns">
              <div class="conflict-col">
                <div class="conflict-col-label">This Device</div>
                <div class="conflict-col-title">${localTitle}</div>
                <div class="conflict-col-snippet">${localSnippet}</div>
              </div>
              <div class="conflict-col">
                <div class="conflict-col-label">${escapeHtml(sourceLabel)}</div>
                <div class="conflict-col-title">${remoteTitle}</div>
                <div class="conflict-col-snippet">${remoteSnippet}</div>
              </div>
            </div>
            <div class="conflict-choice-row" role="radiogroup" aria-label="Conflict resolution choice">
              <button type="button" class="conflict-choice-btn is-selected" data-choice="local" data-conflict-id="${safeId}">Keep Local</button>
              <button type="button" class="conflict-choice-btn" data-choice="remote" data-conflict-id="${safeId}">Keep Remote</button>
              <button type="button" class="conflict-choice-btn" data-choice="both" data-conflict-id="${safeId}">Keep Both</button>
            </div>
          </div>
        `;
      }).join("");
      const cleanup = () => {
        overlay.style.display = "none";
        listEl.removeEventListener("click", onListClick);
        cancelBtn.removeEventListener("click", onCancel);
        applyBtn.removeEventListener("click", onApply);
        document.removeEventListener("keydown", onKeyDown);
      };
      const onListClick = (e) => {
        const btn = e.target.closest("button.conflict-choice-btn[data-conflict-id]");
        if (!btn) return;
        const cid = btn.dataset.conflictId;
        const choice = btn.dataset.choice;
        if (!cid || !choice) return;
        choices.set(cid, choice);
        const card = btn.closest(".conflict-card");
        if (card) {
          card.querySelectorAll(".conflict-choice-btn").forEach((b) => {
            b.classList.toggle("is-selected", b === btn);
          });
        }
      };
      const onCancel = () => {
        cleanup();
        resolve(null);
      };
      const onApply = () => {
        cleanup();
        resolve(choices);
      };
      const onKeyDown = (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onCancel();
        }
      };
      listEl.addEventListener("click", onListClick);
      cancelBtn.addEventListener("click", onCancel);
      applyBtn.addEventListener("click", onApply);
      document.addEventListener("keydown", onKeyDown);
      overlay.style.display = "flex";
    });
  }

  // src/js/dashboard/sync.js
  var restoreReasonLabels = {
    deleted_locally: "Deleted in app \u2014 still in sync source",
    modified_locally: "Changed in app \u2014 older copy in sync source",
    archived: "Archived in sync deleted folder"
  };
  function isProviderConfigured(provider) {
    if (provider === "local") {
      return Boolean(document.getElementById("local-sync-dir")?.value.trim());
    }
    if (provider === "webdav") {
      return Boolean(document.getElementById("webdav-sync-url")?.value.trim());
    }
    if (provider === "cloud") {
      return Boolean(document.getElementById("cloud-sync-endpoint")?.value.trim());
    }
    return false;
  }
  function updateSyncDot(provider) {
    const dot = document.getElementById(`sync-dot-${provider}`);
    if (!dot) return;
    const toggleId = provider === "local" ? "local-sync-toggle" : provider === "webdav" ? "webdav-sync-toggle" : "cloud-sync-toggle";
    const enabled = Boolean(document.getElementById(toggleId)?.checked);
    dot.classList.remove("status-ok", "status-pending", "status-error");
    if (!enabled) {
      dot.title = "Disabled";
      return;
    }
    const configured = isProviderConfigured(provider);
    const health = state.syncHealth?.[provider] || "untested";
    if (health === "error") {
      dot.classList.add("status-error");
      dot.title = "Last test or sync failed";
    } else if (configured && health === "ok") {
      dot.classList.add("status-ok");
      dot.title = "Connected";
    } else {
      dot.classList.add("status-pending");
      dot.title = configured ? "Enabled \u2014 not tested yet" : "Enabled \u2014 not configured yet";
    }
  }
  function setSyncHealth(provider, status) {
    if (!state.syncHealth) {
      state.syncHealth = { local: "untested", webdav: "untested", cloud: "untested" };
    }
    state.syncHealth[provider] = status;
    updateSyncDot(provider);
  }
  function syncSourceSelectAvailability(selectEl, enabledMap) {
    if (!selectEl) return false;
    let firstEnabled = null;
    Array.from(selectEl.options).forEach((opt) => {
      const isEnabled = Boolean(enabledMap[opt.value]);
      opt.disabled = !isEnabled;
      if (isEnabled && !firstEnabled) {
        firstEnabled = opt.value;
      }
    });
    if (firstEnabled) {
      selectEl.disabled = false;
      const currentOpt = selectEl.options[selectEl.selectedIndex];
      if (!currentOpt || currentOpt.disabled) {
        selectEl.value = firstEnabled;
      }
      return true;
    }
    selectEl.disabled = true;
    return false;
  }
  function initSyncProviderTabs() {
    const tabs = document.querySelectorAll(".sync-provider-tab[data-sync-provider]");
    const panels = document.querySelectorAll(".sync-provider-panel[data-sync-panel]");
    if (!tabs.length || !panels.length) return;
    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const target = tab.dataset.syncProvider;
        tabs.forEach((t) => {
          const active = t.dataset.syncProvider === target;
          t.classList.toggle("active", active);
          t.setAttribute("aria-selected", active ? "true" : "false");
        });
        panels.forEach((p) => {
          p.classList.toggle("active", p.dataset.syncPanel === target);
        });
      });
    });
    const resetBindings = [
      ["local-sync-dir", "local"],
      ["webdav-sync-url", "webdav"],
      ["webdav-sync-username", "webdav"],
      ["webdav-sync-password", "webdav"],
      ["cloud-sync-endpoint", "cloud"],
      ["cloud-sync-token", "cloud"]
    ];
    resetBindings.forEach(([id, provider]) => {
      document.getElementById(id)?.addEventListener("input", () => {
        setSyncHealth(provider, "untested");
      });
    });
  }
  function updateSyncDisabledStates() {
    const localEnabled = document.getElementById("local-sync-toggle").checked;
    document.getElementById("local-sync-dir").disabled = !localEnabled;
    const localBrowseBtn = document.getElementById("local-sync-browse-btn");
    if (localBrowseBtn) localBrowseBtn.disabled = !localEnabled;
    document.getElementById("local-sync-mode").disabled = !localEnabled;
    document.getElementById("local-sync-interval").disabled = !localEnabled;
    const localTestBtn = document.getElementById("local-test-btn");
    if (localTestBtn) {
      localTestBtn.disabled = !localEnabled;
      localTestBtn.classList.toggle("disabled-btn", !localEnabled);
    }
    const localBtn = document.getElementById("sync-local-now-btn");
    if (localBtn) {
      localBtn.disabled = !localEnabled;
      localBtn.classList.toggle("disabled-btn", !localEnabled);
    }
    updateSyncDot("local");
    const cloudEnabled = document.getElementById("cloud-sync-toggle").checked;
    document.getElementById("cloud-sync-endpoint").disabled = !cloudEnabled;
    document.getElementById("cloud-sync-token").disabled = !cloudEnabled;
    document.getElementById("cloud-sync-mode").disabled = !cloudEnabled;
    document.getElementById("cloud-sync-interval").disabled = !cloudEnabled;
    const cloudTestBtn = document.getElementById("cloud-test-btn");
    if (cloudTestBtn) {
      cloudTestBtn.disabled = !cloudEnabled;
      cloudTestBtn.classList.toggle("disabled-btn", !cloudEnabled);
    }
    const cloudBtn = document.getElementById("sync-cloud-now-btn");
    if (cloudBtn) {
      cloudBtn.disabled = !cloudEnabled;
      cloudBtn.classList.toggle("disabled-btn", !cloudEnabled);
    }
    updateSyncDot("cloud");
    let webdavEnabled = false;
    const webdavToggle = document.getElementById("webdav-sync-toggle");
    if (webdavToggle) {
      webdavEnabled = webdavToggle.checked;
      document.getElementById("webdav-sync-url").disabled = !webdavEnabled;
      document.getElementById("webdav-sync-username").disabled = !webdavEnabled;
      document.getElementById("webdav-sync-password").disabled = !webdavEnabled;
      document.getElementById("webdav-sync-mode").disabled = !webdavEnabled;
      document.getElementById("webdav-sync-interval").disabled = !webdavEnabled;
      const wdTestBtn = document.getElementById("webdav-test-btn");
      if (wdTestBtn) {
        wdTestBtn.disabled = !webdavEnabled;
        wdTestBtn.classList.toggle("disabled-btn", !webdavEnabled);
      }
      const wdSyncBtn = document.getElementById("sync-webdav-now-btn");
      if (wdSyncBtn) {
        wdSyncBtn.disabled = !webdavEnabled;
        wdSyncBtn.classList.toggle("disabled-btn", !webdavEnabled);
      }
      updateSyncDot("webdav");
    }
    const enabledMap = { local: localEnabled, webdav: webdavEnabled, cloud: cloudEnabled };
    const hasRestoreSource = syncSourceSelectAvailability(document.getElementById("restore-sync-source"), enabledMap);
    const scanBtn = document.getElementById("scan-restorable-btn");
    if (scanBtn) {
      scanBtn.disabled = !hasRestoreSource;
      scanBtn.classList.toggle("disabled-btn", !hasRestoreSource);
    }
    syncSourceSelectAvailability(document.getElementById("danger-sync-source"), enabledMap);
    updateDangerZoneUI();
    initCustomSelects();
  }
  function updateIntervalVisibility() {
    const localMode = document.getElementById("local-sync-mode").value;
    document.getElementById("local-interval-group").style.display = localMode === "scheduled" ? "block" : "none";
    const cloudMode = document.getElementById("cloud-sync-mode").value;
    document.getElementById("cloud-interval-group").style.display = cloudMode === "scheduled" ? "block" : "none";
    const webdavModeEl = document.getElementById("webdav-sync-mode");
    const webdavIntervalEl = document.getElementById("webdav-interval-group");
    if (webdavModeEl && webdavIntervalEl) {
      webdavIntervalEl.style.display = webdavModeEl.value === "scheduled" ? "block" : "none";
    }
    const autosave = document.getElementById("autosave-toggle").checked;
    document.getElementById("autosave-interval-group").style.display = autosave ? "block" : "none";
  }
  function triggerSyncIfOnSave(notesJson) {
    if (state.settings.localSync.enabled && state.settings.localSync.mode === "on_save") {
      if (invoke) {
        invoke("sync_to_local_directory", { dirPath: state.settings.localSync.dir, notesJson }).catch(console.error);
      }
    }
    if (state.settings.cloudSync.enabled && state.settings.cloudSync.mode === "on_save") {
      if (invoke) {
        invoke("sync_notes_to_cloud", {
          endpoint: state.settings.cloudSync.endpoint,
          token: state.settings.cloudSync.token,
          notesJson
        }).catch(console.error);
      }
    }
    if (state.settings.webdavSync?.enabled && state.settings.webdavSync.mode === "on_save") {
      if (invoke && state.settings.webdavSync.url) {
        invoke("webdav_push_notes", {
          url: state.settings.webdavSync.url,
          username: state.settings.webdavSync.username || "",
          password: state.settings.webdavSync.password || "",
          notesJson
        }).catch(console.error);
      }
    }
  }
  function startSyncSchedulers() {
    clearInterval(state.localSyncTimer);
    clearInterval(state.cloudSyncTimer);
    clearInterval(state.webdavSyncTimer);
    if (state.settings.localSync.enabled && state.settings.localSync.mode === "scheduled") {
      const intervalSec = parseInt(state.settings.localSync.interval, 10) || 60;
      state.localSyncTimer = setInterval(() => {
        syncLocalNow();
      }, intervalSec * 1e3);
    }
    if (state.settings.cloudSync.enabled && state.settings.cloudSync.mode === "scheduled") {
      const intervalSec = parseInt(state.settings.cloudSync.interval, 10) || 60;
      state.cloudSyncTimer = setInterval(() => {
        syncCloudNow();
      }, intervalSec * 1e3);
    }
    if (state.settings.webdavSync?.enabled && state.settings.webdavSync.mode === "scheduled") {
      const intervalSec = parseInt(state.settings.webdavSync.interval, 10) || 60;
      state.webdavSyncTimer = setInterval(() => {
        syncWebdavNow();
      }, intervalSec * 1e3);
    }
  }
  async function autoTestEnabledSyncProviders() {
    if (!invoke) return;
    const tasks = [];
    if (state.settings.localSync?.enabled && state.settings.localSync.dir?.trim()) {
      tasks.push(testLocalSyncDir());
    }
    if (state.settings.webdavSync?.enabled && state.settings.webdavSync.url?.trim()) {
      tasks.push(testWebdavConnection());
    }
    if (state.settings.cloudSync?.enabled && state.settings.cloudSync.endpoint?.trim()) {
      tasks.push(testCloudConnection());
    }
    if (tasks.length) {
      await Promise.allSettled(tasks);
    }
  }
  async function testLocalSyncDir() {
    if (!state.settings.localSync.enabled) return;
    const statusEl = document.getElementById("local-sync-status");
    const dirPath = state.settings.localSync.dir?.trim();
    if (!dirPath) {
      statusEl.textContent = "Status: Error - Missing local folder path";
      statusEl.style.color = "#ff4d4d";
      setSyncHealth("local", "error");
      return;
    }
    if (!invoke) {
      statusEl.textContent = "Status: Folder OK (Web Sandbox)";
      statusEl.style.color = "#3cd69e";
      setSyncHealth("local", "ok");
      return;
    }
    statusEl.textContent = "Status: Checking folder...";
    statusEl.style.color = "";
    try {
      const msg = await invoke("test_local_sync_dir", { dirPath });
      statusEl.textContent = `Status: ${msg}`;
      statusEl.style.color = "#3cd69e";
      setSyncHealth("local", "ok");
    } catch (err) {
      statusEl.textContent = `Status: Error - ${err}`;
      statusEl.style.color = "#ff4d4d";
      setSyncHealth("local", "error");
    }
  }
  async function browseLocalSyncDir() {
    const dirInput = document.getElementById("local-sync-dir");
    if (!dirInput || !invoke) return;
    try {
      const picked = await invoke("pick_sync_directory", {
        initialDir: dirInput.value.trim() || null
      });
      if (picked) {
        dirInput.value = picked;
        dirInput.dispatchEvent(new Event("input", { bubbles: true }));
        if (state.settings.localSync.enabled) {
          await testLocalSyncDir();
        }
      }
    } catch (err) {
      console.error("Failed to pick sync directory:", err);
    }
  }
  async function syncLocalNow() {
    if (!state.settings.localSync.enabled) return;
    const statusEl = document.getElementById("local-sync-status");
    const dirPath = state.settings.localSync.dir;
    if (!dirPath) {
      statusEl.textContent = "Status: Error - Missing local folder path";
      statusEl.style.color = "#ff4d4d";
      setSyncHealth("local", "error");
      return;
    }
    statusEl.textContent = "Status: Syncing...";
    statusEl.style.color = "";
    const notesJson = localStorage.getItem("carrotnotes_notes") || "[]";
    if (invoke) {
      invoke("sync_to_local_directory", { dirPath, notesJson }).then(() => {
        statusEl.textContent = `Status: Sync success - ${(/* @__PURE__ */ new Date()).toLocaleTimeString()}`;
        statusEl.style.color = "#3cd69e";
        setSyncHealth("local", "ok");
      }).catch((err) => {
        statusEl.textContent = `Status: Error - ${err}`;
        statusEl.style.color = "#ff4d4d";
        setSyncHealth("local", "error");
      });
    } else {
      setTimeout(() => {
        statusEl.textContent = `Status: Mock Sync Success (Web Sandbox) - ${(/* @__PURE__ */ new Date()).toLocaleTimeString()}`;
        statusEl.style.color = "#3cd69e";
        setSyncHealth("local", "ok");
      }, 1e3);
    }
  }
  async function runTwoWaySync({ provider, sourceLabel, statusEl, pullRemote, pushRemote }) {
    statusEl.textContent = "Status: Checking remote...";
    statusEl.style.color = "";
    try {
      const remoteJson = await pullRemote();
      let remoteNotes = [];
      try {
        const parsed = JSON.parse(remoteJson || "[]");
        if (Array.isArray(parsed)) remoteNotes = parsed;
      } catch (_) {
        remoteNotes = [];
      }
      const { merged, conflicts, remoteAddedCount } = reconcileRemoteNotes(state.notes, remoteNotes);
      let finalNotes = merged;
      let changedLocal = remoteAddedCount > 0;
      if (conflicts.length > 0) {
        statusEl.textContent = `Status: ${conflicts.length} conflict${conflicts.length === 1 ? "" : "s"} \u2014 waiting for choice...`;
        const choices = await resolveConflictsModal(conflicts, sourceLabel);
        if (!choices) {
          statusEl.textContent = "Status: Sync cancelled";
          statusEl.style.color = "";
          return;
        }
        const applied = applyConflictResolutions(merged, conflicts, choices);
        finalNotes = applied.notes;
        if (applied.changedLocal) changedLocal = true;
      }
      if (changedLocal) {
        state.notes = finalNotes;
        persistNotes();
        loadAllNotes(false);
        if (emit) {
          emit("notes-changed");
        }
      }
      statusEl.textContent = "Status: Uploading...";
      const notesJson = JSON.stringify(finalNotes);
      await pushRemote(notesJson);
      const summary = remoteAddedCount > 0 ? `Synced (+${remoteAddedCount} from remote)` : conflicts.length > 0 ? `Synced (${conflicts.length} resolved)` : "Sync success";
      statusEl.textContent = `Status: ${summary} - ${(/* @__PURE__ */ new Date()).toLocaleTimeString()}`;
      statusEl.style.color = "#3cd69e";
      setSyncHealth(provider, "ok");
    } catch (err) {
      statusEl.textContent = `Status: Error - ${err}`;
      statusEl.style.color = "#ff4d4d";
      setSyncHealth(provider, "error");
    }
  }
  async function testCloudConnection() {
    if (!state.settings.cloudSync.enabled) return;
    const statusEl = document.getElementById("cloud-sync-status");
    const endpoint = state.settings.cloudSync.endpoint?.trim();
    const token = state.settings.cloudSync.token || "";
    if (!endpoint) {
      statusEl.textContent = "Status: Error - Missing URL endpoint";
      statusEl.style.color = "#ff4d4d";
      setSyncHealth("cloud", "error");
      return;
    }
    if (!invoke) {
      statusEl.textContent = "Status: Connection OK (Web Sandbox)";
      statusEl.style.color = "#3cd69e";
      setSyncHealth("cloud", "ok");
      return;
    }
    statusEl.textContent = "Status: Testing connection...";
    statusEl.style.color = "";
    try {
      const msg = await invoke("test_cloud_sync_connection", { endpoint, token });
      statusEl.textContent = `Status: ${msg}`;
      statusEl.style.color = "#3cd69e";
      setSyncHealth("cloud", "ok");
    } catch (err) {
      statusEl.textContent = `Status: Error - ${err}`;
      statusEl.style.color = "#ff4d4d";
      setSyncHealth("cloud", "error");
    }
  }
  async function syncCloudNow() {
    if (!state.settings.cloudSync.enabled) return;
    const statusEl = document.getElementById("cloud-sync-status");
    const endpoint = state.settings.cloudSync.endpoint;
    const token = state.settings.cloudSync.token;
    if (!endpoint) {
      statusEl.textContent = "Status: Error - Missing URL endpoint";
      statusEl.style.color = "#ff4d4d";
      setSyncHealth("cloud", "error");
      return;
    }
    if (!invoke) {
      statusEl.textContent = `Status: Mock Sync Success (Web Sandbox) - ${(/* @__PURE__ */ new Date()).toLocaleTimeString()}`;
      statusEl.style.color = "#3cd69e";
      setSyncHealth("cloud", "ok");
      return;
    }
    await runTwoWaySync({
      provider: "cloud",
      sourceLabel: "Cloud Server",
      statusEl,
      pullRemote: () => invoke("cloud_pull_notes", { endpoint, token }),
      pushRemote: (notesJson) => invoke("sync_notes_to_cloud", { endpoint, token, notesJson })
    });
  }
  async function testWebdavConnection() {
    if (!state.settings.webdavSync?.enabled) return;
    const statusEl = document.getElementById("webdav-sync-status");
    const url = state.settings.webdavSync.url?.trim();
    const username = state.settings.webdavSync.username || "";
    const password = state.settings.webdavSync.password || "";
    if (!url) {
      statusEl.textContent = "Status: Error - Missing WebDAV URL";
      statusEl.style.color = "#ff4d4d";
      setSyncHealth("webdav", "error");
      return;
    }
    if (!invoke) {
      statusEl.textContent = "Status: Connection OK (Web Sandbox)";
      statusEl.style.color = "#3cd69e";
      setSyncHealth("webdav", "ok");
      return;
    }
    statusEl.textContent = "Status: Testing connection...";
    statusEl.style.color = "";
    try {
      const msg = await invoke("webdav_test_connection", { url, username, password });
      statusEl.textContent = `Status: ${msg}`;
      statusEl.style.color = "#3cd69e";
      setSyncHealth("webdav", "ok");
    } catch (err) {
      statusEl.textContent = `Status: Error - ${err}`;
      statusEl.style.color = "#ff4d4d";
      setSyncHealth("webdav", "error");
    }
  }
  async function syncWebdavNow() {
    if (!state.settings.webdavSync?.enabled) return;
    const statusEl = document.getElementById("webdav-sync-status");
    const url = state.settings.webdavSync.url?.trim();
    const username = state.settings.webdavSync.username || "";
    const password = state.settings.webdavSync.password || "";
    if (!url) {
      statusEl.textContent = "Status: Error - Missing WebDAV URL";
      statusEl.style.color = "#ff4d4d";
      setSyncHealth("webdav", "error");
      return;
    }
    if (!invoke) {
      statusEl.textContent = `Status: Mock WebDAV Sync Success (Web Sandbox) - ${(/* @__PURE__ */ new Date()).toLocaleTimeString()}`;
      statusEl.style.color = "#3cd69e";
      setSyncHealth("webdav", "ok");
      return;
    }
    await runTwoWaySync({
      provider: "webdav",
      sourceLabel: "WebDAV",
      statusEl,
      pullRemote: () => invoke("webdav_pull_notes", { url, username, password }),
      pushRemote: (notesJson) => invoke("webdav_push_notes", { url, username, password, notesJson })
    });
  }
  function getRestoreSyncSource() {
    return document.getElementById("restore-sync-source")?.value || "local";
  }
  function setRestoreStatus(message, color = "") {
    const statusEl = document.getElementById("restore-status");
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.style.color = color;
  }
  function renderRestoreItem(item) {
    const reason = restoreReasonLabels[item.reason] || item.reason;
    return `
    <div class="restore-item">
      <div class="restore-item-info">
        <div class="restore-item-title">${escapeHtml(item.title || "Untitled Note")}</div>
        <div class="restore-item-meta">${escapeHtml(reason)}</div>
      </div>
      <button type="button" class="btn-restore no-drag" data-restore-id="${escapeHtml(item.id)}" data-restore-source="${escapeHtml(item.source)}">Restore</button>
    </div>
  `;
  }
  function renderRestoreGroup(label, items, withSeparator) {
    if (!items.length) return "";
    return `
    <div class="restore-group">
      ${withSeparator ? '<div class="restore-group-separator"></div>' : ""}
      <div class="restore-group-label">${escapeHtml(label)}</div>
      <div class="restore-group-list">
        ${items.map(renderRestoreItem).join("")}
      </div>
    </div>
  `;
  }
  function renderRestorableNotes(items) {
    const listEl = document.getElementById("restore-list");
    if (!listEl) return;
    if (!items.length) {
      listEl.innerHTML = '<div class="restore-empty">No restorable notes found for the selected sync source.</div>';
      return;
    }
    const syncItems = items.filter((item) => item.source !== "deleted");
    const deletedItems = items.filter((item) => item.source === "deleted");
    listEl.innerHTML = renderRestoreGroup("Sync copy", syncItems, false) + renderRestoreGroup("Trash", deletedItems, syncItems.length > 0);
  }
  async function scanRestorableNotes() {
    const listEl = document.getElementById("restore-list");
    const syncSource = getRestoreSyncSource();
    const notesJson = localStorage.getItem("carrotnotes_notes") || "[]";
    if (listEl) {
      listEl.innerHTML = "";
    }
    setRestoreStatus("Status: Scanning...");
    if (!invoke) {
      renderRestorableNotes([]);
      setRestoreStatus("Status: Restore is unavailable outside the desktop app");
      return;
    }
    try {
      let resultJson = "[]";
      if (syncSource === "cloud") {
        const endpoint = state.settings.cloudSync?.endpoint?.trim();
        const token = state.settings.cloudSync?.token?.trim() || "";
        if (!endpoint) {
          setRestoreStatus("Status: Error - Missing cloud endpoint URL", "#ff4d4d");
          if (listEl) {
            listEl.innerHTML = '<div class="restore-empty">Configure a cloud sync endpoint above first.</div>';
          }
          return;
        }
        resultJson = await invoke("list_restorable_cloud_notes", {
          endpoint,
          token,
          currentNotesJson: notesJson
        });
      } else if (syncSource === "webdav") {
        const url = state.settings.webdavSync?.url?.trim();
        const username = state.settings.webdavSync?.username || "";
        const password = state.settings.webdavSync?.password || "";
        if (!url) {
          setRestoreStatus("Status: Error - Missing WebDAV URL", "#ff4d4d");
          if (listEl) {
            listEl.innerHTML = '<div class="restore-empty">Configure a WebDAV folder URL above first.</div>';
          }
          return;
        }
        resultJson = await invoke("list_restorable_webdav_notes", {
          url,
          username,
          password,
          currentNotesJson: notesJson
        });
      } else {
        const dirPath = state.settings.localSync?.dir?.trim();
        if (!dirPath) {
          setRestoreStatus("Status: Error - Missing local sync folder path", "#ff4d4d");
          if (listEl) {
            listEl.innerHTML = '<div class="restore-empty">Configure a local sync directory above first.</div>';
          }
          return;
        }
        resultJson = await invoke("list_restorable_sync_notes", { dirPath, currentNotesJson: notesJson });
      }
      const items = JSON.parse(resultJson || "[]");
      renderRestorableNotes(Array.isArray(items) ? items : []);
      const count = Array.isArray(items) ? items.length : 0;
      setRestoreStatus(
        count ? `Status: Found ${count} restorable note${count === 1 ? "" : "s"} - ${(/* @__PURE__ */ new Date()).toLocaleTimeString()}` : `Status: No restorable notes found - ${(/* @__PURE__ */ new Date()).toLocaleTimeString()}`,
        count ? "#3cd69e" : ""
      );
    } catch (err) {
      if (listEl) {
        listEl.innerHTML = `<div class="restore-empty">Scan failed: ${escapeHtml(String(err))}</div>`;
      }
      setRestoreStatus(`Status: Error - ${err}`, "#ff4d4d");
    }
  }
  async function restoreNoteFromSync(noteId, source) {
    if (!invoke) return;
    const syncSource = getRestoreSyncSource();
    const confirmMsg = source === "deleted" ? "Restore this note from the sync deleted folder?" : "Replace the local version with the copy from your sync source?";
    if (!await showCustomConfirm(confirmMsg, "Restore Note")) return;
    setRestoreStatus("Status: Restoring...");
    try {
      let noteJson;
      if (syncSource === "cloud") {
        const endpoint = state.settings.cloudSync?.endpoint?.trim();
        const token = state.settings.cloudSync?.token?.trim() || "";
        if (!endpoint) {
          throw new Error("Missing cloud endpoint URL");
        }
        noteJson = await invoke("restore_note_from_cloud", { endpoint, token, noteId });
      } else if (syncSource === "webdav") {
        const url = state.settings.webdavSync?.url?.trim();
        const username = state.settings.webdavSync?.username || "";
        const password = state.settings.webdavSync?.password || "";
        if (!url) {
          throw new Error("Missing WebDAV URL");
        }
        noteJson = await invoke("restore_note_from_webdav", { url, username, password, noteId });
      } else {
        const dirPath = state.settings.localSync?.dir?.trim();
        if (!dirPath) {
          throw new Error("Missing local sync folder path");
        }
        noteJson = await invoke("restore_note_from_sync", { dirPath, noteId, source });
      }
      const restored = JSON.parse(noteJson);
      const idx = state.notes.findIndex((n) => n.id === noteId);
      if (idx >= 0) {
        const wasOpen = state.notes[idx].isOpen;
        state.notes[idx] = { ...restored, isOpen: wasOpen };
      } else {
        restored.isOpen = false;
        state.notes.push(restored);
      }
      persistNotes();
      loadAllNotes(false);
      await scanRestorableNotes();
      if (emit) {
        emit("notes-changed");
      }
      setRestoreStatus(`Status: Restored "${restored.title || "Untitled Note"}" - ${(/* @__PURE__ */ new Date()).toLocaleTimeString()}`, "#3cd69e");
    } catch (err) {
      setRestoreStatus(`Status: Error - ${err}`, "#ff4d4d");
      await showCustomAlert(String(err), "Restore Failed");
    }
  }
  function setDangerZoneStatus(message, color = "") {
    const statusEl = document.getElementById("danger-zone-status");
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.style.color = color;
  }
  function getDangerSyncSource() {
    return document.getElementById("danger-sync-source")?.value || "local";
  }
  function updateDangerZoneUI() {
    const selectEl = document.getElementById("danger-sync-source");
    const source = getDangerSyncSource();
    const noneEnabled = !selectEl || selectEl.disabled;
    const trashBtn = document.getElementById("danger-clean-trash-btn");
    const removeBtn = document.getElementById("danger-remove-all-btn");
    const trashDesc = document.getElementById("danger-clean-trash-desc");
    const removeDesc = document.getElementById("danger-remove-all-desc");
    if (noneEnabled) {
      if (trashBtn) trashBtn.disabled = true;
      if (removeBtn) removeBtn.disabled = true;
      if (trashDesc) trashDesc.textContent = "Enable a sync destination above to manage its trash.";
      if (removeDesc) removeDesc.textContent = "Enable a sync destination above to remove synced backups.";
      return;
    }
    if (removeBtn) removeBtn.disabled = false;
    if (trashBtn && trashDesc) {
      if (source === "webdav") {
        trashBtn.disabled = true;
        trashDesc.textContent = "Not applicable \u2014 WebDAV stores a single backup file without a trash folder.";
      } else if (source === "cloud") {
        trashBtn.disabled = false;
        trashDesc.textContent = "Permanently delete archived notes on the cloud sync server.";
      } else {
        trashBtn.disabled = false;
        trashDesc.textContent = "Permanently delete everything in the local sync deleted folder.";
      }
    }
    if (removeDesc) {
      if (source === "webdav") {
        removeDesc.textContent = "Delete carrotnotes_backup.json from the configured WebDAV folder.";
      } else if (source === "cloud") {
        removeDesc.textContent = "Clear all synced notes from the cloud sync server.";
      } else {
        removeDesc.textContent = "Delete all synced notes, backup, and deleted folder contents locally.";
      }
    }
  }
  function initDangerZoneControls() {
    const sourceSelect = document.getElementById("danger-sync-source");
    const trashBtn = document.getElementById("danger-clean-trash-btn");
    const removeBtn = document.getElementById("danger-remove-all-btn");
    sourceSelect?.addEventListener("change", () => updateDangerZoneUI());
    trashBtn?.addEventListener("click", () => runSyncDangerAction(getDangerSyncSource(), "trash"));
    removeBtn?.addEventListener("click", () => runSyncDangerAction(getDangerSyncSource(), "remove"));
    updateDangerZoneUI();
  }
  async function runSyncDangerAction(source, action) {
    const isTrash = action === "trash";
    if (source === "webdav" && isTrash) return;
    const sourceLabel = source === "local" ? "local folder sync" : source === "webdav" ? "Nextcloud / WebDAV sync" : "cloud server sync";
    const actionTitle = isTrash ? "Clean Trash" : "Remove Everything";
    const confirmWord = isTrash ? "clean" : "delete";
    const firstMessage = isTrash ? `This will permanently delete all archived notes in the ${sourceLabel} deleted folder. This cannot be undone.` : `This will permanently delete all synced notes from the ${sourceLabel} source, including backups and deleted archives. This cannot be undone.`;
    if (!await showCustomConfirm(firstMessage, actionTitle)) return;
    const typedMessage = isTrash ? `You are about to clean the trash for ${sourceLabel}. Type "${confirmWord}" below to proceed.` : `You are about to remove everything synced for ${sourceLabel}. Type "${confirmWord}" below to proceed.`;
    if (!await showTypedConfirm(typedMessage, "Final Confirmation", confirmWord)) return;
    if (!invoke) {
      await showCustomAlert("This action is only available in the desktop app.", "Unavailable");
      return;
    }
    setDangerZoneStatus("Status: Working...");
    try {
      let resultMessage = "Action completed";
      if (source === "local") {
        const dirPath = state.settings.localSync?.dir?.trim();
        if (!dirPath) throw new Error("Missing local sync folder path");
        if (isTrash) {
          resultMessage = await invoke("clean_local_sync_trash", { dirPath });
        } else {
          resultMessage = await invoke("remove_all_local_sync", { dirPath });
        }
      } else if (source === "webdav") {
        const url = state.settings.webdavSync?.url?.trim();
        const username = state.settings.webdavSync?.username || "";
        const password = state.settings.webdavSync?.password || "";
        if (!url) throw new Error("Missing WebDAV URL");
        resultMessage = await invoke("remove_all_webdav_sync", { url, username, password });
      } else {
        const endpoint = state.settings.cloudSync?.endpoint?.trim();
        const token = state.settings.cloudSync?.token?.trim() || "";
        if (!endpoint) throw new Error("Missing cloud endpoint URL");
        if (isTrash) {
          resultMessage = await invoke("clean_cloud_sync_trash", { endpoint, token });
        } else {
          resultMessage = await invoke("remove_all_cloud_sync", { endpoint, token });
        }
      }
      setDangerZoneStatus(`Status: ${resultMessage} - ${(/* @__PURE__ */ new Date()).toLocaleTimeString()}`, "#3cd69e");
      const restoreList = document.getElementById("restore-list");
      if (restoreList && restoreList.innerHTML.trim()) {
        await scanRestorableNotes();
      }
    } catch (err) {
      setDangerZoneStatus(`Status: Error - ${err}`, "#ff4d4d");
      await showCustomAlert(String(err), "Action Failed");
    }
  }
  function initRestoreListDelegation() {
    const listEl = document.getElementById("restore-list");
    if (!listEl) return;
    listEl.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-restore-id]");
      if (!btn) return;
      restoreNoteFromSync(btn.dataset.restoreId, btn.dataset.restoreSource);
    });
  }
  function setPortabilityStatus(message, color = "") {
    const el = document.getElementById("portability-status");
    if (!el) return;
    el.textContent = message;
    el.style.color = color;
  }
  async function exportNotesZip() {
    if (!invoke) {
      setPortabilityStatus("Status: Export is only available in the desktop app", "#ff4d4d");
      return;
    }
    const notesJson = JSON.stringify(state.notes);
    setPortabilityStatus("Status: Exporting backup...");
    try {
      const raw = await invoke("export_notes_zip", { notesJson });
      const res = JSON.parse(raw || "{}");
      if (res.cancelled) {
        setPortabilityStatus("Status: Export cancelled");
        return;
      }
      const count = Number(res.count || 0);
      setPortabilityStatus(
        `Status: Exported ${count} note${count === 1 ? "" : "s"} to ${res.path}`,
        "#3cd69e"
      );
    } catch (err) {
      setPortabilityStatus(`Status: Error - ${err}`, "#ff4d4d");
      await showCustomAlert(String(err), "Export Failed");
    }
  }
  function mergeImportedNotes(incoming, preserveMetadata = false) {
    const existingIds = new Set(state.notes.map((n) => n.id));
    const existingKeys = new Set(
      state.notes.map((n) => `${(n.title || "").trim().toLowerCase()}\0${(n.content || "").trim()}`)
    );
    let importedCount = 0;
    const now = Date.now();
    for (let i = 0; i < incoming.length; i++) {
      const item = incoming[i];
      if (!item || typeof item !== "object") continue;
      const title = String(item.title || "Imported Note").trim() || "Imported Note";
      const content = String(item.content || "");
      const key = `${title.toLowerCase()}\0${content.trim()}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      const tags = Array.isArray(item.tags) ? item.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean) : [];
      const candidateId = preserveMetadata && typeof item.id === "string" && item.id && !existingIds.has(item.id) ? item.id : `note_${now}_${i}_${Math.random().toString(36).slice(2, 8)}`;
      existingIds.add(candidateId);
      const base = {
        id: candidateId,
        title,
        content,
        theme: preserveMetadata && item.theme || state.settings.defaultColor || "theme-orange",
        rotation: preserveMetadata && item.rotation != null ? item.rotation : (Math.random() * 3 - 1.5).toFixed(2),
        pinned: preserveMetadata ? Boolean(item.pinned) : false,
        alwaysOnTop: preserveMetadata ? Boolean(item.alwaysOnTop) : false,
        isOpen: false,
        isTemporary: false,
        readOnly: preserveMetadata ? Boolean(item.readOnly) : false,
        tags,
        fontFamily: preserveMetadata && item.fontFamily || state.settings.defaultFont.family,
        fontSize: preserveMetadata && item.fontSize || state.settings.defaultFont.size,
        width: preserveMetadata && item.width || state.settings.defaultSize.width,
        height: preserveMetadata && item.height || state.settings.defaultSize.height
      };
      if (preserveMetadata && Array.isArray(item.reminders)) {
        base.reminders = item.reminders;
      } else if (preserveMetadata && typeof item.reminderAt === "number") {
        base.reminders = [{ id: `rem_${now}_${i}`, at: item.reminderAt, fired: Boolean(item.reminderFired) }];
      }
      state.notes.push(base);
      importedCount++;
    }
    if (importedCount > 0) {
      persistNotes();
      loadAllNotes(false);
    }
    return importedCount;
  }
  async function importNotesZip() {
    if (!invoke) {
      setPortabilityStatus("Status: Import is only available in the desktop app", "#ff4d4d");
      return;
    }
    setPortabilityStatus("Status: Selecting backup .zip...");
    try {
      const raw = await invoke("import_notes_zip");
      const res = JSON.parse(raw || "{}");
      if (res.cancelled) {
        setPortabilityStatus("Status: Import cancelled");
        return;
      }
      const incoming = Array.isArray(res.notes) ? res.notes : [];
      if (incoming.length === 0) {
        setPortabilityStatus("Status: No notes found in that .zip archive");
        return;
      }
      const importedCount = mergeImportedNotes(incoming, res.kind === "backup_json");
      const skipped = incoming.length - importedCount;
      const skippedNote = skipped > 0 ? ` (${skipped} duplicate${skipped === 1 ? "" : "s"} skipped)` : "";
      setPortabilityStatus(
        `Status: Imported ${importedCount} note${importedCount === 1 ? "" : "s"} from .zip${skippedNote}`,
        importedCount > 0 ? "#3cd69e" : ""
      );
    } catch (err) {
      setPortabilityStatus(`Status: Error - ${err}`, "#ff4d4d");
      await showCustomAlert(String(err), "Import Failed");
    }
  }
  async function exportMarkdownFolder() {
    if (!invoke) {
      setPortabilityStatus("Status: Export is only available in the desktop app", "#ff4d4d");
      return;
    }
    const notesJson = JSON.stringify(state.notes);
    setPortabilityStatus("Status: Selecting export folder...");
    try {
      const raw = await invoke("export_markdown_folder", { notesJson });
      const res = JSON.parse(raw || "{}");
      if (res.cancelled) {
        setPortabilityStatus("Status: Export cancelled");
        return;
      }
      const count = Number(res.count || 0);
      setPortabilityStatus(
        `Status: Exported ${count} Markdown file${count === 1 ? "" : "s"} to ${res.dir}`,
        "#3cd69e"
      );
    } catch (err) {
      setPortabilityStatus(`Status: Error - ${err}`, "#ff4d4d");
      await showCustomAlert(String(err), "Export Failed");
    }
  }
  async function importMarkdownFolder() {
    if (!invoke) {
      setPortabilityStatus("Status: Import is only available in the desktop app", "#ff4d4d");
      return;
    }
    setPortabilityStatus("Status: Selecting folder...");
    try {
      const raw = await invoke("import_markdown_folder");
      const res = JSON.parse(raw || "{}");
      if (res.cancelled) {
        setPortabilityStatus("Status: Import cancelled");
        return;
      }
      const incoming = Array.isArray(res.notes) ? res.notes : [];
      if (incoming.length === 0) {
        setPortabilityStatus("Status: No Markdown (.md) files found in that folder");
        return;
      }
      const importedCount = mergeImportedNotes(incoming, false);
      const skipped = incoming.length - importedCount;
      const skippedNote = skipped > 0 ? ` (${skipped} duplicate${skipped === 1 ? "" : "s"} skipped)` : "";
      setPortabilityStatus(
        `Status: Imported ${importedCount} note${importedCount === 1 ? "" : "s"}${skippedNote}`,
        importedCount > 0 ? "#3cd69e" : ""
      );
    } catch (err) {
      setPortabilityStatus(`Status: Error - ${err}`, "#ff4d4d");
      await showCustomAlert(String(err), "Import Failed");
    }
  }
  function setSnapshotsStatus(message, color = "") {
    const statusEl = document.getElementById("snapshots-status");
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.style.color = color;
  }
  function formatSnapshotTime(ms) {
    if (!ms) return "Unknown time";
    const d = new Date(ms);
    const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1e3));
    let rel = "";
    if (diffSec < 60) rel = "just now";
    else if (diffSec < 3600) rel = `${Math.floor(diffSec / 60)}m ago`;
    else if (diffSec < 86400) rel = `${Math.floor(diffSec / 3600)}h ago`;
    else rel = `${Math.floor(diffSec / 86400)}d ago`;
    return `${d.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })} (${rel})`;
  }
  function formatSnapshotBytes(bytes) {
    if (!bytes || bytes < 1024) return `${bytes || 0} B`;
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  async function loadLocalSnapshots() {
    const listEl = document.getElementById("snapshots-list");
    const badgeEl = document.getElementById("snapshots-count-badge");
    if (!listEl) return;
    if (!invoke) {
      listEl.innerHTML = '<div class="restore-empty">Local snapshots are only available in the desktop app.</div>';
      return;
    }
    try {
      const raw = await invoke("list_local_snapshots");
      const items = JSON.parse(raw || "[]");
      if (badgeEl) {
        badgeEl.textContent = `${items.length} saved`;
      }
      if (!items.length) {
        listEl.innerHTML = '<div class="restore-empty">No local snapshots yet. Click Snapshot Now or edit a note to start history.</div>';
        return;
      }
      listEl.innerHTML = items.map((item) => {
        const titles = Array.isArray(item.previewTitles) && item.previewTitles.length ? item.previewTitles.join(", ") : "Empty notes list";
        const meta = `${item.noteCount} note${item.noteCount === 1 ? "" : "s"} \xB7 ${formatSnapshotBytes(item.sizeBytes)} \xB7 ${titles}`;
        return `
          <div class="restore-item snapshot-item">
            <div class="restore-item-info">
              <div class="restore-item-title">${escapeHtml(formatSnapshotTime(item.createdAt))}</div>
              <div class="restore-item-meta" title="${escapeHtml(titles)}">${escapeHtml(meta)}</div>
            </div>
            <div class="snapshot-item-actions">
              <button type="button" class="btn-restore no-drag" data-snapshot-restore="${escapeHtml(item.filename)}">Restore</button>
              <button type="button" class="btn-snapshot-delete no-drag" data-snapshot-delete="${escapeHtml(item.filename)}" title="Delete snapshot" aria-label="Delete snapshot">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
                </svg>
              </button>
            </div>
          </div>
        `;
      }).join("");
    } catch (err) {
      setSnapshotsStatus(`Status: Error - ${err}`, "#ff4d4d");
    }
  }
  async function createLocalSnapshotNow() {
    if (!invoke) {
      setSnapshotsStatus("Status: Only available in the desktop app", "#ff4d4d");
      return;
    }
    setSnapshotsStatus("Status: Creating snapshot...");
    try {
      await invoke("create_local_snapshot");
      setSnapshotsStatus(`Status: Snapshot saved - ${(/* @__PURE__ */ new Date()).toLocaleTimeString()}`, "#3cd69e");
      await loadLocalSnapshots();
    } catch (err) {
      setSnapshotsStatus(`Status: Error - ${err}`, "#ff4d4d");
    }
  }
  function initSnapshotsListDelegation() {
    const listEl = document.getElementById("snapshots-list");
    if (!listEl) return;
    listEl.addEventListener("click", async (e) => {
      const restoreBtn = e.target.closest("button[data-snapshot-restore]");
      if (restoreBtn) {
        const filename = restoreBtn.getAttribute("data-snapshot-restore");
        if (!filename || !invoke) return;
        const ok = await showCustomConfirm(
          "Restore this snapshot? Your current notes will be automatically saved as a new snapshot first so you can undo anytime.",
          "Restore Local Snapshot"
        );
        if (!ok) return;
        setSnapshotsStatus("Status: Restoring snapshot...");
        try {
          await invoke("restore_local_snapshot", { filename });
          await loadAllNotes(false);
          await loadLocalSnapshots();
          setSnapshotsStatus(`Status: Restored snapshot - ${(/* @__PURE__ */ new Date()).toLocaleTimeString()}`, "#3cd69e");
        } catch (err) {
          setSnapshotsStatus(`Status: Restore failed - ${err}`, "#ff4d4d");
          await showCustomAlert(String(err), "Restore Failed");
        }
        return;
      }
      const delBtn = e.target.closest("button[data-snapshot-delete]");
      if (delBtn) {
        const filename = delBtn.getAttribute("data-snapshot-delete");
        if (!filename || !invoke) return;
        try {
          await invoke("delete_local_snapshot", { filename });
          await loadLocalSnapshots();
          setSnapshotsStatus("Status: Snapshot deleted");
        } catch (err) {
          setSnapshotsStatus(`Status: Delete failed - ${err}`, "#ff4d4d");
        }
      }
    });
  }

  // src/js/dashboard/settings.js
  async function loadSettings() {
    if (invoke) {
      try {
        const sJson = await invoke("load_settings");
        const loaded = JSON.parse(sJson);
        if (loaded.colors) {
          state.settings = { ...state.settings, ...loaded };
        } else {
          state.settings = { ...state.settings, ...loaded, colors: state.settings.colors };
        }
      } catch (e) {
        console.error("Failed to load settings:", e);
      }
    } else {
      const sJson = localStorage.getItem("carrotnotes_settings");
      if (sJson) {
        try {
          state.settings = JSON.parse(sJson);
        } catch (_) {
        }
      }
    }
    state.settings.theme = normalizeThemeSetting(state.settings.theme);
    applyDashboardTheme(state.settings.theme);
    applyDashboardAlwaysOnTop(!!state.settings.dashboardAlwaysOnTop);
    if (invoke) {
      try {
        state.settings.startOnBoot = await invoke("get_autostart_enabled");
      } catch (e) {
        console.error("Failed to check autostart state:", e);
      }
    }
    populateSettingsUI();
    startSyncSchedulers();
  }
  function applyDashboardAlwaysOnTop(enabled) {
    const btn = document.getElementById("dashboard-aot-btn");
    if (btn) {
      btn.classList.toggle("is-active", !!enabled);
      btn.setAttribute("aria-pressed", enabled ? "true" : "false");
      btn.title = enabled ? "Always on Top (On)" : "Always on Top";
    }
    if (invoke) {
      invoke("set_always_on_top", { alwaysOnTop: !!enabled, noteId: null }).catch((err) => {
        console.error("set_always_on_top failed:", err);
        if (appWindow && typeof appWindow.setAlwaysOnTop === "function") {
          appWindow.setAlwaysOnTop(!!enabled).catch(console.error);
        }
      });
    } else if (appWindow && typeof appWindow.setAlwaysOnTop === "function") {
      appWindow.setAlwaysOnTop(!!enabled).catch(console.error);
    }
  }
  function toggleDashboardAlwaysOnTop() {
    state.settings.dashboardAlwaysOnTop = !state.settings.dashboardAlwaysOnTop;
    applyDashboardAlwaysOnTop(state.settings.dashboardAlwaysOnTop);
    saveSettings();
  }
  function normalizeStartInTrayMode(value) {
    if (value === "dashboard" || value === "notes" || value === "both") return value;
    return "both";
  }
  function updateStartInTrayModeUI() {
    const mode = normalizeStartInTrayMode(state.settings.startInTrayMode);
    const container = document.getElementById("start-in-tray-mode-segmented");
    if (!container) return;
    container.dataset.trayMode = mode;
    container.querySelectorAll(".theme-segment[data-tray-mode]").forEach((btn) => {
      const active = btn.dataset.trayMode === mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-checked", active ? "true" : "false");
    });
  }
  function setStartInTrayMode(mode) {
    state.settings.startInTrayMode = normalizeStartInTrayMode(mode);
    updateStartInTrayModeUI();
    saveSettings();
  }
  function populateSettingsUI() {
    const s = state.settings;
    updateThemeSegmentedUI();
    const startOnBootEl = document.getElementById("start-on-boot-toggle");
    if (startOnBootEl) {
      startOnBootEl.checked = !!s.startOnBoot;
    }
    const startInTrayEl = document.getElementById("start-in-tray-toggle");
    if (startInTrayEl) {
      startInTrayEl.checked = !!s.startInTray;
    }
    s.startInTrayMode = normalizeStartInTrayMode(s.startInTrayMode);
    updateStartInTrayModeUI();
    const notesTaskbarEl = document.getElementById("notes-taskbar-toggle");
    if (notesTaskbarEl) {
      notesTaskbarEl.checked = s.notesInTaskbar !== false;
    }
    const defaultAotEl = document.getElementById("default-aot-toggle");
    if (defaultAotEl) {
      defaultAotEl.checked = !!s.defaultAlwaysOnTop;
    }
    const enableShadeEl = document.getElementById("enable-shade-toggle");
    if (enableShadeEl) {
      enableShadeEl.checked = s.enableShadeMode !== false;
    }
    const enableSelTbEl = document.getElementById("enable-selection-toolbar-toggle");
    if (enableSelTbEl) {
      enableSelTbEl.checked = s.enableSelectionToolbar !== false;
    }
    const enableChecklistEl = document.getElementById("enable-checklist-progress-toggle");
    if (enableChecklistEl) {
      const enabled = s.enableChecklistProgress !== void 0 ? s.enableChecklistProgress !== false : s.showChecklistProgress !== false;
      enableChecklistEl.checked = enabled;
    }
    const defaultChecklistEl = document.getElementById("default-checklist-progress-toggle");
    if (defaultChecklistEl) {
      defaultChecklistEl.checked = s.defaultChecklistProgress !== false;
    }
    const showArchiveMenuEl = document.getElementById("show-archive-note-menu-toggle");
    if (showArchiveMenuEl) {
      showArchiveMenuEl.checked = s.showArchiveInNoteMenu !== false;
    }
    const closeOnArchiveEl = document.getElementById("close-note-on-archive-toggle");
    if (closeOnArchiveEl) {
      closeOnArchiveEl.checked = s.closeNoteOnArchive !== false;
    }
    const gs = s.globalShortcut || { enabled: false, shortcut: "Alt+Shift+N", action: "create_note" };
    s.globalShortcut = gs;
    const gsToggle = document.getElementById("global-shortcut-toggle");
    const gsRecorder = document.getElementById("global-shortcut-recorder");
    const gsAction = document.getElementById("global-shortcut-action");
    const gsConfig = document.getElementById("global-shortcut-config");
    if (gsToggle) gsToggle.checked = !!gs.enabled;
    if (gsRecorder) {
      const sc = gs.shortcut || "Alt+Shift+N";
      gsRecorder.dataset.shortcut = sc;
      gsRecorder.textContent = formatShortcutForDisplay(sc);
      syncShortcutModPills(sc);
    }
    if (gsAction) gsAction.value = gs.action || "create_note";
    if (gsConfig) gsConfig.style.display = gs.enabled ? "flex" : "none";
    document.getElementById("strict-readonly-toggle").checked = s.readOnlyMode;
    document.getElementById("default-readonly-toggle").checked = s.defaultReadOnly || false;
    document.getElementById("autosave-toggle").checked = s.autosave;
    document.getElementById("autosave-interval").value = s.autosaveInterval;
    document.getElementById("default-width").value = s.defaultSize.width;
    document.getElementById("default-height").value = s.defaultSize.height;
    rebuildUIFontSelects();
    s.localSnapshots = {
      enabled: true,
      intervalMinutes: 5,
      maxCount: 25,
      onDelete: true,
      ...s.localSnapshots || {}
    };
    const snapAutoEl = document.getElementById("snapshots-auto-toggle");
    if (snapAutoEl) {
      const autoEnabled = s.localSnapshots.enabled !== false;
      snapAutoEl.checked = autoEnabled;
      document.getElementById("snapshots-interval-select").value = String(s.localSnapshots.intervalMinutes || 5);
      document.getElementById("snapshots-max-select").value = String(s.localSnapshots.maxCount || 25);
      document.getElementById("snapshots-on-delete-toggle").checked = s.localSnapshots.onDelete !== false;
      const autoOptionsEl = document.getElementById("snapshots-auto-options");
      if (autoOptionsEl) {
        autoOptionsEl.style.display = autoEnabled ? "" : "none";
      }
    }
    document.getElementById("local-sync-toggle").checked = s.localSync.enabled;
    document.getElementById("local-sync-dir").value = s.localSync.dir || "";
    document.getElementById("local-sync-mode").value = s.localSync.mode;
    document.getElementById("local-sync-interval").value = s.localSync.interval;
    document.getElementById("cloud-sync-toggle").checked = s.cloudSync.enabled;
    document.getElementById("cloud-sync-endpoint").value = s.cloudSync.endpoint || "";
    document.getElementById("cloud-sync-token").value = s.cloudSync.token || "";
    document.getElementById("cloud-sync-mode").value = s.cloudSync.mode;
    document.getElementById("cloud-sync-interval").value = s.cloudSync.interval;
    s.webdavSync = {
      enabled: false,
      url: "",
      username: "",
      password: "",
      mode: "manual",
      interval: 60,
      ...s.webdavSync || {}
    };
    const wdToggle = document.getElementById("webdav-sync-toggle");
    if (wdToggle) {
      wdToggle.checked = !!s.webdavSync.enabled;
      document.getElementById("webdav-sync-url").value = s.webdavSync.url || "";
      document.getElementById("webdav-sync-username").value = s.webdavSync.username || "";
      document.getElementById("webdav-sync-password").value = s.webdavSync.password || "";
      document.getElementById("webdav-sync-mode").value = s.webdavSync.mode || "manual";
      document.getElementById("webdav-sync-interval").value = s.webdavSync.interval || 60;
    }
    updateIntervalVisibility();
    updateDependentPreferenceGroups();
    updateSyncDisabledStates();
    renderColorManager();
    renderCustomFontsAndSizes();
  }
  function updateDependentPreferenceGroups() {
    const s = state.settings;
    const checklistEnabled = s.enableChecklistProgress !== void 0 ? s.enableChecklistProgress !== false : s.showChecklistProgress !== false;
    const defaultChecklistGroup = document.getElementById("default-checklist-progress-group");
    if (defaultChecklistGroup) {
      defaultChecklistGroup.style.display = checklistEnabled ? "flex" : "none";
    }
    const closeOnArchiveGroup = document.getElementById("close-note-on-archive-group");
    if (closeOnArchiveGroup) {
      closeOnArchiveGroup.style.display = s.showArchiveInNoteMenu !== false ? "flex" : "none";
    }
    const trayModeGroup = document.getElementById("start-in-tray-mode-group");
    if (trayModeGroup) {
      trayModeGroup.style.display = s.startInTray ? "block" : "none";
    }
    const startInTrayRow = document.getElementById("start-in-tray-row");
    if (startInTrayRow) {
      startInTrayRow.classList.toggle("pref-row-no-border", !!s.startInTray);
    }
  }
  function readSettingsFromUI() {
    const s = state.settings;
    const activeThemeBtn = document.querySelector("#theme-mode-segmented .theme-segment.active");
    if (activeThemeBtn) {
      s.theme = normalizeThemeSetting(activeThemeBtn.dataset.theme);
    }
    const startOnBootEl = document.getElementById("start-on-boot-toggle");
    if (startOnBootEl) {
      s.startOnBoot = startOnBootEl.checked;
    }
    const startInTrayEl = document.getElementById("start-in-tray-toggle");
    if (startInTrayEl) {
      s.startInTray = startInTrayEl.checked;
    }
    const activeTrayModeBtn = document.querySelector("#start-in-tray-mode-segmented .theme-segment.active");
    if (activeTrayModeBtn) {
      s.startInTrayMode = normalizeStartInTrayMode(activeTrayModeBtn.dataset.trayMode);
    }
    const defaultAotEl = document.getElementById("default-aot-toggle");
    if (defaultAotEl) {
      s.defaultAlwaysOnTop = defaultAotEl.checked;
    }
    const notesTaskbarEl = document.getElementById("notes-taskbar-toggle");
    if (notesTaskbarEl) {
      const prevTaskbar = s.notesInTaskbar !== false;
      s.notesInTaskbar = notesTaskbarEl.checked;
      if (invoke && prevTaskbar !== s.notesInTaskbar) {
        invoke("set_all_windows_skip_taskbar", { skipTaskbar: !s.notesInTaskbar }).catch((err) => {
          console.error("set_all_windows_skip_taskbar failed:", err);
        });
      }
    }
    const enableShadeEl = document.getElementById("enable-shade-toggle");
    if (enableShadeEl) {
      s.enableShadeMode = enableShadeEl.checked;
    }
    const enableSelTbEl = document.getElementById("enable-selection-toolbar-toggle");
    if (enableSelTbEl) {
      s.enableSelectionToolbar = enableSelTbEl.checked;
    }
    const enableChecklistEl = document.getElementById("enable-checklist-progress-toggle");
    if (enableChecklistEl) {
      s.enableChecklistProgress = enableChecklistEl.checked;
    }
    const defaultChecklistEl = document.getElementById("default-checklist-progress-toggle");
    if (defaultChecklistEl) {
      s.defaultChecklistProgress = defaultChecklistEl.checked;
    }
    const showArchiveMenuEl = document.getElementById("show-archive-note-menu-toggle");
    if (showArchiveMenuEl) {
      s.showArchiveInNoteMenu = showArchiveMenuEl.checked;
    }
    const closeOnArchiveEl = document.getElementById("close-note-on-archive-toggle");
    if (closeOnArchiveEl) {
      s.closeNoteOnArchive = closeOnArchiveEl.checked;
    }
    const gsToggle = document.getElementById("global-shortcut-toggle");
    const gsRecorder = document.getElementById("global-shortcut-recorder");
    const gsAction = document.getElementById("global-shortcut-action");
    s.globalShortcut = {
      enabled: gsToggle ? gsToggle.checked : false,
      shortcut: gsRecorder && gsRecorder.dataset.shortcut ? gsRecorder.dataset.shortcut : "Alt+Shift+N",
      action: gsAction ? gsAction.value : "create_note"
    };
    s.readOnlyMode = document.getElementById("strict-readonly-toggle").checked;
    s.defaultReadOnly = document.getElementById("default-readonly-toggle").checked;
    s.autosave = document.getElementById("autosave-toggle").checked;
    s.autosaveInterval = parseInt(document.getElementById("autosave-interval").value, 10) || 5;
    s.defaultSize.width = parseInt(document.getElementById("default-width").value, 10) || 280;
    s.defaultSize.height = parseInt(document.getElementById("default-height").value, 10) || 300;
    s.defaultFont.family = document.getElementById("default-font-family").value;
    s.defaultFont.size = document.getElementById("default-font-size").value;
    const firstActiveColor = s.colors.find((c) => c.enabled) || s.colors[0];
    s.defaultColor = firstActiveColor ? firstActiveColor.id : "theme-orange";
    s.localSync.enabled = document.getElementById("local-sync-toggle").checked;
    s.localSync.dir = document.getElementById("local-sync-dir").value.trim();
    s.localSync.mode = document.getElementById("local-sync-mode").value;
    s.localSync.interval = parseInt(document.getElementById("local-sync-interval").value, 10) || 60;
    s.cloudSync.enabled = document.getElementById("cloud-sync-toggle").checked;
    s.cloudSync.endpoint = document.getElementById("cloud-sync-endpoint").value.trim();
    s.cloudSync.token = document.getElementById("cloud-sync-token").value.trim();
    s.cloudSync.mode = document.getElementById("cloud-sync-mode").value;
    s.cloudSync.interval = parseInt(document.getElementById("cloud-sync-interval").value, 10) || 60;
    if (!s.webdavSync) {
      s.webdavSync = { enabled: false, url: "", username: "", password: "", mode: "manual", interval: 60 };
    }
    const wdToggle = document.getElementById("webdav-sync-toggle");
    if (wdToggle) {
      s.webdavSync.enabled = wdToggle.checked;
      s.webdavSync.url = document.getElementById("webdav-sync-url").value.trim();
      s.webdavSync.username = document.getElementById("webdav-sync-username").value.trim();
      s.webdavSync.password = document.getElementById("webdav-sync-password").value;
      s.webdavSync.mode = document.getElementById("webdav-sync-mode").value;
      s.webdavSync.interval = parseInt(document.getElementById("webdav-sync-interval").value, 10) || 60;
    }
    const snapAutoEl = document.getElementById("snapshots-auto-toggle");
    if (snapAutoEl) {
      s.localSnapshots = {
        enabled: snapAutoEl.checked,
        intervalMinutes: parseInt(document.getElementById("snapshots-interval-select").value, 10) || 5,
        maxCount: parseInt(document.getElementById("snapshots-max-select").value, 10) || 25,
        onDelete: document.getElementById("snapshots-on-delete-toggle").checked
      };
    }
  }
  function setThemeMode(mode) {
    state.settings.theme = normalizeThemeSetting(mode);
    updateThemeSegmentedUI();
    applyDashboardTheme(state.settings.theme);
    saveSettings();
  }
  async function toggleStartOnBoot() {
    const el = document.getElementById("start-on-boot-toggle");
    if (!el) return;
    const desired = el.checked;
    if (invoke) {
      try {
        const actual = await invoke("set_autostart_enabled", { enabled: desired });
        el.checked = !!actual;
        state.settings.startOnBoot = !!actual;
      } catch (e) {
        console.error("Failed to update start on boot:", e);
        el.checked = !desired;
        state.settings.startOnBoot = !desired;
        const msg = typeof e === "string" ? e : e?.message || "Could not update system startup setting.";
        showCustomAlert("Start on Boot", msg);
        return;
      }
    } else {
      state.settings.startOnBoot = desired;
    }
    saveSettings();
  }
  function saveSettings() {
    readSettingsFromUI();
    updateIntervalVisibility();
    updateDependentPreferenceGroups();
    updateSyncDisabledStates();
    const settingsJson = JSON.stringify(state.settings);
    localStorage.setItem("carrotnotes_settings", settingsJson);
    if (invoke) {
      invoke("save_settings", { settingsJson }).then(() => {
        if (emit) {
          emit("settings-changed");
        }
      }).catch(console.error);
    }
    applyDashboardTheme(state.settings.theme);
    startSyncSchedulers();
  }
  function renderColorManager() {
    const container = document.getElementById("color-manager-list");
    if (!container) return;
    container.innerHTML = "";
    const colors = state.settings.colors;
    colors.forEach((color, index) => {
      const item = document.createElement("div");
      item.className = "color-item";
      const left = document.createElement("div");
      left.className = "color-item-left";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = color.enabled;
      checkbox.title = "Enable color";
      checkbox.addEventListener("change", () => {
        color.enabled = checkbox.checked;
        saveSettings();
      });
      const dot = document.createElement("span");
      dot.className = "color-preview-dot";
      dot.style.backgroundColor = color.isBuiltIn ? color.dot : color.bg;
      const label = document.createElement("span");
      label.className = "color-label";
      label.innerText = color.name;
      const badge = document.createElement("span");
      badge.className = "color-badge";
      badge.innerText = color.isBuiltIn ? "Built-in" : "Custom";
      left.appendChild(checkbox);
      left.appendChild(dot);
      left.appendChild(label);
      left.appendChild(badge);
      const firstActiveColor = colors.find((c) => c.enabled) || colors[0];
      if (firstActiveColor && firstActiveColor.id === color.id) {
        const defBadge = document.createElement("span");
        defBadge.className = "color-badge";
        defBadge.style.backgroundColor = "var(--primary-color)";
        defBadge.style.color = "white";
        defBadge.style.fontSize = "9px";
        defBadge.innerText = "Default";
        left.appendChild(defBadge);
      }
      const actions = document.createElement("div");
      actions.className = "color-item-actions";
      const upBtn = document.createElement("button");
      upBtn.className = "btn-arrow";
      upBtn.title = "Move Up";
      upBtn.disabled = index === 0;
      upBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <line x1="12" y1="19" x2="12" y2="5"></line>
        <polyline points="5 12 12 5 19 12"></polyline>
      </svg>
    `;
      upBtn.addEventListener("click", () => {
        if (index > 0) {
          const temp = colors[index - 1];
          colors[index - 1] = colors[index];
          colors[index] = temp;
          saveSettings();
          renderColorManager();
        }
      });
      const downBtn = document.createElement("button");
      downBtn.className = "btn-arrow";
      downBtn.title = "Move Down";
      downBtn.disabled = index === colors.length - 1;
      downBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <line x1="12" y1="5" x2="12" y2="19"></line>
        <polyline points="19 12 12 19 5 12"></polyline>
      </svg>
    `;
      downBtn.addEventListener("click", () => {
        if (index < colors.length - 1) {
          const temp = colors[index + 1];
          colors[index + 1] = colors[index];
          colors[index] = temp;
          saveSettings();
          renderColorManager();
        }
      });
      actions.appendChild(upBtn);
      actions.appendChild(downBtn);
      if (!color.isBuiltIn) {
        const delBtn = document.createElement("button");
        delBtn.className = "btn-color-delete";
        delBtn.title = "Delete Custom Color";
        delBtn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="3 6 5 6 21 6"></polyline>
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
        </svg>
      `;
        delBtn.addEventListener("click", async () => {
          if (await showCustomConfirm(`Remove custom color "${color.name}"?`, "Delete Color")) {
            if (state.settings.defaultColor === color.id) {
              state.settings.defaultColor = "theme-orange";
            }
            state.settings.colors = state.settings.colors.filter((c) => c.id !== color.id);
            saveSettings();
            renderColorManager();
          }
        });
        actions.appendChild(delBtn);
      }
      item.appendChild(left);
      item.appendChild(actions);
      container.appendChild(item);
    });
  }
  async function addCustomColor() {
    const nameEl = document.getElementById("new-color-name");
    const bgEl = document.getElementById("new-color-bg");
    const textEl = document.getElementById("new-color-text");
    const name = nameEl.value.trim();
    if (!name) {
      await showCustomAlert("Please enter a color name", "Missing Input");
      return;
    }
    const newColor = {
      id: "custom_" + Date.now(),
      name,
      bg: bgEl.value,
      text: textEl.value,
      isBuiltIn: false,
      enabled: true
    };
    state.settings.colors.push(newColor);
    nameEl.value = "";
    saveSettings();
    renderColorManager();
  }
  function rebuildUIFontSelects() {
    const familySelect = document.getElementById("default-font-family");
    const sizeSelect = document.getElementById("default-font-size");
    if (!familySelect || !sizeSelect) return;
    const currentFamily = state.settings.defaultFont.family;
    const currentSize = state.settings.defaultFont.size;
    familySelect.innerHTML = `
    <option value="Caveat">Handwriting</option>
    <option value="Inter">Inter (UI)</option>
    <option value="Roboto">Roboto</option>
    <option value="Courier Prime">Monospace</option>
  `;
    if (state.settings.customFonts) {
      state.settings.customFonts.forEach((font) => {
        const opt = document.createElement("option");
        opt.value = font;
        opt.innerText = font;
        familySelect.appendChild(opt);
      });
    }
    familySelect.value = currentFamily;
    if (!familySelect.value && familySelect.options.length > 0) {
      familySelect.value = familySelect.options[0].value;
    }
    sizeSelect.innerHTML = `
    <option value="14px">14px</option>
    <option value="16px">16px</option>
    <option value="18px">18px</option>
    <option value="20px">20px</option>
    <option value="22px">22px</option>
    <option value="24px">24px</option>
    <option value="28px">28px</option>
  `;
    if (state.settings.customFontSizes) {
      state.settings.customFontSizes.forEach((size) => {
        let normalized = size;
        if (!normalized.endsWith("px")) normalized += "px";
        const opt = document.createElement("option");
        opt.value = normalized;
        opt.innerText = normalized;
        const exists = Array.from(sizeSelect.options).some((o) => o.value === normalized);
        if (!exists) {
          sizeSelect.appendChild(opt);
        }
      });
    }
    sizeSelect.value = currentSize;
    if (!sizeSelect.value && sizeSelect.options.length > 0) {
      sizeSelect.value = sizeSelect.options[0].value;
    }
    initCustomSelects();
  }
  function renderCustomFontsAndSizes() {
    const fontsContainer = document.getElementById("custom-fonts-manager-list");
    const sizesContainer = document.getElementById("custom-sizes-manager-list");
    if (!fontsContainer || !sizesContainer) return;
    fontsContainer.innerHTML = "";
    sizesContainer.innerHTML = "";
    if (!state.settings.customFonts || state.settings.customFonts.length === 0) {
      fontsContainer.innerHTML = '<div style="font-size: 11px; opacity: 0.5; padding: 4px;">No custom fonts</div>';
    } else {
      state.settings.customFonts.forEach((font) => {
        const item = document.createElement("div");
        item.className = "color-item";
        item.style.padding = "6px 10px";
        const name = document.createElement("span");
        name.className = "color-label";
        name.style.fontSize = "12px";
        name.innerText = font;
        const delBtn = document.createElement("button");
        delBtn.className = "btn-color-delete";
        delBtn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width:12px; height:12px;">
          <polyline points="3 6 5 6 21 6"></polyline>
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
        </svg>
      `;
        delBtn.addEventListener("click", () => {
          state.settings.customFonts = state.settings.customFonts.filter((f) => f !== font);
          saveSettings();
          renderCustomFontsAndSizes();
          rebuildUIFontSelects();
        });
        item.appendChild(name);
        item.appendChild(delBtn);
        fontsContainer.appendChild(item);
      });
    }
    if (!state.settings.customFontSizes || state.settings.customFontSizes.length === 0) {
      sizesContainer.innerHTML = '<div style="font-size: 11px; opacity: 0.5; padding: 4px;">No custom sizes</div>';
    } else {
      state.settings.customFontSizes.forEach((size) => {
        const item = document.createElement("div");
        item.className = "color-item";
        item.style.padding = "6px 10px";
        const name = document.createElement("span");
        name.className = "color-label";
        name.style.fontSize = "12px";
        name.innerText = size.endsWith("px") ? size : size + "px";
        const delBtn = document.createElement("button");
        delBtn.className = "btn-color-delete";
        delBtn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width:12px; height:12px;">
          <polyline points="3 6 5 6 21 6"></polyline>
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
        </svg>
      `;
        delBtn.addEventListener("click", () => {
          state.settings.customFontSizes = state.settings.customFontSizes.filter((s) => s !== size);
          saveSettings();
          renderCustomFontsAndSizes();
          rebuildUIFontSelects();
        });
        item.appendChild(name);
        item.appendChild(delBtn);
        sizesContainer.appendChild(item);
      });
    }
  }
  async function addCustomFont() {
    const input = document.getElementById("new-font-name");
    const font = input.value.trim();
    if (!font) {
      await showCustomAlert("Please enter a font name", "Missing Input");
      return;
    }
    if (!state.settings.customFonts) state.settings.customFonts = [];
    if (!state.settings.customFonts.includes(font)) {
      state.settings.customFonts.push(font);
    }
    input.value = "";
    saveSettings();
    renderCustomFontsAndSizes();
    rebuildUIFontSelects();
  }
  async function addCustomFontSize() {
    const input = document.getElementById("new-font-size");
    let size = input.value.trim();
    if (!size) {
      await showCustomAlert("Please enter a font size", "Missing Input");
      return;
    }
    if (!size.endsWith("px")) {
      size += "px";
    }
    if (!state.settings.customFontSizes) state.settings.customFontSizes = [];
    if (!state.settings.customFontSizes.includes(size)) {
      state.settings.customFontSizes.push(size);
    }
    input.value = "";
    saveSettings();
    renderCustomFontsAndSizes();
    rebuildUIFontSelects();
  }
  function stepNumberInput(id, direction) {
    const input = document.getElementById(id);
    if (input && !input.disabled) {
      if (direction === "up") input.stepUp();
      else input.stepDown();
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  // src/js/dashboard/reminders.js
  function plainPreview(content) {
    if (!content) return "Reminder due now.";
    const text = window.CarrotMarkdown ? window.CarrotMarkdown.plainTextPreview(content) : String(content);
    const trimmed = text.trim();
    if (!trimmed) return "Reminder due now.";
    return trimmed.length > 140 ? trimmed.slice(0, 140) + "\u2026" : trimmed;
  }
  function checkDueReminders() {
    const now = Date.now();
    let changed = false;
    for (const note of state.notes) {
      const title = `Reminder: ${note.title || "Untitled Note"}`;
      const body = plainPreview(note.content);
      if (Array.isArray(note.reminders)) {
        for (const rem of note.reminders) {
          if (rem && typeof rem.at === "number" && !rem.fired && now >= rem.at) {
            rem.fired = true;
            changed = true;
            if (invoke) {
              invoke("send_reminder_notification", { title, body }).catch(console.error);
            }
          }
        }
      } else if (typeof note.reminderAt === "number" && !note.reminderFired && now >= note.reminderAt) {
        note.reminderFired = true;
        changed = true;
        if (invoke) {
          invoke("send_reminder_notification", { title, body }).catch(console.error);
        }
      }
    }
    if (changed) {
      persistNotes();
      renderNotesList();
    }
  }
  function startReminderScheduler() {
    if (state.reminderTimer) {
      clearInterval(state.reminderTimer);
    }
    checkDueReminders();
    state.reminderTimer = setInterval(checkDueReminders, 15e3);
  }

  // src/js/dashboard/updates.js
  function openExternalLink(url) {
    if (!url) return;
    if (invoke) {
      invoke("open_external_url", { url }).catch((err) => {
        console.error("Failed to open external URL:", err);
      });
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  }
  async function copyAboutDataDir() {
    const codeEl = document.getElementById("about-data-dir");
    const btn = document.getElementById("about-copy-path-btn");
    if (!codeEl || !btn) return;
    const text = codeEl.textContent.trim();
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch (_) {
    }
    if (!copied) {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch (e) {
        console.error("Failed to copy data path:", e);
      }
    }
    if (copied) {
      const prev = btn.textContent;
      btn.textContent = "Copied!";
      setTimeout(() => {
        btn.textContent = prev;
      }, 1400);
    }
  }
  function showUpdateUI(info) {
    state.latestUpdateInfo = info;
    const banner = document.getElementById("update-banner");
    const msg = document.getElementById("update-banner-msg");
    const dot = document.getElementById("about-update-dot");
    const statusEl = document.getElementById("about-update-status");
    const checkBtn = document.getElementById("about-check-update-btn");
    if (info && info.updateAvailable) {
      if (msg) msg.textContent = `Update v${info.latestVersion} available`;
      if (banner) banner.style.display = "flex";
      if (dot) dot.classList.add("visible");
      if (statusEl) statusEl.textContent = `v${info.latestVersion} is ready to install`;
      if (checkBtn) checkBtn.textContent = `Install v${info.latestVersion}`;
    } else {
      if (banner) banner.style.display = "none";
      if (dot) dot.classList.remove("visible");
    }
  }
  function formatUpdateBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${bytes} B`;
  }
  function setUpdateProgressBars(visible, percent, indeterminate = false) {
    const tracks = [
      document.getElementById("update-banner-progress"),
      document.getElementById("about-update-progress")
    ];
    const fills = [
      document.getElementById("update-banner-progress-fill"),
      document.getElementById("about-update-progress-fill")
    ];
    tracks.forEach((t) => {
      if (t) t.style.display = visible ? "block" : "none";
    });
    fills.forEach((f) => {
      if (!f) return;
      f.classList.toggle("indeterminate", !!indeterminate);
      if (!indeterminate && typeof percent === "number") {
        f.style.width = `${Math.max(0, Math.min(100, percent))}%`;
      }
    });
  }
  function applyUpdateProgressPayload(payload) {
    if (!payload) return;
    const msgEl = document.getElementById("update-banner-msg");
    const statusEl = document.getElementById("about-update-status");
    const bannerBtn = document.getElementById("update-banner-install");
    const aboutBtn = document.getElementById("about-check-update-btn");
    const versionLabel = state.latestUpdateInfo?.latestVersion ? `v${state.latestUpdateInfo.latestVersion}` : "update";
    if (payload.stage === "downloading") {
      const hasTotal = typeof payload.total === "number" && payload.total > 0;
      const pct = typeof payload.percent === "number" ? payload.percent : null;
      let text = payload.message || `Downloading ${versionLabel}...`;
      if (hasTotal && pct !== null) {
        text = `Downloading ${versionLabel} \u2014 ${pct}% (${formatUpdateBytes(payload.downloaded)} / ${formatUpdateBytes(payload.total)})`;
      } else if (payload.downloaded > 0) {
        text = `Downloading ${versionLabel} \u2014 ${formatUpdateBytes(payload.downloaded)}`;
      }
      if (msgEl) msgEl.textContent = text;
      if (statusEl) statusEl.textContent = text;
      if (bannerBtn) bannerBtn.textContent = pct !== null ? `${pct}%` : "Downloading...";
      if (aboutBtn) aboutBtn.textContent = pct !== null ? `Downloading ${pct}%` : "Downloading...";
      setUpdateProgressBars(true, pct ?? 0, !hasTotal);
    } else if (payload.stage === "installing") {
      const text = payload.message || "Installing update...";
      if (msgEl) msgEl.textContent = text;
      if (statusEl) statusEl.textContent = text;
      if (bannerBtn) bannerBtn.textContent = "Installing...";
      if (aboutBtn) aboutBtn.textContent = "Installing...";
      setUpdateProgressBars(true, 100, true);
    } else if (payload.stage === "restarting") {
      const text = payload.message || "Restarting Carrot Notes...";
      if (msgEl) msgEl.textContent = text;
      if (statusEl) statusEl.textContent = text;
      if (bannerBtn) bannerBtn.textContent = "Restarting...";
      if (aboutBtn) aboutBtn.textContent = "Restarting...";
      setUpdateProgressBars(true, 100, false);
    } else if (payload.stage === "error") {
      setUpdateProgressBars(false, 0, false);
      if (msgEl && state.latestUpdateInfo?.latestVersion) {
        msgEl.textContent = `Update v${state.latestUpdateInfo.latestVersion} available`;
      }
      if (statusEl && payload.message) statusEl.textContent = payload.message;
    }
  }
  async function runUpdateInstall() {
    if (!invoke || !state.latestUpdateInfo || !state.latestUpdateInfo.updateAvailable) return;
    const bannerBtn = document.getElementById("update-banner-install");
    const dismissBtn = document.getElementById("update-banner-dismiss");
    const aboutBtn = document.getElementById("about-check-update-btn");
    const statusEl = document.getElementById("about-update-status");
    const msgEl = document.getElementById("update-banner-msg");
    const mode = state.latestUpdateInfo.installMode || "browser";
    const isBrowserFallback = mode === "browser" || mode === "flatpak";
    if (bannerBtn) {
      bannerBtn.disabled = true;
      bannerBtn.textContent = isBrowserFallback ? "Opening..." : "Starting...";
    }
    if (dismissBtn) dismissBtn.style.display = "none";
    if (aboutBtn) {
      aboutBtn.disabled = true;
      aboutBtn.textContent = isBrowserFallback ? "Opening..." : "Starting...";
    }
    if (statusEl) statusEl.textContent = isBrowserFallback ? "Opening download page..." : "Connecting to GitHub...";
    if (!isBrowserFallback) {
      if (msgEl) msgEl.textContent = `Downloading v${state.latestUpdateInfo.latestVersion}...`;
      setUpdateProgressBars(true, 0, true);
    }
    try {
      const result = await invoke("install_update", {
        downloadUrl: state.latestUpdateInfo.downloadUrl,
        assetName: state.latestUpdateInfo.assetName || "",
        installMode: state.latestUpdateInfo.installMode || "browser"
      });
      if (statusEl) statusEl.textContent = result;
      setUpdateProgressBars(false, 0, false);
    } catch (e) {
      console.error("Update install failed:", e);
      setUpdateProgressBars(false, 0, false);
      if (statusEl) statusEl.textContent = String(e);
      if (msgEl && state.latestUpdateInfo?.latestVersion) {
        msgEl.textContent = `Update v${state.latestUpdateInfo.latestVersion} available`;
      }
    } finally {
      if (dismissBtn) dismissBtn.style.display = "";
      if (bannerBtn) {
        bannerBtn.disabled = false;
        bannerBtn.textContent = "Update Now";
      }
      if (aboutBtn) {
        aboutBtn.disabled = false;
        aboutBtn.textContent = state.latestUpdateInfo?.updateAvailable ? `Install v${state.latestUpdateInfo.latestVersion}` : "Check for Updates";
      }
    }
  }
  async function checkForUpdatesUI(manual = false) {
    if (!invoke) return;
    const aboutBtn = document.getElementById("about-check-update-btn");
    const statusEl = document.getElementById("about-update-status");
    if (manual && state.latestUpdateInfo && state.latestUpdateInfo.updateAvailable) {
      await runUpdateInstall();
      return;
    }
    if (manual) {
      if (aboutBtn) {
        aboutBtn.disabled = true;
        aboutBtn.textContent = "Checking...";
      }
      if (statusEl) statusEl.textContent = "";
    }
    try {
      const info = await invoke("check_for_updates", { notify: !manual });
      showUpdateUI(info);
      if (manual && !info.updateAvailable && statusEl) {
        statusEl.textContent = `You're up to date (v${info.currentVersion})`;
      }
    } catch (e) {
      if (manual && statusEl) {
        statusEl.textContent = "Offline or unable to check updates";
      }
    } finally {
      if (aboutBtn) {
        aboutBtn.disabled = false;
        if (!state.latestUpdateInfo || !state.latestUpdateInfo.updateAvailable) {
          aboutBtn.textContent = "Check for Updates";
        }
      }
    }
  }
  async function initAboutTab() {
    if (navigator.platform && /mac/i.test(navigator.platform)) {
      document.querySelectorAll("#tab-about .mod-key").forEach((el) => {
        el.textContent = "\u2318";
      });
    }
    document.querySelectorAll("#tab-about [data-url]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        openExternalLink(el.getAttribute("data-url"));
      });
    });
    document.getElementById("about-copy-path-btn")?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      copyAboutDataDir();
    });
    document.getElementById("about-check-update-btn")?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      checkForUpdatesUI(true);
    });
    document.getElementById("update-banner-install")?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      runUpdateInstall();
    });
    document.getElementById("update-banner-dismiss")?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const banner = document.getElementById("update-banner");
      if (banner) banner.style.display = "none";
    });
    if (listen) {
      listen("update-progress", (event) => {
        applyUpdateProgressPayload(event?.payload);
      }).catch(console.error);
    }
    if (!invoke) return;
    try {
      const info = await invoke("get_app_info");
      const versionEl = document.getElementById("about-version-badge");
      const dirEl = document.getElementById("about-data-dir");
      if (versionEl && info && info.version) {
        versionEl.textContent = `v${info.version}`;
      }
      if (dirEl && info && info.dataDir) {
        dirEl.textContent = info.dataDir;
        dirEl.title = info.dataDir;
        dirEl.dataset.hydrated = "true";
      }
    } catch (e) {
      console.error("Failed to load app info:", e);
    }
    setTimeout(() => {
      checkForUpdatesUI(false);
    }, 3e3);
  }

  // src/js/dashboard/context-menu.js
  var ICONS = {
    plus: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>',
    search: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>',
    pin: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="17" x2="12" y2="22"></line><path d="M5 17h14v-1.76a2 2 0 0 0-.44-1.24l-2.78-3.55A2 2 0 0 1 15 9.21V5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v4.21a2 2 0 0 1-.78 1.24L5.44 14a2 2 0 0 0-.44 1.24V17z"></path></svg>',
    window: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>',
    closeWindow: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="9" y1="9" x2="15" y2="15"></line><line x1="15" y1="9" x2="9" y2="15"></line></svg>',
    copy: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>',
    cut: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><circle cx="6" cy="6" r="3"></circle><circle cx="6" cy="18" r="3"></circle><line x1="20" y1="4" x2="8.12" y2="15.88"></line><line x1="14.47" y1="14.48" x2="20" y2="20"></line><line x1="8.12" y1="8.12" x2="12" y2="12"></line></svg>',
    paste: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><rect x="8" y="2" width="8" height="4" rx="1" ry="1"></rect></svg>',
    selectAll: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="2"></rect><path d="M7 8h10"></path><path d="M7 12h10"></path><path d="M7 16h6"></path></svg>',
    edit: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>',
    bellOff: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M13.73 21a2 2 0 0 1-3.46 0"></path><path d="M18.63 13A17.89 17.89 0 0 1 18 8"></path><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"></path><path d="M18 8a6 6 0 0 0-9.33-5"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>',
    trash: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>',
    archive: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="21 8 21 21 3 21 3 8"></polyline><rect x="1" y="3" width="22" height="5"></rect><line x1="10" y1="12" x2="14" y2="12"></line></svg>',
    tab: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect></svg>'
  };
  function getMenuEl() {
    return document.getElementById("dashboard-context-menu");
  }
  function closeDashboardContextMenu() {
    const menu = getMenuEl();
    if (menu) menu.style.display = "none";
  }
  function addItem(menu, { icon, label, shortcut, danger, disabled, onClick }) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `dash-ctx-item${danger ? " is-danger" : ""}`;
    btn.setAttribute("role", "menuitem");
    btn.disabled = Boolean(disabled);
    const left = document.createElement("span");
    left.className = "dash-ctx-label";
    left.innerHTML = `${icon || ""}<span></span>`;
    left.querySelector("span").textContent = label;
    btn.appendChild(left);
    if (shortcut) {
      const kbd = document.createElement("span");
      kbd.className = "dash-ctx-shortcut";
      kbd.textContent = shortcut;
      btn.appendChild(kbd);
    }
    btn.addEventListener("click", () => {
      closeDashboardContextMenu();
      onClick();
    });
    menu.appendChild(btn);
  }
  function addSeparator(menu) {
    const sep = document.createElement("div");
    sep.className = "dash-ctx-sep";
    menu.appendChild(sep);
  }
  function positionMenu(menu, clientX, clientY) {
    menu.style.display = "block";
    menu.style.left = "0px";
    menu.style.top = "0px";
    const pad = 8;
    const rect = menu.getBoundingClientRect();
    const maxX = Math.max(pad, window.innerWidth - rect.width - pad);
    const maxY = Math.max(pad, window.innerHeight - rect.height - pad);
    menu.style.left = `${Math.min(Math.max(pad, clientX), maxX)}px`;
    menu.style.top = `${Math.min(Math.max(pad, clientY), maxY)}px`;
  }
  function initDashboardContextMenu(switchTabFn) {
    const menu = getMenuEl();
    if (!menu) return;
    const isMac = navigator.platform && /mac/i.test(navigator.platform);
    const mod = isMac ? "\u2318" : "Ctrl+";
    menu.addEventListener("mousedown", (e) => {
      e.preventDefault();
    });
    document.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      menu.innerHTML = "";
      const inputEl = e.target.closest('input[type="text"], input[type="url"], input[type="password"], input[type="number"], textarea');
      if (inputEl && !inputEl.disabled) {
        const start = inputEl.selectionStart ?? 0;
        const end = inputEl.selectionEnd ?? 0;
        const selected = inputEl.value.slice(start, end);
        const hasSel = selected.length > 0;
        addItem(menu, {
          icon: ICONS.cut,
          label: "Cut",
          shortcut: `${mod}X`,
          disabled: !hasSel,
          onClick: async () => {
            try {
              await navigator.clipboard.writeText(selected);
            } catch (_) {
            }
            inputEl.setRangeText("", start, end, "start");
            inputEl.dispatchEvent(new Event("input", { bubbles: true }));
          }
        });
        addItem(menu, {
          icon: ICONS.copy,
          label: "Copy",
          shortcut: `${mod}C`,
          disabled: !hasSel,
          onClick: async () => {
            try {
              await navigator.clipboard.writeText(selected);
            } catch (_) {
            }
          }
        });
        addItem(menu, {
          icon: ICONS.paste,
          label: "Paste",
          shortcut: `${mod}V`,
          onClick: async () => {
            try {
              const text = await navigator.clipboard.readText();
              if (text) {
                inputEl.focus();
                inputEl.setRangeText(text, start, end, "end");
                inputEl.dispatchEvent(new Event("input", { bubbles: true }));
              }
            } catch (_) {
            }
          }
        });
        addItem(menu, {
          icon: ICONS.selectAll,
          label: "Select All",
          shortcut: `${mod}A`,
          onClick: () => {
            inputEl.focus();
            inputEl.select();
          }
        });
        positionMenu(menu, e.clientX, e.clientY);
        return;
      }
      const card = e.target.closest(".note-card-preview[data-note-id]");
      if (card) {
        const noteId = card.dataset.noteId;
        const note = state.notes.find((n) => n.id === noteId);
        if (note) {
          addItem(menu, {
            icon: note.isOpen ? ICONS.closeWindow : ICONS.window,
            label: note.isOpen ? "Close Note Window" : "Float Note",
            onClick: () => toggleStickyWindowState(null, noteId)
          });
          addItem(menu, {
            icon: ICONS.pin,
            label: note.pinned ? "Unpin Note" : "Pin Note",
            onClick: () => togglePinStickyNote(null, noteId)
          });
          addItem(menu, {
            icon: ICONS.edit,
            label: "Rename Note",
            onClick: () => {
              const renameBtn = card.querySelector('[data-action="rename"]');
              renameBtn?.click();
            }
          });
          addItem(menu, {
            icon: ICONS.copy,
            label: "Duplicate Note",
            onClick: () => duplicateStickyNote(null, noteId)
          });
          addItem(menu, {
            icon: ICONS.archive,
            label: note.archived ? "Unarchive Note" : "Archive Note",
            onClick: () => toggleArchiveStickyNote(null, noteId)
          });
          const hasReminders = Array.isArray(note.reminders) && note.reminders.length > 0 || typeof note.reminderAt === "number";
          if (hasReminders) {
            addItem(menu, {
              icon: ICONS.bellOff,
              label: "Clear Reminders",
              onClick: () => clearNoteReminder(null, noteId)
            });
          }
          addSeparator(menu);
          addItem(menu, {
            icon: ICONS.trash,
            label: "Delete Note",
            danger: true,
            onClick: () => deleteStickyNote(null, noteId)
          });
          positionMenu(menu, e.clientX, e.clientY);
          return;
        }
      }
      addItem(menu, {
        icon: ICONS.plus,
        label: "Create Sticky Note",
        onClick: () => createNewNote()
      });
      addItem(menu, {
        icon: ICONS.search,
        label: "Search Notes",
        shortcut: `${mod}F`,
        onClick: () => {
          switchTabFn("tab-notes");
          const search = document.getElementById("notes-search-input");
          search?.focus();
          search?.select();
        }
      });
      addSeparator(menu);
      addItem(menu, {
        icon: ICONS.tab,
        label: "My Notes",
        onClick: () => switchTabFn("tab-notes")
      });
      addItem(menu, {
        icon: ICONS.tab,
        label: "Sync & Cloud",
        onClick: () => switchTabFn("tab-sync")
      });
      addItem(menu, {
        icon: ICONS.tab,
        label: "Preferences",
        onClick: () => switchTabFn("tab-preferences")
      });
      positionMenu(menu, e.clientX, e.clientY);
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest("#dashboard-context-menu")) {
        closeDashboardContextMenu();
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeDashboardContextMenu();
    });
    window.addEventListener("blur", closeDashboardContextMenu);
    window.addEventListener("resize", closeDashboardContextMenu);
  }

  // src/js/dashboard/command-palette.js
  var SCOPE_MODES = {
    ">": { id: "actions", label: "Actions", emptyMsg: "No matching actions." },
    "@": { id: "titles", label: "Note Titles", emptyMsg: "No notes match that title." },
    "/": { id: "content", label: "Note Content", emptyMsg: "No notes contain that text." },
    "#": { id: "tags", label: "Tags", emptyMsg: "No matching tags." },
    "*": { id: "pinned", label: "Pinned", emptyMsg: "No matching pinned notes." },
    "~": { id: "archived", label: "Archived", emptyMsg: "No matching archived notes." }
  };
  function scoreFuzzyMatch(query, target) {
    if (!query) return 1;
    const q = query.toLowerCase();
    const t = (target || "").toLowerCase();
    if (!t) return 0;
    if (t === q) return 1e3;
    if (t.startsWith(q)) return 600 - Math.min(t.length - q.length, 100);
    const subIdx = t.indexOf(q);
    if (subIdx !== -1) {
      const wordStart = subIdx === 0 || /[\s\-_/#]/.test(t[subIdx - 1]);
      return (wordStart ? 450 : 300) - Math.min(subIdx, 100);
    }
    let qi = 0;
    let score = 0;
    let streak = 0;
    for (let ti = 0; ti < t.length && qi < q.length; ti++) {
      if (t[ti] === q[qi]) {
        qi++;
        streak++;
        score += 10 + streak * 4;
      } else {
        streak = 0;
      }
    }
    return qi === q.length ? score : 0;
  }
  function parsePaletteQuery(raw) {
    const trimmed = (raw || "").trimStart();
    const first = trimmed[0];
    if (first && SCOPE_MODES[first]) {
      return {
        prefix: first,
        mode: SCOPE_MODES[first],
        term: trimmed.slice(1).trim()
      };
    }
    return {
      prefix: "",
      mode: null,
      term: trimmed.trim()
    };
  }
  function makeContentSnippet(plain, term) {
    if (!plain) return "Empty note";
    if (!term) return plain.slice(0, 76);
    const idx = plain.toLowerCase().indexOf(term.toLowerCase());
    if (idx === -1) return plain.slice(0, 76);
    const start = Math.max(0, idx - 24);
    const end = Math.min(plain.length, idx + term.length + 44);
    return (start > 0 ? "\u2026" : "") + plain.slice(start, end) + (end < plain.length ? "\u2026" : "");
  }
  var ACTION_USAGE_STORAGE_KEY = "carrotnotes_cp_action_usage";
  function loadActionUsage() {
    try {
      if (typeof localStorage === "undefined") return { recent: [], counts: {} };
      const raw = localStorage.getItem(ACTION_USAGE_STORAGE_KEY);
      if (!raw) return { recent: [], counts: {} };
      const parsed = JSON.parse(raw);
      return {
        recent: Array.isArray(parsed?.recent) ? parsed.recent.filter((x) => typeof x === "string") : [],
        counts: parsed?.counts && typeof parsed.counts === "object" ? parsed.counts : {}
      };
    } catch (_) {
      return { recent: [], counts: {} };
    }
  }
  function recordActionUsage(usage, actionId) {
    if (!actionId || typeof actionId !== "string") return usage;
    const prevRecent = Array.isArray(usage?.recent) ? usage.recent : [];
    const prevCounts = usage?.counts && typeof usage.counts === "object" ? usage.counts : {};
    const next = {
      recent: [actionId, ...prevRecent.filter((id) => id !== actionId)].slice(0, 3),
      counts: {
        ...prevCounts,
        [actionId]: (Number(prevCounts[actionId]) || 0) + 1
      }
    };
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(ACTION_USAGE_STORAGE_KEY, JSON.stringify(next));
      }
    } catch (_) {
    }
    return next;
  }
  function rankPaletteActions(actions, usage) {
    const recent = Array.isArray(usage?.recent) ? usage.recent.slice(0, 3) : [];
    const counts = usage?.counts && typeof usage.counts === "object" ? usage.counts : {};
    const recentIndex = new Map(recent.map((id, idx) => [id, idx]));
    return actions.map((act) => {
      const rIdx = recentIndex.has(act.id) ? recentIndex.get(act.id) : -1;
      const count = Number(counts[act.id]) || 0;
      const badge = act.badge || (rIdx !== -1 ? "Recent" : count > 0 ? "Frequent" : "");
      return { ...act, _rIdx: rIdx, _count: count, badge };
    }).sort((a, b) => {
      const aRecent = a._rIdx !== -1;
      const bRecent = b._rIdx !== -1;
      if (aRecent && bRecent) return a._rIdx - b._rIdx;
      if (aRecent) return -1;
      if (bRecent) return 1;
      if (a._count !== b._count) return b._count - a._count;
      return (b.priority ?? 10) - (a.priority ?? 10);
    }).map(({ _rIdx, _count, ...rest }) => rest);
  }
  function initCommandPalette(callbacks = {}) {
    const overlay = document.getElementById("command-palette-overlay");
    const input = document.getElementById("command-palette-input");
    const listEl = document.getElementById("command-palette-list");
    const modeBadge = document.getElementById("cp-mode-badge");
    const scopeBar = document.getElementById("cp-scope-bar");
    if (!overlay || !input || !listEl) {
      return { open: () => {
      }, close: () => {
      }, isOpen: () => false };
    }
    let activeIndex = 0;
    let currentItems = [];
    let openedAt = 0;
    let focusTimer = null;
    let suppressTriggerKey = "";
    let releaseClearTimer = null;
    let actionUsage = loadActionUsage();
    const DASHBOARD_VISIBLE_ACTION_IDS = /* @__PURE__ */ new Set([
      "act:open-dashboard",
      "act:toggle-archive",
      "act:tab-notes",
      "act:tab-sync",
      "act:tab-settings",
      "act:tab-about",
      "act:shortcuts"
    ]);
    function isOpen() {
      return overlay.style.display === "flex";
    }
    function close(keepWindowVisible = false) {
      if (focusTimer) {
        clearTimeout(focusTimer);
        focusTimer = null;
      }
      if (releaseClearTimer) {
        clearTimeout(releaseClearTimer);
        releaseClearTimer = null;
      }
      suppressTriggerKey = "";
      overlay.style.display = "none";
      input.value = "";
      currentItems = [];
      activeIndex = 0;
      if (document.body.classList.contains("palette-only-mode")) {
        document.body.classList.remove("palette-only-mode");
        if (invoke) {
          if (keepWindowVisible) {
            invoke("open_dashboard").catch(() => {
            });
          } else {
            invoke("hide_dashboard").catch(() => {
            });
          }
        }
      }
    }
    function buildActions() {
      const isDark = document.body.classList.contains("dark-mode");
      const isReadOnly = !!state.settings.readOnlyMode;
      const isStandalone = document.body.classList.contains("palette-only-mode");
      const actions = [
        {
          id: "act:new-note",
          group: "Quick Actions",
          priority: 100,
          title: "Create New Note",
          subtitle: "Open a new floating sticky note",
          keywords: "new create sticky add note",
          run: () => callbacks.createNewNote?.()
        },
        isStandalone ? {
          id: "act:open-dashboard",
          group: "Window & App",
          priority: 98,
          title: "Open / Toggle Dashboard",
          subtitle: "Show the full Carrot Notes dashboard window",
          keywords: "open show focus toggle dashboard main window",
          run: () => {
            callbacks.switchTab?.("notes");
          }
        } : {
          id: "act:hide-dashboard",
          group: "Window & App",
          priority: 98,
          title: "Close / Hide Dashboard to Tray",
          subtitle: "Toggle dashboard off and minimize to the system tray",
          keywords: "close hide minimize toggle dashboard tray",
          run: () => {
            if (invoke) invoke("hide_dashboard").catch(() => {
            });
          }
        },
        {
          id: "act:focus-open-notes",
          group: "Window & App",
          priority: 95,
          title: "Bring Open Notes to Front",
          subtitle: "Unminimize and focus all currently open sticky notes",
          keywords: "show focus raise bring front open notes windows",
          run: () => {
            if (invoke) invoke("focus_open_note_windows").catch(() => {
            });
          }
        },
        {
          id: "act:open-all-notes",
          group: "Window & App",
          priority: 92,
          title: "Open All Active Notes",
          subtitle: "Launch floating windows for every active (non-archived) note",
          keywords: "open all active notes show windows restore desktop",
          run: () => {
            for (const note of state.notes || []) {
              if (!note.archived) openStickyWindow(note.id);
            }
          }
        },
        {
          id: "act:close-all-notes",
          group: "Window & App",
          priority: 90,
          title: "Close All Open Notes",
          subtitle: "Close every floating sticky note window at once",
          keywords: "close all notes windows hide clear desktop",
          run: () => {
            if (invoke) invoke("close_all_note_windows").catch(() => {
            });
          }
        },
        {
          id: "act:sync-all",
          group: "Quick Actions",
          priority: 86,
          title: "Sync All Enabled Targets Now",
          subtitle: "Run Local Folder, WebDAV, and Cloud sync if enabled",
          keywords: "sync all now local cloud webdav backup push pull",
          run: () => {
            callbacks.switchTab?.("sync");
            callbacks.syncAllNow?.();
          }
        },
        {
          id: "act:snapshot",
          group: "Quick Actions",
          priority: 84,
          title: "Create Local Snapshot Now",
          subtitle: "Save an instant local backup point of all notes",
          keywords: "snapshot backup history save version",
          run: () => {
            callbacks.switchTab?.("sync");
            callbacks.createLocalSnapshotNow?.();
          }
        },
        {
          id: "act:toggle-theme",
          group: "Quick Actions",
          priority: 82,
          title: isDark ? "Switch to Light Theme" : "Switch to Dark Theme",
          subtitle: "Toggle dashboard appearance between Light and Dark mode",
          keywords: "theme dark light mode appearance color",
          run: () => callbacks.toggleTheme?.()
        },
        {
          id: "act:toggle-archive",
          group: "Quick Actions",
          priority: 78,
          title: state.showArchived ? "Show Active Notes" : "Show Archived Notes",
          subtitle: "Toggle between active notes and Archive view",
          keywords: "archive unarchive view filter",
          run: () => {
            callbacks.switchTab?.("notes");
            state.showArchived = !state.showArchived;
            renderNotesList();
          }
        },
        {
          id: "act:toggle-readonly",
          group: "Quick Actions",
          priority: 68,
          title: isReadOnly ? "Disable Global Read-Only Mode" : "Enable Global Read-Only Mode",
          subtitle: "Lock or unlock editing across all notes",
          keywords: "read only readonly lock unlock protect notes",
          run: () => callbacks.toggleReadOnlyMode?.()
        },
        {
          id: "act:toggle-aot",
          group: "Window & App",
          priority: 64,
          title: state.settings.dashboardAlwaysOnTop ? "Disable Dashboard Always on Top" : "Enable Dashboard Always on Top",
          subtitle: "Keep the dashboard floating above other windows",
          keywords: "pin float always on top aot",
          run: () => callbacks.toggleDashboardAlwaysOnTop?.()
        },
        {
          id: "act:tab-notes",
          group: "Navigation",
          priority: 60,
          title: "Go to Notes",
          subtitle: "Switch to the Notes dashboard tab",
          keywords: "notes tab home dashboard",
          run: () => callbacks.switchTab?.("notes")
        },
        {
          id: "act:tab-sync",
          group: "Navigation",
          priority: 58,
          title: "Go to Sync & Data",
          subtitle: "Manage Local, Cloud, WebDAV sync, Export & Snapshots",
          keywords: "sync backup cloud webdav export import snapshots",
          run: () => callbacks.switchTab?.("sync")
        },
        {
          id: "act:tab-settings",
          group: "Navigation",
          priority: 80,
          title: "Go to Preferences",
          subtitle: "Theme, fonts, colors, shortcuts, tray & startup",
          keywords: "preferences settings theme colors fonts hotkey boot",
          run: () => callbacks.switchTab?.("settings")
        },
        {
          id: "act:tab-about",
          group: "Navigation",
          priority: 54,
          title: "Go to About & Updates",
          subtitle: "Version info and check for updates",
          keywords: "about version updates",
          run: () => callbacks.switchTab?.("about")
        },
        {
          id: "act:shortcuts",
          group: "Navigation",
          priority: 52,
          title: "Keyboard Shortcuts",
          subtitle: "View all dashboard, editor, and window shortcuts",
          keywords: "shortcuts keys help cheatsheet ?",
          run: () => callbacks.openShortcutsModal?.()
        },
        {
          id: "act:sync-local",
          group: "Data & Sync",
          priority: 48,
          title: "Sync Local Folder Now",
          subtitle: "Run local directory sync immediately",
          keywords: "sync local folder directory",
          run: () => {
            callbacks.switchTab?.("sync");
            callbacks.syncLocalNow?.();
          }
        },
        {
          id: "act:export-zip",
          group: "Data & Sync",
          priority: 46,
          title: "Export Notes Backup (.zip)",
          subtitle: "Save a full-fidelity .zip backup archive",
          keywords: "export zip backup archive",
          run: () => callbacks.exportNotesZip?.()
        },
        {
          id: "act:import-zip",
          group: "Data & Sync",
          priority: 44,
          title: "Import Notes Backup (.zip)",
          subtitle: "Restore or merge notes from a .zip backup archive",
          keywords: "import zip restore backup archive",
          run: () => callbacks.importNotesZip?.()
        },
        {
          id: "act:export-md",
          group: "Data & Sync",
          priority: 42,
          title: "Export Markdown Folder (.md)",
          subtitle: "Export notes and images as plain Markdown files",
          keywords: "export markdown md folder obsidian",
          run: () => callbacks.exportMarkdownFolder?.()
        },
        {
          id: "act:import-md",
          group: "Data & Sync",
          priority: 40,
          title: "Import Markdown Folder (.md)",
          subtitle: "Import .md files from a folder into Carrot Notes",
          keywords: "import markdown md folder obsidian",
          run: () => callbacks.importMarkdownFolder?.()
        },
        {
          id: "act:check-updates",
          group: "Window & App",
          priority: 36,
          title: "Check for Updates",
          subtitle: "Check GitHub Releases for a newer version",
          keywords: "update upgrade release version",
          run: () => {
            callbacks.switchTab?.("about");
            callbacks.checkForUpdates?.();
          }
        },
        {
          id: "act:restart-app",
          group: "Window & App",
          priority: 30,
          title: "Restart Carrot Notes",
          subtitle: "Relaunch the application cleanly",
          keywords: "restart relaunch reboot reload app",
          run: () => {
            if (invoke) invoke("restart_app").catch(() => {
            });
          }
        },
        {
          id: "act:quit-app",
          group: "Window & App",
          priority: 28,
          title: "Quit Carrot Notes",
          subtitle: "Exit the app completely (including system tray)",
          keywords: "quit exit close shutdown app",
          run: () => {
            if (invoke) invoke("quit_app").catch(() => {
            });
          }
        }
      ];
      if (state.selectedTag || state.showArchived) {
        actions.unshift({
          id: "act:clear-filters",
          group: "Quick Actions",
          priority: 105,
          title: "Clear Active Note Filters",
          subtitle: "Reset tag filter and return to active notes",
          keywords: "clear reset filter tag archive show all",
          run: () => {
            callbacks.switchTab?.("notes");
            state.selectedTag = null;
            state.showArchived = false;
            renderNotesList();
          }
        });
      }
      return actions;
    }
    function buildResults(rawQuery) {
      const { prefix, mode, term } = parsePaletteQuery(rawQuery);
      const modeId = mode ? mode.id : "all";
      if (modeBadge) {
        if (mode) {
          modeBadge.textContent = mode.label;
          modeBadge.style.display = "inline-block";
        } else {
          modeBadge.style.display = "none";
        }
      }
      if (scopeBar) {
        scopeBar.querySelectorAll(".cp-scope-chip").forEach((chip) => {
          chip.classList.toggle("is-active", (chip.getAttribute("data-cp-prefix") || "") === prefix);
        });
      }
      const wantNotes = modeId === "all" || modeId === "titles" || modeId === "content" || modeId === "pinned" || modeId === "archived";
      const wantTags = modeId === "all" || modeId === "tags";
      const wantActions = modeId === "all" || modeId === "actions";
      const noteItems = [];
      if (wantNotes) {
        for (const note of state.notes || []) {
          if (modeId === "pinned" && !note.pinned) continue;
          if (modeId === "archived" && !note.archived) continue;
          const title = (note.title || "Untitled Note").trim();
          const plain = (window.CarrotMarkdown ? window.CarrotMarkdown.plainTextPreview(note.content || "") : note.content || "").replace(/\s+/g, " ").trim();
          const tagsStr = Array.isArray(note.tags) ? note.tags.join(" ") : "";
          let score = 0;
          if (!term) {
            score = (note.pinned ? 50 : 10) + (note.archived ? -5 : 0);
            if (modeId === "content" && !plain) score = 0;
          } else if (modeId === "titles") {
            score = scoreFuzzyMatch(term, title);
          } else if (modeId === "content") {
            score = scoreFuzzyMatch(term, plain);
          } else {
            score = Math.max(
              scoreFuzzyMatch(term, title) * 1.35,
              scoreFuzzyMatch(term, tagsStr) * 1.1,
              scoreFuzzyMatch(term, plain) * 0.75
            );
          }
          if (score > 0) {
            noteItems.push({
              id: `note:${note.id}`,
              group: note.archived ? "Archived Notes" : "Notes",
              title,
              subtitle: modeId === "content" ? makeContentSnippet(plain, term) : plain.slice(0, 72) || (note.archived ? "Archived note" : "Empty note"),
              color: note.color || "#FF7A00",
              badge: note.archived ? "Archived" : note.pinned ? "Pinned" : "",
              score,
              run: () => openStickyWindow(note.id)
            });
          }
        }
        noteItems.sort((a, b) => b.score - a.score);
      }
      const tagItems = [];
      if (wantTags) {
        const tagSet = /* @__PURE__ */ new Set();
        for (const note of state.notes || []) {
          for (const t of note.tags || []) {
            if (t && typeof t === "string") tagSet.add(t);
          }
        }
        for (const tag of tagSet) {
          const score = term ? scoreFuzzyMatch(term, tag) : modeId === "tags" ? 100 : 0;
          if (score > 0) {
            tagItems.push({
              id: `tag:${tag}`,
              group: "Tags",
              title: `#${tag}`,
              subtitle: `Filter dashboard by #${tag}`,
              score: modeId === "tags" ? score * 1.5 : score,
              run: () => {
                callbacks.switchTab?.("notes");
                state.selectedTag = tag;
                state.showArchived = false;
                renderNotesList();
              }
            });
          }
        }
        tagItems.sort((a, b) => b.score - a.score);
      }
      const actionItems = [];
      if (wantActions) {
        if (!term) {
          const ranked = rankPaletteActions(buildActions(), actionUsage);
          for (const act of ranked) {
            actionItems.push({ ...act, score: act.priority ?? 10 });
          }
        } else {
          for (const act of buildActions()) {
            const score = Math.max(
              scoreFuzzyMatch(term, act.title) * 1.25,
              scoreFuzzyMatch(term, act.keywords) * 0.9,
              scoreFuzzyMatch(term, act.subtitle) * 0.7
            );
            if (score > 0) {
              actionItems.push({ ...act, score });
            }
          }
          actionItems.sort((a, b) => b.score - a.score);
        }
      }
      if (modeId === "actions") return actionItems.slice(0, 24);
      if (modeId === "tags") return tagItems.slice(0, 20);
      if (modeId !== "all") return noteItems.slice(0, 20);
      if (!term) {
        return [...actionItems.slice(0, 11), ...noteItems.slice(0, 6)];
      }
      return [...noteItems.slice(0, 10), ...tagItems.slice(0, 6), ...actionItems.slice(0, 8)].sort((a, b) => b.score - a.score).slice(0, 18);
    }
    function render() {
      const parsed = parsePaletteQuery(input.value);
      currentItems = buildResults(input.value);
      if (activeIndex >= currentItems.length) {
        activeIndex = Math.max(0, currentItems.length - 1);
      }
      if (!currentItems.length) {
        const msg = parsed.mode ? parsed.mode.emptyMsg : "No matching notes, tags, or actions.";
        listEl.innerHTML = `<div class="cp-empty">${escapeHtml(msg)}</div>`;
        return;
      }
      listEl.innerHTML = currentItems.map((item, idx) => {
        const dot = item.color ? `<span class="cp-dot" style="background:${escapeHtml(item.color)};"></span>` : `<span class="cp-kind-pill">${escapeHtml(item.group === "Tags" ? "#" : "\u203A")}</span>`;
        const badge = item.badge ? `<span class="cp-badge">${escapeHtml(item.badge)}</span>` : `<span class="cp-group-label">${escapeHtml(item.group)}</span>`;
        return `
          <button type="button" class="cp-item${idx === activeIndex ? " is-selected" : ""}" data-cp-idx="${idx}">
            ${dot}
            <span class="cp-item-text">
              <span class="cp-item-title">${escapeHtml(item.title)}</span>
              <span class="cp-item-sub">${escapeHtml(item.subtitle || "")}</span>
            </span>
            ${badge}
          </button>
        `;
      }).join("");
      const activeEl = listEl.querySelector(".cp-item.is-selected");
      if (activeEl && typeof activeEl.scrollIntoView === "function") {
        activeEl.scrollIntoView({ block: "nearest" });
      }
    }
    function executeActive() {
      const item = currentItems[activeIndex];
      if (!item) return;
      if (item.id && item.id.startsWith("act:")) {
        actionUsage = recordActionUsage(actionUsage, item.id);
      }
      const keepVisible = DASHBOARD_VISIBLE_ACTION_IDS.has(item.id) || item.group === "Tags";
      close(keepVisible);
      item.run?.();
    }
    function open(opts = {}) {
      if (isOpen()) {
        if (Date.now() - openedAt < 800) {
          return;
        }
        if (opts && opts.fromGlobal) {
          close(false);
          return;
        }
      }
      if (focusTimer) {
        clearTimeout(focusTimer);
        focusTimer = null;
      }
      if (releaseClearTimer) {
        clearTimeout(releaseClearTimer);
        releaseClearTimer = null;
      }
      if (opts && opts.standalone) {
        document.body.classList.add("palette-only-mode");
      } else {
        document.body.classList.remove("palette-only-mode");
      }
      overlay.style.display = "flex";
      activeIndex = 0;
      input.value = "";
      openedAt = Date.now();
      suppressTriggerKey = opts && opts.fromGlobal && typeof opts.triggerKey === "string" ? opts.triggerKey.trim().toLowerCase() : "";
      render();
      const delay = opts && opts.fromGlobal ? 140 : 0;
      focusTimer = setTimeout(() => {
        focusTimer = null;
        if (!isOpen()) return;
        input.value = "";
        input.focus();
        input.select();
      }, delay);
    }
    document.addEventListener("keyup", (e) => {
      if (!suppressTriggerKey) return;
      if ((e.key || "").toLowerCase() === suppressTriggerKey) {
        if (releaseClearTimer) clearTimeout(releaseClearTimer);
        releaseClearTimer = setTimeout(() => {
          suppressTriggerKey = "";
          releaseClearTimer = null;
        }, 140);
      }
    });
    input.addEventListener("beforeinput", (e) => {
      if (!suppressTriggerKey) return;
      const ch = (e.data || "").toLowerCase();
      if (ch && ch === suppressTriggerKey) {
        if (releaseClearTimer) {
          clearTimeout(releaseClearTimer);
          releaseClearTimer = null;
        }
        e.preventDefault();
        return;
      }
      if (ch && ch !== suppressTriggerKey) {
        suppressTriggerKey = "";
      }
    });
    input.addEventListener("input", () => {
      if (suppressTriggerKey && input.value) {
        const valLower = input.value.toLowerCase();
        if ([...valLower].every((c) => c === suppressTriggerKey)) {
          input.value = "";
          return;
        }
        suppressTriggerKey = "";
      }
      activeIndex = 0;
      render();
    });
    input.addEventListener("keydown", (e) => {
      const elapsed = Date.now() - openedAt;
      const keyLower = (e.key || "").toLowerCase();
      if (suppressTriggerKey) {
        if (keyLower === suppressTriggerKey) {
          if (releaseClearTimer) {
            clearTimeout(releaseClearTimer);
            releaseClearTimer = null;
          }
          e.preventDefault();
          return;
        }
        if (keyLower.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          suppressTriggerKey = "";
        }
      }
      if (e.repeat && elapsed < 700) {
        e.preventDefault();
        return;
      }
      if (elapsed < 220 && (e.ctrlKey || e.metaKey || e.altKey)) {
        e.preventDefault();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (currentItems.length) {
          activeIndex = (activeIndex + 1) % currentItems.length;
          render();
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (currentItems.length) {
          activeIndex = (activeIndex - 1 + currentItems.length) % currentItems.length;
          render();
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        executeActive();
      } else if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    });
    listEl.addEventListener("click", (e) => {
      const btn = e.target.closest(".cp-item");
      if (!btn) return;
      const idx = parseInt(btn.getAttribute("data-cp-idx"), 10);
      if (!Number.isNaN(idx)) {
        activeIndex = idx;
        executeActive();
      }
    });
    listEl.addEventListener("mousemove", (e) => {
      const btn = e.target.closest(".cp-item");
      if (!btn) return;
      const idx = parseInt(btn.getAttribute("data-cp-idx"), 10);
      if (!Number.isNaN(idx) && idx !== activeIndex) {
        activeIndex = idx;
        listEl.querySelectorAll(".cp-item.is-selected").forEach((el) => el.classList.remove("is-selected"));
        btn.classList.add("is-selected");
      }
    });
    if (scopeBar) {
      scopeBar.addEventListener("click", (e) => {
        const chip = e.target.closest(".cp-scope-chip");
        if (!chip) return;
        const nextPrefix = chip.getAttribute("data-cp-prefix") || "";
        const { term } = parsePaletteQuery(input.value);
        input.value = nextPrefix ? `${nextPrefix}${term ? " " + term : ""}` : term;
        activeIndex = 0;
        render();
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      });
    }
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close();
    });
    document.addEventListener("keydown", (e) => {
      const isModK = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k";
      if (isModK) {
        e.preventDefault();
        if (isOpen()) close();
        else open();
      }
    });
    return { open, close, isOpen };
  }

  // src/js/dashboard.js
  var TAB_ID_ALIASES = {
    notes: "tab-notes",
    sync: "tab-sync",
    settings: "tab-preferences",
    preferences: "tab-preferences",
    about: "tab-about"
  };
  function switchTab(rawTabId) {
    const tabId = TAB_ID_ALIASES[rawTabId] || rawTabId;
    const activeTab = document.getElementById(tabId);
    if (!activeTab) return;
    document.querySelectorAll(".tab-content").forEach((el) => el.classList.remove("active"));
    document.querySelectorAll(".tab-btn").forEach((el) => {
      el.classList.toggle("active", el.dataset.tab === tabId);
    });
    activeTab.classList.add("active");
    if (!activeTab.hasAttribute("tabindex")) {
      activeTab.setAttribute("tabindex", "-1");
    }
    activeTab.setAttribute("data-pointer-scroll-focus", "true");
    try {
      activeTab.focus({ preventScroll: true });
    } catch (_) {
    }
  }
  function openShortcutsModal() {
    const overlay = document.getElementById("shortcuts-modal-overlay");
    if (!overlay) return;
    overlay.querySelectorAll("[data-platform-shortcut]").forEach((el) => {
      const raw = el.getAttribute("data-platform-shortcut");
      if (raw) el.textContent = formatInAppShortcut(raw);
    });
    const globalDisplay = document.getElementById("shortcuts-global-display");
    if (globalDisplay) {
      const gs = state.settings.globalShortcut;
      globalDisplay.textContent = gs && gs.enabled && gs.shortcut ? formatShortcutForDisplay(gs.shortcut) : "Off (set in Preferences)";
    }
    overlay.style.display = "flex";
  }
  function closeShortcutsModal() {
    const overlay = document.getElementById("shortcuts-modal-overlay");
    if (overlay) overlay.style.display = "none";
  }
  function wireDashboardEvents() {
    document.getElementById("shortcuts-help-btn")?.addEventListener("click", () => {
      openShortcutsModal();
    });
    document.getElementById("shortcuts-modal-close")?.addEventListener("click", () => {
      closeShortcutsModal();
    });
    document.getElementById("shortcuts-modal-overlay")?.addEventListener("click", (e) => {
      if (e.target === e.currentTarget) closeShortcutsModal();
    });
    document.addEventListener("keydown", (e) => {
      const overlay = document.getElementById("shortcuts-modal-overlay");
      if (e.key === "Escape" && overlay && overlay.style.display !== "none") {
        closeShortcutsModal();
        return;
      }
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : "";
      const isTyping = tag === "input" || tag === "textarea" || tag === "select" || e.target?.isContentEditable;
      if (!isTyping && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === "?") {
        e.preventDefault();
        if (overlay && overlay.style.display !== "none") {
          closeShortcutsModal();
        } else {
          openShortcutsModal();
        }
      }
    });
    document.getElementById("dashboard-aot-btn")?.addEventListener("click", () => {
      toggleDashboardAlwaysOnTop();
    });
    document.getElementById("min-btn")?.addEventListener("click", () => {
      if (appWindow) appWindow.minimize();
    });
    document.getElementById("close-btn")?.addEventListener("click", () => {
      if (appWindow) appWindow.close();
    });
    document.querySelectorAll(".tab-btn[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });
    document.querySelectorAll("#prefs-section-nav .prefs-nav-pill[data-pref-filter]").forEach((pill) => {
      pill.addEventListener("click", () => {
        const target = pill.dataset.prefFilter || "all";
        document.querySelectorAll("#prefs-section-nav .prefs-nav-pill").forEach((p) => {
          const active = p === pill;
          p.classList.toggle("active", active);
          p.setAttribute("aria-selected", String(active));
        });
        document.querySelectorAll("#tab-preferences .pref-card[data-pref-section]").forEach((card) => {
          const match = target === "all" || card.dataset.prefSection === target;
          card.style.display = match ? "" : "none";
        });
        document.getElementById("tab-preferences")?.scrollTo({ top: 0, behavior: "smooth" });
      });
    });
    document.getElementById("create-note-btn")?.addEventListener("click", () => createNewNote());
    document.querySelectorAll("#theme-mode-segmented .theme-segment[data-theme]").forEach((btn) => {
      btn.addEventListener("click", () => setThemeMode(btn.dataset.theme));
    });
    document.querySelectorAll("#start-in-tray-mode-segmented .theme-segment[data-tray-mode]").forEach((btn) => {
      btn.addEventListener("click", () => setStartInTrayMode(btn.dataset.trayMode));
    });
    document.getElementById("start-on-boot-toggle")?.addEventListener("change", () => toggleStartOnBoot());
    document.getElementById("global-shortcut-toggle")?.addEventListener("change", () => updateGlobalShortcutSetting());
    document.getElementById("global-shortcut-action")?.addEventListener("change", () => updateGlobalShortcutSetting());
    document.querySelectorAll("[data-autosave-change]").forEach((el) => {
      el.addEventListener("change", () => saveSettings());
    });
    document.querySelectorAll("[data-autosave-input]").forEach((el) => {
      el.addEventListener("input", () => saveSettings());
    });
    document.querySelectorAll(".spinner-arrow[data-step-target]").forEach((arrow) => {
      arrow.addEventListener("click", () => {
        stepNumberInput(arrow.dataset.stepTarget, arrow.dataset.stepDir);
      });
    });
    initSyncProviderTabs();
    initDangerZoneControls();
    document.getElementById("local-sync-browse-btn")?.addEventListener("click", () => browseLocalSyncDir());
    document.getElementById("local-test-btn")?.addEventListener("click", () => testLocalSyncDir());
    document.getElementById("sync-local-now-btn")?.addEventListener("click", () => syncLocalNow());
    document.getElementById("cloud-test-btn")?.addEventListener("click", () => testCloudConnection());
    document.getElementById("sync-cloud-now-btn")?.addEventListener("click", () => syncCloudNow());
    document.getElementById("webdav-test-btn")?.addEventListener("click", () => testWebdavConnection());
    document.getElementById("sync-webdav-now-btn")?.addEventListener("click", () => syncWebdavNow());
    document.getElementById("scan-restorable-btn")?.addEventListener("click", () => scanRestorableNotes());
    document.getElementById("export-zip-btn")?.addEventListener("click", () => exportNotesZip());
    document.getElementById("import-zip-btn")?.addEventListener("click", () => importNotesZip());
    document.getElementById("export-md-folder-btn")?.addEventListener("click", () => exportMarkdownFolder());
    document.getElementById("import-md-folder-btn")?.addEventListener("click", () => importMarkdownFolder());
    document.getElementById("create-snapshot-btn")?.addEventListener("click", () => createLocalSnapshotNow());
    document.getElementById("refresh-snapshots-btn")?.addEventListener("click", () => loadLocalSnapshots());
    ["snapshots-auto-toggle", "snapshots-interval-select", "snapshots-max-select", "snapshots-on-delete-toggle"].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", () => {
        if (id === "snapshots-auto-toggle") {
          const autoOptionsEl = document.getElementById("snapshots-auto-options");
          const toggleEl = document.getElementById("snapshots-auto-toggle");
          if (autoOptionsEl && toggleEl) {
            autoOptionsEl.style.display = toggleEl.checked ? "" : "none";
          }
        }
        saveSettings();
      });
    });
    initSnapshotsListDelegation();
    initRestoreListDelegation();
    document.getElementById("add-custom-font-btn")?.addEventListener("click", () => addCustomFont());
    document.getElementById("add-custom-font-size-btn")?.addEventListener("click", () => addCustomFontSize());
    document.getElementById("add-custom-color-btn")?.addEventListener("click", () => addCustomColor());
  }
  window.loadNotes = () => loadAllNotes(false);
  function initDashboard() {
    applyPlatformLabelsToDOM();
    hydratePlatformInfo(invoke).then(() => applyPlatformLabelsToDOM());
    setupThemeSystemListener();
    wireDashboardEvents();
    initNotesSearch(switchTab);
    initGlobalShortcutRecorder();
    initAboutTab();
    initDashboardContextMenu(switchTab);
    if (appWindow) {
      document.getElementById("drag-header")?.addEventListener("mousedown", (e) => {
        if (!e.target.closest(".no-drag")) {
          appWindow.startDragging();
        }
      });
      setupWindowResizeHandles(appWindow);
    }
    initPointerScroll();
    loadSettings().then(() => {
      loadAllNotes(true);
      setTimeout(() => loadLocalSnapshots(), 250);
      setTimeout(() => startReminderScheduler(), 400);
      setTimeout(() => autoTestEnabledSyncProviders(), 600);
    });
    const commandPalette = initCommandPalette({
      switchTab,
      createNewNote,
      toggleDashboardAlwaysOnTop,
      createLocalSnapshotNow,
      syncLocalNow,
      syncAllNow: () => {
        if (state.settings.localSync?.enabled) syncLocalNow();
        if (state.settings.webdavSync?.enabled) syncWebdavNow();
        if (state.settings.cloudSync?.enabled) syncCloudNow();
      },
      toggleTheme: () => {
        const next = document.body.classList.contains("dark-mode") ? "light" : "dark";
        document.querySelector(`.theme-segment[data-theme="${next}"]`)?.click();
      },
      toggleReadOnlyMode: () => {
        const el = document.getElementById("read-only-mode-toggle");
        if (el) {
          el.checked = !el.checked;
          el.dispatchEvent(new Event("change", { bubbles: true }));
        }
      },
      exportNotesZip,
      importNotesZip,
      exportMarkdownFolder,
      importMarkdownFolder,
      openShortcutsModal,
      checkForUpdates: () => document.getElementById("check-updates-btn")?.click()
    });
    if (listen) {
      listen("notes-changed", () => loadAllNotes(false));
      listen("create-note", () => createNewNote());
      listen("settings-changed", () => loadSettings());
      listen("open-command-palette", (event) => commandPalette.open(event?.payload || {}));
      listen("show-dashboard", () => {
        document.body.classList.remove("palette-only-mode");
      });
    }
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDashboard);
  } else {
    initDashboard();
  }
})();
