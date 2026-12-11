// Cross-platform OS metadata & shortcut/path label helpers (Windows / macOS / Linux)

function detectInitialPlatform() {
  const ua = (navigator.userAgent || '').toLowerCase();
  const plat = (navigator.platform || '').toLowerCase();
  if (plat.includes('win') || ua.includes('windows')) {
    return {
      os: 'windows',
      superKeyLabel: 'Win',
      altKeyLabel: 'Alt',
      primaryModLabel: 'Ctrl',
      primaryModSymbol: 'Ctrl+',
      pathSep: '\\',
      sampleSyncDir: 'C:\\Users\\You\\Documents\\CarrotNotes',
      dataDir: '%APPDATA%\\com.shakerbr.carrotnotes',
    };
  }
  if (plat.includes('mac') || ua.includes('macintosh') || ua.includes('mac os')) {
    return {
      os: 'macos',
      superKeyLabel: 'Cmd',
      altKeyLabel: 'Option',
      primaryModLabel: 'Cmd',
      primaryModSymbol: '⌘',
      pathSep: '/',
      sampleSyncDir: '~/Documents/CarrotNotes',
      dataDir: '~/Library/Application Support/com.shakerbr.carrotnotes',
    };
  }
  return {
    os: 'linux',
    superKeyLabel: 'Super',
    altKeyLabel: 'Alt',
    primaryModLabel: 'Ctrl',
    primaryModSymbol: 'Ctrl+',
    pathSep: '/',
    sampleSyncDir: '~/Documents/CarrotNotes',
    dataDir: '~/.config/com.shakerbr.carrotnotes',
  };
}

let platformInfo = detectInitialPlatform();

export function getPlatformInfo() {
  return platformInfo;
}

export async function hydratePlatformInfo(invoke) {
  if (!invoke) return platformInfo;
  try {
    const info = await invoke('get_platform_info');
    if (info && typeof info === 'object') {
      platformInfo = { ...platformInfo, ...info };
    }
  } catch (_) {
    // Keep UA-based fallback
  }
  return platformInfo;
}

/**
 * Formats a canonical global shortcut string (e.g. "Super+Shift+N", "Alt+Shift+N")
 * for display on the current OS (Win on Windows, Cmd/Option on macOS, Super/Alt on Linux).
 * Canonical storage format stays unchanged so Tauri global-shortcut parsing works identically everywhere.
 */
export function formatShortcutForDisplay(combo) {
  if (!combo) return '';
  const info = platformInfo;
  return String(combo)
    .split('+')
    .map((part) => {
      const p = part.trim();
      if (p === 'Super' || p === 'Meta' || p === 'Cmd' || p === 'Command') {
        return info.superKeyLabel;
      }
      if (p === 'Alt') {
        return info.altKeyLabel;
      }
      return p;
    })
    .join('+');
}

/**
 * Formats an in-app shortcut label like "Ctrl+F" or "Ctrl+Shift+X" for the current OS.
 */
export function formatInAppShortcut(label) {
  if (!label || platformInfo.os !== 'macos') return label;
  return String(label).replace(/\bCtrl\+/g, '⌘');
}

/**
 * Updates static HTML labels, placeholders, modifier pills, and tooltips to match the current OS.
 */
export function applyPlatformLabelsToDOM() {
  const info = platformInfo;

  // Dashboard: search bar placeholder
  const searchInput = document.getElementById('notes-search-input');
  if (searchInput) {
    searchInput.placeholder = `Search notes… (${formatInAppShortcut('Ctrl+F')})`;
  }

  // Dashboard: Local Sync directory label & placeholder
  const syncDirLabel = document.getElementById('local-sync-dir-label');
  if (syncDirLabel) {
    syncDirLabel.textContent = `SYNC DIRECTORY PATH (e.g. ${info.sampleSyncDir})`;
  }
  const syncDirInput = document.getElementById('local-sync-dir');
  if (syncDirInput) {
    syncDirInput.placeholder = info.sampleSyncDir;
  }

  // Dashboard: Global shortcut modifier pills & tooltips
  const modPillsWrap = document.getElementById('shortcut-mod-pills');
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
  const resetBtn = document.getElementById('global-shortcut-reset');
  if (resetBtn) {
    resetBtn.title = `Reset to default (${formatShortcutForDisplay('Alt+Shift+N')})`;
  }
  const recorder = document.getElementById('global-shortcut-recorder');
  if (recorder && !recorder.classList.contains('recording')) {
    const raw = recorder.dataset.shortcut || 'Alt+Shift+N';
    recorder.textContent = formatShortcutForDisplay(raw);
  }

  // Dashboard: About data dir placeholder before get_app_info hydrates
  const aboutDataDir = document.getElementById('about-data-dir');
  if (aboutDataDir && (!aboutDataDir.dataset.hydrated || aboutDataDir.dataset.hydrated !== 'true')) {
    aboutDataDir.textContent = info.dataDir;
  }

  // Note window: convert Ctrl+ labels/titles to ⌘ on macOS
  if (info.os === 'macos') {
    document.querySelectorAll('.shortcut, .note-ctx-shortcut').forEach((el) => {
      el.textContent = formatInAppShortcut(el.textContent);
    });
    document.querySelectorAll('[title*="Ctrl+"]').forEach((el) => {
      el.title = formatInAppShortcut(el.title);
    });
  }
}
