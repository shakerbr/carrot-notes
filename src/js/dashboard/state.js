const tauriGlobal = typeof window !== 'undefined' ? window.__TAURI__ : null;
export const invoke = tauriGlobal ? tauriGlobal.core.invoke : null;
export const listen = tauriGlobal ? tauriGlobal.event.listen : null;
export const emit = tauriGlobal ? tauriGlobal.event.emit : null;
export const getCurrentWindow = tauriGlobal ? tauriGlobal.window.getCurrentWindow : null;

export const appWindow = getCurrentWindow ? getCurrentWindow() : null;

export const DEFAULT_COLORS = [
  { id: 'theme-orange', name: 'Carrot Orange', bg: '#FFF2E6', text: '#5C2D00', dot: '#FF9E42', isBuiltIn: true, enabled: true },
  { id: 'theme-yellow', name: 'Soft Yellow', bg: '#FFFDE6', text: '#4A4000', dot: '#E6D33C', isBuiltIn: true, enabled: true },
  { id: 'theme-green', name: 'Mint Green', bg: '#EAFDF5', text: '#034A2E', dot: '#3CD69E', isBuiltIn: true, enabled: true },
  { id: 'theme-blue', name: 'Ice Blue', bg: '#EAF9FF', text: '#003F5C', dot: '#3CB8E6', isBuiltIn: true, enabled: true },
  { id: 'theme-lavender', name: 'Lavender Purple', bg: '#F9EFFF', text: '#38006E', dot: '#B069F5', isBuiltIn: true, enabled: true },
  { id: 'theme-dark', name: 'Clean Dark Gray', bg: '#2D2D35', text: '#E2E2EA', dot: '#5C5C6B', isBuiltIn: true, enabled: true },
];

export const state = {
  notes: [],
  currentSearchQuery: '',
  activeTagFilter: null,
  showArchived: false,
  localSyncTimer: null,
  cloudSyncTimer: null,
  webdavSyncTimer: null,
  syncHealth: {
    local: 'untested',
    webdav: 'untested',
    cloud: 'untested',
  },
  reminderTimer: null,
  latestUpdateInfo: null,
  settings: {
    theme: 'system',
    dashboardAlwaysOnTop: false,
    startOnBoot: false,
    startInTray: false,
    startInTrayMode: 'both',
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
      shortcut: 'Alt+Shift+N',
      action: 'create_note',
    },
    defaultSize: { width: 280, height: 300 },
    defaultFont: { family: 'Caveat', size: '20px' },
    defaultColor: 'theme-orange',
    autosave: true,
    autosaveInterval: 5,
    readOnlyMode: false,
    defaultReadOnly: false,
    customFonts: [],
    customFontSizes: [],
    colors: DEFAULT_COLORS.map((c) => ({ ...c })),
    localSync: {
      enabled: false,
      dir: '',
      mode: 'manual',
      interval: 60,
    },
    localSnapshots: {
      enabled: true,
      intervalMinutes: 5,
      maxCount: 25,
      onDelete: true,
    },
    cloudSync: {
      enabled: false,
      endpoint: '',
      token: '',
      mode: 'manual',
      interval: 60,
    },
    webdavSync: {
      enabled: false,
      url: '',
      username: '',
      password: '',
      mode: 'manual',
      interval: 60,
    },
  },
};

export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
