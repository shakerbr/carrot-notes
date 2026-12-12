import { invoke, state, escapeHtml } from './state.js';
import { openStickyWindow, renderNotesList } from './notes.js';

function scoreFuzzyMatch(query, target) {
  if (!query) return 1;
  const q = query.toLowerCase();
  const t = (target || '').toLowerCase();
  if (!t) return 0;
  if (t === q) return 1000;
  if (t.startsWith(q)) return 600 - Math.min(t.length - q.length, 100);
  const subIdx = t.indexOf(q);
  if (subIdx !== -1) {
    const wordStart = subIdx === 0 || /[\s\-_/#]/.test(t[subIdx - 1]);
    return (wordStart ? 450 : 300) - Math.min(subIdx, 100);
  }
  // Ordered subsequence match
  let qi = 0;
  let score = 0;
  let streak = 0;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      qi++;
      streak++;
      score += 10 + streak * 4;
    } else {
      streak = 0;
    }
  }
  return qi === q.length ? score : 0;
}

export function initCommandPalette(callbacks = {}) {
  const overlay = document.getElementById('command-palette-overlay');
  const input = document.getElementById('command-palette-input');
  const listEl = document.getElementById('command-palette-list');
  if (!overlay || !input || !listEl) {
    return { open: () => {}, close: () => {}, isOpen: () => false };
  }

  let activeIndex = 0;
  let currentItems = [];

  function isOpen() {
    return overlay.style.display === 'flex';
  }

  function close() {
    overlay.style.display = 'none';
    input.value = '';
    currentItems = [];
    activeIndex = 0;
  }

  function buildActions() {
    const isDark = document.body.classList.contains('dark-mode');
    const isReadOnly = !!state.settings.readOnlyMode;
    const actions = [
      {
        id: 'act:new-note',
        group: 'Quick Actions',
        priority: 100,
        title: 'Create New Note',
        subtitle: 'Open a new floating sticky note',
        keywords: 'new create sticky add note',
        run: () => callbacks.createNewNote?.(),
      },
      {
        id: 'act:focus-open-notes',
        group: 'Window & App',
        priority: 95,
        title: 'Bring Open Notes to Front',
        subtitle: 'Unminimize and focus all currently open sticky notes',
        keywords: 'show focus raise bring front open notes windows',
        run: () => {
          if (invoke) invoke('focus_open_note_windows').catch(() => {});
        },
      },
      {
        id: 'act:open-all-notes',
        group: 'Window & App',
        priority: 92,
        title: 'Open All Active Notes',
        subtitle: 'Launch floating windows for every active (non-archived) note',
        keywords: 'open all active notes show windows restore desktop',
        run: () => {
          for (const note of state.notes || []) {
            if (!note.archived) openStickyWindow(note.id);
          }
        },
      },
      {
        id: 'act:close-all-notes',
        group: 'Window & App',
        priority: 90,
        title: 'Close All Open Notes',
        subtitle: 'Close every floating sticky note window at once',
        keywords: 'close all notes windows hide clear desktop',
        run: () => {
          if (invoke) invoke('close_all_note_windows').catch(() => {});
        },
      },
      {
        id: 'act:sync-all',
        group: 'Quick Actions',
        priority: 86,
        title: 'Sync All Enabled Targets Now',
        subtitle: 'Run Local Folder, WebDAV, and Cloud sync if enabled',
        keywords: 'sync all now local cloud webdav backup push pull',
        run: () => {
          callbacks.switchTab?.('sync');
          callbacks.syncAllNow?.();
        },
      },
      {
        id: 'act:snapshot',
        group: 'Quick Actions',
        priority: 84,
        title: 'Create Local Snapshot Now',
        subtitle: 'Save an instant local backup point of all notes',
        keywords: 'snapshot backup history save version',
        run: () => {
          callbacks.switchTab?.('sync');
          callbacks.createLocalSnapshotNow?.();
        },
      },
      {
        id: 'act:toggle-theme',
        group: 'Quick Actions',
        priority: 82,
        title: isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme',
        subtitle: 'Toggle dashboard appearance between Light and Dark mode',
        keywords: 'theme dark light mode appearance color',
        run: () => callbacks.toggleTheme?.(),
      },
      {
        id: 'act:hide-dashboard',
        group: 'Window & App',
        priority: 78,
        title: 'Close / Hide Dashboard to Tray',
        subtitle: 'Minimize the dashboard window into the system tray',
        keywords: 'close hide minimize dashboard tray',
        run: () => {
          if (invoke) invoke('hide_dashboard').catch(() => {});
        },
      },
      {
        id: 'act:open-dashboard',
        group: 'Window & App',
        priority: 76,
        title: 'Open / Focus Dashboard',
        subtitle: 'Bring the main Carrot Notes window to front',
        keywords: 'open show focus dashboard main window',
        run: () => {
          callbacks.switchTab?.('notes');
          if (invoke) invoke('open_dashboard').catch(() => {});
        },
      },
      {
        id: 'act:toggle-archive',
        group: 'Quick Actions',
        priority: 72,
        title: state.showArchived ? 'Show Active Notes' : 'Show Archived Notes',
        subtitle: 'Toggle between active notes and Archive view',
        keywords: 'archive unarchive view filter',
        run: () => {
          callbacks.switchTab?.('notes');
          state.showArchived = !state.showArchived;
          renderNotesList();
        },
      },
      {
        id: 'act:toggle-readonly',
        group: 'Quick Actions',
        priority: 68,
        title: isReadOnly ? 'Disable Global Read-Only Mode' : 'Enable Global Read-Only Mode',
        subtitle: 'Lock or unlock editing across all notes',
        keywords: 'read only readonly lock unlock protect notes',
        run: () => callbacks.toggleReadOnlyMode?.(),
      },
      {
        id: 'act:toggle-aot',
        group: 'Window & App',
        priority: 64,
        title: state.settings.dashboardAlwaysOnTop
          ? 'Disable Dashboard Always on Top'
          : 'Enable Dashboard Always on Top',
        subtitle: 'Keep the dashboard floating above other windows',
        keywords: 'pin float always on top aot',
        run: () => callbacks.toggleDashboardAlwaysOnTop?.(),
      },
      {
        id: 'act:tab-notes',
        group: 'Navigation',
        priority: 60,
        title: 'Go to Notes',
        subtitle: 'Switch to the Notes dashboard tab',
        keywords: 'notes tab home dashboard',
        run: () => callbacks.switchTab?.('notes'),
      },
      {
        id: 'act:tab-sync',
        group: 'Navigation',
        priority: 58,
        title: 'Go to Sync & Data',
        subtitle: 'Manage Local, Cloud, WebDAV sync, Export & Snapshots',
        keywords: 'sync backup cloud webdav export import snapshots',
        run: () => callbacks.switchTab?.('sync'),
      },
      {
        id: 'act:tab-settings',
        group: 'Navigation',
        priority: 56,
        title: 'Go to Preferences',
        subtitle: 'Theme, fonts, colors, shortcuts, tray & startup',
        keywords: 'preferences settings theme colors fonts hotkey boot',
        run: () => callbacks.switchTab?.('settings'),
      },
      {
        id: 'act:tab-about',
        group: 'Navigation',
        priority: 54,
        title: 'Go to About & Updates',
        subtitle: 'Version info and check for updates',
        keywords: 'about version updates',
        run: () => callbacks.switchTab?.('about'),
      },
      {
        id: 'act:shortcuts',
        group: 'Navigation',
        priority: 52,
        title: 'Keyboard Shortcuts',
        subtitle: 'View all dashboard, editor, and window shortcuts',
        keywords: 'shortcuts keys help cheatsheet ?',
        run: () => callbacks.openShortcutsModal?.(),
      },
      {
        id: 'act:sync-local',
        group: 'Data & Sync',
        priority: 48,
        title: 'Sync Local Folder Now',
        subtitle: 'Run local directory sync immediately',
        keywords: 'sync local folder directory',
        run: () => {
          callbacks.switchTab?.('sync');
          callbacks.syncLocalNow?.();
        },
      },
      {
        id: 'act:export-zip',
        group: 'Data & Sync',
        priority: 46,
        title: 'Export Notes Backup (.zip)',
        subtitle: 'Save a full-fidelity .zip backup archive',
        keywords: 'export zip backup archive',
        run: () => callbacks.exportNotesZip?.(),
      },
      {
        id: 'act:import-zip',
        group: 'Data & Sync',
        priority: 44,
        title: 'Import Notes Backup (.zip)',
        subtitle: 'Restore or merge notes from a .zip backup archive',
        keywords: 'import zip restore backup archive',
        run: () => callbacks.importNotesZip?.(),
      },
      {
        id: 'act:export-md',
        group: 'Data & Sync',
        priority: 42,
        title: 'Export Markdown Folder (.md)',
        subtitle: 'Export notes and images as plain Markdown files',
        keywords: 'export markdown md folder obsidian',
        run: () => callbacks.exportMarkdownFolder?.(),
      },
      {
        id: 'act:import-md',
        group: 'Data & Sync',
        priority: 40,
        title: 'Import Markdown Folder (.md)',
        subtitle: 'Import .md files from a folder into Carrot Notes',
        keywords: 'import markdown md folder obsidian',
        run: () => callbacks.importMarkdownFolder?.(),
      },
      {
        id: 'act:check-updates',
        group: 'Window & App',
        priority: 36,
        title: 'Check for Updates',
        subtitle: 'Check GitHub Releases for a newer version',
        keywords: 'update upgrade release version',
        run: () => {
          callbacks.switchTab?.('about');
          callbacks.checkForUpdates?.();
        },
      },
      {
        id: 'act:restart-app',
        group: 'Window & App',
        priority: 30,
        title: 'Restart Carrot Notes',
        subtitle: 'Relaunch the application cleanly',
        keywords: 'restart relaunch reboot reload app',
        run: () => {
          if (invoke) invoke('restart_app').catch(() => {});
        },
      },
      {
        id: 'act:quit-app',
        group: 'Window & App',
        priority: 28,
        title: 'Quit Carrot Notes',
        subtitle: 'Exit the app completely (including system tray)',
        keywords: 'quit exit close shutdown app',
        run: () => {
          if (invoke) invoke('quit_app').catch(() => {});
        },
      },
    ];

    if (state.selectedTag || state.showArchived) {
      actions.unshift({
        id: 'act:clear-filters',
        group: 'Quick Actions',
        priority: 105,
        title: 'Clear Active Note Filters',
        subtitle: 'Reset tag filter and return to active notes',
        keywords: 'clear reset filter tag archive show all',
        run: () => {
          callbacks.switchTab?.('notes');
          state.selectedTag = null;
          state.showArchived = false;
          renderNotesList();
        },
      });
    }

    return actions;
  }

  function buildResults(rawQuery) {
    const q = (rawQuery || '').trim();
    const isTagQuery = q.startsWith('#');
    const cleanQuery = isTagQuery ? q.slice(1).trim() : q;

    const noteItems = [];
    if (!isTagQuery) {
      for (const note of state.notes || []) {
        const title = (note.title || 'Untitled Note').trim();
        const plain = (window.CarrotMarkdown
          ? window.CarrotMarkdown.plainTextPreview(note.content || '')
          : (note.content || '')
        ).replace(/\s+/g, ' ').trim();
        const tagsStr = Array.isArray(note.tags) ? note.tags.join(' ') : '';
        const score = q
          ? Math.max(
              scoreFuzzyMatch(q, title) * 1.35,
              scoreFuzzyMatch(q, tagsStr) * 1.1,
              scoreFuzzyMatch(q, plain) * 0.75
            )
          : (note.pinned ? 50 : 10) + (note.archived ? -5 : 0);
        if (score > 0) {
          noteItems.push({
            id: `note:${note.id}`,
            group: note.archived ? 'Archived Notes' : 'Notes',
            title,
            subtitle: plain.slice(0, 72) || (note.archived ? 'Archived note' : 'Empty note'),
            color: note.color || '#FF7A00',
            badge: note.archived ? 'Archived' : note.pinned ? 'Pinned' : '',
            score,
            run: () => openStickyWindow(note.id),
          });
        }
      }
      noteItems.sort((a, b) => b.score - a.score);
    }

    const tagSet = new Set();
    for (const note of state.notes || []) {
      for (const t of note.tags || []) {
        if (t && typeof t === 'string') tagSet.add(t);
      }
    }
    const tagItems = [];
    for (const tag of tagSet) {
      const score = cleanQuery ? scoreFuzzyMatch(cleanQuery, tag) : isTagQuery ? 100 : 0;
      if (score > 0) {
        tagItems.push({
          id: `tag:${tag}`,
          group: 'Tags',
          title: `#${tag}`,
          subtitle: `Filter dashboard by #${tag}`,
          score: isTagQuery ? score * 1.5 : score,
          run: () => {
            callbacks.switchTab?.('notes');
            state.selectedTag = tag;
            state.showArchived = false;
            renderNotesList();
          },
        });
      }
    }
    tagItems.sort((a, b) => b.score - a.score);

    const actionItems = [];
    if (!isTagQuery) {
      for (const act of buildActions()) {
        const score = q
          ? Math.max(
              scoreFuzzyMatch(q, act.title) * 1.25,
              scoreFuzzyMatch(q, act.keywords) * 0.9,
              scoreFuzzyMatch(q, act.subtitle) * 0.7
            )
          : act.priority ?? 10;
        if (score > 0) {
          actionItems.push({ ...act, score });
        }
      }
      actionItems.sort((a, b) => b.score - a.score);
    }

    if (!q) {
      // Show top Quick & Window actions first, followed by pinned/recent notes
      return [...actionItems.slice(0, 9), ...noteItems.slice(0, 5)];
    }

    return [...noteItems.slice(0, 10), ...tagItems.slice(0, 6), ...actionItems.slice(0, 8)]
      .sort((a, b) => b.score - a.score)
      .slice(0, 18);
  }

  function render() {
    currentItems = buildResults(input.value);
    if (activeIndex >= currentItems.length) {
      activeIndex = Math.max(0, currentItems.length - 1);
    }

    if (!currentItems.length) {
      listEl.innerHTML = '<div class="cp-empty">No matching notes, tags, or actions.</div>';
      return;
    }

    listEl.innerHTML = currentItems
      .map((item, idx) => {
        const dot = item.color
          ? `<span class="cp-dot" style="background:${escapeHtml(item.color)};"></span>`
          : `<span class="cp-kind-pill">${escapeHtml(item.group === 'Tags' ? '#' : '›')}</span>`;
        const badge = item.badge
          ? `<span class="cp-badge">${escapeHtml(item.badge)}</span>`
          : `<span class="cp-group-label">${escapeHtml(item.group)}</span>`;
        return `
          <button type="button" class="cp-item${idx === activeIndex ? ' is-selected' : ''}" data-cp-idx="${idx}">
            ${dot}
            <span class="cp-item-text">
              <span class="cp-item-title">${escapeHtml(item.title)}</span>
              <span class="cp-item-sub">${escapeHtml(item.subtitle || '')}</span>
            </span>
            ${badge}
          </button>
        `;
      })
      .join('');

    const activeEl = listEl.querySelector('.cp-item.is-selected');
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }

  function executeActive() {
    const item = currentItems[activeIndex];
    if (!item) return;
    close();
    item.run?.();
  }

  function open() {
    overlay.style.display = 'flex';
    activeIndex = 0;
    input.value = '';
    render();
    requestAnimationFrame(() => {
      input.focus();
      input.select();
    });
  }

  input.addEventListener('input', () => {
    activeIndex = 0;
    render();
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (currentItems.length) {
        activeIndex = (activeIndex + 1) % currentItems.length;
        render();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (currentItems.length) {
        activeIndex = (activeIndex - 1 + currentItems.length) % currentItems.length;
        render();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeActive();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  });

  listEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.cp-item');
    if (!btn) return;
    const idx = parseInt(btn.getAttribute('data-cp-idx'), 10);
    if (!Number.isNaN(idx)) {
      activeIndex = idx;
      executeActive();
    }
  });

  listEl.addEventListener('mousemove', (e) => {
    const btn = e.target.closest('.cp-item');
    if (!btn) return;
    const idx = parseInt(btn.getAttribute('data-cp-idx'), 10);
    if (!Number.isNaN(idx) && idx !== activeIndex) {
      activeIndex = idx;
      listEl.querySelectorAll('.cp-item.is-selected').forEach((el) => el.classList.remove('is-selected'));
      btn.classList.add('is-selected');
    }
  });

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });

  document.addEventListener('keydown', (e) => {
    const isModK = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k';
    if (isModK) {
      e.preventDefault();
      if (isOpen()) close();
      else open();
    }
  });

  return { open, close, isOpen };
}
