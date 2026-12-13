(() => {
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

  // src/js/note/state.js
  var invoke = window.__TAURI__ ? window.__TAURI__.core.invoke : null;
  var listen = window.__TAURI__ ? window.__TAURI__.event.listen : null;
  var emit = window.__TAURI__ ? window.__TAURI__.event.emit : null;
  var getCurrentWindow = window.__TAURI__ ? window.__TAURI__.window.getCurrentWindow : null;
  var appWindow = getCurrentWindow ? getCurrentWindow() : null;
  var urlParams = new URLSearchParams(window.location.search);
  var resolvedNoteId = urlParams.get("id");
  if (!resolvedNoteId && appWindow?.label?.startsWith("note_")) {
    resolvedNoteId = appWindow.label.slice("note_".length);
  }
  var state = {
    noteId: resolvedNoteId,
    notes: [],
    noteData: null,
    noteEditor: null,
    typingTimer: null,
    isAlwaysOnTop: false,
    isLocked: false,
    isShaded: false,
    isWindowDragging: false,
    settings: {
      defaultSize: { width: 280, height: 300 },
      defaultFont: { family: "Caveat", size: "20px" },
      defaultColor: "theme-orange",
      autosave: true,
      autosaveInterval: 5,
      readOnlyMode: false,
      defaultReadOnly: false,
      enableShadeMode: true,
      enableSelectionToolbar: true,
      enableChecklistProgress: true,
      defaultChecklistProgress: true,
      showArchiveInNoteMenu: true,
      closeNoteOnArchive: true,
      customFonts: [],
      customFontSizes: [],
      colors: [
        { id: "theme-orange", name: "Carrot Orange", bg: "#FFF2E6", text: "#5C2D00", dot: "#FF9E42", isBuiltIn: true, enabled: true },
        { id: "theme-yellow", name: "Soft Yellow", bg: "#FFFDE6", text: "#4A4000", dot: "#E6D33C", isBuiltIn: true, enabled: true },
        { id: "theme-green", name: "Mint Green", bg: "#EAFDF5", text: "#034A2E", dot: "#3CD69E", isBuiltIn: true, enabled: true },
        { id: "theme-blue", name: "Ice Blue", bg: "#EAF9FF", text: "#003F5C", dot: "#3CB8E6", isBuiltIn: true, enabled: true },
        { id: "theme-lavender", name: "Lavender Purple", bg: "#F9EFFF", text: "#38006E", dot: "#B069F5", isBuiltIn: true, enabled: true },
        { id: "theme-dark", name: "Clean Dark Gray", bg: "#2D2D35", text: "#E2E2EA", dot: "#5C5C6B", isBuiltIn: true, enabled: true }
      ]
    }
  };
  function isReadOnly() {
    return state.settings.readOnlyMode || state.isLocked;
  }
  function isEditorFocused() {
    return !!(state.noteEditor && state.noteEditor.isFocused);
  }
  function getEditorContent() {
    if (state.noteEditor) {
      try {
        return state.noteEditor.getMarkdown() || "";
      } catch (_) {
        return state.noteData?.content || "";
      }
    }
    return state.noteData?.content || "";
  }
  function markUnsavedChanges() {
    document.getElementById("save-btn")?.classList.add("unsaved");
    document.getElementById("more-btn")?.classList.add("unsaved");
  }
  function clearUnsavedChanges() {
    document.getElementById("save-btn")?.classList.remove("unsaved");
    document.getElementById("more-btn")?.classList.remove("unsaved");
  }
  function triggerSyncIfOnSave(notesJson) {
    const s = state.settings;
    if (s.localSync && s.localSync.enabled && s.localSync.mode === "on_save") {
      if (invoke) {
        invoke("sync_to_local_directory", { dirPath: s.localSync.dir, notesJson }).catch(console.error);
      }
    }
    if (s.cloudSync && s.cloudSync.enabled && s.cloudSync.mode === "on_save") {
      if (invoke) {
        invoke("sync_notes_to_cloud", {
          endpoint: s.cloudSync.endpoint,
          token: s.cloudSync.token,
          notesJson
        }).catch(console.error);
      }
    }
  }
  async function loadLatestNotes() {
    if (invoke) {
      try {
        const notesJson = await invoke("load_notes");
        return JSON.parse(notesJson || "[]");
      } catch (e) {
        console.error(e);
      }
    }
    try {
      return JSON.parse(localStorage.getItem("carrotnotes_notes") || "[]");
    } catch (_) {
      return state.notes;
    }
  }
  function persistNoteGeometry() {
    if (!state.noteData) return;
    loadLatestNotes().then((latestNotes) => {
      const idx = latestNotes.findIndex((n) => n.id === state.noteId);
      if (idx === -1 || !state.noteData) return;
      latestNotes[idx] = {
        ...latestNotes[idx],
        x: state.noteData.x,
        y: state.noteData.y,
        width: state.noteData.width,
        height: state.noteData.height
      };
      const notesJson = JSON.stringify(latestNotes);
      localStorage.setItem("carrotnotes_notes", notesJson);
      if (invoke) {
        invoke("save_notes", { notesJson }).then(() => {
          if (emit) {
            emit("notes-changed");
          }
        }).catch(console.error);
      }
    });
  }
  function persistNotes() {
    if (!state.noteData) return;
    loadLatestNotes().then((latestNotes) => {
      if (!state.noteData) return;
      const idx = latestNotes.findIndex((n) => n.id === state.noteId);
      if (idx !== -1) {
        latestNotes[idx] = state.noteData;
      } else {
        latestNotes.push(state.noteData);
      }
      const notesJson = JSON.stringify(latestNotes);
      localStorage.setItem("carrotnotes_notes", notesJson);
      triggerSyncIfOnSave(notesJson);
      if (invoke) {
        invoke("save_notes", { notesJson }).then(() => {
          if (emit) {
            emit("notes-changed");
          }
        }).catch(console.error);
      }
    });
  }
  function saveNoteManual() {
    if (!state.noteData) return;
    clearTimeout(state.typingTimer);
    state.noteData.content = getEditorContent();
    persistNotes();
    clearUnsavedChanges();
  }
  function scheduleAutosave() {
    markUnsavedChanges();
    clearTimeout(state.typingTimer);
    state.typingTimer = setTimeout(() => {
      if (state.noteData) {
        state.noteData.content = getEditorContent();
      }
      persistNotes();
      clearUnsavedChanges();
    }, (state.settings.autosaveInterval || 5) * 1e3);
  }
  function syncEditorContent() {
    if (!state.noteData) return;
    state.noteData.content = getEditorContent();
    if (state.settings.autosave) {
      clearTimeout(state.typingTimer);
      persistNotes();
      clearUnsavedChanges();
    } else {
      markUnsavedChanges();
    }
  }

  // src/js/shared/color-utils.js
  function parseHexRgb(hexStr) {
    if (!hexStr || typeof hexStr !== "string") return null;
    let h = hexStr.trim().replace(/^#/, "");
    if (h.length === 3) {
      h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    }
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16)
    };
  }
  function relativeLuminance(rgb) {
    if (!rgb) return 1;
    const toLinear = (c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
  }
  function mixRgb(a, b, ratio) {
    return {
      r: Math.round(a.r + (b.r - a.r) * ratio),
      g: Math.round(a.g + (b.g - a.g) * ratio),
      b: Math.round(a.b + (b.b - a.b) * ratio)
    };
  }

  // src/js/note/theme.js
  function closeAllDropdowns() {
    document.querySelectorAll(".dropdown-menu").forEach((el) => el.classList.remove("show"));
  }
  function fontFamilyCSSValue(font) {
    if (font === "Caveat") return "var(--font-hand)";
    if (font === "Inter") return "var(--font-ui)";
    if (font === "Roboto") return "'Roboto', sans-serif";
    if (font === "Courier Prime") return "'Courier Prime', monospace";
    return `'${font}', sans-serif`;
  }
  function applyEditorTypography() {
    const editorHostEl = document.getElementById("editor-host");
    if (!editorHostEl || !state.noteData) return;
    editorHostEl.style.fontFamily = fontFamilyCSSValue(state.noteData.fontFamily || state.settings.defaultFont.family);
    editorHostEl.style.fontSize = state.noteData.fontSize || state.settings.defaultFont.size;
  }
  function buildColorDropdownMenu() {
    const menu = document.getElementById("color-dropdown-menu");
    if (!menu) return;
    menu.innerHTML = "";
    const activeColors = state.settings.colors.filter((c) => c.enabled);
    if (activeColors.length === 0) {
      activeColors.push({ id: "theme-orange", name: "Carrot Orange", bg: "#FFF2E6", text: "#5C2D00", dot: "#FF9E42", isBuiltIn: true });
    }
    activeColors.forEach((color) => {
      const item = document.createElement("div");
      item.className = "color-option-row";
      const dot = document.createElement("span");
      dot.className = "color-option-dot";
      dot.style.backgroundColor = color.isBuiltIn ? color.dot : color.bg;
      const label = document.createElement("span");
      label.innerText = color.name;
      item.appendChild(dot);
      item.appendChild(label);
      item.addEventListener("click", () => {
        applyColor(color);
        closeAllDropdowns();
      });
      menu.appendChild(item);
    });
  }
  function buildFontDropdownMenu() {
    const fontMenu = document.getElementById("font-dropdown-menu");
    if (!fontMenu) return;
    fontMenu.innerHTML = "";
    const titleFamily = document.createElement("div");
    titleFamily.className = "menu-title";
    titleFamily.innerText = "Font Family";
    fontMenu.appendChild(titleFamily);
    const builtInFonts = [
      { name: "Handwriting", font: "Caveat", style: "font-family: 'Caveat', cursive;" },
      { name: "Inter (UI)", font: "Inter", style: "font-family: 'Inter', sans-serif;" },
      { name: "Roboto", font: "Roboto", style: "font-family: 'Roboto', sans-serif;" },
      { name: "Monospace", font: "Courier Prime", style: "font-family: 'Courier Prime', monospace;" }
    ];
    builtInFonts.forEach((f) => {
      const div = document.createElement("div");
      div.className = "font-option";
      div.setAttribute("data-font", f.font);
      div.setAttribute("style", f.style);
      div.innerText = f.name;
      div.addEventListener("click", (e) => {
        e.stopPropagation();
        applyFontFamily(f.font);
        closeAllDropdowns();
      });
      fontMenu.appendChild(div);
    });
    if (state.settings.customFonts && state.settings.customFonts.length > 0) {
      state.settings.customFonts.forEach((f) => {
        const div = document.createElement("div");
        div.className = "font-option";
        div.setAttribute("data-font", f);
        div.setAttribute("style", `font-family: '${f}', sans-serif;`);
        div.innerText = f;
        div.addEventListener("click", (e) => {
          e.stopPropagation();
          applyFontFamily(f);
          closeAllDropdowns();
        });
        fontMenu.appendChild(div);
      });
    }
    const separator = document.createElement("div");
    separator.className = "menu-separator";
    fontMenu.appendChild(separator);
    const titleSize = document.createElement("div");
    titleSize.className = "menu-title";
    titleSize.innerText = "Font Size";
    fontMenu.appendChild(titleSize);
    const sizesDiv = document.createElement("div");
    sizesDiv.className = "font-sizes";
    const builtInSizes = ["14px", "16px", "18px", "20px", "22px", "24px", "28px"];
    const allSizes = [...builtInSizes];
    if (state.settings.customFontSizes && state.settings.customFontSizes.length > 0) {
      state.settings.customFontSizes.forEach((s) => {
        let normalized = s.trim();
        if (!normalized.endsWith("px")) {
          normalized += "px";
        }
        if (!allSizes.includes(normalized)) {
          allSizes.push(normalized);
        }
      });
      allSizes.sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
    }
    allSizes.forEach((sz) => {
      const span = document.createElement("span");
      span.className = "size-btn";
      span.setAttribute("data-size", sz);
      span.innerText = parseInt(sz, 10);
      span.addEventListener("click", (e) => {
        e.stopPropagation();
        applyFontSize(sz);
        closeAllDropdowns();
      });
      sizesDiv.appendChild(span);
    });
    fontMenu.appendChild(sizesDiv);
  }
  function applyColor(color) {
    const noteCardEl2 = document.getElementById("note-card");
    if (!noteCardEl2) return;
    const colorId = typeof color === "string" ? color : color.id;
    const colorObj = state.settings.colors.find((c) => c.id === colorId) || { id: colorId, isBuiltIn: true };
    const customVars = [
      "--note-bg",
      "--note-text",
      "--note-accent",
      "--note-accent-light",
      "--note-menu-bg",
      "--note-menu-border",
      "--note-hover",
      "--note-input-bg",
      "--note-input-border",
      "--note-highlight-bg",
      "--note-find-match-bg",
      "--note-find-active-bg",
      "--note-find-active-text"
    ];
    noteCardEl2.className = "";
    const colorBtnDot = document.getElementById("color-btn-dot");
    if (colorObj.isBuiltIn) {
      noteCardEl2.classList.add(colorObj.id);
      noteCardEl2.style.backgroundColor = "";
      noteCardEl2.style.color = "";
      customVars.forEach((v) => noteCardEl2.style.setProperty(v, ""));
      if (colorBtnDot) {
        colorBtnDot.style.backgroundColor = colorObj.dot || "#FF9E42";
        colorBtnDot.style.border = "";
      }
    } else {
      noteCardEl2.style.backgroundColor = colorObj.bg;
      noteCardEl2.style.color = colorObj.text;
      const bgRgb = parseHexRgb(colorObj.bg) || { r: 255, g: 242, b: 230 };
      const txtRgb = parseHexRgb(colorObj.text) || { r: 40, g: 40, b: 40 };
      const isDarkBg = relativeLuminance(bgRgb) < 0.35;
      const isDarkTxt = relativeLuminance(txtRgb) < 0.45;
      if (isDarkBg) noteCardEl2.classList.add("theme-dark-surface");
      const menuRgb = isDarkBg ? mixRgb(bgRgb, { r: 0, g: 0, b: 0 }, 0.14) : mixRgb(bgRgb, { r: 255, g: 255, b: 255 }, 0.35);
      noteCardEl2.style.setProperty("--note-bg", colorObj.bg);
      noteCardEl2.style.setProperty("--note-text", colorObj.text);
      noteCardEl2.style.setProperty("--note-accent", colorObj.text);
      noteCardEl2.style.setProperty("--note-accent-light", `rgba(${txtRgb.r}, ${txtRgb.g}, ${txtRgb.b}, 0.15)`);
      noteCardEl2.style.setProperty("--note-menu-bg", `rgb(${menuRgb.r}, ${menuRgb.g}, ${menuRgb.b})`);
      noteCardEl2.style.setProperty("--note-menu-border", `rgba(${txtRgb.r}, ${txtRgb.g}, ${txtRgb.b}, 0.16)`);
      noteCardEl2.style.setProperty("--note-hover", `rgba(${txtRgb.r}, ${txtRgb.g}, ${txtRgb.b}, 0.09)`);
      noteCardEl2.style.setProperty("--note-input-bg", isDarkBg ? "rgba(0, 0, 0, 0.28)" : "rgba(255, 255, 255, 0.72)");
      noteCardEl2.style.setProperty("--note-input-border", `rgba(${txtRgb.r}, ${txtRgb.g}, ${txtRgb.b}, 0.2)`);
      noteCardEl2.style.setProperty("--note-highlight-bg", `rgba(${txtRgb.r}, ${txtRgb.g}, ${txtRgb.b}, 0.2)`);
      noteCardEl2.style.setProperty("--note-find-match-bg", `rgba(${txtRgb.r}, ${txtRgb.g}, ${txtRgb.b}, 0.28)`);
      noteCardEl2.style.setProperty("--note-find-active-bg", colorObj.text);
      noteCardEl2.style.setProperty("--note-find-active-text", isDarkTxt ? "#FFFFFF" : "#18181F");
      if (colorBtnDot) {
        colorBtnDot.style.backgroundColor = colorObj.bg;
        colorBtnDot.style.border = `1px solid rgba(${txtRgb.r}, ${txtRgb.g}, ${txtRgb.b}, 0.25)`;
      }
    }
    if (state.noteData) {
      state.noteData.theme = colorObj.id;
      if (state.settings.autosave) {
        persistNotes();
      } else {
        markUnsavedChanges();
      }
    }
  }
  function applyFontFamily(font) {
    if (state.noteData) {
      state.noteData.fontFamily = font;
      applyEditorTypography();
    }
    document.querySelectorAll(".font-option").forEach((el) => {
      el.classList.toggle("active", el.getAttribute("data-font") === font);
    });
    if (state.noteData) {
      if (state.settings.autosave) {
        persistNotes();
      } else {
        markUnsavedChanges();
      }
    }
  }
  function applyFontSize(size) {
    if (state.noteData) {
      state.noteData.fontSize = size;
      applyEditorTypography();
    }
    document.querySelectorAll(".size-btn").forEach((el) => {
      el.classList.toggle("active", el.getAttribute("data-size") === size);
    });
    if (state.noteData) {
      if (state.settings.autosave) {
        persistNotes();
      } else {
        markUnsavedChanges();
      }
    }
  }

  // src/js/note/formatting.js
  var activeFormats = {
    bold: false,
    italic: false,
    underline: false,
    strikeThrough: false,
    highlight: false,
    code: false,
    codeBlock: false
  };
  var toastTimeout = null;
  var formatIcons = {
    bold: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width: 10px; height: 10px;"><path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"></path><path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"></path></svg>',
    italic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width: 10px; height: 10px;"><line x1="19" y1="4" x2="10" y2="4"></line><line x1="14" y1="20" x2="5" y2="20"></line><line x1="15" y1="4" x2="9" y2="20"></line></svg>',
    underline: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width: 10px; height: 10px;"><path d="M6 3v7a6 6 0 0 0 12 0V3"></path><line x1="4" y1="21" x2="20" y2="21"></line></svg>',
    strikeThrough: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width: 10px; height: 10px;"><path d="M16 4H9a3 3 0 0 0-2.83 4H19a3 3 0 0 1-2.83 4H7a4 4 0 0 0 4 4h7"></path><line x1="4" y1="12" x2="20" y2="12"></line></svg>',
    highlight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="width: 10px; height: 10px;"><path d="m9 11-6 6v3h9l3-3"></path><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"></path></svg>',
    code: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="width: 10px; height: 10px;"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>',
    codeBlock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="width: 10px; height: 10px;"><rect x="3" y="4" width="18" height="16" rx="2"></rect><polyline points="9 10 7 12 9 14"></polyline><polyline points="15 10 17 12 15 14"></polyline></svg>'
  };
  function showFormatToast(message) {
    const toast = document.getElementById("format-toast");
    if (!toast) return;
    toast.innerText = message;
    toast.classList.add("show");
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      toast.classList.remove("show");
    }, 1500);
  }
  function formatDoc(cmd) {
    if (isReadOnly() || !state.noteEditor) return;
    if (cmd === "insertImage") {
      window.__carrotInsertImage?.();
      return;
    }
    const lineFormats = {
      insertUnorderedList: "bullet",
      insertOrderedList: "number",
      insertChecklist: "checklist"
    };
    if (lineFormats[cmd]) {
      if (window.CarrotLineFormat) {
        window.CarrotLineFormat.apply(state.noteEditor, lineFormats[cmd]);
      }
    } else {
      const chain = state.noteEditor.chain().focus();
      switch (cmd) {
        case "bold":
          chain.toggleBold().run();
          break;
        case "italic":
          chain.toggleItalic().run();
          break;
        case "underline":
          chain.toggleUnderline().run();
          break;
        case "strikeThrough":
          chain.toggleStrike().run();
          break;
        case "highlight":
          chain.toggleHighlight().run();
          break;
        case "code":
          chain.toggleCode().run();
          break;
        case "codeBlock":
          chain.toggleCodeBlock().run();
          break;
        case "removeFormat":
          chain.unsetAllMarks().run();
          break;
        default:
          return;
      }
    }
    syncEditorContent();
    updateFormatStates();
  }
  function getFormatActiveState() {
    if (!state.noteEditor || !state.noteEditor.isFocused || state.isWindowDragging) {
      return {
        bold: false,
        italic: false,
        underline: false,
        strikeThrough: false,
        highlight: false,
        code: false,
        codeBlock: false
      };
    }
    return {
      bold: state.noteEditor.isActive("bold"),
      italic: state.noteEditor.isActive("italic"),
      underline: state.noteEditor.isActive("underline"),
      strikeThrough: state.noteEditor.isActive("strike"),
      highlight: state.noteEditor.isActive("highlight"),
      code: state.noteEditor.isActive("code"),
      codeBlock: state.noteEditor.isActive("codeBlock")
    };
  }
  function updateFormatStates() {
    const container = document.getElementById("active-formats-indicator");
    if (!container) return;
    if (isReadOnly()) {
      container.innerHTML = "";
      document.querySelectorAll('.format-option[data-cmd="bold"], .format-option[data-cmd="italic"], .format-option[data-cmd="underline"], .format-option[data-cmd="strikeThrough"], .format-option[data-cmd="highlight"], .format-option[data-cmd="code"], .format-option[data-cmd="codeBlock"]').forEach((el) => {
        el.classList.remove("active");
      });
      return;
    }
    const formats = [
      { name: "bold", label: "Bold" },
      { name: "italic", label: "Italic" },
      { name: "underline", label: "Underline" },
      { name: "strikeThrough", label: "Strikethrough" },
      { name: "highlight", label: "Highlight" },
      { name: "code", label: "Code" },
      { name: "codeBlock", label: "Code Block" }
    ];
    if (state.isWindowDragging || !isEditorFocused()) {
      container.innerHTML = "";
      formats.forEach((f) => {
        document.querySelector(`.format-option[data-cmd="${f.name}"]`)?.classList.remove("active");
      });
      return;
    }
    container.innerHTML = "";
    const active = getFormatActiveState();
    formats.forEach((f) => {
      const isActive = !!active[f.name];
      const formatOption = document.querySelector(`.format-option[data-cmd="${f.name}"]`);
      if (formatOption) {
        formatOption.classList.toggle("active", isActive);
      }
      if (isActive && !activeFormats[f.name]) {
        showFormatToast(`${f.label} Enabled`);
      }
      activeFormats[f.name] = isActive;
      if (isActive) {
        const pill = document.createElement("div");
        pill.className = "format-pill";
        pill.title = `Disable ${f.label}`;
        pill.innerHTML = formatIcons[f.name];
        pill.addEventListener("mousedown", (e) => {
          e.stopPropagation();
          e.preventDefault();
        });
        pill.addEventListener("click", (e) => {
          e.stopPropagation();
          formatDoc(f.name);
          updateFormatStates();
        });
        container.appendChild(pill);
      }
    });
  }

  // src/js/note/find.js
  var noteFindMatches = [];
  var noteFindIndex = -1;
  function collectNoteFindMatches(query) {
    noteFindMatches = [];
    if (!state.noteEditor || !query) return;
    const needle = query.toLowerCase();
    state.noteEditor.state.doc.descendants((node, pos) => {
      if (!node.isTextblock) return;
      let fullText = "";
      const posMap = [];
      node.forEach((child, offset) => {
        if (child.isText && child.text) {
          const basePos = pos + 1 + offset;
          for (let i = 0; i < child.text.length; i++) {
            fullText += child.text[i];
            posMap.push(basePos + i);
          }
        }
      });
      const textLower = fullText.toLowerCase();
      let searchFrom = 0;
      while (searchFrom <= textLower.length - needle.length) {
        const idx = textLower.indexOf(needle, searchFrom);
        if (idx === -1) break;
        const from = posMap[idx];
        const to = posMap[idx + needle.length - 1] + 1;
        noteFindMatches.push({ from, to });
        searchFrom = idx + Math.max(needle.length, 1);
      }
      return false;
    });
  }
  function updateNoteFindCountUI() {
    const countEl = document.getElementById("note-find-count");
    if (!countEl) return;
    if (noteFindMatches.length === 0) {
      countEl.textContent = "0/0";
    } else {
      countEl.textContent = `${noteFindIndex + 1}/${noteFindMatches.length}`;
    }
  }
  function applyNoteFindDecorations() {
    if (!state.noteEditor) return;
    try {
      if (state.noteEditor.commands && typeof state.noteEditor.commands.setCarrotSearchMatches === "function") {
        state.noteEditor.commands.setCarrotSearchMatches(noteFindMatches, noteFindIndex);
      }
    } catch (err) {
      console.error("Failed to apply search highlights:", err);
    }
  }
  function jumpToNoteFindMatch(index, focusInput = false) {
    if (!state.noteEditor || noteFindMatches.length === 0) {
      noteFindIndex = -1;
      applyNoteFindDecorations();
      updateNoteFindCountUI();
      return;
    }
    const len = noteFindMatches.length;
    noteFindIndex = (index % len + len) % len;
    const match = noteFindMatches[noteFindIndex];
    applyNoteFindDecorations();
    try {
      const domInfo = state.noteEditor.view.domAtPos(match.from);
      const node = domInfo && domInfo.node;
      const el = node && (node.nodeType === 3 ? node.parentElement : node);
      if (el && typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    } catch (err) {
      console.error("Failed to scroll to find match:", err);
    }
    updateNoteFindCountUI();
    if (focusInput) {
      document.getElementById("note-find-input")?.focus();
    }
  }
  function runNoteFind(jumpFirst = true) {
    const input = document.getElementById("note-find-input");
    const query = input ? input.value : "";
    collectNoteFindMatches(query);
    if (noteFindMatches.length === 0) {
      noteFindIndex = -1;
      applyNoteFindDecorations();
      updateNoteFindCountUI();
      return;
    }
    if (jumpFirst) {
      jumpToNoteFindMatch(0, true);
    } else {
      if (noteFindIndex >= noteFindMatches.length) noteFindIndex = 0;
      applyNoteFindDecorations();
      updateNoteFindCountUI();
    }
  }
  function openNoteFindBar() {
    const bar = document.getElementById("note-find-bar");
    const input = document.getElementById("note-find-input");
    if (!bar || !input) return;
    const tagsBar = document.getElementById("note-tags-bar");
    const remBar = document.getElementById("note-reminder-bar");
    const remStrip = document.getElementById("note-reminders-strip");
    if (tagsBar) tagsBar.style.display = "none";
    if (remBar) remBar.style.display = "none";
    if (remStrip) remStrip.style.display = "none";
    bar.style.display = "flex";
    if (state.noteEditor && !state.noteEditor.state.selection.empty) {
      const selected = state.noteEditor.state.doc.textBetween(
        state.noteEditor.state.selection.from,
        state.noteEditor.state.selection.to,
        " "
      ).trim();
      if (selected && !selected.includes("\n")) {
        input.value = selected;
      }
    }
    input.focus();
    input.select();
    runNoteFind(true);
  }
  function closeNoteFindBar() {
    const bar = document.getElementById("note-find-bar");
    if (bar) bar.style.display = "none";
    noteFindMatches = [];
    noteFindIndex = -1;
    applyNoteFindDecorations();
    if (state.noteEditor && !isReadOnly()) {
      state.noteEditor.commands.focus();
    }
  }
  function initNoteFindBar() {
    document.getElementById("find-btn")?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const bar = document.getElementById("note-find-bar");
      if (bar && bar.style.display !== "none") {
        closeNoteFindBar();
      } else {
        openNoteFindBar();
      }
    });
    const findInput = document.getElementById("note-find-input");
    findInput?.addEventListener("input", () => runNoteFind(true));
    findInput?.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeNoteFindBar();
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (noteFindMatches.length === 0) {
          runNoteFind(true);
        } else {
          jumpToNoteFindMatch(noteFindIndex + (e.shiftKey ? -1 : 1), true);
        }
      }
    });
    document.getElementById("note-find-prev")?.addEventListener("click", (e) => {
      e.preventDefault();
      jumpToNoteFindMatch(noteFindIndex - 1, true);
    });
    document.getElementById("note-find-next")?.addEventListener("click", (e) => {
      e.preventDefault();
      jumpToNoteFindMatch(noteFindIndex + 1, true);
    });
    document.getElementById("note-find-close")?.addEventListener("click", (e) => {
      e.preventDefault();
      closeNoteFindBar();
    });
  }

  // src/js/note/tags-reminders.js
  var MONTH_FULL = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December"
  ];
  var MONTH_SHORT = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec"
  ];
  var pickerYear = (/* @__PURE__ */ new Date()).getFullYear();
  var pickerMonth = (/* @__PURE__ */ new Date()).getMonth();
  var selectedDate = /* @__PURE__ */ new Date();
  var selectedPeriod = "AM";
  var calMode = "days";
  var editingReminderId = null;
  function normalizeTag(raw) {
    return String(raw || "").trim().replace(/^#+/, "").replace(/\s+/g, "-").toLowerCase().slice(0, 28);
  }
  function getNoteReminders(note = state.noteData) {
    if (!note) return [];
    if (Array.isArray(note.reminders)) {
      return note.reminders.filter((r) => r && typeof r.at === "number" && Number.isFinite(r.at)).sort((a, b) => a.at - b.at);
    }
    if (typeof note.reminderAt === "number" && note.reminderAt > 0) {
      return [{ id: "rem_legacy", at: note.reminderAt, fired: Boolean(note.reminderFired) }];
    }
    return [];
  }
  function writeNoteReminders(list) {
    if (!state.noteData) return;
    const sorted = [...list].sort((a, b) => a.at - b.at);
    state.noteData.reminders = sorted;
    delete state.noteData.reminderAt;
    delete state.noteData.reminderFired;
    persistNotes();
    refreshReminderUI();
  }
  function formatReminderLabel(epochMs) {
    const d = new Date(epochMs);
    const now = /* @__PURE__ */ new Date();
    const sameDay = d.toDateString() === now.toDateString();
    const timeStr = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    if (sameDay) return `Today, ${timeStr}`;
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    if (d.toDateString() === tomorrow.toDateString()) return `Tomorrow, ${timeStr}`;
    const sameYear = d.getFullYear() === now.getFullYear();
    const dateStr = d.toLocaleDateString([], sameYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
    return `${dateStr}, ${timeStr}`;
  }
  function syncPeriodButtons() {
    document.querySelectorAll("#note-reminder-bar .rem-ampm-opt").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-period") === selectedPeriod);
    });
  }
  function syncPickerFromDate(d) {
    selectedDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    pickerYear = d.getFullYear();
    pickerMonth = d.getMonth();
    const hourEl = document.getElementById("note-reminder-hour");
    const minEl = document.getElementById("note-reminder-minute");
    const h24 = d.getHours();
    selectedPeriod = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 || 12;
    if (hourEl) hourEl.value = String(h12).padStart(2, "0");
    if (minEl) minEl.value = String(d.getMinutes()).padStart(2, "0");
    syncPeriodButtons();
    renderCalendarView();
  }
  function renderCalendarView() {
    const monthText = document.getElementById("note-cal-month-text");
    const yearText = document.getElementById("note-cal-year-text");
    const monthBtn = document.getElementById("note-cal-month-btn");
    const yearBtn = document.getElementById("note-cal-year-btn");
    const monthsGrid = document.getElementById("note-cal-months-grid");
    const yearsGrid = document.getElementById("note-cal-years-grid");
    const daysView = document.getElementById("note-cal-days-view");
    if (monthText) monthText.textContent = MONTH_FULL[pickerMonth] || "";
    if (yearText) yearText.textContent = String(pickerYear);
    monthBtn?.classList.toggle("is-open", calMode === "months");
    yearBtn?.classList.toggle("is-open", calMode === "years");
    if (monthsGrid) monthsGrid.style.display = calMode === "months" ? "grid" : "none";
    if (yearsGrid) yearsGrid.style.display = calMode === "years" ? "grid" : "none";
    if (daysView) daysView.style.display = calMode === "days" ? "block" : "none";
    if (calMode === "months" && monthsGrid) {
      monthsGrid.innerHTML = "";
      MONTH_SHORT.forEach((label, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `rem-grid-item${idx === pickerMonth ? " is-selected" : ""}`;
        btn.textContent = label;
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          pickerMonth = idx;
          calMode = "days";
          renderCalendarView();
        });
        monthsGrid.appendChild(btn);
      });
      return;
    }
    if (calMode === "years" && yearsGrid) {
      yearsGrid.innerHTML = "";
      const startY = Math.min((/* @__PURE__ */ new Date()).getFullYear() - 1, pickerYear - 1);
      for (let y = startY; y < startY + 12; y++) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `rem-grid-item${y === pickerYear ? " is-selected" : ""}`;
        btn.textContent = String(y);
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          pickerYear = y;
          calMode = "days";
          renderCalendarView();
        });
        yearsGrid.appendChild(btn);
      }
      return;
    }
    const daysEl = document.getElementById("note-cal-days");
    if (!daysEl) return;
    const firstDay = new Date(pickerYear, pickerMonth, 1);
    const startDow = firstDay.getDay();
    const daysInMonth = new Date(pickerYear, pickerMonth + 1, 0).getDate();
    const today = /* @__PURE__ */ new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    daysEl.innerHTML = "";
    for (let i = 0; i < startDow; i++) {
      const empty = document.createElement("span");
      empty.className = "rem-cal-empty";
      daysEl.appendChild(empty);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const cellDate = new Date(pickerYear, pickerMonth, day);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rem-cal-day";
      btn.textContent = String(day);
      if (cellDate.toDateString() === today.toDateString()) {
        btn.classList.add("is-today");
      }
      if (cellDate.toDateString() === selectedDate.toDateString()) {
        btn.classList.add("is-selected");
      }
      if (cellDate.getTime() < todayStart) {
        btn.classList.add("is-past");
      }
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        selectedDate = cellDate;
        renderCalendarView();
      });
      daysEl.appendChild(btn);
    }
  }
  function readPickerEpochMs() {
    const hourEl = document.getElementById("note-reminder-hour");
    const minEl = document.getElementById("note-reminder-minute");
    let h12 = parseInt(hourEl?.value || "9", 10);
    if (!Number.isFinite(h12) || h12 < 1 || h12 > 12) h12 = 9;
    let mins = parseInt(minEl?.value || "0", 10);
    if (!Number.isFinite(mins) || mins < 0 || mins > 59) mins = 0;
    let h24 = h12 % 12;
    if (selectedPeriod === "PM") h24 += 12;
    const d = new Date(
      selectedDate.getFullYear(),
      selectedDate.getMonth(),
      selectedDate.getDate(),
      h24,
      mins,
      0,
      0
    );
    return d.getTime();
  }
  function stepTimeByMinutes(deltaMins) {
    const cur = new Date(readPickerEpochMs());
    cur.setMinutes(cur.getMinutes() + deltaMins);
    syncPickerFromDate(cur);
  }
  function refreshTagsUI() {
    const chipsEl = document.getElementById("note-tags-chips");
    const countEl = document.getElementById("note-tags-menu-count");
    const datalistEl = document.getElementById("note-existing-tags-list");
    const tags = Array.isArray(state.noteData?.tags) ? state.noteData.tags : [];
    if (countEl) {
      countEl.textContent = String(tags.length);
      countEl.style.display = tags.length > 0 ? "inline-block" : "none";
    }
    if (chipsEl) {
      chipsEl.innerHTML = "";
      chipsEl.style.display = tags.length > 0 ? "flex" : "none";
      tags.forEach((tag) => {
        const chip = document.createElement("span");
        chip.className = "note-tag-chip";
        const label = document.createElement("span");
        label.textContent = `#${tag}`;
        chip.appendChild(label);
        if (!isReadOnly()) {
          const rm = document.createElement("button");
          rm.type = "button";
          rm.className = "note-tag-chip-remove";
          rm.title = `Remove #${tag}`;
          rm.setAttribute("aria-label", `Remove #${tag}`);
          rm.innerHTML = '<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
          rm.addEventListener("click", (e) => {
            e.stopPropagation();
            removeTag(tag);
          });
          chip.appendChild(rm);
        }
        chipsEl.appendChild(chip);
      });
    }
    if (datalistEl) {
      const allTags = /* @__PURE__ */ new Set();
      try {
        const saved = JSON.parse(localStorage.getItem("carrotnotes_notes") || "[]");
        saved.forEach((n) => {
          if (Array.isArray(n.tags)) n.tags.forEach((t) => allTags.add(t));
        });
      } catch (_) {
      }
      datalistEl.innerHTML = "";
      allTags.forEach((t) => {
        if (!tags.includes(t)) {
          const opt = document.createElement("option");
          opt.value = t;
          datalistEl.appendChild(opt);
        }
      });
    }
  }
  function addTag(raw) {
    if (isReadOnly() || !state.noteData) return;
    const tag = normalizeTag(raw);
    if (!tag) return;
    if (!Array.isArray(state.noteData.tags)) state.noteData.tags = [];
    if (!state.noteData.tags.includes(tag)) {
      state.noteData.tags.push(tag);
      persistNotes();
      refreshTagsUI();
    }
  }
  function removeTag(tag) {
    if (isReadOnly() || !state.noteData || !Array.isArray(state.noteData.tags)) return;
    state.noteData.tags = state.noteData.tags.filter((t) => t !== tag);
    persistNotes();
    refreshTagsUI();
  }
  function toggleNoteTagsBar() {
    const bar = document.getElementById("note-tags-bar");
    const remBar = document.getElementById("note-reminder-bar");
    const remStrip = document.getElementById("note-reminders-strip");
    const findBar = document.getElementById("note-find-bar");
    if (!bar) return;
    if (remBar) remBar.style.display = "none";
    if (remStrip) remStrip.style.display = "none";
    if (findBar) findBar.style.display = "none";
    const show = bar.style.display === "none";
    bar.style.display = show ? "flex" : "none";
    if (show) {
      refreshTagsUI();
      document.getElementById("note-tag-input")?.focus();
    }
  }
  function refreshReminderUI() {
    const dotEl = document.getElementById("note-reminder-menu-dot");
    const clearBtn = document.getElementById("note-reminder-clear");
    const pillsEl = document.getElementById("note-reminders-pills");
    const countEl = document.getElementById("note-rem-bar-count");
    const reminders = getNoteReminders();
    const hasAny = reminders.length > 0;
    if (dotEl) dotEl.style.display = "none";
    document.querySelector('#carrot-menu [data-carrot-action="reminder"]')?.classList.toggle("active", hasAny);
    if (clearBtn) clearBtn.style.display = hasAny ? "inline-flex" : "none";
    if (countEl) {
      countEl.textContent = String(reminders.length);
      countEl.style.display = hasAny ? "inline-flex" : "none";
    }
    if (pillsEl) {
      pillsEl.innerHTML = "";
      if (!hasAny) {
        const empty = document.createElement("div");
        empty.className = "note-rem-empty";
        empty.textContent = "No reminders scheduled";
        pillsEl.appendChild(empty);
      } else {
        const now = Date.now();
        reminders.forEach((rem) => {
          const isOverdue = Boolean(rem.fired) || rem.at <= now;
          const row = document.createElement("div");
          row.className = `note-rem-item${isOverdue ? " is-overdue" : ""}`;
          const mainBtn = document.createElement("button");
          mainBtn.type = "button";
          mainBtn.className = "note-rem-item-main";
          mainBtn.title = isOverdue ? "Outdated reminder \u2014 click to reschedule" : "Click to edit reminder";
          mainBtn.innerHTML = '<span class="note-rem-dot" aria-hidden="true"></span><span class="note-rem-time-text"></span>';
          mainBtn.querySelector(".note-rem-time-text").textContent = formatReminderLabel(rem.at);
          mainBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            openReminderPopover(rem);
          });
          row.appendChild(mainBtn);
          const rm = document.createElement("button");
          rm.type = "button";
          rm.className = "note-rem-item-remove";
          rm.title = "Remove reminder";
          rm.setAttribute("aria-label", "Remove reminder");
          rm.innerHTML = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
          rm.addEventListener("click", (e) => {
            e.stopPropagation();
            removeReminderById(rem.id);
          });
          row.appendChild(rm);
          pillsEl.appendChild(row);
        });
      }
    }
  }
  function addOrUpdateReminder(epochMs, closeAfter = true) {
    if (!state.noteData || !Number.isFinite(epochMs)) return;
    const list = getNoteReminders();
    if (editingReminderId) {
      const idx = list.findIndex((r) => r.id === editingReminderId);
      if (idx >= 0) {
        list[idx] = { id: editingReminderId, at: epochMs, fired: false };
      } else {
        list.push({ id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, at: epochMs, fired: false });
      }
    } else {
      list.push({ id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, at: epochMs, fired: false });
    }
    editingReminderId = null;
    writeNoteReminders(list);
    if (closeAfter) {
      const bar = document.getElementById("note-reminder-bar");
      if (bar) bar.style.display = "none";
    }
  }
  function removeReminderById(id) {
    const next = getNoteReminders().filter((r) => r.id !== id);
    writeNoteReminders(next);
  }
  function clearAllReminders() {
    editingReminderId = null;
    writeNoteReminders([]);
  }
  function openReminderPopover(existingRem = null) {
    const bar = document.getElementById("note-reminder-bar");
    const tagsBar = document.getElementById("note-tags-bar");
    const findBar = document.getElementById("note-find-bar");
    const summaryEl = document.getElementById("note-reminder-summary");
    const setBtn = document.getElementById("note-reminder-set");
    if (!bar) return;
    if (tagsBar) tagsBar.style.display = "none";
    if (findBar) findBar.style.display = "none";
    calMode = "days";
    editingReminderId = existingRem ? existingRem.id : null;
    if (summaryEl) summaryEl.textContent = existingRem ? "Edit Reminder" : "Add Reminder";
    if (setBtn) setBtn.textContent = existingRem ? "Save" : "Add";
    if (existingRem && typeof existingRem.at === "number") {
      syncPickerFromDate(new Date(existingRem.at));
    } else {
      const defaultDate = new Date(Date.now() + 60 * 60 * 1e3);
      defaultDate.setMinutes(Math.ceil(defaultDate.getMinutes() / 5) * 5, 0, 0);
      syncPickerFromDate(defaultDate);
    }
    bar.style.display = "flex";
  }
  function toggleNoteReminderBar() {
    const strip = document.getElementById("note-reminders-strip");
    const popover = document.getElementById("note-reminder-bar");
    const tagsBar = document.getElementById("note-tags-bar");
    const findBar = document.getElementById("note-find-bar");
    if (!strip) return;
    const isOpen = strip.style.display !== "none";
    if (isOpen) {
      strip.style.display = "none";
      if (popover) popover.style.display = "none";
      editingReminderId = null;
      return;
    }
    if (tagsBar) tagsBar.style.display = "none";
    if (findBar) findBar.style.display = "none";
    refreshReminderUI();
    strip.style.display = "flex";
    if (getNoteReminders().length === 0) {
      openReminderPopover(null);
    }
  }
  function wireTimeInput(el, min, max) {
    if (!el) return;
    const clampPad = () => {
      let val = parseInt(el.value.replace(/\D/g, ""), 10);
      if (!Number.isFinite(val)) val = min;
      if (val < min) val = max;
      if (val > max) val = min;
      el.value = String(val).padStart(2, "0");
    };
    el.addEventListener("focus", () => el.select());
    el.addEventListener("blur", clampPad);
    el.addEventListener("keydown", (e) => {
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        let val = parseInt(el.value, 10);
        if (!Number.isFinite(val)) val = min;
        val += e.key === "ArrowUp" ? 1 : -1;
        if (val < min) val = max;
        if (val > max) val = min;
        el.value = String(val).padStart(2, "0");
      } else if (e.key === "Enter") {
        e.preventDefault();
        clampPad();
        addOrUpdateReminder(readPickerEpochMs(), true);
      }
    });
    el.addEventListener("wheel", (e) => {
      e.preventDefault();
      let val = parseInt(el.value, 10);
      if (!Number.isFinite(val)) val = min;
      val += e.deltaY < 0 ? 1 : -1;
      if (val < min) val = max;
      if (val > max) val = min;
      el.value = String(val).padStart(2, "0");
    }, { passive: false });
  }
  function initTagsAndReminders() {
    const tagInput = document.getElementById("note-tag-input");
    tagInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === ",") {
        e.preventDefault();
        addTag(tagInput.value);
        tagInput.value = "";
      } else if (e.key === "Backspace" && !tagInput.value) {
        const tags = state.noteData?.tags;
        if (Array.isArray(tags) && tags.length > 0) {
          removeTag(tags[tags.length - 1]);
        }
      } else if (e.key === "Escape") {
        document.getElementById("note-tags-bar").style.display = "none";
      }
    });
    document.getElementById("note-tags-close")?.addEventListener("click", () => {
      const bar = document.getElementById("note-tags-bar");
      if (bar) bar.style.display = "none";
    });
    document.getElementById("note-reminders-add-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const popover = document.getElementById("note-reminder-bar");
      if (popover && popover.style.display !== "none" && !editingReminderId) {
        popover.style.display = "none";
      } else {
        openReminderPopover(null);
      }
    });
    document.getElementById("note-reminders-strip-close")?.addEventListener("click", () => {
      const strip = document.getElementById("note-reminders-strip");
      const popover = document.getElementById("note-reminder-bar");
      if (strip) strip.style.display = "none";
      if (popover) popover.style.display = "none";
      editingReminderId = null;
    });
    document.querySelectorAll("#note-reminder-bar [data-reminder-mins]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mins = parseInt(btn.getAttribute("data-reminder-mins"), 10) || 15;
        addOrUpdateReminder(Date.now() + mins * 60 * 1e3, true);
      });
    });
    document.querySelector('#note-reminder-bar [data-reminder-preset="tonight6"]')?.addEventListener("click", () => {
      const d = /* @__PURE__ */ new Date();
      d.setHours(18, 0, 0, 0);
      if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
      addOrUpdateReminder(d.getTime(), true);
    });
    document.querySelector('#note-reminder-bar [data-reminder-preset="tomorrow9"]')?.addEventListener("click", () => {
      const d = /* @__PURE__ */ new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(9, 0, 0, 0);
      addOrUpdateReminder(d.getTime(), true);
    });
    document.getElementById("note-cal-month-btn")?.addEventListener("click", () => {
      calMode = calMode === "months" ? "days" : "months";
      renderCalendarView();
    });
    document.getElementById("note-cal-year-btn")?.addEventListener("click", () => {
      calMode = calMode === "years" ? "days" : "years";
      renderCalendarView();
    });
    document.getElementById("note-cal-prev")?.addEventListener("click", () => {
      if (calMode === "years") {
        pickerYear -= 12;
      } else {
        pickerMonth--;
        if (pickerMonth < 0) {
          pickerMonth = 11;
          pickerYear--;
        }
      }
      renderCalendarView();
    });
    document.getElementById("note-cal-next")?.addEventListener("click", () => {
      if (calMode === "years") {
        pickerYear += 12;
      } else {
        pickerMonth++;
        if (pickerMonth > 11) {
          pickerMonth = 0;
          pickerYear++;
        }
      }
      renderCalendarView();
    });
    document.getElementById("note-time-dec")?.addEventListener("click", () => stepTimeByMinutes(-15));
    document.getElementById("note-time-inc")?.addEventListener("click", () => stepTimeByMinutes(15));
    wireTimeInput(document.getElementById("note-reminder-hour"), 1, 12);
    wireTimeInput(document.getElementById("note-reminder-minute"), 0, 59);
    document.querySelectorAll("#note-reminder-bar .rem-ampm-opt").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedPeriod = btn.getAttribute("data-period") || "AM";
        syncPeriodButtons();
      });
    });
    document.getElementById("note-reminder-set")?.addEventListener("click", () => {
      addOrUpdateReminder(readPickerEpochMs(), true);
    });
    document.getElementById("note-reminder-clear")?.addEventListener("click", () => clearAllReminders());
    document.getElementById("note-reminder-close")?.addEventListener("click", () => {
      const bar = document.getElementById("note-reminder-bar");
      if (bar) bar.style.display = "none";
      editingReminderId = null;
    });
    document.addEventListener("click", (e) => {
      const bar = document.getElementById("note-reminder-bar");
      if (!bar || bar.style.display === "none") return;
      const path = typeof e.composedPath === "function" ? e.composedPath() : [];
      if (path.includes(bar) || e.target.closest("#note-reminder-bar") || e.target.closest('[data-carrot-action="reminder"]') || e.target.closest('[data-ctx-action="reminder"]') || e.target.closest("#note-reminders-strip")) {
        return;
      }
      bar.style.display = "none";
      editingReminderId = null;
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        const bar = document.getElementById("note-reminder-bar");
        const strip = document.getElementById("note-reminders-strip");
        if (bar && bar.style.display !== "none") {
          bar.style.display = "none";
          editingReminderId = null;
        } else if (strip && strip.style.display !== "none") {
          strip.style.display = "none";
        }
      }
    });
  }

  // src/js/note/carrot-menu.js
  var DEFAULT_PINNED_TOOLS = {
    dashboard: false,
    find: false,
    save: true,
    lock: true,
    color: true,
    font: true,
    format: true,
    aot: true,
    shade: false
  };
  var TOOL_DROPDOWN_MAP = {
    color: { btnId: "color-dropdown-btn", menuId: "color-dropdown-menu" },
    font: { btnId: "font-dropdown-btn", menuId: "font-dropdown-menu" },
    format: { btnId: "format-dropdown-btn", menuId: "format-dropdown-menu" }
  };
  var unpinPopoverEl = null;
  function hideUnpinPopover() {
    if (unpinPopoverEl) {
      unpinPopoverEl.remove();
      unpinPopoverEl = null;
    }
  }
  function showUnpinPopover(toolId, anchorBtn) {
    hideUnpinPopover();
    if (!anchorBtn || !toolId) return;
    const pop = document.createElement("button");
    pop.type = "button";
    const isDark = document.getElementById("note-card")?.classList.contains("theme-dark");
    pop.className = `toolbar-unpin-popover no-drag${isDark ? " dark" : ""}`;
    pop.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="2" x2="22" y2="22"></line><line x1="12" y1="17" x2="12" y2="22"></line><path d="M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V17h12"></path><path d="M15 9.34V5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1"></path></svg><span>Unpin from toolbar</span>';
    pop.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      togglePinnedTool(toolId);
      hideUnpinPopover();
    });
    document.body.appendChild(pop);
    const rect = anchorBtn.getBoundingClientRect();
    const popWidth = pop.offsetWidth || 136;
    const left = Math.max(8, Math.min(window.innerWidth - popWidth - 8, rect.right - popWidth));
    const top = Math.min(window.innerHeight - 40, rect.bottom + 4);
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    unpinPopoverEl = pop;
  }
  function loadPinnedTools() {
    try {
      const raw = localStorage.getItem("carrotnotes_pinned_tools");
      if (raw) {
        return { ...DEFAULT_PINNED_TOOLS, ...JSON.parse(raw) };
      }
    } catch (_) {
    }
    return { ...DEFAULT_PINNED_TOOLS };
  }
  function applyPinnedToolsUI() {
    const pinned = loadPinnedTools();
    Object.entries(pinned).forEach(([toolId, isPinned]) => {
      const barBtn = document.querySelector(`[data-tool-id="${toolId}"]`);
      if (barBtn) {
        barBtn.style.display = isPinned ? "" : "none";
        const parentDropdown = barBtn.closest(".dropdown");
        if (parentDropdown && !parentDropdown.classList.contains("carrot-menu-wrap")) {
          parentDropdown.classList.toggle("dropdown-unpinned", !isPinned);
        }
      }
      const hideRow = document.querySelector(`[data-hide-when-pinned="${toolId}"]`);
      if (hideRow) {
        hideRow.style.display = isPinned ? "none" : "";
      }
      const pinBtn = document.querySelector(`[data-pin-tool="${toolId}"]`);
      if (pinBtn) {
        pinBtn.classList.toggle("pinned", !!isPinned);
        pinBtn.title = isPinned ? "Unpin from toolbar" : "Pin to toolbar";
      }
    });
    const styleSep = document.getElementById("carrot-style-sep");
    if (styleSep) {
      const anyStyleInMenu = !pinned.color || !pinned.font || !pinned.format;
      styleSep.style.display = anyStyleInMenu ? "" : "none";
    }
  }
  function openToolDropdown(toolId) {
    if (isReadOnly()) return;
    const entry = TOOL_DROPDOWN_MAP[toolId];
    if (!entry) return;
    const menu = document.getElementById(entry.menuId);
    const btn = document.getElementById(entry.btnId);
    if (!menu) return;
    const wasOpen = menu.classList.contains("show");
    closeAllDropdowns();
    if (!wasOpen) {
      const isDetached = !btn || btn.style.display === "none";
      menu.classList.toggle("detached-anchor", isDetached);
      menu.classList.add("show");
      if (toolId === "format") {
        updateFormatStates();
      }
    }
  }
  function togglePinnedTool(toolId) {
    const pinned = loadPinnedTools();
    pinned[toolId] = !pinned[toolId];
    localStorage.setItem("carrotnotes_pinned_tools", JSON.stringify(pinned));
    applyPinnedToolsUI();
  }
  function executeCarrotAction(action) {
    if (action === "dashboard") {
      if (invoke) invoke("open_dashboard").catch(console.error);
    } else if (action === "find") {
      openNoteFindBar();
    } else if (action === "color" || action === "font" || action === "format") {
      openToolDropdown(action);
    } else if (action === "tags") {
      toggleNoteTagsBar();
    } else if (action === "reminder") {
      toggleNoteReminderBar();
    } else if (action === "save") {
      if (!isReadOnly()) saveNoteManual();
    } else if (action === "lock") {
      document.getElementById("lock-btn")?.click();
    } else if (action === "aot") {
      document.getElementById("always-top-btn")?.click();
    } else if (action === "shade") {
      if (typeof window.__carrotToggleShade === "function") {
        window.__carrotToggleShade();
      }
    } else if (action === "checklist-bar") {
      if (typeof window.__carrotToggleChecklistBar === "function") {
        window.__carrotToggleChecklistBar();
      }
    } else if (action === "selection-toolbar") {
      if (typeof window.__carrotToggleSelectionToolbar === "function") {
        window.__carrotToggleSelectionToolbar();
      }
    } else if (action === "archive") {
      if (typeof window.__carrotToggleArchive === "function") {
        window.__carrotToggleArchive();
      }
    } else if (action === "close") {
      if (appWindow) appWindow.close();
    }
  }
  function setupDropdowns() {
    const toggleDropdown = (toolId) => {
      const entry = TOOL_DROPDOWN_MAP[toolId];
      if (!entry) return;
      const btn = document.getElementById(entry.btnId);
      btn?.addEventListener("click", (e) => {
        e.stopPropagation();
        hideUnpinPopover();
        openToolDropdown(toolId);
      });
    };
    const fmtBtn = document.getElementById("format-dropdown-btn");
    fmtBtn?.addEventListener("mousedown", (e) => e.preventDefault());
    toggleDropdown("color");
    toggleDropdown("font");
    toggleDropdown("format");
    document.addEventListener("click", () => {
      closeAllDropdowns();
      hideUnpinPopover();
    });
    document.querySelectorAll(".format-option").forEach((el) => {
      el.addEventListener("mousedown", (e) => e.preventDefault());
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        formatDoc(el.getAttribute("data-cmd"));
        closeAllDropdowns();
      });
    });
  }
  function initCarrotMenu() {
    applyPinnedToolsUI();
    const isMac = !!(navigator.platform && /mac/i.test(navigator.platform));
    const formatMod = (key) => {
      if (!isMac) return `Ctrl+${key}`;
      return `\u2318${key.replace(/^Shift\+/, "\u21E7")}`;
    };
    document.querySelectorAll("#carrot-menu .carrot-menu-shortcut").forEach((el) => {
      const key = el.getAttribute("data-shortcut-key");
      if (key) el.textContent = formatMod(key);
    });
    if (isMac) {
      document.querySelectorAll("#format-dropdown-menu .shortcut").forEach((el) => {
        if (el.textContent) {
          el.textContent = el.textContent.replace(/Ctrl\+Shift\+/g, "\u2318\u21E7").replace(/Ctrl\+/g, "\u2318");
        }
      });
    }
    const findBtnEl = document.getElementById("find-btn");
    if (findBtnEl) findBtnEl.title = `Find in Note (${formatMod("F")}) \u2014 Right-click to unpin`;
    const saveBtnEl = document.getElementById("save-btn");
    if (saveBtnEl) saveBtnEl.title = `Save changes (${formatMod("S")}) \u2014 Right-click to unpin`;
    const colorBtnEl = document.getElementById("color-dropdown-btn");
    if (colorBtnEl) colorBtnEl.title = `Change Color (${formatMod("Shift+P")}) \u2014 Right-click to unpin`;
    const fontBtnEl = document.getElementById("font-dropdown-btn");
    if (fontBtnEl) fontBtnEl.title = `Font Styles (${formatMod("Shift+F")}) \u2014 Right-click to unpin`;
    const formatBtnEl = document.getElementById("format-dropdown-btn");
    if (formatBtnEl) formatBtnEl.title = `Format Text (${formatMod("Shift+M")}) \u2014 Right-click to unpin`;
    document.querySelectorAll("#actions-list [data-tool-id], #always-top-btn[data-tool-id], #shade-btn[data-tool-id]").forEach((btn) => {
      btn.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeAllDropdowns();
        const toolId = btn.getAttribute("data-tool-id");
        if (toolId) showUnpinPopover(toolId, btn);
      });
    });
    window.addEventListener("storage", (e) => {
      if (e.key === "carrotnotes_pinned_tools") {
        applyPinnedToolsUI();
      }
    });
    const carrotBtn = document.getElementById("carrot-menu-btn");
    const carrotMenu = document.getElementById("carrot-menu");
    carrotBtn?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      hideUnpinPopover();
      const isOpen = carrotMenu?.classList.contains("show");
      document.querySelectorAll(".dropdown-menu.show").forEach((m) => m.classList.remove("show"));
      if (!isOpen && carrotMenu) {
        carrotMenu.classList.add("show");
      }
    });
    carrotMenu?.querySelectorAll(".carrot-menu-row").forEach((row) => {
      row.addEventListener("click", (e) => {
        if (e.target.closest(".carrot-pin-btn")) return;
        e.preventDefault();
        e.stopPropagation();
        carrotMenu.classList.remove("show");
        executeCarrotAction(row.getAttribute("data-carrot-action"));
      });
    });
    carrotMenu?.querySelectorAll(".carrot-pin-btn").forEach((pinBtn) => {
      pinBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        togglePinnedTool(pinBtn.getAttribute("data-pin-tool"));
      });
    });
    document.getElementById("dashboard-bar-btn")?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (invoke) {
        invoke("open_dashboard").catch(console.error);
      }
    });
  }

  // src/js/note/context-menu.js
  function getMenuEl() {
    return document.getElementById("note-context-menu");
  }
  function closeNoteContextMenu() {
    const menu = getMenuEl();
    if (menu) menu.style.display = "none";
  }
  function getSelectedText() {
    const active = document.activeElement;
    if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) {
      const start = active.selectionStart ?? 0;
      const end = active.selectionEnd ?? 0;
      return active.value.slice(start, end);
    }
    const sel = window.getSelection();
    return sel ? sel.toString() : "";
  }
  function hasTextSelection() {
    return getSelectedText().length > 0;
  }
  async function copySelection() {
    const text = getSelectedText();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      document.execCommand("copy");
    }
  }
  async function cutSelection() {
    if (isReadOnly()) return;
    const text = getSelectedText();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
    }
    const active = document.activeElement;
    if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) {
      const start = active.selectionStart ?? 0;
      const end = active.selectionEnd ?? 0;
      active.setRangeText("", start, end, "start");
      active.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }
    if (state.noteEditor && !state.noteEditor.state.selection.empty) {
      state.noteEditor.chain().focus().deleteSelection().run();
      syncEditorContent();
    } else {
      document.execCommand("cut");
    }
  }
  async function pasteClipboard() {
    if (isReadOnly()) return;
    let text = "";
    try {
      text = await navigator.clipboard.readText();
    } catch (_) {
      document.execCommand("paste");
      return;
    }
    if (!text) return;
    const active = document.activeElement;
    if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) {
      const start = active.selectionStart ?? active.value.length;
      const end = active.selectionEnd ?? active.value.length;
      active.setRangeText(text, start, end, "end");
      active.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }
    if (state.noteEditor) {
      state.noteEditor.chain().focus().insertContent(text).run();
      syncEditorContent();
    }
  }
  function selectAllContent() {
    const active = document.activeElement;
    if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) {
      active.select();
      return;
    }
    if (state.noteEditor) {
      state.noteEditor.chain().focus().selectAll().run();
    }
  }
  function updateMenuItemStates() {
    const menu = getMenuEl();
    if (!menu) return;
    const locked = isReadOnly();
    const hasSel = hasTextSelection();
    const cutBtn = menu.querySelector('[data-ctx-action="cut"]');
    const copyBtn = menu.querySelector('[data-ctx-action="copy"]');
    const pasteBtn = menu.querySelector('[data-ctx-action="paste"]');
    const fmtRow = document.getElementById("note-ctx-format-row");
    if (cutBtn) cutBtn.disabled = locked || !hasSel;
    if (copyBtn) copyBtn.disabled = !hasSel;
    if (pasteBtn) pasteBtn.disabled = locked;
    if (fmtRow) {
      fmtRow.querySelectorAll(".note-ctx-fmt-btn").forEach((btn) => {
        btn.disabled = locked;
        const fmt = btn.getAttribute("data-ctx-format");
        let active = false;
        if (state.noteEditor && !locked) {
          try {
            if (fmt === "bold") active = state.noteEditor.isActive("bold");
            else if (fmt === "italic") active = state.noteEditor.isActive("italic");
            else if (fmt === "strike") active = state.noteEditor.isActive("strike");
            else if (fmt === "code") active = state.noteEditor.isActive("code");
            else if (fmt === "taskList") active = state.noteEditor.isActive("taskList");
          } catch (_) {
          }
        }
        btn.classList.toggle("is-active", active);
      });
    }
  }
  function openNoteContextMenu(clientX, clientY) {
    const menu = getMenuEl();
    if (!menu) return;
    updateMenuItemStates();
    menu.style.display = "block";
    menu.style.left = "0px";
    menu.style.top = "0px";
    const pad = 8;
    const rect = menu.getBoundingClientRect();
    const maxX = Math.max(pad, window.innerWidth - rect.width - pad);
    const maxY = Math.max(pad, window.innerHeight - rect.height - pad);
    const x = Math.min(Math.max(pad, clientX), maxX);
    const y = Math.min(Math.max(pad, clientY), maxY);
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;
  }
  function initNoteContextMenu() {
    const menu = getMenuEl();
    if (!menu) return;
    if (navigator.platform && /mac/i.test(navigator.platform)) {
      menu.querySelectorAll(".note-ctx-shortcut").forEach((el) => {
        el.textContent = el.textContent.replace(/^Ctrl\+/, "\u2318");
      });
    }
    document.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      openNoteContextMenu(e.clientX, e.clientY);
    });
    menu.addEventListener("mousedown", (e) => {
      e.preventDefault();
    });
    menu.addEventListener("click", (e) => {
      const actionBtn = e.target.closest("[data-ctx-action]");
      if (actionBtn && !actionBtn.disabled) {
        const action = actionBtn.getAttribute("data-ctx-action");
        closeNoteContextMenu();
        switch (action) {
          case "cut":
            cutSelection();
            break;
          case "copy":
            copySelection();
            break;
          case "paste":
            pasteClipboard();
            break;
          case "select-all":
            selectAllContent();
            break;
          case "find":
            openNoteFindBar();
            break;
          case "tags":
            toggleNoteTagsBar();
            break;
          case "reminder":
            toggleNoteReminderBar();
            break;
        }
        return;
      }
      const fmtBtn = e.target.closest("[data-ctx-format]");
      if (fmtBtn && !fmtBtn.disabled && state.noteEditor) {
        const fmt = fmtBtn.getAttribute("data-ctx-format");
        closeNoteContextMenu();
        switch (fmt) {
          case "bold":
            formatDoc("bold");
            break;
          case "italic":
            formatDoc("italic");
            break;
          case "strike":
            formatDoc("strikeThrough");
            break;
          case "code":
            formatDoc("code");
            break;
          case "codeBlock":
            formatDoc("codeBlock");
            break;
          case "taskList":
            formatDoc("insertChecklist");
            break;
        }
      }
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest("#note-context-menu")) {
        closeNoteContextMenu();
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeNoteContextMenu();
      }
    });
    window.addEventListener("blur", closeNoteContextMenu);
    window.addEventListener("resize", closeNoteContextMenu);
  }

  // src/js/note/selection-toolbar.js
  var initialized = false;
  var toolbarEl = null;
  var noteCardEl = null;
  function isSelectionToolbarFeatureEnabled() {
    return state.settings.enableSelectionToolbar !== false;
  }
  function isSelectionToolbarEnabled() {
    if (!isSelectionToolbarFeatureEnabled()) return false;
    if (state.noteData && typeof state.noteData.showSelectionToolbar === "boolean") {
      return state.noteData.showSelectionToolbar;
    }
    return true;
  }
  function updateSelectionToolbarMenuUI() {
    const row = document.getElementById("carrot-selection-toolbar-row");
    if (!row) return;
    const featureOn = isSelectionToolbarFeatureEnabled();
    const active = isSelectionToolbarEnabled();
    row.style.display = featureOn ? "" : "none";
    row.classList.toggle("active", active);
  }
  function hideSelectionToolbar() {
    if (toolbarEl) {
      toolbarEl.classList.remove("visible");
    }
  }
  function updateSelectionToolbar() {
    updateSelectionToolbarMenuUI();
    if (!toolbarEl || !noteCardEl) return;
    if (!isSelectionToolbarEnabled() || isReadOnly() || state.isShaded || state.isWindowDragging || !state.noteEditor || !state.noteEditor.isFocused) {
      hideSelectionToolbar();
      return;
    }
    const { selection } = state.noteEditor.state;
    if (!selection || selection.empty || selection.from === selection.to) {
      hideSelectionToolbar();
      return;
    }
    if (state.noteEditor.isActive("codeBlock") || selection.node) {
      hideSelectionToolbar();
      return;
    }
    const domSel = window.getSelection();
    if (!domSel || domSel.rangeCount === 0 || domSel.isCollapsed) {
      hideSelectionToolbar();
      return;
    }
    const range = domSel.getRangeAt(0);
    const selRect = range.getBoundingClientRect();
    if (!selRect || selRect.width === 0 && selRect.height === 0) {
      hideSelectionToolbar();
      return;
    }
    const cardRect = noteCardEl.getBoundingClientRect();
    const margin = 8;
    const activeMap = {
      bold: state.noteEditor.isActive("bold"),
      italic: state.noteEditor.isActive("italic"),
      underline: state.noteEditor.isActive("underline"),
      strikeThrough: state.noteEditor.isActive("strike"),
      highlight: state.noteEditor.isActive("highlight"),
      code: state.noteEditor.isActive("code")
    };
    toolbarEl.querySelectorAll(".sel-tb-btn[data-sel-cmd]").forEach((btn) => {
      const cmd = btn.getAttribute("data-sel-cmd");
      if (cmd && Object.prototype.hasOwnProperty.call(activeMap, cmd)) {
        btn.classList.toggle("active", !!activeMap[cmd]);
      }
    });
    const tbWidth = toolbarEl.offsetWidth || 196;
    const tbHeight = toolbarEl.offsetHeight || 30;
    const relLeftCenter = selRect.left - cardRect.left + selRect.width / 2;
    let left = relLeftCenter - tbWidth / 2;
    left = Math.max(margin, Math.min(left, cardRect.width - tbWidth - margin));
    const relTop = selRect.top - cardRect.top;
    const relBottom = selRect.bottom - cardRect.top;
    const headerGuard = 42;
    let top = relTop - tbHeight - 8;
    if (top < headerGuard) {
      top = relBottom + 8;
    }
    top = Math.max(margin, Math.min(top, cardRect.height - tbHeight - margin));
    toolbarEl.style.left = `${Math.round(left)}px`;
    toolbarEl.style.top = `${Math.round(top)}px`;
    toolbarEl.classList.add("visible");
  }
  function initSelectionToolbar() {
    if (initialized) return;
    initialized = true;
    toolbarEl = document.getElementById("selection-format-toolbar");
    noteCardEl = document.getElementById("note-card");
    if (!toolbarEl || !noteCardEl) return;
    toolbarEl.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    toolbarEl.addEventListener("click", (e) => {
      const btn = e.target.closest(".sel-tb-btn[data-sel-cmd]");
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      const cmd = btn.getAttribute("data-sel-cmd");
      if (cmd) {
        formatDoc(cmd);
        requestAnimationFrame(() => updateSelectionToolbar());
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && toolbarEl?.classList.contains("visible")) {
        hideSelectionToolbar();
      }
    });
    const editorHost = document.getElementById("editor-host");
    editorHost?.addEventListener("scroll", () => hideSelectionToolbar(), { passive: true, capture: true });
    window.__carrotToggleSelectionToolbar = () => {
      if (!state.noteData || !isSelectionToolbarFeatureEnabled()) return;
      const next = !isSelectionToolbarEnabled();
      state.noteData.showSelectionToolbar = next;
      persistNotes();
      updateSelectionToolbar();
    };
    updateSelectionToolbarMenuUI();
  }

  // src/js/note.js
  function updateTemporaryIndicator() {
    const editTitleBtn = document.getElementById("edit-title-btn");
    if (!editTitleBtn || !state.noteData) return;
    const isTemp = !!state.noteData.isTemporary;
    editTitleBtn.classList.toggle("temp-note-indicator", isTemp);
    editTitleBtn.title = isTemp ? "Temporary note \u2014 excluded from sync" : "Rename Note";
  }
  function setEditorEditable(editable) {
    if (!state.noteEditor) return;
    state.noteEditor.setEditable(editable);
  }
  function updateAlwaysOnTopUI() {
    const alwaysTopBtn = document.getElementById("always-top-btn");
    if (alwaysTopBtn) {
      alwaysTopBtn.classList.toggle("active", !!state.isAlwaysOnTop);
    }
    document.querySelector('#carrot-menu [data-carrot-action="aot"]')?.classList.toggle("active", !!state.isAlwaysOnTop);
  }
  function updateArchiveMenuUI() {
    const row = document.getElementById("carrot-archive-row");
    const label = document.getElementById("carrot-archive-label");
    const hint = document.getElementById("carrot-archive-hint");
    if (!row) return;
    const showRow = state.settings.showArchiveInNoteMenu !== false;
    const isArchived = !!state.noteData?.archived;
    row.style.display = showRow ? "" : "none";
    row.classList.toggle("active", isArchived);
    if (label) {
      label.textContent = isArchived ? "Unarchive Note" : "Archive Note";
    }
    if (hint) {
      hint.style.display = !isArchived && state.settings.closeNoteOnArchive !== false ? "" : "none";
    }
  }
  function isShadeFeatureEnabled() {
    return state.settings.enableShadeMode !== false;
  }
  function isChecklistFeatureEnabled() {
    if (state.settings.enableChecklistProgress !== void 0) {
      return state.settings.enableChecklistProgress !== false;
    }
    return state.settings.showChecklistProgress !== false;
  }
  function isChecklistBarEnabled() {
    if (!isChecklistFeatureEnabled()) return false;
    if (state.noteData && typeof state.noteData.showChecklistProgress === "boolean") {
      return state.noteData.showChecklistProgress;
    }
    return state.settings.defaultChecklistProgress !== false;
  }
  function getLinkHintText() {
    if (isReadOnly()) return "Click to open link";
    const isMac = !!(navigator.platform && /mac/i.test(navigator.platform));
    return isMac ? "\u2318+Click to open link" : "Ctrl+Click to open link";
  }
  function updateShadeUI() {
    const noteCardEl2 = document.getElementById("note-card");
    const shadeBtn = document.getElementById("shade-btn");
    const shadeRow = document.getElementById("carrot-shade-row");
    const shadeLabel = document.getElementById("carrot-shade-label");
    const enabled = isShadeFeatureEnabled();
    const shaded = enabled && !!state.isShaded;
    if (shadeRow) {
      shadeRow.style.display = enabled ? "" : "none";
      shadeRow.classList.toggle("active", shaded);
    }
    if (enabled) {
      applyPinnedToolsUI();
    } else if (shadeBtn) {
      shadeBtn.style.display = "none";
    }
    if (shadeLabel) {
      shadeLabel.textContent = shaded ? "Expand Note" : "Roll Up Note";
    }
    noteCardEl2?.classList.toggle("shaded", shaded);
    document.body.classList.toggle("note-shaded", shaded);
    if (shadeBtn) {
      shadeBtn.classList.toggle("active", shaded);
      shadeBtn.title = shaded ? "Expand note (double-click header)" : "Roll up note (double-click header)";
      shadeBtn.setAttribute("aria-label", shaded ? "Expand note" : "Roll up note");
      shadeBtn.innerHTML = shaded ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"></polyline></svg>';
    }
    updateChecklistBar();
  }
  function showNoteToast(message) {
    const toastEl = document.getElementById("format-toast");
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastEl._hideTimer);
    toastEl._hideTimer = setTimeout(() => toastEl.classList.remove("show"), 1500);
  }
  function updateChecklistBar() {
    const bar = document.getElementById("checklist-bar");
    const fill = document.getElementById("checklist-bar-fill");
    const text = document.getElementById("checklist-bar-text");
    const clearBtn = document.getElementById("checklist-clear-btn");
    const editorHost = document.getElementById("editor-host");
    const checklistRow = document.getElementById("carrot-checklist-row");
    const featureEnabled = isChecklistFeatureEnabled();
    const enabled = isChecklistBarEnabled();
    if (checklistRow) {
      checklistRow.style.display = featureEnabled ? "" : "none";
      checklistRow.classList.toggle("active", enabled);
    }
    if (!bar || !editorHost) return;
    if (state.isShaded || !enabled) {
      bar.style.display = "none";
      return;
    }
    const items = editorHost.querySelectorAll('li[data-type="taskItem"]');
    const total = items.length;
    if (total === 0) {
      bar.style.display = "none";
      return;
    }
    let done = 0;
    items.forEach((item) => {
      if (item.getAttribute("data-checked") === "true") done += 1;
    });
    bar.style.display = "flex";
    const pct = Math.round(done / total * 100);
    if (fill) fill.style.width = `${pct}%`;
    if (text) text.textContent = `${done}/${total} done`;
    if (clearBtn) {
      clearBtn.style.display = done > 0 && !isReadOnly() ? "inline-flex" : "none";
    }
  }
  function clearCompletedChecklistItems() {
    if (isReadOnly() || !state.noteEditor) return;
    const { state: edState, view } = state.noteEditor;
    const ranges = [];
    edState.doc.descendants((node, pos) => {
      if (node.type.name === "taskItem" && node.attrs?.checked) {
        ranges.push({ from: pos, to: pos + node.nodeSize });
        return false;
      }
      return true;
    });
    if (ranges.length === 0) return;
    let tr = edState.tr;
    for (let i = ranges.length - 1; i >= 0; i -= 1) {
      tr = tr.delete(ranges[i].from, ranges[i].to);
    }
    view.dispatch(tr);
    syncEditorContent();
    updateChecklistBar();
    showNoteToast(`Cleared ${ranges.length} completed item${ranges.length === 1 ? "" : "s"}`);
  }
  function extractUrlAtPoint(clientX, clientY) {
    let node = null;
    let offset = 0;
    if (document.caretPositionFromPoint) {
      const pos = document.caretPositionFromPoint(clientX, clientY);
      if (pos) {
        node = pos.offsetNode;
        offset = pos.offset;
      }
    } else if (document.caretRangeFromPoint) {
      const range = document.caretRangeFromPoint(clientX, clientY);
      if (range) {
        node = range.startContainer;
        offset = range.startOffset;
      }
    }
    if (!node || node.nodeType !== Node.TEXT_NODE) return null;
    const text = node.textContent || "";
    const urlRegex = /https?:\/\/[^\s<>()"']+/gi;
    let match;
    while ((match = urlRegex.exec(text)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      if (offset >= start && offset <= end) {
        return match[0].replace(/[.,;:!?)\]]+$/, "");
      }
    }
    return null;
  }
  function handleEditorLinkClick(e) {
    const anchor = e.target?.closest?.("a[href]");
    const modPressed = e.ctrlKey || e.metaKey;
    const allowClick = modPressed || isReadOnly();
    let url = null;
    if (anchor) {
      const href = anchor.getAttribute("href") || "";
      if (/^https?:\/\//i.test(href)) {
        if (allowClick) {
          url = href;
        } else {
          e.preventDefault();
          showNoteToast(getLinkHintText());
          return;
        }
      }
    } else if (allowClick) {
      url = extractUrlAtPoint(e.clientX, e.clientY);
    }
    if (url && invoke) {
      e.preventDefault();
      e.stopPropagation();
      invoke("open_external_url", { url }).catch((err) => {
        console.error("open_external_url failed:", err);
      });
      showNoteToast("Opening link\u2026");
    }
  }
  function handleEditorLinkHover(e) {
    const hintEl = document.getElementById("link-hover-hint");
    const editorHost = document.getElementById("editor-host");
    if (!hintEl || !editorHost) return;
    const anchor = e.target?.closest?.("a[href]");
    let hoveredUrl = null;
    if (anchor && /^https?:\/\//i.test(anchor.getAttribute("href") || "")) {
      hoveredUrl = anchor.getAttribute("href");
    } else {
      hoveredUrl = extractUrlAtPoint(e.clientX, e.clientY);
    }
    if (hoveredUrl) {
      editorHost.classList.add("url-hover");
      hintEl.textContent = getLinkHintText();
      hintEl.style.display = "block";
    } else {
      editorHost.classList.remove("url-hover");
      hintEl.style.display = "none";
    }
  }
  function hideLinkHoverHint() {
    const hintEl = document.getElementById("link-hover-hint");
    const editorHost = document.getElementById("editor-host");
    if (hintEl) hintEl.style.display = "none";
    if (editorHost) editorHost.classList.remove("url-hover");
  }
  function updateReadOnlyUI() {
    const readOnlyActive2 = isReadOnly();
    const noteTitleInput = document.getElementById("note-title-input");
    const lockBtn = document.getElementById("lock-btn");
    if (readOnlyActive2) {
      setEditorEditable(false);
      if (noteTitleInput) noteTitleInput.disabled = true;
      lockBtn?.classList.add("active");
      document.getElementById("font-dropdown-btn")?.classList.add("controls-disabled");
      document.getElementById("color-dropdown-btn")?.classList.add("controls-disabled");
      document.getElementById("format-dropdown-btn")?.classList.add("controls-disabled");
      document.getElementById("save-btn")?.classList.add("controls-disabled");
      if (lockBtn) {
        lockBtn.innerHTML = `
        <svg id="lock-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
          <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
        </svg>
      `;
      }
    } else {
      setEditorEditable(true);
      if (noteTitleInput) noteTitleInput.disabled = false;
      lockBtn?.classList.remove("active");
      document.getElementById("font-dropdown-btn")?.classList.remove("controls-disabled");
      document.getElementById("color-dropdown-btn")?.classList.remove("controls-disabled");
      document.getElementById("format-dropdown-btn")?.classList.remove("controls-disabled");
      document.getElementById("save-btn")?.classList.remove("controls-disabled");
      if (lockBtn) {
        lockBtn.innerHTML = `
        <svg id="lock-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
          <path d="M7 11V7a5 5 0 0 1 9.9-1"></path>
        </svg>
      `;
      }
    }
    initPointerScroll();
    document.querySelector('#carrot-menu [data-carrot-action="lock"]')?.classList.toggle("active", readOnlyActive2);
    const lockHint = document.getElementById("carrot-lock-hint");
    if (lockHint) lockHint.style.display = state.settings.readOnlyMode ? "" : "none";
    updateFormatStates();
    updateChecklistBar();
    updateSelectionToolbar();
  }
  function onEditorDocChanged() {
    if (isReadOnly() || !state.noteData) return;
    state.noteData.content = getEditorContent();
    updateChecklistBar();
    if (state.settings.autosave) {
      scheduleAutosave();
    } else {
      markUnsavedChanges();
    }
  }
  function initWysiwygEditor(initialContent) {
    const editorHostEl = document.getElementById("editor-host");
    if (!window.CarrotEditor || !editorHostEl) return;
    window.__carrotSave = () => {
      if (!isReadOnly()) saveNoteManual();
    };
    window.__carrotApplyLineFormat = (format) => {
      if (isReadOnly() || !state.noteEditor || !window.CarrotLineFormat) return;
      window.CarrotLineFormat.apply(state.noteEditor, format);
      syncEditorContent();
      updateFormatStates();
    };
    window.__carrotUpdateFormatStates = () => updateFormatStates();
    const {
      Editor,
      StarterKit,
      Underline,
      Highlight,
      TaskList,
      TaskItem,
      Placeholder,
      Markdown,
      CarrotImage,
      CarrotShortcuts,
      CarrotInputRules,
      CarrotSearchHighlight,
      BulletListNoInput,
      OrderedListNoInput
    } = window.CarrotEditor;
    state.noteEditor = new Editor({
      element: editorHostEl,
      content: initialContent || "",
      contentType: "markdown",
      editable: true,
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3] },
          bulletList: false,
          orderedList: false
        }),
        BulletListNoInput,
        OrderedListNoInput,
        Underline,
        Highlight.configure({ multicolor: false }),
        CarrotSearchHighlight,
        TaskList.configure({
          HTMLAttributes: { class: "carrot-task-list", "data-type": "taskList" }
        }),
        TaskItem.configure({
          nested: true,
          HTMLAttributes: { class: "carrot-task-item", "data-type": "taskItem" }
        }),
        Placeholder.configure({
          placeholder: "Type thoughts here..."
        }),
        CarrotImage,
        Markdown,
        CarrotInputRules,
        CarrotShortcuts
      ],
      editorProps: {
        attributes: {
          class: "tiptap"
        },
        handlePaste(view, event, slice) {
          if (isReadOnly()) return false;
          try {
            const sliceText = slice.content.textBetween(0, slice.content.size, "\n").trim();
            const slicePaths = extractLocalImagePathsFromText(sliceText, true);
            if (slicePaths.length > 0) {
              (async () => {
                for (const p of slicePaths) {
                  await attachImagePathToEditor(p);
                }
              })();
              return true;
            }
            const linkHrefs = [];
            slice.content.descendants((node) => {
              if (node.isText && node.marks?.length) {
                for (const m of node.marks) {
                  if (m.type?.name === "link" && m.attrs?.href) {
                    linkHrefs.push(m.attrs.href);
                  }
                }
              }
            });
            if (linkHrefs.length > 0) {
              const hrefPaths = linkHrefs.map((h) => normalizePastedFilePath(h)).filter(Boolean);
              if (hrefPaths.length === linkHrefs.length) {
                (async () => {
                  for (const p of hrefPaths) {
                    await attachImagePathToEditor(p);
                  }
                })();
                return true;
              }
            }
          } catch (_) {
          }
          try {
            const plain = (event?.clipboardData?.getData("text/plain") || slice.content.textBetween(0, slice.content.size, "\n") || "").trim();
            const fenceMatch = plain.match(/^```([a-zA-Z0-9_+-]*)\r?\n([\s\S]*?)\r?\n```$/);
            if (fenceMatch && state.noteEditor) {
              const language = fenceMatch[1] || null;
              const code = fenceMatch[2];
              state.noteEditor.chain().focus().insertContent({
                type: "codeBlock",
                attrs: language ? { language } : {},
                content: code ? [{ type: "text", text: code }] : []
              }).run();
              onEditorDocChanged();
              return true;
            }
          } catch (_) {
          }
          return false;
        }
      },
      onUpdate: () => {
        onEditorDocChanged();
        updateSelectionToolbar();
      },
      onSelectionUpdate: () => {
        updateFormatStates();
        updateSelectionToolbar();
      },
      onFocus: () => {
        updateFormatStates();
        updateSelectionToolbar();
      },
      onBlur: () => {
        updateFormatStates();
        hideSelectionToolbar();
      },
      onTransaction: () => updateFormatStates()
    });
    applyEditorTypography();
    setupImageAttachments(editorHostEl);
    initSelectionToolbar();
  }
  var attachmentDataUrlCache = /* @__PURE__ */ new Map();
  window.__carrotResolveImage = async function resolveCarrotImage(filename) {
    if (!filename) return "";
    if (filename.startsWith("data:") || filename.startsWith("blob:")) return filename;
    if (attachmentDataUrlCache.has(filename)) {
      return attachmentDataUrlCache.get(filename);
    }
    if (!invoke || !state.noteData?.id) return "";
    try {
      const dataUrl = await invoke("read_note_attachment", {
        noteId: state.noteData.id,
        filename
      });
      if (dataUrl) {
        attachmentDataUrlCache.set(filename, dataUrl);
        return dataUrl;
      }
    } catch (err) {
      console.warn("Failed to resolve image attachment:", filename, err);
    }
    return "";
  };
  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(reader.error || new Error("Failed to read image"));
      reader.readAsDataURL(file);
    });
  }
  var IMAGE_FILE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;
  function isImageFileLike(file) {
    if (!file) return false;
    if (file.type && file.type.startsWith("image/")) return true;
    if (file.name && IMAGE_FILE_EXT_RE.test(file.name)) return true;
    return false;
  }
  function isImagePath(filePath) {
    return typeof filePath === "string" && IMAGE_FILE_EXT_RE.test(filePath.trim());
  }
  function normalizePastedFilePath(rawLine) {
    let line = (rawLine || "").replace(/\0/g, "").trim();
    if (!line || line.startsWith("#")) return null;
    if (line.startsWith('"') && line.endsWith('"') || line.startsWith("'") && line.endsWith("'")) {
      line = line.slice(1, -1).trim();
    }
    if (/^file:\/\//i.test(line)) {
      let decoded = line.replace(/^file:\/\/localhost/i, "").replace(/^file:\/\//i, "");
      try {
        decoded = decodeURIComponent(decoded);
      } catch (_) {
      }
      if (/^\/[A-Za-z]:[\\/]/.test(decoded)) {
        decoded = decoded.slice(1);
      }
      line = decoded.replace(/\0/g, "").trim();
    }
    const isAbsLocalPath = line.startsWith("/") || /^[A-Za-z]:[\\/]/.test(line);
    if (!isAbsLocalPath || !isImagePath(line)) return null;
    return line;
  }
  function extractLocalImagePathsFromText(text, allowActionHeader = false) {
    if (!text || typeof text !== "string") return [];
    const rawLines = text.replace(/\0/g, "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
    if (rawLines.length === 0) return [];
    if (allowActionHeader && (rawLines[0] === "copy" || rawLines[0] === "cut")) {
      rawLines.shift();
      if (rawLines.length === 0) return [];
    }
    const paths = [];
    for (const line of rawLines) {
      const normalized = normalizePastedFilePath(line);
      if (!normalized) return [];
      paths.push(normalized);
    }
    return paths;
  }
  function extractLocalImagePathsFromClipboard(dt) {
    if (!dt) return [];
    const candidates = [
      [dt.getData("x-special/gnome-copied-files"), true],
      [dt.getData("text/uri-list"), false],
      [dt.getData("text/plain"), true]
    ];
    for (const [raw, allowHeader] of candidates) {
      const found = extractLocalImagePathsFromText(raw, allowHeader);
      if (found.length > 0) return found;
    }
    const html = dt.getData("text/html");
    if (html && /file:\/\//i.test(html)) {
      const matches = Array.from(html.matchAll(/(?:href|src)=["'](file:\/\/[^"']+)["']/gi)).map((m) => normalizePastedFilePath(m[1])).filter(Boolean);
      if (matches.length > 0) return matches;
    }
    return [];
  }
  window.__carrotOnImageRemoved = function onCarrotImageRemoved(rawFilename) {
    if (rawFilename) {
      attachmentDataUrlCache.delete(rawFilename);
      if (invoke && state.noteData?.id && !rawFilename.startsWith("data:") && !rawFilename.startsWith("blob:")) {
        invoke("delete_note_attachment", {
          noteId: state.noteData.id,
          filename: rawFilename
        }).catch(() => {
        });
      }
    }
    onEditorDocChanged();
  };
  function closeImageLightbox() {
    const existing = document.getElementById("carrot-image-lightbox");
    if (existing) existing.remove();
  }
  window.__carrotOpenImageExternal = async function openCarrotImageExternal(rawFilename) {
    if (!rawFilename || !invoke || !state.noteData?.id) return;
    if (rawFilename.startsWith("data:") || rawFilename.startsWith("blob:")) return;
    try {
      await invoke("open_note_attachment", {
        noteId: state.noteData.id,
        filename: rawFilename
      });
    } catch (err) {
      console.warn("Failed to open image externally:", rawFilename, err);
    }
  };
  window.__carrotPreviewImage = function previewCarrotImage(displaySrc, rawFilename, alt) {
    if (!displaySrc) return;
    closeImageLightbox();
    const overlay = document.createElement("div");
    overlay.id = "carrot-image-lightbox";
    overlay.className = "carrot-image-lightbox";
    const img = document.createElement("img");
    img.className = "carrot-lightbox-img";
    img.src = displaySrc;
    img.alt = alt || "Image preview";
    const bar = document.createElement("div");
    bar.className = "carrot-lightbox-bar";
    const caption = document.createElement("span");
    caption.className = "carrot-lightbox-caption";
    caption.textContent = alt || rawFilename || "Image";
    const actions = document.createElement("div");
    actions.className = "carrot-lightbox-actions";
    if (invoke && state.noteData?.id && rawFilename && !rawFilename.startsWith("data:") && !rawFilename.startsWith("blob:")) {
      const openExtBtn = document.createElement("button");
      openExtBtn.type = "button";
      openExtBtn.className = "carrot-lightbox-btn";
      openExtBtn.textContent = "Open Full Size";
      openExtBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        window.__carrotOpenImageExternal?.(rawFilename);
      });
      actions.appendChild(openExtBtn);
    }
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "carrot-lightbox-btn carrot-lightbox-close";
    closeBtn.textContent = "\xD7";
    closeBtn.title = "Close preview (Esc)";
    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      closeImageLightbox();
    });
    actions.appendChild(closeBtn);
    bar.appendChild(caption);
    bar.appendChild(actions);
    overlay.appendChild(img);
    overlay.appendChild(bar);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay || e.target === img) {
        closeImageLightbox();
      }
    });
    const onEsc = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeImageLightbox();
        document.removeEventListener("keydown", onEsc, true);
      }
    };
    document.addEventListener("keydown", onEsc, true);
    document.body.appendChild(overlay);
  };
  function insertImageIntoEditor(src, alt = "image") {
    if (!src || !state.noteEditor || isReadOnly()) return;
    state.noteEditor.chain().focus().insertContent({ type: "image", attrs: { src, alt } }).run();
    onEditorDocChanged();
  }
  async function attachImageFileToEditor(file) {
    if (!isImageFileLike(file) || !state.noteEditor || isReadOnly()) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      if (!dataUrl) return;
      let src = dataUrl;
      const alt = (file.name || "image").replace(/\.[^.]+$/, "");
      if (invoke && state.noteData?.id) {
        const savedFilename = await invoke("save_note_attachment", {
          noteId: state.noteData.id,
          filename: file.name || "clipboard.png",
          base64Data: dataUrl
        });
        if (savedFilename) {
          attachmentDataUrlCache.set(savedFilename, dataUrl);
          src = savedFilename;
        }
      }
      insertImageIntoEditor(src, alt);
    } catch (err) {
      console.error("Failed to attach image:", err);
    }
  }
  async function attachImagePathToEditor(filePath) {
    if (!isImagePath(filePath) || !invoke || !state.noteData?.id || !state.noteEditor || isReadOnly()) {
      return;
    }
    try {
      const resJson = await invoke("save_note_attachment_from_path", {
        noteId: state.noteData.id,
        filePath
      });
      const res = JSON.parse(resJson || "{}");
      if (res.filename && res.dataUrl) {
        attachmentDataUrlCache.set(res.filename, res.dataUrl);
        insertImageIntoEditor(res.filename, res.alt || "image");
      }
    } catch (err) {
      console.error("Failed to attach dropped image:", filePath, err);
    }
  }
  window.__carrotInsertImage = async function pickAndInsertCarrotImage() {
    if (isReadOnly() || !state.noteEditor) return;
    if (invoke && state.noteData?.id) {
      try {
        const resJson = await invoke("pick_and_save_note_attachment", {
          noteId: state.noteData.id
        });
        const res = JSON.parse(resJson || "{}");
        if (res.cancelled) return;
        if (res.filename && res.dataUrl) {
          attachmentDataUrlCache.set(res.filename, res.dataUrl);
          insertImageIntoEditor(res.filename, res.alt || "image");
        }
        return;
      } catch (err) {
        console.error("Failed to pick and insert image:", err);
        return;
      }
    }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = () => {
      const f = input.files?.[0];
      if (f) attachImageFileToEditor(f);
    };
    input.click();
  };
  var imageAttachmentListenersBound = false;
  function setupImageAttachments(editorHostEl) {
    if (!editorHostEl || imageAttachmentListenersBound) return;
    imageAttachmentListenersBound = true;
    const noteCard = document.getElementById("note-card");
    window.addEventListener(
      "paste",
      (e) => {
        if (isReadOnly() || !state.noteEditor) return;
        const target = e.target;
        if (target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA") && !editorHostEl.contains(target)) {
          return;
        }
        const dt = e.clipboardData;
        if (!dt) return;
        const imageFiles = [];
        if (dt.items && dt.items.length > 0) {
          for (const item of dt.items) {
            if (item.kind === "file") {
              const f = item.getAsFile();
              if (isImageFileLike(f)) imageFiles.push(f);
            }
          }
        }
        if (imageFiles.length === 0 && dt.files && dt.files.length > 0) {
          for (const f of dt.files) {
            if (isImageFileLike(f)) imageFiles.push(f);
          }
        }
        if (imageFiles.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          imageFiles.forEach((f) => attachImageFileToEditor(f));
          return;
        }
        const localPaths = extractLocalImagePathsFromClipboard(dt);
        if (localPaths.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          (async () => {
            for (const p of localPaths) {
              await attachImagePathToEditor(p);
            }
          })();
        }
      },
      true
    );
    const webview = window.__TAURI__?.webview?.getCurrentWebview?.() || window.__TAURI__?.webviewWindow?.getCurrentWebviewWindow?.() || appWindow;
    if (webview && typeof webview.onDragDropEvent === "function") {
      webview.onDragDropEvent((event) => {
        const payload = event?.payload;
        if (!payload) return;
        if (payload.type === "enter" || payload.type === "over") {
          if (!isReadOnly()) {
            const paths = Array.isArray(payload.paths) ? payload.paths : [];
            if (paths.length === 0 || paths.some(isImagePath)) {
              noteCard?.classList.add("note-drop-active");
            }
          }
        } else if (payload.type === "leave" || payload.type === "cancel") {
          noteCard?.classList.remove("note-drop-active");
        } else if (payload.type === "drop") {
          noteCard?.classList.remove("note-drop-active");
          if (isReadOnly()) return;
          const paths = (payload.paths || []).filter(isImagePath);
          if (paths.length > 0) {
            (async () => {
              for (const p of paths) {
                await attachImagePathToEditor(p);
              }
            })();
          }
        }
      }).catch((err) => console.warn("Failed to bind Tauri drag-drop listener:", err));
    }
    let dragDepth = 0;
    editorHostEl.addEventListener("dragenter", (e) => {
      if (isReadOnly()) return;
      if (Array.from(e.dataTransfer?.types || []).includes("Files")) {
        dragDepth++;
        noteCard?.classList.add("note-drop-active");
      }
    });
    editorHostEl.addEventListener("dragover", (e) => {
      if (isReadOnly()) return;
      if (Array.from(e.dataTransfer?.types || []).includes("Files")) {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
      }
    });
    editorHostEl.addEventListener("dragleave", () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) noteCard?.classList.remove("note-drop-active");
    });
    editorHostEl.addEventListener("drop", (e) => {
      dragDepth = 0;
      noteCard?.classList.remove("note-drop-active");
      if (isReadOnly()) return;
      const files = Array.from(e.dataTransfer?.files || []).filter(isImageFileLike);
      if (files.length > 0) {
        e.preventDefault();
        files.forEach((f) => attachImageFileToEditor(f));
      }
    });
  }
  async function loadSettings() {
    if (invoke) {
      try {
        const sJson = await invoke("load_settings");
        const loaded = JSON.parse(sJson);
        state.settings = { ...state.settings, ...loaded };
      } catch (e) {
        console.error("Failed to load settings:", e);
      }
    }
    if (state.noteData) {
      buildFontDropdownMenu();
      applyFontFamily(state.noteData.fontFamily || state.settings.defaultFont.family);
      applyFontSize(state.noteData.fontSize || state.settings.defaultFont.size);
      applyEditorTypography();
      buildColorDropdownMenu();
      applyColor(state.noteData.theme || state.settings.defaultColor || "theme-orange");
      if (!isShadeFeatureEnabled() && state.isShaded) {
        state.isShaded = false;
        state.noteData.shaded = false;
        if (invoke) {
          invoke("set_note_shaded", {
            shaded: false,
            expandedHeight: state.noteData.height || state.settings.defaultSize?.height || 300
          }).catch(console.error);
        }
        persistNotes();
      }
      updateShadeUI();
      updateChecklistBar();
      updateArchiveMenuUI();
    }
  }
  window.applyColor = applyColor;
  window.formatDoc = formatDoc;
  window.saveNoteManual = saveNoteManual;
  async function initNoteWindow() {
    applyPlatformLabelsToDOM();
    hydratePlatformInfo(invoke).then(() => applyPlatformLabelsToDOM());
    const noteCardEl2 = document.getElementById("note-card");
    const noteTitleDisplay = document.getElementById("note-title-display");
    const noteTitleInput = document.getElementById("note-title-input");
    const editTitleBtn = document.getElementById("edit-title-btn");
    const cancelTitleBtn = document.getElementById("cancel-title-btn");
    if (appWindow) {
      const dragHeader = document.getElementById("drag-header");
      dragHeader?.addEventListener("mousedown", (e) => {
        if (!e.target.closest(".no-drag")) {
          if (e.detail >= 2) return;
          state.isWindowDragging = true;
          const sel = window.getSelection();
          if (sel) sel.removeAllRanges();
          appWindow.startDragging();
        }
      });
      dragHeader?.addEventListener("dblclick", (e) => {
        if (!e.target.closest(".no-drag") && isShadeFeatureEnabled()) {
          toggleShadeMode();
        }
      });
      document.addEventListener("mouseup", () => {
        state.isWindowDragging = false;
      });
      setupWindowResizeHandles(appWindow);
    }
    async function toggleShadeMode() {
      if (!state.noteData || !isShadeFeatureEnabled()) return;
      const nextShaded = !state.isShaded;
      if (nextShaded && appWindow) {
        try {
          const size = await appWindow.innerSize();
          const scale = typeof appWindow.scaleFactor === "function" ? await appWindow.scaleFactor() || 1 : 1;
          const currentH = Math.round(size.height / scale);
          if (currentH >= 200) {
            state.noteData.height = currentH;
          }
        } catch (_) {
        }
      }
      state.isShaded = nextShaded;
      state.noteData.shaded = nextShaded;
      updateShadeUI();
      if (invoke) {
        invoke("set_note_shaded", {
          shaded: nextShaded,
          expandedHeight: state.noteData.height || state.settings.defaultSize?.height || 300
        }).catch((err) => console.error("set_note_shaded failed:", err));
      }
      persistNotes();
    }
    window.__carrotToggleShade = toggleShadeMode;
    window.__carrotToggleChecklistBar = () => {
      if (!state.noteData || !isChecklistFeatureEnabled()) return;
      state.noteData.showChecklistProgress = !isChecklistBarEnabled();
      updateChecklistBar();
      persistNotes();
    };
    window.__carrotToggleArchive = () => {
      if (!state.noteData) return;
      const nextArchived = !state.noteData.archived;
      state.noteData.archived = nextArchived;
      if (nextArchived) {
        state.noteData.pinned = false;
        if (state.settings.closeNoteOnArchive !== false) {
          state.noteData.isOpen = false;
        }
      }
      updateArchiveMenuUI();
      persistNotes();
      if (nextArchived && state.settings.closeNoteOnArchive !== false && appWindow) {
        setTimeout(() => appWindow.close(), 60);
      } else {
        showNoteToast(nextArchived ? "Note archived" : "Note unarchived");
      }
    };
    document.getElementById("shade-btn")?.addEventListener("click", () => {
      toggleShadeMode();
    });
    document.getElementById("checklist-clear-btn")?.addEventListener("click", () => {
      clearCompletedChecklistItems();
    });
    const editorHostEl = document.getElementById("editor-host");
    editorHostEl?.addEventListener("click", handleEditorLinkClick);
    editorHostEl?.addEventListener("mousemove", handleEditorLinkHover);
    editorHostEl?.addEventListener("mouseleave", hideLinkHoverHint);
    document.getElementById("always-top-btn")?.addEventListener("click", () => {
      state.isAlwaysOnTop = !state.isAlwaysOnTop;
      if (state.noteData) state.noteData.alwaysOnTop = state.isAlwaysOnTop;
      updateAlwaysOnTopUI();
      if (appWindow && invoke) {
        invoke("set_always_on_top", { alwaysOnTop: state.isAlwaysOnTop, noteId: state.noteId }).catch(console.error);
      }
      persistNotes();
    });
    document.getElementById("lock-btn")?.addEventListener("click", () => {
      state.isLocked = !state.isLocked;
      if (state.noteData) state.noteData.readOnly = state.isLocked;
      updateReadOnlyUI();
      persistNotes();
    });
    document.getElementById("save-btn")?.addEventListener("click", () => {
      if (isReadOnly()) return;
      saveNoteManual();
    });
    document.getElementById("close-btn")?.addEventListener("click", () => {
      if (appWindow) appWindow.close();
    });
    document.addEventListener("keydown", (e) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && !e.shiftKey && !e.altKey && key === "k") {
        e.preventDefault();
        if (invoke) invoke("open_command_palette").catch(() => {
        });
        return;
      }
      if (mod && !e.shiftKey && !e.altKey && key === "f") {
        e.preventDefault();
        openNoteFindBar();
        return;
      }
      if (mod && !e.shiftKey && !e.altKey && key === "w") {
        e.preventDefault();
        if (appWindow) appWindow.close();
        return;
      }
      if (mod && e.shiftKey && !e.altKey && key === "t") {
        e.preventDefault();
        if (typeof window.__carrotToggleSelectionToolbar === "function") {
          window.__carrotToggleSelectionToolbar();
        }
        return;
      }
      if (isReadOnly()) return;
      if (mod && !e.shiftKey && !e.altKey && key === "s") {
        e.preventDefault();
        saveNoteManual();
        return;
      }
      if (mod && e.shiftKey && !e.altKey && key === "p") {
        e.preventDefault();
        openToolDropdown("color");
        return;
      }
      if (mod && e.shiftKey && !e.altKey && key === "f") {
        e.preventDefault();
        openToolDropdown("font");
        return;
      }
      if (mod && e.shiftKey && !e.altKey && key === "m") {
        e.preventDefault();
        openToolDropdown("format");
      }
    });
    initCarrotMenu();
    initNoteFindBar();
    initTagsAndReminders();
    initNoteContextMenu();
    await loadSettings();
    state.notes = await loadLatestNotes();
    state.noteData = state.notes.find((n) => n.id === state.noteId);
    if (!state.noteData) {
      let n = 1;
      while (state.notes.some((note) => note.title.trim().toLowerCase() === `note ${n}`)) {
        n++;
      }
      state.noteData = {
        id: state.noteId,
        title: `Note ${n}`,
        content: "",
        theme: state.settings.defaultColor || "theme-orange",
        rotation: 0,
        pinned: false,
        alwaysOnTop: false,
        isOpen: true,
        isTemporary: true
      };
      state.notes.push(state.noteData);
    }
    if (state.noteData.isTemporary === void 0) state.noteData.isTemporary = false;
    if (!state.noteData.title) {
      let n = 1;
      while (state.notes.some((note) => note.title.trim().toLowerCase() === `note ${n}`)) {
        n++;
      }
      state.noteData.title = `Note ${n}`;
    }
    if (!state.noteData.fontFamily) state.noteData.fontFamily = state.settings.defaultFont.family;
    if (!state.noteData.fontSize) state.noteData.fontSize = state.settings.defaultFont.size;
    let isCancellingTitleEdit = false;
    noteTitleDisplay.innerText = state.noteData.title;
    noteTitleInput.value = state.noteData.title;
    updateTemporaryIndicator();
    editTitleBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (isReadOnly()) return;
      noteTitleDisplay.style.display = "none";
      editTitleBtn.style.display = "none";
      noteTitleInput.style.display = "inline-block";
      if (cancelTitleBtn) cancelTitleBtn.style.display = "inline-flex";
      noteTitleInput.focus();
      noteTitleInput.select();
    });
    const cancelTitleEdit = () => {
      isCancellingTitleEdit = true;
      noteTitleInput.value = state.noteData.title;
      noteTitleInput.blur();
      noteTitleInput.style.display = "none";
      if (cancelTitleBtn) cancelTitleBtn.style.display = "none";
      noteTitleDisplay.style.display = "inline-block";
      editTitleBtn.style.display = "inline-flex";
      updateTemporaryIndicator();
      isCancellingTitleEdit = false;
    };
    if (cancelTitleBtn) {
      cancelTitleBtn.addEventListener("mousedown", () => {
        isCancellingTitleEdit = true;
      });
      cancelTitleBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        cancelTitleEdit();
      });
    }
    const saveTitleEdit = () => {
      if (isCancellingTitleEdit) return;
      const newTitle = noteTitleInput.value.trim() || "Untitled Note";
      state.noteData.title = newTitle;
      state.noteData.isTemporary = false;
      state.noteData.content = getEditorContent();
      noteTitleDisplay.innerText = newTitle;
      noteTitleInput.value = newTitle;
      noteTitleInput.style.display = "none";
      if (cancelTitleBtn) cancelTitleBtn.style.display = "none";
      noteTitleDisplay.style.display = "inline-block";
      editTitleBtn.style.display = "inline-flex";
      updateTemporaryIndicator();
      clearTimeout(state.typingTimer);
      persistNotes();
      clearUnsavedChanges();
    };
    noteTitleInput.addEventListener("blur", () => {
      if (!isCancellingTitleEdit) saveTitleEdit();
    });
    noteTitleInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        saveTitleEdit();
      } else if (e.key === "Escape") {
        e.preventDefault();
        cancelTitleEdit();
      }
    });
    initWysiwygEditor(state.noteData.content || "");
    applyColor(state.noteData.theme || "theme-orange");
    buildFontDropdownMenu();
    applyFontFamily(state.noteData.fontFamily);
    applyFontSize(state.noteData.fontSize);
    state.isLocked = state.settings.defaultReadOnly ? true : state.noteData.readOnly || false;
    updateReadOnlyUI();
    state.isAlwaysOnTop = state.noteData.alwaysOnTop || false;
    updateAlwaysOnTopUI();
    state.isShaded = !!state.noteData.shaded;
    updateShadeUI();
    updateArchiveMenuUI();
    buildColorDropdownMenu();
    setupDropdowns();
    refreshTagsUI();
    refreshReminderUI();
    if (listen) {
      listen("notes-changed", () => {
        const savedNotes = JSON.parse(localStorage.getItem("carrotnotes_notes") || "[]");
        const updatedNote = savedNotes.find((n) => n.id === state.noteId);
        if (updatedNote && state.noteData) {
          if (noteTitleInput.style.display === "none" && updatedNote.title !== state.noteData.title) {
            state.noteData.title = updatedNote.title;
            noteTitleDisplay.innerText = updatedNote.title;
            noteTitleInput.value = updatedNote.title;
          }
          if (updatedNote.pinned !== state.noteData.pinned) {
            state.noteData.pinned = updatedNote.pinned;
          }
          if (updatedNote.alwaysOnTop !== state.noteData.alwaysOnTop) {
            state.noteData.alwaysOnTop = updatedNote.alwaysOnTop;
            state.isAlwaysOnTop = updatedNote.alwaysOnTop || false;
            updateAlwaysOnTopUI();
            if (appWindow && invoke) {
              invoke("set_always_on_top", { alwaysOnTop: state.isAlwaysOnTop, noteId: state.noteId }).catch(console.error);
            }
          }
          if (updatedNote.readOnly !== state.noteData.readOnly) {
            state.noteData.readOnly = updatedNote.readOnly;
            state.isLocked = updatedNote.readOnly;
            updateReadOnlyUI();
          }
          if (updatedNote.isTemporary !== state.noteData.isTemporary) {
            state.noteData.isTemporary = updatedNote.isTemporary;
            updateTemporaryIndicator();
          }
          if (Boolean(updatedNote.archived) !== Boolean(state.noteData.archived)) {
            state.noteData.archived = Boolean(updatedNote.archived);
            updateArchiveMenuUI();
          }
          const incomingTags = Array.isArray(updatedNote.tags) ? updatedNote.tags : [];
          const currentTags = Array.isArray(state.noteData.tags) ? state.noteData.tags : [];
          if (JSON.stringify(incomingTags) !== JSON.stringify(currentTags)) {
            state.noteData.tags = incomingTags;
            refreshTagsUI();
          }
          if (JSON.stringify(updatedNote.reminders || null) !== JSON.stringify(state.noteData.reminders || null) || updatedNote.reminderAt !== state.noteData.reminderAt || updatedNote.reminderFired !== state.noteData.reminderFired) {
            state.noteData.reminders = Array.isArray(updatedNote.reminders) ? updatedNote.reminders : void 0;
            state.noteData.reminderAt = updatedNote.reminderAt ?? null;
            state.noteData.reminderFired = Boolean(updatedNote.reminderFired);
            refreshReminderUI();
          }
        }
      });
      listen("settings-changed", () => loadSettings());
    }
    const handleResize = () => {
      const width = window.innerWidth;
      const headerControls = document.querySelector(".header-controls");
      const subToolbar2 = document.getElementById("sub-toolbar");
      const actionsList = document.getElementById("actions-list");
      const moreBtnEl = document.getElementById("more-btn");
      noteCardEl2.classList.toggle("very-narrow-layout", width < 220);
      noteCardEl2.classList.toggle("tiny-layout", width < 160);
      if (width < 300) {
        noteCardEl2.classList.add("narrow-layout");
        if (actionsList && actionsList.parentElement !== subToolbar2) {
          subToolbar2.appendChild(actionsList);
        }
      } else {
        noteCardEl2.classList.remove("narrow-layout");
        subToolbar2.classList.remove("show");
        if (actionsList && actionsList.parentElement !== headerControls) {
          headerControls.insertBefore(actionsList, moreBtnEl);
        }
      }
    };
    window.addEventListener("resize", handleResize);
    setTimeout(handleResize, 100);
    const moreBtn = document.getElementById("more-btn");
    const subToolbar = document.getElementById("sub-toolbar");
    moreBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      subToolbar?.classList.toggle("show");
    });
    if (appWindow) {
      let saveTimer;
      const geometryReadyAt = Date.now() + 500;
      const savePositionSize = async () => {
        if (Date.now() < geometryReadyAt) return;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(async () => {
          if (typeof appWindow.isVisible === "function" && !await appWindow.isVisible()) {
            return;
          }
          const pos = await appWindow.outerPosition();
          const size = await appWindow.innerSize();
          const scale = typeof appWindow.scaleFactor === "function" ? await appWindow.scaleFactor() || 1 : 1;
          state.noteData.x = Math.round(pos.x / scale);
          state.noteData.y = Math.round(pos.y / scale);
          state.noteData.width = Math.round(size.width / scale);
          if (!state.isShaded) {
            state.noteData.height = Math.round(size.height / scale);
          }
          persistNoteGeometry();
        }, 300);
      };
      appWindow.onResized(savePositionSize);
      appWindow.onMoved(savePositionSize);
    }
    if (state.noteEditor) {
      state.noteEditor.view.dom.addEventListener("focus", updateFormatStates);
      state.noteEditor.view.dom.addEventListener("blur", updateFormatStates);
    }
    initPointerScroll();
    document.querySelector('#carrot-menu [data-carrot-action="lock"]')?.classList.toggle("active", readOnlyActive);
    const lockHintInit = document.getElementById("carrot-lock-hint");
    if (lockHintInit) lockHintInit.style.display = state.settings.readOnlyMode ? "" : "none";
    updateFormatStates();
    updateChecklistBar();
    updateSelectionToolbar();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initNoteWindow);
  } else {
    initNoteWindow();
  }
})();
