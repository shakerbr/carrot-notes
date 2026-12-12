import { invoke, emit, state, escapeHtml } from './state.js';
import { showCustomConfirm } from './dialogs.js';
import { triggerSyncIfOnSave } from './sync.js';

const cardImageCache = new Map();

function highlightSearchTerms(escapedText, terms) {
  if (!terms || terms.length === 0) return escapedText;
  const escapedPatterns = terms.map((t) => escapeHtml(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escapedPatterns.join('|')})`, 'gi');
  return escapedText.replace(regex, '<mark class="search-highlight">$1</mark>');
}

function highlightSearchTermsInElement(rootEl, terms) {
  if (!rootEl || !terms || terms.length === 0) return;
  const escapedPatterns = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escapedPatterns.join('|')})`, 'gi');
  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  let node;
  while ((node = walker.nextNode())) {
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
        const mark = document.createElement('mark');
        mark.className = 'search-highlight';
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
  const family = (note && note.fontFamily) || state.settings?.defaultFont?.family || 'Caveat';
  if (family === 'Caveat') {
    el.style.fontFamily = 'var(--font-hand)';
    el.style.fontSize = '16px';
    el.style.lineHeight = '1.38';
  } else if (family === 'Inter') {
    el.style.fontFamily = 'var(--font-ui)';
    el.style.fontSize = '13px';
    el.style.lineHeight = '1.45';
  } else if (family === 'Roboto') {
    el.style.fontFamily = "'Roboto', sans-serif";
    el.style.fontSize = '13px';
    el.style.lineHeight = '1.45';
  } else if (family === 'Courier Prime') {
    el.style.fontFamily = "'Courier Prime', monospace";
    el.style.fontSize = '12.5px';
    el.style.lineHeight = '1.45';
  } else {
    el.style.fontFamily = `'${family.replace(/'/g, "\\'")}', sans-serif`;
    el.style.fontSize = '13px';
    el.style.lineHeight = '1.45';
  }
}

function renderCardBodyHtml(content) {
  if (!content || !content.trim()) {
    return '<span class="preview-empty-text">Empty note...</span>';
  }
  if (window.CarrotMarkdown && typeof window.CarrotMarkdown.renderCardPreviewHtml === 'function') {
    const html = window.CarrotMarkdown.renderCardPreviewHtml(content);
    if (html) return html;
  }
  return escapeHtml(content).replace(/\r?\n/g, '<br>');
}

