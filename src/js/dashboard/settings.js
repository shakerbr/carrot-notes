import { invoke, emit, appWindow, state } from './state.js';
import { showCustomAlert, showCustomConfirm, initCustomSelects } from './dialogs.js';
import { normalizeThemeSetting, applyDashboardTheme, updateThemeSegmentedUI } from './theme.js';
import { syncShortcutModPills } from './shortcuts.js';
import { formatShortcutForDisplay } from '../shared/platform.js';
import { updateSyncDisabledStates, updateIntervalVisibility, startSyncSchedulers } from './sync.js';

export async function loadSettings() {
  if (invoke) {
    try {
      const sJson = await invoke('load_settings');
      const loaded = JSON.parse(sJson);

      if (loaded.colors) {
        state.settings = { ...state.settings, ...loaded };
      } else {
        state.settings = { ...state.settings, ...loaded, colors: state.settings.colors };
      }
    } catch (e) {
      console.error('Failed to load settings:', e);
    }
  } else {
    const sJson = localStorage.getItem('carrotnotes_settings');
    if (sJson) {
      try { state.settings = JSON.parse(sJson); } catch (_) {}
    }
  }

  state.settings.theme = normalizeThemeSetting(state.settings.theme);
  applyDashboardTheme(state.settings.theme);
  applyDashboardAlwaysOnTop(!!state.settings.dashboardAlwaysOnTop);

  if (invoke) {
    try {
      state.settings.startOnBoot = await invoke('get_autostart_enabled');
    } catch (e) {
      console.error('Failed to check autostart state:', e);
    }
  }

  populateSettingsUI();
  startSyncSchedulers();
}

export function applyDashboardAlwaysOnTop(enabled) {
  const btn = document.getElementById('dashboard-aot-btn');
  if (btn) {
    btn.classList.toggle('is-active', !!enabled);
    btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    btn.title = enabled ? 'Always on Top (On)' : 'Always on Top';
  }
  if (invoke) {
    invoke('set_always_on_top', { alwaysOnTop: !!enabled, noteId: null }).catch((err) => {
      console.error('set_always_on_top failed:', err);
      if (appWindow && typeof appWindow.setAlwaysOnTop === 'function') {
        appWindow.setAlwaysOnTop(!!enabled).catch(console.error);
      }
    });
  } else if (appWindow && typeof appWindow.setAlwaysOnTop === 'function') {
    appWindow.setAlwaysOnTop(!!enabled).catch(console.error);
  }
}

export function toggleDashboardAlwaysOnTop() {
  state.settings.dashboardAlwaysOnTop = !state.settings.dashboardAlwaysOnTop;
  applyDashboardAlwaysOnTop(state.settings.dashboardAlwaysOnTop);
  saveSettings();
}

function normalizeStartInTrayMode(value) {
  if (value === 'dashboard' || value === 'notes' || value === 'both') return value;
  return 'both';
}

function updateStartInTrayModeUI() {
  const mode = normalizeStartInTrayMode(state.settings.startInTrayMode);
  const container = document.getElementById('start-in-tray-mode-segmented');
  if (!container) return;
  container.dataset.trayMode = mode;
  container.querySelectorAll('.theme-segment[data-tray-mode]').forEach((btn) => {
    const active = btn.dataset.trayMode === mode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-checked', active ? 'true' : 'false');
  });
}

export function setStartInTrayMode(mode) {
  state.settings.startInTrayMode = normalizeStartInTrayMode(mode);
  updateStartInTrayModeUI();
  saveSettings();
}

