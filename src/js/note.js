import { setupWindowResizeHandles } from './shared/window-resize.js';
import { applyPlatformLabelsToDOM, hydratePlatformInfo } from './shared/platform.js';
import {
  invoke,
  listen,
  appWindow,
  state,
  isReadOnly,
  getEditorContent,
  persistNotes,
  persistNoteGeometry,
  markUnsavedChanges,
  clearUnsavedChanges,
  saveNoteManual,
  scheduleAutosave,
  syncEditorContent,
} from './note/state.js';
import {
  applyEditorTypography,
  buildColorDropdownMenu,
  buildFontDropdownMenu,
  applyColor,
  applyFontFamily,
  applyFontSize,
} from './note/theme.js';
import { formatDoc, updateFormatStates } from './note/formatting.js';
import { openNoteFindBar, initNoteFindBar } from './note/find.js';
import { setupDropdowns, initCarrotMenu } from './note/carrot-menu.js';
import { initTagsAndReminders, refreshTagsUI, refreshReminderUI } from './note/tags-reminders.js';
import { initNoteContextMenu } from './note/context-menu.js';

function updateTemporaryIndicator() {
  const editTitleBtn = document.getElementById('edit-title-btn');
  if (!editTitleBtn || !state.noteData) return;
  const isTemp = !!state.noteData.isTemporary;
  editTitleBtn.classList.toggle('temp-note-indicator', isTemp);
  editTitleBtn.title = isTemp ? 'Temporary note — excluded from sync' : 'Rename Note';
}

function setEditorEditable(editable) {
  if (!state.noteEditor) return;
  state.noteEditor.setEditable(editable);
}

function updateAlwaysOnTopUI() {
  const alwaysTopBtn = document.getElementById('always-top-btn');
  if (!alwaysTopBtn) return;
  alwaysTopBtn.classList.toggle('active', !!state.isAlwaysOnTop);
}

function updateReadOnlyUI() {
  const readOnlyActive = isReadOnly();
  const noteTitleInput = document.getElementById('note-title-input');
  const lockBtn = document.getElementById('lock-btn');

  if (readOnlyActive) {
    setEditorEditable(false);
    if (noteTitleInput) noteTitleInput.disabled = true;
    lockBtn?.classList.add('active');

    document.getElementById('font-dropdown-btn')?.classList.add('controls-disabled');
    document.getElementById('color-dropdown-btn')?.classList.add('controls-disabled');
    document.getElementById('format-dropdown-btn')?.classList.add('controls-disabled');
    document.getElementById('save-btn')?.classList.add('controls-disabled');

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
    lockBtn?.classList.remove('active');

    document.getElementById('font-dropdown-btn')?.classList.remove('controls-disabled');
    document.getElementById('color-dropdown-btn')?.classList.remove('controls-disabled');
    document.getElementById('format-dropdown-btn')?.classList.remove('controls-disabled');
    document.getElementById('save-btn')?.classList.remove('controls-disabled');

    if (lockBtn) {
      lockBtn.innerHTML = `
        <svg id="lock-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
          <path d="M7 11V7a5 5 0 0 1 9.9-1"></path>
        </svg>
      `;
    }
  }
  updateFormatStates();
}

function onEditorDocChanged() {
  if (isReadOnly() || !state.noteData) return;
  state.noteData.content = getEditorContent();
  if (state.settings.autosave) {
    scheduleAutosave();
  } else {
    markUnsavedChanges();
  }
}

