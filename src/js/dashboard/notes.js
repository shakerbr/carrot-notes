import { invoke, emit, state, escapeHtml } from './state.js';
import { showCustomConfirm } from './dialogs.js';
import { triggerSyncIfOnSave } from './sync.js';

function highlightSearchTerms(escapedText, terms) {
  if (!terms || terms.length === 0) return escapedText;
  const escapedPatterns = terms.map((t) => escapeHtml(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escapedPatterns.join('|')})`, 'gi');
  return escapedText.replace(regex, '<mark class="search-highlight">$1</mark>');
}

function formatNotePreview(content) {
  if (window.CarrotMarkdown) {
    const preview = window.CarrotMarkdown.plainTextPreview(content);
    if (preview) return preview.length > 280 ? preview.slice(0, 280) + '…' : preview;
  }
  return content.length > 280 ? content.slice(0, 280) + '…' : content;
}

export function renderNotesList() {
  const pinnedListEl = document.getElementById('pinned-notes-list');
  const recentListEl = document.getElementById('notes-list');
  const pinnedSection = document.getElementById('pinned-section');
  const recentSection = document.getElementById('recent-section');
  const emptyState = document.getElementById('empty-state');
  const searchEmptyState = document.getElementById('search-empty-state');
  const searchEmptySubtitle = document.getElementById('search-empty-subtitle');
  const statsBar = document.getElementById('notes-stats-bar');
  const toolbar = document.getElementById('notes-toolbar');
  const pinnedCountBadge = document.getElementById('pinned-count-badge');
  const recentCountBadge = document.getElementById('recent-count-badge');

  pinnedListEl.innerHTML = '';
  recentListEl.innerHTML = '';

  if (state.notes.length === 0) {
    pinnedSection.style.display = 'none';
    if (recentSection) recentSection.style.display = 'none';
    if (searchEmptyState) searchEmptyState.style.display = 'none';
    if (toolbar) toolbar.style.display = 'none';
    emptyState.style.display = 'flex';
    return;
  }

  emptyState.style.display = 'none';
  if (toolbar) toolbar.style.display = 'flex';

  const query = state.currentSearchQuery.trim();
  const terms = query ? query.toLowerCase().split(/\s+/).filter(Boolean) : [];
  const filteredNotes = terms.length > 0
    ? state.notes.filter((n) => {
        const haystack = `${n.title || 'Untitled Note'}\n${n.content || ''}`.toLowerCase();
        return terms.every((term) => haystack.includes(term));
      })
    : state.notes;

  if (statsBar) {
    const floatingCount = state.notes.filter((n) => n.isOpen).length;
    const pinnedTotal = state.notes.filter((n) => n.pinned).length;
    const pills = [];
    if (terms.length > 0) {
      pills.push(`<span class="notes-stat-pill accent">${filteredNotes.length} of ${state.notes.length} match${filteredNotes.length === 1 ? '' : 'es'}</span>`);
    } else {
      pills.push(`<span class="notes-stat-pill">${state.notes.length} ${state.notes.length === 1 ? 'note' : 'notes'}</span>`);
      if (floatingCount > 0) {
        pills.push(`<span class="notes-stat-pill accent">${floatingCount} floating</span>`);
      }
      if (pinnedTotal > 0) {
        pills.push(`<span class="notes-stat-pill">${pinnedTotal} pinned</span>`);
      }
    }
    statsBar.innerHTML = pills.join('');
    statsBar.style.display = 'flex';
  }

  if (filteredNotes.length === 0) {
    pinnedSection.style.display = 'none';
    if (recentSection) recentSection.style.display = 'none';
    if (searchEmptySubtitle) {
      searchEmptySubtitle.textContent = `No notes matching "${query}".`;
    }
    if (searchEmptyState) searchEmptyState.style.display = 'flex';
    return;
  }

  if (searchEmptyState) searchEmptyState.style.display = 'none';

  const pinnedNotes = filteredNotes.filter((n) => n.pinned);
  const recentNotes = filteredNotes.filter((n) => !n.pinned);
  const sortedPinned = [...pinnedNotes].reverse();
  const sortedRecent = [...recentNotes].reverse();

  if (pinnedCountBadge) pinnedCountBadge.textContent = String(sortedPinned.length);
  if (recentCountBadge) recentCountBadge.textContent = String(sortedRecent.length);

  pinnedSection.style.display = sortedPinned.length > 0 ? 'block' : 'none';
  if (recentSection) {
    recentSection.style.display = sortedRecent.length > 0 ? 'block' : 'none';
  }

  const renderNoteCard = (note, container) => {
    const previewCard = document.createElement('div');
    previewCard.className = 'note-card-preview';

    const colorObj = state.settings.colors.find((c) => c.id === note.theme) || { id: note.theme, isBuiltIn: true };
    let noteAreaClass = 'preview-note-area';
    let noteAreaStyle = '';
    if (colorObj.isBuiltIn) {
      const themeId = colorObj.id || 'theme-orange';
      previewCard.classList.add(themeId);
      noteAreaClass += ` ${themeId}`;
    } else {
      noteAreaStyle = `background-color:${colorObj.bg};color:${colorObj.text};`;
      previewCard.style.borderLeftColor = colorObj.dot || colorObj.bg;
    }

    const isOpen = note.isOpen || false;
    const rawPreview = note.content
      ? escapeHtml(formatNotePreview(note.content))
      : 'Empty note...';
    const textContent = note.content ? highlightSearchTerms(rawPreview, terms) : rawPreview;

    const statusHtml = `<span class="status-badge ${isOpen ? 'active' : 'archived'}">${isOpen ? 'Floating' : 'Archived'}</span>`;
    const tempHtml = note.isTemporary ? '<span class="status-badge" style="background:#ff7a00; color:white; margin-left:4px;">Temporary</span>' : '';
    const noteTitle = highlightSearchTerms(escapeHtml(note.title || 'Untitled Note'), terms);

    const isNotePinned = note.pinned || false;
    const pinIconHtml = `
      <button class="preview-action-btn no-drag pin-card-btn ${isNotePinned ? 'pinned' : ''}" data-action="pin" title="${isNotePinned ? 'Unpin Note' : 'Pin Note'}">
        <svg viewBox="0 0 24 24" width="13" height="13" fill="${isNotePinned ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.5">
          <line x1="12" y1="17" x2="12" y2="22"></line>
          <path d="M5 17h14v-1.76a2 2 0 0 0-.44-1.24l-2.78-3.55A2 2 0 0 1 15 9.21V5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v4.21a2 2 0 0 1-.78 1.24L5.44 14a2 2 0 0 0-.44 1.24V17z"></path>
        </svg>
      </button>
    `;

    previewCard.innerHTML = `
      <div class="preview-header">
        <div>
          ${statusHtml}
          ${tempHtml}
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
      <div class="${noteAreaClass}"${noteAreaStyle ? ` style="${noteAreaStyle}"` : ''}>
        <div class="preview-title" style="font-size: 11px; font-weight:700; opacity:0.8;">${noteTitle}</div>
        <div class="preview-body">${textContent}</div>
      </div>
      <div class="preview-footer">
        <button class="preview-action-btn no-drag" data-action="toggle-window" title="${isOpen ? 'Close Note Window' : 'Float Note'}">
          ${isOpen ? `
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="9" y1="9" x2="15" y2="15"></line>
              <line x1="15" y1="9" x2="9" y2="15"></line>
            </svg>
          ` : `
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
              <polyline points="9 11 12 14 22 4"></polyline>
              <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
            </svg>
          `}
        </button>
        <button class="preview-action-btn no-drag" data-action="duplicate" title="Duplicate Note">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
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

    previewCard.querySelector('[data-action="pin"]')?.addEventListener('click', (e) => togglePinStickyNote(e, note.id));
    previewCard.querySelector('[data-action="rename"]')?.addEventListener('click', (e) => renameStickyNoteInline(e, note.id));
    previewCard.querySelector('[data-action="toggle-window"]')?.addEventListener('click', (e) => toggleStickyWindowState(e, note.id));
    previewCard.querySelector('[data-action="duplicate"]')?.addEventListener('click', (e) => duplicateStickyNote(e, note.id));
    previewCard.querySelector('[data-action="delete"]')?.addEventListener('click', (e) => deleteStickyNote(e, note.id));

    previewCard.addEventListener('click', (e) => {
      if (e.target.closest('.no-drag') || e.target.closest('input') || e.target.closest('button')) {
        return;
      }
      openStickyWindow(note.id);
    });

    container.appendChild(previewCard);
  };

  sortedPinned.forEach((note) => renderNoteCard(note, pinnedListEl));
  sortedRecent.forEach((note) => renderNoteCard(note, recentListEl));
}