export function populateSettingsUI() {
  const s = state.settings;
  updateThemeSegmentedUI();
  const startOnBootEl = document.getElementById('start-on-boot-toggle');
  if (startOnBootEl) {
    startOnBootEl.checked = !!s.startOnBoot;
  }
  const startInTrayEl = document.getElementById('start-in-tray-toggle');
  if (startInTrayEl) {
    startInTrayEl.checked = !!s.startInTray;
  }
  s.startInTrayMode = normalizeStartInTrayMode(s.startInTrayMode);
  updateStartInTrayModeUI();
  const notesTaskbarEl = document.getElementById('notes-taskbar-toggle');
  if (notesTaskbarEl) {
    notesTaskbarEl.checked = s.notesInTaskbar !== false;
  }
  const defaultAotEl = document.getElementById('default-aot-toggle');
  if (defaultAotEl) {
    defaultAotEl.checked = !!s.defaultAlwaysOnTop;
  }
  const enableShadeEl = document.getElementById('enable-shade-toggle');
  if (enableShadeEl) {
    enableShadeEl.checked = s.enableShadeMode !== false;
  }
  const enableSelTbEl = document.getElementById('enable-selection-toolbar-toggle');
  if (enableSelTbEl) {
    enableSelTbEl.checked = s.enableSelectionToolbar !== false;
  }
  const enableChecklistEl = document.getElementById('enable-checklist-progress-toggle');
  if (enableChecklistEl) {
    const enabled = s.enableChecklistProgress !== undefined
      ? s.enableChecklistProgress !== false
      : s.showChecklistProgress !== false;
    enableChecklistEl.checked = enabled;
  }
  const defaultChecklistEl = document.getElementById('default-checklist-progress-toggle');
  if (defaultChecklistEl) {
    defaultChecklistEl.checked = s.defaultChecklistProgress !== false;
  }
  const showArchiveMenuEl = document.getElementById('show-archive-note-menu-toggle');
  if (showArchiveMenuEl) {
    showArchiveMenuEl.checked = s.showArchiveInNoteMenu !== false;
  }
  const closeOnArchiveEl = document.getElementById('close-note-on-archive-toggle');
  if (closeOnArchiveEl) {
    closeOnArchiveEl.checked = s.closeNoteOnArchive !== false;
  }
  const gs = s.globalShortcut || { enabled: false, shortcut: 'Alt+Shift+N', action: 'create_note' };
  s.globalShortcut = gs;
  const gsToggle = document.getElementById('global-shortcut-toggle');
  const gsRecorder = document.getElementById('global-shortcut-recorder');
  const gsAction = document.getElementById('global-shortcut-action');
  const gsConfig = document.getElementById('global-shortcut-config');
  if (gsToggle) gsToggle.checked = !!gs.enabled;
  if (gsRecorder) {
    const sc = gs.shortcut || 'Alt+Shift+N';
    gsRecorder.dataset.shortcut = sc;
    gsRecorder.textContent = formatShortcutForDisplay(sc);
    syncShortcutModPills(sc);
  }
  if (gsAction) gsAction.value = gs.action || 'create_note';
  if (gsConfig) gsConfig.style.display = gs.enabled ? 'flex' : 'none';

  document.getElementById('strict-readonly-toggle').checked = s.readOnlyMode;
  document.getElementById('default-readonly-toggle').checked = s.defaultReadOnly || false;
  document.getElementById('autosave-toggle').checked = s.autosave;
  document.getElementById('autosave-interval').value = s.autosaveInterval;
  document.getElementById('default-width').value = s.defaultSize.width;
  document.getElementById('default-height').value = s.defaultSize.height;

  rebuildUIFontSelects();

  s.localSnapshots = {
    enabled: true,
    intervalMinutes: 5,
    maxCount: 25,
    onDelete: true,
    ...(s.localSnapshots || {}),
  };
  const snapAutoEl = document.getElementById('snapshots-auto-toggle');
  if (snapAutoEl) {
    const autoEnabled = s.localSnapshots.enabled !== false;
    snapAutoEl.checked = autoEnabled;
    document.getElementById('snapshots-interval-select').value = String(s.localSnapshots.intervalMinutes || 5);
    document.getElementById('snapshots-max-select').value = String(s.localSnapshots.maxCount || 25);
    document.getElementById('snapshots-on-delete-toggle').checked = s.localSnapshots.onDelete !== false;
    const autoOptionsEl = document.getElementById('snapshots-auto-options');
    if (autoOptionsEl) {
      autoOptionsEl.style.display = autoEnabled ? '' : 'none';
    }
  }

  document.getElementById('local-sync-toggle').checked = s.localSync.enabled;
  document.getElementById('local-sync-dir').value = s.localSync.dir || '';
  document.getElementById('local-sync-mode').value = s.localSync.mode;
  document.getElementById('local-sync-interval').value = s.localSync.interval;

  document.getElementById('cloud-sync-toggle').checked = s.cloudSync.enabled;
  document.getElementById('cloud-sync-endpoint').value = s.cloudSync.endpoint || '';
  document.getElementById('cloud-sync-token').value = s.cloudSync.token || '';
  document.getElementById('cloud-sync-mode').value = s.cloudSync.mode;
  document.getElementById('cloud-sync-interval').value = s.cloudSync.interval;

  s.webdavSync = {
    enabled: false,
    url: '',
    username: '',
    password: '',
    mode: 'manual',
    interval: 60,
    ...(s.webdavSync || {}),
  };
  const wdToggle = document.getElementById('webdav-sync-toggle');
  if (wdToggle) {
    wdToggle.checked = !!s.webdavSync.enabled;
    document.getElementById('webdav-sync-url').value = s.webdavSync.url || '';
    document.getElementById('webdav-sync-username').value = s.webdavSync.username || '';
    document.getElementById('webdav-sync-password').value = s.webdavSync.password || '';
    document.getElementById('webdav-sync-mode').value = s.webdavSync.mode || 'manual';
    document.getElementById('webdav-sync-interval').value = s.webdavSync.interval || 60;
  }

  updateIntervalVisibility();
  updateDependentPreferenceGroups();
  updateSyncDisabledStates();
  renderColorManager();
  renderCustomFontsAndSizes();
}

