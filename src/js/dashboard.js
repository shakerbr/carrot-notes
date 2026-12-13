import { invoke, listen, appWindow, state } from './dashboard/state.js';
import { setupWindowResizeHandles } from './shared/window-resize.js';
import { initPointerScroll } from './shared/pointer-scroll.js';
import {
  applyPlatformLabelsToDOM,
  formatInAppShortcut,
  formatShortcutForDisplay,
  hydratePlatformInfo,
} from './shared/platform.js';
import { setupThemeSystemListener } from './dashboard/theme.js';
import {
  loadSettings,
  saveSettings,
  setThemeMode,
  setStartInTrayMode,
  toggleStartOnBoot,
  toggleDashboardAlwaysOnTop,
  addCustomColor,
  addCustomFont,
  addCustomFontSize,
  stepNumberInput,
} from './dashboard/settings.js';
import {
  loadAllNotes,
  createNewNote,
  initNotesSearch,
} from './dashboard/notes.js';
import {
  initSyncProviderTabs,
  initDangerZoneControls,
  autoTestEnabledSyncProviders,
  browseLocalSyncDir,
  testLocalSyncDir,
  syncLocalNow,
  testCloudConnection,
  syncCloudNow,
  testWebdavConnection,
  syncWebdavNow,
  scanRestorableNotes,
  initRestoreListDelegation,
  exportNotesZip,
  importNotesZip,
  exportMarkdownFolder,
  importMarkdownFolder,
  loadLocalSnapshots,
  createLocalSnapshotNow,
  initSnapshotsListDelegation,
} from './dashboard/sync.js';
import { startReminderScheduler } from './dashboard/reminders.js';
import {
  initGlobalShortcutRecorder,
  updateGlobalShortcutSetting,
} from './dashboard/shortcuts.js';
import { initAboutTab } from './dashboard/updates.js';
import { initDashboardContextMenu } from './dashboard/context-menu.js';
import { initCommandPalette } from './dashboard/command-palette.js';

const TAB_ID_ALIASES = {
  notes: 'tab-notes',
  sync: 'tab-sync',
  settings: 'tab-preferences',
  preferences: 'tab-preferences',
  about: 'tab-about',
};