export function loadAllNotes(openPrevious = false) {
  const render = (jsonString) => {
    try {
      state.notes = JSON.parse(jsonString || '[]');
      renderNotesList();

      if (openPrevious) {
        state.notes.forEach((note) => {
          if (note.isOpen) {
            openStickyWindow(note.id, false);
          }
        });
      }
    } catch (e) {
      console.error(e);
    }
  };

  if (invoke) {
    invoke('load_notes')
      .then(render)
      .catch((err) => {
        console.error(err);
        render(localStorage.getItem('carrotnotes_notes'));
      });
  } else {
    render(localStorage.getItem('carrotnotes_notes'));
  }
}

export function persistNotes() {
  const notesJson = JSON.stringify(state.notes);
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
}

export function openStickyWindow(id) {
  const note = state.notes.find((n) => n.id === id);
  if (note) {
    note.isOpen = true;
    persistNotes();
    loadAllNotes(false);

    if (invoke) {
      invoke('open_note_window', {
        id: note.id,
        x: note.x ?? null,
        y: note.y ?? null,
        width: note.width || state.settings.defaultSize.width,
        height: note.height || state.settings.defaultSize.height,
        alwaysOnTop: note.alwaysOnTop || false,
      }).catch(console.error);
    }
  }
}

export function togglePinStickyNote(e, id) {
  if (e) e.stopPropagation();
  const note = state.notes.find((n) => n.id === id);
  if (note) {
    note.pinned = !note.pinned;
    persistNotes();
    loadAllNotes(false);
  }
}