function updateDependentPreferenceGroups() {
  const s = state.settings;
  const checklistEnabled = s.enableChecklistProgress !== undefined
    ? s.enableChecklistProgress !== false
    : s.showChecklistProgress !== false;
  const defaultChecklistGroup = document.getElementById('default-checklist-progress-group');
  if (defaultChecklistGroup) {
    defaultChecklistGroup.style.display = checklistEnabled ? 'flex' : 'none';
  }
  const closeOnArchiveGroup = document.getElementById('close-note-on-archive-group');
  if (closeOnArchiveGroup) {
    closeOnArchiveGroup.style.display = s.showArchiveInNoteMenu !== false ? 'flex' : 'none';
  }
  const trayModeGroup = document.getElementById('start-in-tray-mode-group');
  if (trayModeGroup) {
    trayModeGroup.style.display = s.startInTray ? 'block' : 'none';
  }
  const startInTrayRow = document.getElementById('start-in-tray-row');
  if (startInTrayRow) {
    startInTrayRow.classList.toggle('pref-row-no-border', !!s.startInTray);
  }
}

export function readSettingsFromUI() {
  const s = state.settings;
  const activeThemeBtn = document.querySelector('#theme-mode-segmented .theme-segment.active');
  if (activeThemeBtn) {
    s.theme = normalizeThemeSetting(activeThemeBtn.dataset.theme);
  }
  const startOnBootEl = document.getElementById('start-on-boot-toggle');
  if (startOnBootEl) {
    s.startOnBoot = startOnBootEl.checked;
  }
  const startInTrayEl = document.getElementById('start-in-tray-toggle');
  if (startInTrayEl) {
    s.startInTray = startInTrayEl.checked;
  }
  const activeTrayModeBtn = document.querySelector('#start-in-tray-mode-segmented .theme-segment.active');
  if (activeTrayModeBtn) {
    s.startInTrayMode = normalizeStartInTrayMode(activeTrayModeBtn.dataset.trayMode);
  }
  const defaultAotEl = document.getElementById('default-aot-toggle');
  if (defaultAotEl) {
    s.defaultAlwaysOnTop = defaultAotEl.checked;
  }
  const notesTaskbarEl = document.getElementById('notes-taskbar-toggle');
  if (notesTaskbarEl) {
    const prevTaskbar = s.notesInTaskbar !== false;
    s.notesInTaskbar = notesTaskbarEl.checked;
    if (invoke && prevTaskbar !== s.notesInTaskbar) {
      invoke('set_all_windows_skip_taskbar', { skipTaskbar: !s.notesInTaskbar }).catch((err) => {
        console.error('set_all_windows_skip_taskbar failed:', err);
      });
    }
  }
  const enableShadeEl = document.getElementById('enable-shade-toggle');
  if (enableShadeEl) {
    s.enableShadeMode = enableShadeEl.checked;
  }
  const enableSelTbEl = document.getElementById('enable-selection-toolbar-toggle');
  if (enableSelTbEl) {
    s.enableSelectionToolbar = enableSelTbEl.checked;
  }
  const enableChecklistEl = document.getElementById('enable-checklist-progress-toggle');
  if (enableChecklistEl) {
    s.enableChecklistProgress = enableChecklistEl.checked;
  }
  const defaultChecklistEl = document.getElementById('default-checklist-progress-toggle');
  if (defaultChecklistEl) {
    s.defaultChecklistProgress = defaultChecklistEl.checked;
  }
  const showArchiveMenuEl = document.getElementById('show-archive-note-menu-toggle');
  if (showArchiveMenuEl) {
    s.showArchiveInNoteMenu = showArchiveMenuEl.checked;
  }
  const closeOnArchiveEl = document.getElementById('close-note-on-archive-toggle');
  if (closeOnArchiveEl) {
    s.closeNoteOnArchive = closeOnArchiveEl.checked;
  }
  const gsToggle = document.getElementById('global-shortcut-toggle');
  const gsRecorder = document.getElementById('global-shortcut-recorder');
  const gsAction = document.getElementById('global-shortcut-action');
  s.globalShortcut = {
    enabled: gsToggle ? gsToggle.checked : false,
    shortcut: (gsRecorder && gsRecorder.dataset.shortcut) ? gsRecorder.dataset.shortcut : 'Alt+Shift+N',
    action: gsAction ? gsAction.value : 'create_note',
  };
  s.readOnlyMode = document.getElementById('strict-readonly-toggle').checked;
  s.defaultReadOnly = document.getElementById('default-readonly-toggle').checked;
  s.autosave = document.getElementById('autosave-toggle').checked;
  s.autosaveInterval = parseInt(document.getElementById('autosave-interval').value, 10) || 5;
  s.defaultSize.width = parseInt(document.getElementById('default-width').value, 10) || 280;
  s.defaultSize.height = parseInt(document.getElementById('default-height').value, 10) || 300;
  s.defaultFont.family = document.getElementById('default-font-family').value;
  s.defaultFont.size = document.getElementById('default-font-size').value;

  const firstActiveColor = s.colors.find((c) => c.enabled) || s.colors[0];
  s.defaultColor = firstActiveColor ? firstActiveColor.id : 'theme-orange';

  s.localSync.enabled = document.getElementById('local-sync-toggle').checked;
  s.localSync.dir = document.getElementById('local-sync-dir').value.trim();
  s.localSync.mode = document.getElementById('local-sync-mode').value;
  s.localSync.interval = parseInt(document.getElementById('local-sync-interval').value, 10) || 60;

  s.cloudSync.enabled = document.getElementById('cloud-sync-toggle').checked;
  s.cloudSync.endpoint = document.getElementById('cloud-sync-endpoint').value.trim();
  s.cloudSync.token = document.getElementById('cloud-sync-token').value.trim();
  s.cloudSync.mode = document.getElementById('cloud-sync-mode').value;
  s.cloudSync.interval = parseInt(document.getElementById('cloud-sync-interval').value, 10) || 60;

  if (!s.webdavSync) {
    s.webdavSync = { enabled: false, url: '', username: '', password: '', mode: 'manual', interval: 60 };
  }
  const wdToggle = document.getElementById('webdav-sync-toggle');
  if (wdToggle) {
    s.webdavSync.enabled = wdToggle.checked;
    s.webdavSync.url = document.getElementById('webdav-sync-url').value.trim();
    s.webdavSync.username = document.getElementById('webdav-sync-username').value.trim();
    s.webdavSync.password = document.getElementById('webdav-sync-password').value;
    s.webdavSync.mode = document.getElementById('webdav-sync-mode').value;
    s.webdavSync.interval = parseInt(document.getElementById('webdav-sync-interval').value, 10) || 60;
  }

  const snapAutoEl = document.getElementById('snapshots-auto-toggle');
  if (snapAutoEl) {
    s.localSnapshots = {
      enabled: snapAutoEl.checked,
      intervalMinutes: parseInt(document.getElementById('snapshots-interval-select').value, 10) || 5,
      maxCount: parseInt(document.getElementById('snapshots-max-select').value, 10) || 25,
      onDelete: document.getElementById('snapshots-on-delete-toggle').checked,
    };
  }
}