function switchTab(rawTabId) {
  const tabId = TAB_ID_ALIASES[rawTabId] || rawTabId;
  const activeTab = document.getElementById(tabId);
  if (!activeTab) return;
  document.querySelectorAll('.tab-content').forEach((el) => el.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach((el) => {
    el.classList.toggle('active', el.dataset.tab === tabId);
  });
  activeTab.classList.add('active');
  if (!activeTab.hasAttribute('tabindex')) {
    activeTab.setAttribute('tabindex', '-1');
  }
  activeTab.setAttribute('data-pointer-scroll-focus', 'true');
  try {
    activeTab.focus({ preventScroll: true });
  } catch (_) {}
}

function openShortcutsModal() {
  const overlay = document.getElementById('shortcuts-modal-overlay');
  if (!overlay) return;
  overlay.querySelectorAll('[data-platform-shortcut]').forEach((el) => {
    const raw = el.getAttribute('data-platform-shortcut');
    if (raw) el.textContent = formatInAppShortcut(raw);
  });
  const globalDisplay = document.getElementById('shortcuts-global-display');
  if (globalDisplay) {
    const gs = state.settings.globalShortcut;
    globalDisplay.textContent = gs && gs.enabled && gs.shortcut
      ? formatShortcutForDisplay(gs.shortcut)
      : 'Off (set in Preferences)';
  }
  overlay.style.display = 'flex';
}

function closeShortcutsModal() {
  const overlay = document.getElementById('shortcuts-modal-overlay');
  if (overlay) overlay.style.display = 'none';
}

function wireDashboardEvents() {
  // Window controls
  document.getElementById('shortcuts-help-btn')?.addEventListener('click', () => {
    openShortcutsModal();
  });
  document.getElementById('shortcuts-modal-close')?.addEventListener('click', () => {
    closeShortcutsModal();
  });
  document.getElementById('shortcuts-modal-overlay')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeShortcutsModal();
  });
  document.addEventListener('keydown', (e) => {
    const overlay = document.getElementById('shortcuts-modal-overlay');
    if (e.key === 'Escape' && overlay && overlay.style.display !== 'none') {
      closeShortcutsModal();
      return;
    }
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;
    if (!isTyping && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === '?') {
      e.preventDefault();
      if (overlay && overlay.style.display !== 'none') {
        closeShortcutsModal();
      } else {
        openShortcutsModal();
      }
    }
  });
  document.getElementById('dashboard-aot-btn')?.addEventListener('click', () => {
    toggleDashboardAlwaysOnTop();
  });
  document.getElementById('min-btn')?.addEventListener('click', () => {
    if (appWindow) appWindow.minimize();
  });
  document.getElementById('close-btn')?.addEventListener('click', () => {
    if (appWindow) appWindow.close();
  });

  // Navigation tabs
  document.querySelectorAll('.tab-btn[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Preferences quick-section filter pills
  document.querySelectorAll('#prefs-section-nav .prefs-nav-pill[data-pref-filter]').forEach((pill) => {
    pill.addEventListener('click', () => {
      const target = pill.dataset.prefFilter || 'all';
      document.querySelectorAll('#prefs-section-nav .prefs-nav-pill').forEach((p) => {
        const active = p === pill;
        p.classList.toggle('active', active);
        p.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('#tab-preferences .pref-card[data-pref-section]').forEach((card) => {
        const match = target === 'all' || card.dataset.prefSection === target;
        card.style.display = match ? '' : 'none';
      });
      document.getElementById('tab-preferences')?.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // Primary note creation
  document.getElementById('create-note-btn')?.addEventListener('click', () => createNewNote());

  // Theme segmented control
  document.querySelectorAll('#theme-mode-segmented .theme-segment[data-theme]').forEach((btn) => {
    btn.addEventListener('click', () => setThemeMode(btn.dataset.theme));
  });

  // Start minimized to tray target segmented control
  document.querySelectorAll('#start-in-tray-mode-segmented .theme-segment[data-tray-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setStartInTrayMode(btn.dataset.trayMode));
  });

  // Startup & global shortcut settings
  document.getElementById('start-on-boot-toggle')?.addEventListener('change', () => toggleStartOnBoot());
  document.getElementById('global-shortcut-toggle')?.addEventListener('change', () => updateGlobalShortcutSetting());
  document.getElementById('global-shortcut-action')?.addEventListener('change', () => updateGlobalShortcutSetting());

  // Auto-saved settings inputs
  document.querySelectorAll('[data-autosave-change]').forEach((el) => {
    el.addEventListener('change', () => saveSettings());
  });
  document.querySelectorAll('[data-autosave-input]').forEach((el) => {
    el.addEventListener('input', () => saveSettings());
  });

  // Custom number spinner arrows
  document.querySelectorAll('.spinner-arrow[data-step-target]').forEach((arrow) => {
    arrow.addEventListener('click', () => {
      stepNumberInput(arrow.dataset.stepTarget, arrow.dataset.stepDir);
    });
  });

  // Sync, restore & portability actions
  initSyncProviderTabs();
  initDangerZoneControls();
  document.getElementById('local-sync-browse-btn')?.addEventListener('click', () => browseLocalSyncDir());
  document.getElementById('local-test-btn')?.addEventListener('click', () => testLocalSyncDir());
  document.getElementById('sync-local-now-btn')?.addEventListener('click', () => syncLocalNow());
  document.getElementById('cloud-test-btn')?.addEventListener('click', () => testCloudConnection());
  document.getElementById('sync-cloud-now-btn')?.addEventListener('click', () => syncCloudNow());
  document.getElementById('webdav-test-btn')?.addEventListener('click', () => testWebdavConnection());
  document.getElementById('sync-webdav-now-btn')?.addEventListener('click', () => syncWebdavNow());
  document.getElementById('scan-restorable-btn')?.addEventListener('click', () => scanRestorableNotes());
  document.getElementById('export-zip-btn')?.addEventListener('click', () => exportNotesZip());
  document.getElementById('import-zip-btn')?.addEventListener('click', () => importNotesZip());
  document.getElementById('export-md-folder-btn')?.addEventListener('click', () => exportMarkdownFolder());
  document.getElementById('import-md-folder-btn')?.addEventListener('click', () => importMarkdownFolder());
  document.getElementById('create-snapshot-btn')?.addEventListener('click', () => createLocalSnapshotNow());
  document.getElementById('refresh-snapshots-btn')?.addEventListener('click', () => loadLocalSnapshots());
  ['snapshots-auto-toggle', 'snapshots-interval-select', 'snapshots-max-select', 'snapshots-on-delete-toggle'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', () => {
      if (id === 'snapshots-auto-toggle') {
        const autoOptionsEl = document.getElementById('snapshots-auto-options');
        const toggleEl = document.getElementById('snapshots-auto-toggle');
        if (autoOptionsEl && toggleEl) {
          autoOptionsEl.style.display = toggleEl.checked ? '' : 'none';
        }
      }
      saveSettings();
    });
  });
  initSnapshotsListDelegation();
  initRestoreListDelegation();

  // Custom fonts, sizes, and colors
  document.getElementById('add-custom-font-btn')?.addEventListener('click', () => addCustomFont());
  document.getElementById('add-custom-font-size-btn')?.addEventListener('click', () => addCustomFontSize());
  document.getElementById('add-custom-color-btn')?.addEventListener('click', () => addCustomColor());
}

// Expose reload hook used by scripts/capture-media.mjs demo stage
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
    document.getElementById('drag-header')?.addEventListener('mousedown', (e) => {
      if (!e.target.closest('.no-drag')) {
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
      const next = document.body.classList.contains('dark-mode') ? 'light' : 'dark';
      document.querySelector(`.theme-segment[data-theme="${next}"]`)?.click();
    },
    toggleReadOnlyMode: () => {
      const el = document.getElementById('read-only-mode-toggle');
      if (el) {
        el.checked = !el.checked;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    },
    exportNotesZip,
    importNotesZip,
    exportMarkdownFolder,
    importMarkdownFolder,
    openShortcutsModal,
    checkForUpdates: () => document.getElementById('check-updates-btn')?.click(),
  });

  if (listen) {
    listen('notes-changed', () => loadAllNotes(false));
    listen('create-note', () => createNewNote());
    listen('settings-changed', () => loadSettings());
    listen('open-command-palette', (event) => commandPalette.open(event?.payload || {}));
    listen('show-dashboard', () => {
      document.body.classList.remove('palette-only-mode');
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initDashboard);
} else {
  initDashboard();
}