export function createNewNote() {
  const defaultColor = state.settings.defaultColor || 'theme-orange';
  const noteId = 'note_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);

  let n = 1;
  while (state.notes.some((note) => note.title.trim().toLowerCase() === `note ${n}`)) {
    n++;
  }
  const defaultTitle = `Note ${n}`;

  const newNote = {
    id: noteId,
    title: defaultTitle,
    content: '',
    theme: defaultColor,
    rotation: (Math.random() * 3 - 1.5).toFixed(2),
    pinned: false,
    alwaysOnTop: false,
    isOpen: true,
    isTemporary: true,
    fontFamily: state.settings.defaultFont.family,
    fontSize: state.settings.defaultFont.size,
    width: state.settings.defaultSize.width,
    height: state.settings.defaultSize.height,
  };

  state.notes.push(newNote);
  persistNotes();
  openStickyWindow(noteId);
}

export function toggleStickyWindowState(e, id) {
  if (e) e.stopPropagation();
  const note = state.notes.find((n) => n.id === id);
  if (note) {
    note.isOpen = !note.isOpen;
    persistNotes();
    if (note.isOpen) {
      openStickyWindow(id);
    } else if (invoke) {
      invoke('close_note_window', { id }).catch(console.error);
    } else if (window.__TAURI__) {
      const win = window.__TAURI__.window.WebviewWindow.getByLabel(`note_${id}`);
      if (win) win.close();
    }
    loadAllNotes(false);
  }
}