function hydrateCardImages(cardEl, noteId) {
  if (!invoke || !cardEl || !noteId) return;
  const imgs = cardEl.querySelectorAll('img[data-carrot-img]');
  imgs.forEach((img) => {
    const rawRef = img.getAttribute('data-carrot-img') || '';
    const filename = rawRef.replace(/^(\.\/)?images\//, '').trim();
    if (!filename) {
      img.remove();
      return;
    }
    const cacheKey = `${noteId}:${filename}`;
    if (cardImageCache.has(cacheKey)) {
      img.src = cardImageCache.get(cacheKey);
      img.classList.remove('pending');
      return;
    }
    invoke('read_note_attachment', { noteId, filename })
      .then((dataUrl) => {
        if (typeof dataUrl === 'string' && dataUrl.startsWith('data:')) {
          cardImageCache.set(cacheKey, dataUrl);
          img.src = dataUrl;
          img.classList.remove('pending');
        } else {
          img.remove();
        }
      })
      .catch(() => {
        img.remove();
      });
  });
}

function formatShortReminder(ts) {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return timeStr;
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${timeStr}`;
}

function renderTagFilterBar() {
  const bar = document.getElementById('notes-tag-filter-bar');
  if (!bar) return;

  const tagCounts = new Map();
  for (const n of state.notes) {
    if (Boolean(n.archived) !== Boolean(state.showArchived)) continue;
    if (!Array.isArray(n.tags)) continue;
    for (const raw of n.tags) {
      const t = String(raw || '').trim().toLowerCase();
      if (!t) continue;
      tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    }
  }

  if (tagCounts.size === 0) {
    state.activeTagFilter = null;
    bar.style.display = 'none';
    bar.innerHTML = '';
    return;
  }

  if (state.activeTagFilter && !tagCounts.has(state.activeTagFilter)) {
    state.activeTagFilter = null;
  }

  const sortedTags = Array.from(tagCounts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  bar.innerHTML = '';

  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = `tag-filter-pill${state.activeTagFilter === null ? ' active' : ''}`;
  allBtn.textContent = 'All';
  allBtn.addEventListener('click', () => {
    state.activeTagFilter = null;
    renderNotesList();
  });
  bar.appendChild(allBtn);

  for (const [tag, count] of sortedTags) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `tag-filter-pill${state.activeTagFilter === tag ? ' active' : ''}`;
    btn.textContent = `#${tag}`;
    btn.title = `${count} note${count === 1 ? '' : 's'}`;
    btn.addEventListener('click', () => {
      state.activeTagFilter = state.activeTagFilter === tag ? null : tag;
      renderNotesList();
    });
    bar.appendChild(btn);
  }

  bar.style.display = 'flex';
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

  renderTagFilterBar();

  const query = state.currentSearchQuery.trim();
  const terms = query ? query.toLowerCase().split(/\s+/).filter(Boolean) : [];
  const activeTag = state.activeTagFilter;
  const archivedCount = state.notes.filter((n) => !!n.archived).length;
  if (state.showArchived && archivedCount === 0) {
    state.showArchived = false;
  }
  const viewNotes = state.showArchived
    ? state.notes.filter((n) => !!n.archived)
    : state.notes.filter((n) => !n.archived);
  const isFiltered = terms.length > 0 || activeTag !== null;

  const filteredNotes = isFiltered
    ? viewNotes.filter((n) => {
        if (activeTag) {
          const noteTags = Array.isArray(n.tags)
            ? n.tags.map((t) => String(t).trim().toLowerCase())
            : [];
          if (!noteTags.includes(activeTag)) return false;
        }
        if (terms.length > 0) {
          const tagsText = Array.isArray(n.tags) ? n.tags.map((t) => `#${t}`).join(' ') : '';
          const haystack = `${n.title || 'Untitled Note'}\n${n.content || ''}\n${tagsText}`.toLowerCase();
          return terms.every((term) => haystack.includes(term));
        }
        return true;
      })
    : viewNotes;

  if (statsBar) {
    const floatingCount = viewNotes.filter((n) => n.isOpen).length;
    const pinnedTotal = viewNotes.filter((n) => n.pinned).length;
    const pills = [];
    const archiveIconSvg = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="21 8 21 21 3 21 3 8"></polyline><rect x="1" y="3" width="22" height="5"></rect><line x1="10" y1="12" x2="14" y2="12"></line></svg>';
    if (state.showArchived) {
      pills.push(`<span class="notes-stat-pill">${filteredNotes.length} archived</span>`);
      pills.push(`<button type="button" id="archive-filter-pill" class="archive-view-btn active" title="Return to active notes">← Active (${state.notes.length - archivedCount})</button>`);
    } else if (isFiltered) {
      pills.push(`<span class="notes-stat-pill accent">${filteredNotes.length} of ${viewNotes.length} match${filteredNotes.length === 1 ? '' : 'es'}</span>`);
    } else {
      pills.push(`<span class="notes-stat-pill">${viewNotes.length} ${viewNotes.length === 1 ? 'note' : 'notes'}</span>`);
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
    statsBar.innerHTML = pills.join('');
    statsBar.style.display = 'flex';
    document.getElementById('archive-filter-pill')?.addEventListener('click', () => {
      state.showArchived = !state.showArchived;
      state.activeTagFilter = null;
      renderNotesList();
    });
  }

  if (filteredNotes.length === 0) {
    pinnedSection.style.display = 'none';
    if (recentSection) recentSection.style.display = 'none';
    if (searchEmptySubtitle) {
      if (activeTag && query) {
        searchEmptySubtitle.textContent = `No notes in #${activeTag} matching "${query}".`;
      } else if (activeTag) {
        searchEmptySubtitle.textContent = `No notes tagged #${activeTag}.`;
      } else if (query) {
        searchEmptySubtitle.textContent = `No notes matching "${query}".`;
      } else if (!state.showArchived && archivedCount > 0) {
        searchEmptySubtitle.textContent = `All ${archivedCount} note${archivedCount === 1 ? ' is' : 's are'} archived. Click "${archivedCount} archived" above to view them.`;
      } else {
        searchEmptySubtitle.textContent = 'No notes to display.';
      }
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
    const textContent = renderCardBodyHtml(note.content);

    const statusLabel = note.archived ? 'Archived' : (isOpen ? 'Floating' : 'Saved');
    const statusClass = note.archived ? 'archived' : (isOpen ? 'active' : 'archived');
    const statusHtml = `<span class="status-badge ${statusClass}">${statusLabel}</span>`;
    const tempHtml = note.isTemporary ? '<span class="status-badge" style="background:#ff7a00; color:white; margin-left:4px;">Temporary</span>' : '';
    let reminderHtml = '';
    const remList = Array.isArray(note.reminders)
      ? note.reminders.filter((r) => r && typeof r.at === 'number').sort((a, b) => a.at - b.at)
      : (typeof note.reminderAt === 'number'
          ? [{ id: 'rem_legacy', at: note.reminderAt, fired: Boolean(note.reminderFired) }]
          : []);
    if (remList.length > 0) {
      const now = Date.now();
      const upcoming = remList.find((r) => !r.fired && r.at > now);
      const primary = upcoming || remList[remList.length - 1];
      const isOverdue = !upcoming && (Boolean(primary.fired) || primary.at <= now);
      const label = formatShortReminder(primary.at);
      const extraCount = remList.length > 1 ? ` +${remList.length - 1}` : '';
      const clearBtnHtml = isOverdue
        ? `<button type="button" class="reminder-badge-clear no-drag" data-action="clear-reminder" title="Clear outdated reminder${remList.length > 1 ? 's' : ''}" aria-label="Clear outdated reminder"><svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>`
        : '';
      reminderHtml = `<span class="status-badge reminder${isOverdue ? ' overdue' : ''}" title="${isOverdue ? 'Outdated reminder' : 'Reminder'}: ${escapeHtml(label)}${extraCount}"><svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg><span class="reminder-badge-text">${escapeHtml(label)}${escapeHtml(extraCount)}</span>${clearBtnHtml}</span>`;
    }
    const noteTitle = highlightSearchTerms(escapeHtml(note.title || 'Untitled Note'), terms);

    const noteTags = Array.isArray(note.tags) ? note.tags.filter(Boolean) : [];
    const tagsHtml = noteTags.length > 0
      ? `<div class="preview-tags-row">${noteTags.slice(0, 3).map((t) => `<span class="preview-tag-pill">#${escapeHtml(t)}</span>`).join('')}${noteTags.length > 3 ? `<span class="preview-tag-pill more">+${noteTags.length - 3}</span>` : ''}</div>`
      : '';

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
      <div class="${noteAreaClass}"${noteAreaStyle ? ` style="${noteAreaStyle}"` : ''}>
        <div class="preview-title" style="font-size: 11px; font-weight:700; opacity:0.8;">${noteTitle}</div>
        <div class="preview-body">${textContent}</div>
        ${tagsHtml}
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
        <button class="preview-action-btn no-drag ${note.archived ? 'archived-active' : ''}" data-action="archive" title="${note.archived ? 'Unarchive Note' : 'Archive Note'}">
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
    const previewBodyEl = previewCard.querySelector('.preview-body');
    if (previewBodyEl) {
      applyCardTypography(previewBodyEl, note);
      if (terms.length > 0 && note.content) {
        highlightSearchTermsInElement(previewBodyEl, terms);
      }
      hydrateCardImages(previewBodyEl, note.id);
      requestAnimationFrame(() => {
        if (previewBodyEl.scrollHeight > previewBodyEl.clientHeight + 2) {
          previewBodyEl.classList.add('is-overflowing');
        }
      });
    }
    previewCard.querySelector('[data-action="clear-reminder"]')?.addEventListener('click', (e) => clearNoteReminder(e, note.id));
    previewCard.querySelector('[data-action="pin"]')?.addEventListener('click', (e) => togglePinStickyNote(e, note.id));
    previewCard.querySelector('[data-action="rename"]')?.addEventListener('click', (e) => renameStickyNoteInline(e, note.id));
    previewCard.querySelector('[data-action="toggle-window"]')?.addEventListener('click', (e) => toggleStickyWindowState(e, note.id));
    previewCard.querySelector('[data-action="duplicate"]')?.addEventListener('click', (e) => duplicateStickyNote(e, note.id));
    previewCard.querySelector('[data-action="archive"]')?.addEventListener('click', (e) => toggleArchiveStickyNote(e, note.id));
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
        const trayMode = state.settings.startInTrayMode || 'both';
        const suppressOnTrayStart = Boolean(
          state.settings.startInTray && (trayMode === 'notes' || trayMode === 'both')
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

export function toggleArchiveStickyNote(e, id) {
  if (e) e.stopPropagation();
  const note = state.notes.find((n) => n.id === id);
  if (!note) return;
  note.archived = !note.archived;
  if (note.archived) {
    note.pinned = false;
    if (note.isOpen && state.settings.closeNoteOnArchive !== false) {
      note.isOpen = false;
      if (invoke) {
        invoke('close_note_window', { id }).catch(console.error);
      }
    }
  }
  persistNotes();
  loadAllNotes(false);
}

export function clearNoteReminder(e, id) {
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
    alwaysOnTop: Boolean(state.settings.defaultAlwaysOnTop),
    isOpen: true,
    isTemporary: true,
    showChecklistProgress: state.settings.defaultChecklistProgress !== false,
    tags: [],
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
    tags: Array.isArray(source.tags) ? [...source.tags] : [],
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
    state.activeTagFilter = null;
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