function initWysiwygEditor(initialContent) {
  const editorHostEl = document.getElementById('editor-host');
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
    Editor, StarterKit, Underline, Highlight, TaskList, TaskItem, Placeholder, Markdown,
    CarrotShortcuts, CarrotInputRules, CarrotSearchHighlight, BulletListNoInput, OrderedListNoInput,
  } = window.CarrotEditor;

  state.noteEditor = new Editor({
    element: editorHostEl,
    content: initialContent || '',
    contentType: 'markdown',
    editable: true,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        bulletList: false,
        orderedList: false,
      }),
      BulletListNoInput,
      OrderedListNoInput,
      Underline,
      Highlight.configure({ multicolor: false }),
      CarrotSearchHighlight,
      TaskList.configure({
        HTMLAttributes: { class: 'carrot-task-list', 'data-type': 'taskList' },
      }),
      TaskItem.configure({
        nested: true,
        HTMLAttributes: { class: 'carrot-task-item', 'data-type': 'taskItem' },
      }),
      Placeholder.configure({
        placeholder: 'Type thoughts here...',
      }),
      Markdown,
      CarrotInputRules,
      CarrotShortcuts,
    ],
    editorProps: {
      attributes: {
        class: 'tiptap',
      },
    },
    onUpdate: () => onEditorDocChanged(),
    onSelectionUpdate: () => updateFormatStates(),
    onFocus: () => updateFormatStates(),
    onBlur: () => updateFormatStates(),
    onTransaction: () => updateFormatStates(),
  });

  applyEditorTypography();
}

async function loadSettings() {
  if (invoke) {
    try {
      const sJson = await invoke('load_settings');
      const loaded = JSON.parse(sJson);
      state.settings = { ...state.settings, ...loaded };
    } catch (e) {
      console.error('Failed to load settings:', e);
    }
  }

  if (state.noteData) {
    buildFontDropdownMenu();
    applyFontFamily(state.noteData.fontFamily || state.settings.defaultFont.family);
    applyFontSize(state.noteData.fontSize || state.settings.defaultFont.size);
    applyEditorTypography();

    buildColorDropdownMenu();
    applyColor(state.noteData.theme || state.settings.defaultColor || 'theme-orange');
  }
}

// Expose applyColor hook used by scripts/capture-media.mjs demo stage
window.applyColor = applyColor;
window.formatDoc = formatDoc;
window.saveNoteManual = saveNoteManual;