export function setThemeMode(mode) {
  state.settings.theme = normalizeThemeSetting(mode);
  updateThemeSegmentedUI();
  applyDashboardTheme(state.settings.theme);
  saveSettings();
}

export async function toggleStartOnBoot() {
  const el = document.getElementById('start-on-boot-toggle');
  if (!el) return;
  const desired = el.checked;
  if (invoke) {
    try {
      const actual = await invoke('set_autostart_enabled', { enabled: desired });
      el.checked = !!actual;
      state.settings.startOnBoot = !!actual;
    } catch (e) {
      console.error('Failed to update start on boot:', e);
      el.checked = !desired;
      state.settings.startOnBoot = !desired;
      const msg = typeof e === 'string' ? e : (e?.message || 'Could not update system startup setting.');
      showCustomAlert('Start on Boot', msg);
      return;
    }
  } else {
    state.settings.startOnBoot = desired;
  }
  saveSettings();
}

export function saveSettings() {
  readSettingsFromUI();
  updateIntervalVisibility();
  updateDependentPreferenceGroups();
  updateSyncDisabledStates();

  const settingsJson = JSON.stringify(state.settings);
  localStorage.setItem('carrotnotes_settings', settingsJson);

  if (invoke) {
    invoke('save_settings', { settingsJson })
      .then(() => {
        if (emit) {
          emit('settings-changed');
        }
      })
      .catch(console.error);
  }

  applyDashboardTheme(state.settings.theme);
  startSyncSchedulers();
}