function generateDuplicateTitle(sourceTitle) {
  const base = (sourceTitle || 'Untitled Note').replace(/\s*\(Copy(?:\s+\d+)?\)\s*$/i, '').trim() || 'Untitled Note';
  let candidate = `${base} (Copy)`;
  let n = 2;
  while (state.notes.some((note) => note.title.trim().toLowerCase() === candidate.toLowerCase())) {
    candidate = `${base} (Copy ${n})`;
    n++;
  }
  return candidate;
}

export function duplicateStickyNote(e, id) {
  if (e) e.stopPropagation();
  const source = state.notes.find((n) => n.id === id);
  if (!source) return;

  const noteId = 'note_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  const duplicate = {
    id: noteId,
    title: generateDuplicateTitle(source.title),
    content: source.content || '',
    theme: source.theme || state.settings.defaultColor || 'theme-orange',
    rotation: source.rotation || 0,
    pinned: false,
    alwaysOnTop: false,
    isOpen: false,
    isTemporary: false,
    readOnly: source.readOnly || false,
    fontFamily: source.fontFamily || state.settings.defaultFont.family,
    fontSize: source.fontSize || state.settings.defaultFont.size,
    width: source.width || state.settings.defaultSize.width,
    height: source.height || state.settings.defaultSize.height,
  };

  if (typeof source.x === 'number') duplicate.x = source.x + 24;
  if (typeof source.y === 'number') duplicate.y = source.y + 24;

  state.notes.push(duplicate);
  persistNotes();
  loadAllNotes(false);
}

export async function deleteStickyNote(e, id) {
  if (e) e.stopPropagation();
  if (await showCustomConfirm('Delete this sticky note permanently?', 'Delete Note')) {
    state.notes = state.notes.filter((n) => n.id !== id);
    persistNotes();

    if (invoke) {
      invoke('close_note_window', { id }).catch(console.error);
    } else if (window.__TAURI__) {
      const win = window.__TAURI__.window.WebviewWindow.getByLabel(`note_${id}`);
      if (win) win.close();
    }

    loadAllNotes(false);
  }
}

export function renameStickyNoteInline(e, id) {
  if (e) e.stopPropagation();
  const card = e.currentTarget.closest('.note-card-preview');
  const titleEl = card.querySelector('.preview-title');
  const oldTitle = titleEl.innerText;

  const input = document.createElement('input');
  input.type = 'text';
  input.value = oldTitle;
  input.className = 'inline-rename-input';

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
        emit('notes-changed');
      }
    }
    loadAllNotes(false);
  };

  input.addEventListener('keydown', (evt) => {
    if (evt.key === 'Enter') {
      finishRename();
    } else if (evt.key === 'Escape') {
      loadAllNotes(false);
    }
  });

  input.addEventListener('blur', finishRename);
  input.addEventListener('click', (evt) => evt.stopPropagation());
}

export function initNotesSearch(switchTabFn) {
  const input = document.getElementById('notes-search-input');
  const clearBtn = document.getElementById('notes-search-clear');
  const emptyClearBtn = document.getElementById('search-empty-clear-btn');
  if (!input) return;

  if (navigator.platform && /mac/i.test(navigator.platform)) {
    input.placeholder = 'Search notes… (⌘F)';
  }

  const clearSearch = () => {
    state.currentSearchQuery = '';
    input.value = '';
    if (clearBtn) clearBtn.style.display = 'none';
    renderNotesList();
    input.focus();
  };

  input.addEventListener('input', () => {
    state.currentSearchQuery = input.value;
    if (clearBtn) clearBtn.style.display = state.currentSearchQuery.length > 0 ? 'inline-flex' : 'none';
    renderNotesList();
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.currentSearchQuery) {
      e.preventDefault();
      clearSearch();
    }
  });

  clearBtn?.addEventListener('click', clearSearch);
  emptyClearBtn?.addEventListener('click', clearSearch);

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      if (!document.getElementById('tab-notes')?.classList.contains('active')) {
        switchTabFn('tab-notes');
      }
      input.focus();
      input.select();
    }
  });
}