async function initNoteWindow() {
  applyPlatformLabelsToDOM();
  hydratePlatformInfo(invoke).then(() => applyPlatformLabelsToDOM());
  const noteCardEl = document.getElementById('note-card');
  const noteTitleDisplay = document.getElementById('note-title-display');
  const noteTitleInput = document.getElementById('note-title-input');
  const editTitleBtn = document.getElementById('edit-title-btn');
  const cancelTitleBtn = document.getElementById('cancel-title-btn');

  // Window drag & resize handles
  if (appWindow) {
    const dragHeader = document.getElementById('drag-header');
    dragHeader?.addEventListener('mousedown', (e) => {
      if (!e.target.closest('.no-drag')) {
        state.isWindowDragging = true;
        const sel = window.getSelection();
        if (sel) sel.removeAllRanges();
        appWindow.startDragging();
      }
    });
    document.addEventListener('mouseup', () => {
      state.isWindowDragging = false;
    });
    setupWindowResizeHandles(appWindow);
  }

  // Toolbar controls
  document.getElementById('always-top-btn')?.addEventListener('click', () => {
    state.isAlwaysOnTop = !state.isAlwaysOnTop;
    if (state.noteData) state.noteData.alwaysOnTop = state.isAlwaysOnTop;
    updateAlwaysOnTopUI();
    if (appWindow && invoke) {
      invoke('set_always_on_top', { alwaysOnTop: state.isAlwaysOnTop, noteId: state.noteId }).catch(console.error);
    }
    persistNotes();
  });

  document.getElementById('lock-btn')?.addEventListener('click', () => {
    state.isLocked = !state.isLocked;
    if (state.noteData) state.noteData.readOnly = state.isLocked;
    updateReadOnlyUI();
    persistNotes();
  });

  document.getElementById('save-btn')?.addEventListener('click', () => {
    if (isReadOnly()) return;
    saveNoteManual();
  });

  document.getElementById('close-btn')?.addEventListener('click', () => {
    if (appWindow) appWindow.close();
  });

  // Global keyboard shortcuts inside note window (Ctrl+F, Ctrl+S, Ctrl+W)
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      openNoteFindBar();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'w') {
      e.preventDefault();
      if (appWindow) appWindow.close();
      return;
    }
    if (isReadOnly()) return;
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveNoteManual();
    }
  });

  initCarrotMenu();
  initNoteFindBar();
  initTagsAndReminders();
  initNoteContextMenu();

  await loadSettings();

  const savedNotesJson = localStorage.getItem('carrotnotes_notes') || '[]';
  try {
    state.notes = JSON.parse(savedNotesJson);
  } catch (e) {
    console.error(e);
  }

  state.noteData = state.notes.find((n) => n.id === state.noteId);
  if (!state.noteData) {
    let n = 1;
    while (state.notes.some((note) => note.title.trim().toLowerCase() === `note ${n}`)) {
      n++;
    }
    state.noteData = {
      id: state.noteId,
      title: `Note ${n}`,
      content: '',
      theme: state.settings.defaultColor || 'theme-orange',
      rotation: 0,
      pinned: false,
      alwaysOnTop: false,
      isOpen: true,
      isTemporary: true,
    };
    state.notes.push(state.noteData);
  }

  if (state.noteData.isTemporary === undefined) state.noteData.isTemporary = false;
  if (!state.noteData.title) {
    let n = 1;
    while (state.notes.some((note) => note.title.trim().toLowerCase() === `note ${n}`)) {
      n++;
    }
    state.noteData.title = `Note ${n}`;
  }
  if (!state.noteData.fontFamily) state.noteData.fontFamily = state.settings.defaultFont.family;
  if (!state.noteData.fontSize) state.noteData.fontSize = state.settings.defaultFont.size;

  // Title rename controls
  let isCancellingTitleEdit = false;
  noteTitleDisplay.innerText = state.noteData.title;
  noteTitleInput.value = state.noteData.title;
  updateTemporaryIndicator();

  editTitleBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (isReadOnly()) return;
    noteTitleDisplay.style.display = 'none';
    editTitleBtn.style.display = 'none';
    noteTitleInput.style.display = 'inline-block';
    if (cancelTitleBtn) cancelTitleBtn.style.display = 'inline-flex';
    noteTitleInput.focus();
    noteTitleInput.select();
  });

  const cancelTitleEdit = () => {
    isCancellingTitleEdit = true;
    noteTitleInput.value = state.noteData.title;
    noteTitleInput.blur();
    noteTitleInput.style.display = 'none';
    if (cancelTitleBtn) cancelTitleBtn.style.display = 'none';
    noteTitleDisplay.style.display = 'inline-block';
    editTitleBtn.style.display = 'inline-flex';
    updateTemporaryIndicator();
    isCancellingTitleEdit = false;
  };

  if (cancelTitleBtn) {
    cancelTitleBtn.addEventListener('mousedown', () => {
      isCancellingTitleEdit = true;
    });
    cancelTitleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      cancelTitleEdit();
    });
  }

  const saveTitleEdit = () => {
    if (isCancellingTitleEdit) return;
    const newTitle = noteTitleInput.value.trim() || 'Untitled Note';
    state.noteData.title = newTitle;
    state.noteData.isTemporary = false;
    state.noteData.content = getEditorContent();
    noteTitleDisplay.innerText = newTitle;
    noteTitleInput.value = newTitle;

    noteTitleInput.style.display = 'none';
    if (cancelTitleBtn) cancelTitleBtn.style.display = 'none';
    noteTitleDisplay.style.display = 'inline-block';
    editTitleBtn.style.display = 'inline-flex';
    updateTemporaryIndicator();

    clearTimeout(state.typingTimer);
    persistNotes();
    clearUnsavedChanges();
  };

  noteTitleInput.addEventListener('blur', () => {
    if (!isCancellingTitleEdit) saveTitleEdit();
  });
  noteTitleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveTitleEdit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelTitleEdit();
    }
  });

  initWysiwygEditor(state.noteData.content || '');
  applyColor(state.noteData.theme || 'theme-orange');
  buildFontDropdownMenu();
  applyFontFamily(state.noteData.fontFamily);
  applyFontSize(state.noteData.fontSize);

  state.isLocked = state.settings.defaultReadOnly ? true : (state.noteData.readOnly || false);
  updateReadOnlyUI();

  state.isAlwaysOnTop = state.noteData.alwaysOnTop || false;
  updateAlwaysOnTopUI();

  buildColorDropdownMenu();
  setupDropdowns();
  refreshTagsUI();
  refreshReminderUI();

  if (listen) {
    listen('notes-changed', () => {
      const savedNotes = JSON.parse(localStorage.getItem('carrotnotes_notes') || '[]');
      const updatedNote = savedNotes.find((n) => n.id === state.noteId);
      if (updatedNote && state.noteData) {
        if (noteTitleInput.style.display === 'none' && updatedNote.title !== state.noteData.title) {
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
            invoke('set_always_on_top', { alwaysOnTop: state.isAlwaysOnTop, noteId: state.noteId }).catch(console.error);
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
        const incomingTags = Array.isArray(updatedNote.tags) ? updatedNote.tags : [];
        const currentTags = Array.isArray(state.noteData.tags) ? state.noteData.tags : [];
        if (JSON.stringify(incomingTags) !== JSON.stringify(currentTags)) {
          state.noteData.tags = incomingTags;
          refreshTagsUI();
        }
        if (
          JSON.stringify(updatedNote.reminders || null) !== JSON.stringify(state.noteData.reminders || null) ||
          updatedNote.reminderAt !== state.noteData.reminderAt ||
          updatedNote.reminderFired !== state.noteData.reminderFired
        ) {
          state.noteData.reminders = Array.isArray(updatedNote.reminders) ? updatedNote.reminders : undefined;
          state.noteData.reminderAt = updatedNote.reminderAt ?? null;
          state.noteData.reminderFired = Boolean(updatedNote.reminderFired);
          refreshReminderUI();
        }
      }
    });

    listen('settings-changed', () => loadSettings());
  }

  // Responsive resize collapsing
  const handleResize = () => {
    const width = window.innerWidth;
    const headerControls = document.querySelector('.header-controls');
    const subToolbar = document.getElementById('sub-toolbar');
    const actionsList = document.getElementById('actions-list');
    const moreBtnEl = document.getElementById('more-btn');

    noteCardEl.classList.toggle('very-narrow-layout', width < 220);
    noteCardEl.classList.toggle('tiny-layout', width < 160);

    if (width < 300) {
      noteCardEl.classList.add('narrow-layout');
      if (actionsList && actionsList.parentElement !== subToolbar) {
        subToolbar.appendChild(actionsList);
      }
    } else {
      noteCardEl.classList.remove('narrow-layout');
      subToolbar.classList.remove('show');
      if (actionsList && actionsList.parentElement !== headerControls) {
        headerControls.insertBefore(actionsList, moreBtnEl);
      }
    }
  };

  window.addEventListener('resize', handleResize);
  setTimeout(handleResize, 100);

  const moreBtn = document.getElementById('more-btn');
  const subToolbar = document.getElementById('sub-toolbar');
  moreBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    subToolbar?.classList.toggle('show');
  });

  if (appWindow) {
    let saveTimer;
    const geometryReadyAt = Date.now() + 500;
    const savePositionSize = async () => {
      if (Date.now() < geometryReadyAt) return;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(async () => {
        if (typeof appWindow.isVisible === 'function' && !(await appWindow.isVisible())) {
          return;
        }
        const pos = await appWindow.outerPosition();
        const size = await appWindow.innerSize();
        const scale = (typeof appWindow.scaleFactor === 'function')
          ? (await appWindow.scaleFactor()) || 1
          : 1;
        state.noteData.x = Math.round(pos.x / scale);
        state.noteData.y = Math.round(pos.y / scale);
        state.noteData.width = Math.round(size.width / scale);
        state.noteData.height = Math.round(size.height / scale);
        persistNoteGeometry();
      }, 300);
    };
    appWindow.onResized(savePositionSize);
    appWindow.onMoved(savePositionSize);
  }

  if (state.noteEditor) {
    state.noteEditor.view.dom.addEventListener('focus', updateFormatStates);
    state.noteEditor.view.dom.addEventListener('blur', updateFormatStates);
  }

  updateFormatStates();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initNoteWindow);
} else {
  initNoteWindow();
}
