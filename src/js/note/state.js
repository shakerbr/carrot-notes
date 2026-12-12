export const invoke = window.__TAURI__ ? window.__TAURI__.core.invoke : null;
export const listen = window.__TAURI__ ? window.__TAURI__.event.listen : null;
export const emit = window.__TAURI__ ? window.__TAURI__.event.emit : null;
export const getCurrentWindow = window.__TAURI__ ? window.__TAURI__.window.getCurrentWindow : null;

export const appWindow = getCurrentWindow ? getCurrentWindow() : null;

const urlParams = new URLSearchParams(window.location.search);
let resolvedNoteId = urlParams.get('id');
if (!resolvedNoteId && appWindow?.label?.startsWith('note_')) {
  resolvedNoteId = appWindow.label.slice('note_'.length);
}

export const state = {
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
    defaultFont: { family: 'Caveat', size: '20px' },
    defaultColor: 'theme-orange',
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
      { id: 'theme-orange', name: 'Carrot Orange', bg: '#FFF2E6', text: '#5C2D00', dot: '#FF9E42', isBuiltIn: true, enabled: true },
      { id: 'theme-yellow', name: 'Soft Yellow', bg: '#FFFDE6', text: '#4A4000', dot: '#E6D33C', isBuiltIn: true, enabled: true },
      { id: 'theme-green', name: 'Mint Green', bg: '#EAFDF5', text: '#034A2E', dot: '#3CD69E', isBuiltIn: true, enabled: true },
      { id: 'theme-blue', name: 'Ice Blue', bg: '#EAF9FF', text: '#003F5C', dot: '#3CB8E6', isBuiltIn: true, enabled: true },
      { id: 'theme-lavender', name: 'Lavender Purple', bg: '#F9EFFF', text: '#38006E', dot: '#B069F5', isBuiltIn: true, enabled: true },
      { id: 'theme-dark', name: 'Clean Dark Gray', bg: '#2D2D35', text: '#E2E2EA', dot: '#5C5C6B', isBuiltIn: true, enabled: true },
    ],
  },
};

export function isReadOnly() {
  return state.settings.readOnlyMode || state.isLocked;
}

export function isEditorFocused() {
  return !!(state.noteEditor && state.noteEditor.isFocused);
}

export function getEditorContent() {
  if (state.noteEditor) {
    try {
      return state.noteEditor.getMarkdown() || '';
    } catch (_) {
      return state.noteData?.content || '';
    }
  }
  return state.noteData?.content || '';
}

export function markUnsavedChanges() {
  document.getElementById('save-btn')?.classList.add('unsaved');
  document.getElementById('more-btn')?.classList.add('unsaved');
}

export function clearUnsavedChanges() {
  document.getElementById('save-btn')?.classList.remove('unsaved');
  document.getElementById('more-btn')?.classList.remove('unsaved');
}

export function triggerSyncIfOnSave(notesJson) {
  const s = state.settings;
  if (s.localSync && s.localSync.enabled && s.localSync.mode === 'on_save') {
    if (invoke) {
      invoke('sync_to_local_directory', { dirPath: s.localSync.dir, notesJson })
        .catch(console.error);
    }
  }
  if (s.cloudSync && s.cloudSync.enabled && s.cloudSync.mode === 'on_save') {
    if (invoke) {
      invoke('sync_notes_to_cloud', {
        endpoint: s.cloudSync.endpoint,
        token: s.cloudSync.token,
        notesJson,
      }).catch(console.error);
    }
  }
}

// Read the latest notes from disk so saves never resurrect stale webview copies
export async function loadLatestNotes() {
  if (invoke) {
    try {
      const notesJson = await invoke('load_notes');
      return JSON.parse(notesJson || '[]');
    } catch (e) {
      console.error(e);
    }
  }
  try {
    return JSON.parse(localStorage.getItem('carrotnotes_notes') || '[]');
  } catch (_) {
    return state.notes;
  }
}

export function persistNoteGeometry() {
  if (!state.noteData) return;
  loadLatestNotes().then((latestNotes) => {
    const idx = latestNotes.findIndex((n) => n.id === state.noteId);
    if (idx === -1 || !state.noteData) return;

    latestNotes[idx] = {
      ...latestNotes[idx],
      x: state.noteData.x,
      y: state.noteData.y,
      width: state.noteData.width,
      height: state.noteData.height,
    };

    const notesJson = JSON.stringify(latestNotes);
    localStorage.setItem('carrotnotes_notes', notesJson);

    if (invoke) {
      invoke('save_notes', { notesJson })
        .then(() => {
          if (emit) {
            emit('notes-changed');
          }
        })
        .catch(console.error);
    }
  });
}

export function persistNotes() {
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
    localStorage.setItem('carrotnotes_notes', notesJson);

    triggerSyncIfOnSave(notesJson);

    if (invoke) {
      invoke('save_notes', { notesJson })
        .then(() => {
          if (emit) {
            emit('notes-changed');
          }
        })
        .catch(console.error);
    }
  });
}

export function saveNoteManual() {
  if (!state.noteData) return;
  clearTimeout(state.typingTimer);
  state.noteData.content = getEditorContent();
  persistNotes();
  clearUnsavedChanges();
}

export function scheduleAutosave() {
  markUnsavedChanges();
  clearTimeout(state.typingTimer);
  state.typingTimer = setTimeout(() => {
    if (state.noteData) {
      state.noteData.content = getEditorContent();
    }
    persistNotes();
    clearUnsavedChanges();
  }, (state.settings.autosaveInterval || 5) * 1000);
}

export function syncEditorContent() {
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