export function renderColorManager() {
  const container = document.getElementById('color-manager-list');
  if (!container) return;
  container.innerHTML = '';
  const colors = state.settings.colors;

  colors.forEach((color, index) => {
    const item = document.createElement('div');
    item.className = 'color-item';

    const left = document.createElement('div');
    left.className = 'color-item-left';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = color.enabled;
    checkbox.title = 'Enable color';
    checkbox.addEventListener('change', () => {
      color.enabled = checkbox.checked;
      saveSettings();
    });

    const dot = document.createElement('span');
    dot.className = 'color-preview-dot';
    dot.style.backgroundColor = color.isBuiltIn ? color.dot : color.bg;

    const label = document.createElement('span');
    label.className = 'color-label';
    label.innerText = color.name;

    const badge = document.createElement('span');
    badge.className = 'color-badge';
    badge.innerText = color.isBuiltIn ? 'Built-in' : 'Custom';

    left.appendChild(checkbox);
    left.appendChild(dot);
    left.appendChild(label);
    left.appendChild(badge);

    const firstActiveColor = colors.find((c) => c.enabled) || colors[0];
    if (firstActiveColor && firstActiveColor.id === color.id) {
      const defBadge = document.createElement('span');
      defBadge.className = 'color-badge';
      defBadge.style.backgroundColor = 'var(--primary-color)';
      defBadge.style.color = 'white';
      defBadge.style.fontSize = '9px';
      defBadge.innerText = 'Default';
      left.appendChild(defBadge);
    }

    const actions = document.createElement('div');
    actions.className = 'color-item-actions';

    const upBtn = document.createElement('button');
    upBtn.className = 'btn-arrow';
    upBtn.title = 'Move Up';
    upBtn.disabled = index === 0;
    upBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <line x1="12" y1="19" x2="12" y2="5"></line>
        <polyline points="5 12 12 5 19 12"></polyline>
      </svg>
    `;
    upBtn.addEventListener('click', () => {
      if (index > 0) {
        const temp = colors[index - 1];
        colors[index - 1] = colors[index];
        colors[index] = temp;
        saveSettings();
        renderColorManager();
      }
    });

    const downBtn = document.createElement('button');
    downBtn.className = 'btn-arrow';
    downBtn.title = 'Move Down';
    downBtn.disabled = index === colors.length - 1;
    downBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <line x1="12" y1="5" x2="12" y2="19"></line>
        <polyline points="19 12 12 19 5 12"></polyline>
      </svg>
    `;
    downBtn.addEventListener('click', () => {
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
      const delBtn = document.createElement('button');
      delBtn.className = 'btn-color-delete';
      delBtn.title = 'Delete Custom Color';
      delBtn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="3 6 5 6 21 6"></polyline>
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
        </svg>
      `;
      delBtn.addEventListener('click', async () => {
        if (await showCustomConfirm(`Remove custom color "${color.name}"?`, 'Delete Color')) {
          if (state.settings.defaultColor === color.id) {
            state.settings.defaultColor = 'theme-orange';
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

export async function addCustomColor() {
  const nameEl = document.getElementById('new-color-name');
  const bgEl = document.getElementById('new-color-bg');
  const textEl = document.getElementById('new-color-text');

  const name = nameEl.value.trim();
  if (!name) {
    await showCustomAlert('Please enter a color name', 'Missing Input');
    return;
  }

  const newColor = {
    id: 'custom_' + Date.now(),
    name,
    bg: bgEl.value,
    text: textEl.value,
    isBuiltIn: false,
    enabled: true,
  };

  state.settings.colors.push(newColor);
  nameEl.value = '';

  saveSettings();
  renderColorManager();
}

export function rebuildUIFontSelects() {
  const familySelect = document.getElementById('default-font-family');
  const sizeSelect = document.getElementById('default-font-size');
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
      const opt = document.createElement('option');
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
      if (!normalized.endsWith('px')) normalized += 'px';
      const opt = document.createElement('option');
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

export function renderCustomFontsAndSizes() {
  const fontsContainer = document.getElementById('custom-fonts-manager-list');
  const sizesContainer = document.getElementById('custom-sizes-manager-list');
  if (!fontsContainer || !sizesContainer) return;

  fontsContainer.innerHTML = '';
  sizesContainer.innerHTML = '';

  if (!state.settings.customFonts || state.settings.customFonts.length === 0) {
    fontsContainer.innerHTML = '<div style="font-size: 11px; opacity: 0.5; padding: 4px;">No custom fonts</div>';
  } else {
    state.settings.customFonts.forEach((font) => {
      const item = document.createElement('div');
      item.className = 'color-item';
      item.style.padding = '6px 10px';

      const name = document.createElement('span');
      name.className = 'color-label';
      name.style.fontSize = '12px';
      name.innerText = font;

      const delBtn = document.createElement('button');
      delBtn.className = 'btn-color-delete';
      delBtn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width:12px; height:12px;">
          <polyline points="3 6 5 6 21 6"></polyline>
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
        </svg>
      `;
      delBtn.addEventListener('click', () => {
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
      const item = document.createElement('div');
      item.className = 'color-item';
      item.style.padding = '6px 10px';

      const name = document.createElement('span');
      name.className = 'color-label';
      name.style.fontSize = '12px';
      name.innerText = size.endsWith('px') ? size : size + 'px';

      const delBtn = document.createElement('button');
      delBtn.className = 'btn-color-delete';
      delBtn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width:12px; height:12px;">
          <polyline points="3 6 5 6 21 6"></polyline>
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
        </svg>
      `;
      delBtn.addEventListener('click', () => {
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

export async function addCustomFont() {
  const input = document.getElementById('new-font-name');
  const font = input.value.trim();
  if (!font) {
    await showCustomAlert('Please enter a font name', 'Missing Input');
    return;
  }
  if (!state.settings.customFonts) state.settings.customFonts = [];
  if (!state.settings.customFonts.includes(font)) {
    state.settings.customFonts.push(font);
  }
  input.value = '';
  saveSettings();
  renderCustomFontsAndSizes();
  rebuildUIFontSelects();
}

export async function addCustomFontSize() {
  const input = document.getElementById('new-font-size');
  let size = input.value.trim();
  if (!size) {
    await showCustomAlert('Please enter a font size', 'Missing Input');
    return;
  }
  if (!size.endsWith('px')) {
    size += 'px';
  }
  if (!state.settings.customFontSizes) state.settings.customFontSizes = [];
  if (!state.settings.customFontSizes.includes(size)) {
    state.settings.customFontSizes.push(size);
  }
  input.value = '';
  saveSettings();
  renderCustomFontsAndSizes();
  rebuildUIFontSelects();
}

export function stepNumberInput(id, direction) {
  const input = document.getElementById(id);
  if (input && !input.disabled) {
    if (direction === 'up') input.stepUp();
    else input.stepDown();
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
}
