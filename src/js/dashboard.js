import { invoke, listen, appWindow } from './dashboard/state.js';
import { setupWindowResizeHandles } from './shared/window-resize.js';
import { applyPlatformLabelsToDOM, hydratePlatformInfo } from './shared/platform.js';
import { setupThemeSystemListener } from './dashboard/theme.js';
import {
  loadSettings,
  saveSettings,
  setThemeMode,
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
} from './dashboard/sync.js';
import { startReminderScheduler } from './dashboard/reminders.js';
import {
  initGlobalShortcutRecorder,
  updateGlobalShortcutSetting,
} from './dashboard/shortcuts.js';
import { initAboutTab } from './dashboard/updates.js';
import { initDashboardContextMenu } from './dashboard/context-menu.js';

function switchTab(tabId) {
  document.querySelectorAll('.tab-content').forEach((el) => el.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach((el) => {
    el.classList.toggle('active', el.dataset.tab === tabId);
  });
  document.getElementById(tabId)?.classList.add('active');
}

function wireDashboardEvents() {
  // Window controls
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

  // Primary note creation
  document.getElementById('create-note-btn')?.addEventListener('click', () => createNewNote());

  // Theme segmented control
  document.querySelectorAll('#theme-mode-segmented .theme-segment[data-theme]').forEach((btn) => {
    btn.addEventListener('click', () => setThemeMode(btn.dataset.theme));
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

  loadSettings().then(() => {
    loadAllNotes(true);
    setTimeout(() => startReminderScheduler(), 400);
    setTimeout(() => autoTestEnabledSyncProviders(), 600);
  });

  if (listen) {
    listen('notes-changed', () => loadAllNotes(false));
    listen('create-note', () => createNewNote());
    listen('settings-changed', () => loadSettings());
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initDashboard);
} else {
  initDashboard();
}
