import { invoke, state, escapeHtml } from './state.js';
import { openStickyWindow, renderNotesList } from './notes.js';

export const SCOPE_MODES = {
  '>': { id: 'actions', label: 'Actions', emptyMsg: 'No matching actions.' },
  '@': { id: 'titles', label: 'Note Titles', emptyMsg: 'No notes match that title.' },
  '/': { id: 'content', label: 'Note Content', emptyMsg: 'No notes contain that text.' },
  '#': { id: 'tags', label: 'Tags', emptyMsg: 'No matching tags.' },
  '*': { id: 'pinned', label: 'Pinned', emptyMsg: 'No matching pinned notes.' },
  '~': { id: 'archived', label: 'Archived', emptyMsg: 'No matching archived notes.' },
};

export function scoreFuzzyMatch(query, target) {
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

export function parsePaletteQuery(raw) {
  const trimmed = (raw || '').trimStart();
  const first = trimmed[0];
  if (first && SCOPE_MODES[first]) {
    return {
      prefix: first,
      mode: SCOPE_MODES[first],
      term: trimmed.slice(1).trim(),
    };
  }
  return {
    prefix: '',
    mode: null,
    term: trimmed.trim(),
  };
}

export function makeContentSnippet(plain, term) {
  if (!plain) return 'Empty note';
  if (!term) return plain.slice(0, 76);
  const idx = plain.toLowerCase().indexOf(term.toLowerCase());
  if (idx === -1) return plain.slice(0, 76);
  const start = Math.max(0, idx - 24);
  const end = Math.min(plain.length, idx + term.length + 44);
  return (start > 0 ? '…' : '') + plain.slice(start, end) + (end < plain.length ? '…' : '');
}

const ACTION_USAGE_STORAGE_KEY = 'carrotnotes_cp_action_usage';

export function loadActionUsage() {
  try {
    if (typeof localStorage === 'undefined') return { recent: [], counts: {} };
    const raw = localStorage.getItem(ACTION_USAGE_STORAGE_KEY);
    if (!raw) return { recent: [], counts: {} };
    const parsed = JSON.parse(raw);
    return {
      recent: Array.isArray(parsed?.recent) ? parsed.recent.filter((x) => typeof x === 'string') : [],
      counts: parsed?.counts && typeof parsed.counts === 'object' ? parsed.counts : {},
    };
  } catch (_) {
    return { recent: [], counts: {} };
  }
}

export function recordActionUsage(usage, actionId) {
  if (!actionId || typeof actionId !== 'string') return usage;
  const prevRecent = Array.isArray(usage?.recent) ? usage.recent : [];
  const prevCounts = usage?.counts && typeof usage.counts === 'object' ? usage.counts : {};
  const next = {
    recent: [actionId, ...prevRecent.filter((id) => id !== actionId)].slice(0, 3),
    counts: {
      ...prevCounts,
      [actionId]: (Number(prevCounts[actionId]) || 0) + 1,
    },
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ACTION_USAGE_STORAGE_KEY, JSON.stringify(next));
    }
  } catch (_) {}
  return next;
}

export function rankPaletteActions(actions, usage) {
  const recent = Array.isArray(usage?.recent) ? usage.recent.slice(0, 3) : [];
  const counts = usage?.counts && typeof usage.counts === 'object' ? usage.counts : {};
  const recentIndex = new Map(recent.map((id, idx) => [id, idx]));

  return actions
    .map((act) => {
      const rIdx = recentIndex.has(act.id) ? recentIndex.get(act.id) : -1;
      const count = Number(counts[act.id]) || 0;
      const badge = act.badge || (rIdx !== -1 ? 'Recent' : count > 0 ? 'Frequent' : '');
      return { ...act, _rIdx: rIdx, _count: count, badge };
    })
    .sort((a, b) => {
      // 1. Last 3 used actions first (in exact recency order)
      const aRecent = a._rIdx !== -1;
      const bRecent = b._rIdx !== -1;
      if (aRecent && bRecent) return a._rIdx - b._rIdx;
      if (aRecent) return -1;
      if (bRecent) return 1;
      // 2. Then most used actions (by total count descending)
      if (a._count !== b._count) return b._count - a._count;
      // 3. Fallback to default action priority
      return (b.priority ?? 10) - (a.priority ?? 10);
    })
    .map(({ _rIdx, _count, ...rest }) => rest);
}

export function initCommandPalette(callbacks = {}) {
  const overlay = document.getElementById('command-palette-overlay');
  const input = document.getElementById('command-palette-input');
  const listEl = document.getElementById('command-palette-list');
  const modeBadge = document.getElementById('cp-mode-badge');
  const scopeBar = document.getElementById('cp-scope-bar');
  if (!overlay || !input || !listEl) {
    return { open: () => {}, close: () => {}, isOpen: () => false };
  }

  let activeIndex = 0;
  let currentItems = [];
  let openedAt = 0;
  let focusTimer = null;
  let suppressTriggerKey = '';
  let releaseClearTimer = null;
  let actionUsage = loadActionUsage();

  const DASHBOARD_VISIBLE_ACTION_IDS = new Set([
    'act:open-dashboard',
    'act:toggle-archive',
    'act:tab-notes',
    'act:tab-sync',
    'act:tab-settings',
    'act:tab-about',
    'act:shortcuts',
  ]);

  function isOpen() {
    return overlay.style.display === 'flex';
  }

  function close(keepWindowVisible = false) {
    if (focusTimer) {
      clearTimeout(focusTimer);
      focusTimer = null;
    }
    if (releaseClearTimer) {
      clearTimeout(releaseClearTimer);
      releaseClearTimer = null;
    }
    suppressTriggerKey = '';
    overlay.style.display = 'none';
    input.value = '';
    currentItems = [];
    activeIndex = 0;
    if (document.body.classList.contains('palette-only-mode')) {
      document.body.classList.remove('palette-only-mode');
      if (invoke) {
        if (keepWindowVisible) {
          invoke('open_dashboard').catch(() => {});
        } else {
          invoke('hide_dashboard').catch(() => {});
        }
      }
    }
  }

  function buildActions() {
    const isDark = document.body.classList.contains('dark-mode');
    const isReadOnly = !!state.settings.readOnlyMode;
    const isStandalone = document.body.classList.contains('palette-only-mode');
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
      isStandalone
        ? {
            id: 'act:open-dashboard',
            group: 'Window & App',
            priority: 98,
            title: 'Open / Toggle Dashboard',
            subtitle: 'Show the full Carrot Notes dashboard window',
            keywords: 'open show focus toggle dashboard main window',
            run: () => {
              callbacks.switchTab?.('notes');
            },
          }
        : {
            id: 'act:hide-dashboard',
            group: 'Window & App',
            priority: 98,
            title: 'Close / Hide Dashboard to Tray',
            subtitle: 'Toggle dashboard off and minimize to the system tray',
            keywords: 'close hide minimize toggle dashboard tray',
            run: () => {
              if (invoke) invoke('hide_dashboard').catch(() => {});
            },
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
        id: 'act:toggle-archive',
        group: 'Quick Actions',
        priority: 78,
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
        priority: 80,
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
    const { prefix, mode, term } = parsePaletteQuery(rawQuery);
    const modeId = mode ? mode.id : 'all';

    if (modeBadge) {
      if (mode) {
        modeBadge.textContent = mode.label;
        modeBadge.style.display = 'inline-block';
      } else {
        modeBadge.style.display = 'none';
      }
    }
    if (scopeBar) {
      scopeBar.querySelectorAll('.cp-scope-chip').forEach((chip) => {
        chip.classList.toggle('is-active', (chip.getAttribute('data-cp-prefix') || '') === prefix);
      });
    }

    const wantNotes = modeId === 'all' || modeId === 'titles' || modeId === 'content' || modeId === 'pinned' || modeId === 'archived';
    const wantTags = modeId === 'all' || modeId === 'tags';
    const wantActions = modeId === 'all' || modeId === 'actions';

    const noteItems = [];
    if (wantNotes) {
      for (const note of state.notes || []) {
        if (modeId === 'pinned' && !note.pinned) continue;
        if (modeId === 'archived' && !note.archived) continue;

        const title = (note.title || 'Untitled Note').trim();
        const plain = (window.CarrotMarkdown
          ? window.CarrotMarkdown.plainTextPreview(note.content || '')
          : (note.content || '')
        ).replace(/\s+/g, ' ').trim();
        const tagsStr = Array.isArray(note.tags) ? note.tags.join(' ') : '';

        let score = 0;
        if (!term) {
          score = (note.pinned ? 50 : 10) + (note.archived ? -5 : 0);
          if (modeId === 'content' && !plain) score = 0;
        } else if (modeId === 'titles') {
          score = scoreFuzzyMatch(term, title);
        } else if (modeId === 'content') {
          score = scoreFuzzyMatch(term, plain);
        } else {
          score = Math.max(
            scoreFuzzyMatch(term, title) * 1.35,
            scoreFuzzyMatch(term, tagsStr) * 1.1,
            scoreFuzzyMatch(term, plain) * 0.75
          );
        }

        if (score > 0) {
          noteItems.push({
            id: `note:${note.id}`,
            group: note.archived ? 'Archived Notes' : 'Notes',
            title,
            subtitle:
              modeId === 'content'
                ? makeContentSnippet(plain, term)
                : plain.slice(0, 72) || (note.archived ? 'Archived note' : 'Empty note'),
            color: note.color || '#FF7A00',
            badge: note.archived ? 'Archived' : note.pinned ? 'Pinned' : '',
            score,
            run: () => openStickyWindow(note.id),
          });
        }
      }
      noteItems.sort((a, b) => b.score - a.score);
    }

    const tagItems = [];
    if (wantTags) {
      const tagSet = new Set();
      for (const note of state.notes || []) {
        for (const t of note.tags || []) {
          if (t && typeof t === 'string') tagSet.add(t);
        }
      }
      for (const tag of tagSet) {
        const score = term ? scoreFuzzyMatch(term, tag) : modeId === 'tags' ? 100 : 0;
        if (score > 0) {
          tagItems.push({
            id: `tag:${tag}`,
            group: 'Tags',
            title: `#${tag}`,
            subtitle: `Filter dashboard by #${tag}`,
            score: modeId === 'tags' ? score * 1.5 : score,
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
    }

    const actionItems = [];
    if (wantActions) {
      if (!term) {
        const ranked = rankPaletteActions(buildActions(), actionUsage);
        for (const act of ranked) {
          actionItems.push({ ...act, score: act.priority ?? 10 });
        }
      } else {
        for (const act of buildActions()) {
          const score = Math.max(
            scoreFuzzyMatch(term, act.title) * 1.25,
            scoreFuzzyMatch(term, act.keywords) * 0.9,
            scoreFuzzyMatch(term, act.subtitle) * 0.7
          );
          if (score > 0) {
            actionItems.push({ ...act, score });
          }
        }
        actionItems.sort((a, b) => b.score - a.score);
      }
    }

    if (modeId === 'actions') return actionItems.slice(0, 24);
    if (modeId === 'tags') return tagItems.slice(0, 20);
    if (modeId !== 'all') return noteItems.slice(0, 20);

    if (!term) {
      // Show top Quick & Window actions first, followed by pinned/recent notes
      return [...actionItems.slice(0, 11), ...noteItems.slice(0, 6)];
    }

    return [...noteItems.slice(0, 10), ...tagItems.slice(0, 6), ...actionItems.slice(0, 8)]
      .sort((a, b) => b.score - a.score)
      .slice(0, 18);
  }

  function render() {
    const parsed = parsePaletteQuery(input.value);
    currentItems = buildResults(input.value);
    if (activeIndex >= currentItems.length) {
      activeIndex = Math.max(0, currentItems.length - 1);
    }

    if (!currentItems.length) {
      const msg = parsed.mode ? parsed.mode.emptyMsg : 'No matching notes, tags, or actions.';
      listEl.innerHTML = `<div class="cp-empty">${escapeHtml(msg)}</div>`;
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
    if (item.id && item.id.startsWith('act:')) {
      actionUsage = recordActionUsage(actionUsage, item.id);
    }
    const keepVisible =
      DASHBOARD_VISIBLE_ACTION_IDS.has(item.id) || item.group === 'Tags';
    close(keepVisible);
    item.run?.();
  }

  function open(opts = {}) {
    // If already open and re-triggered quickly (e.g. held global hotkey repeat),
    // NEVER drop palette-only-mode or reset state!
    if (isOpen()) {
      if (Date.now() - openedAt < 800) {
        return;
      }
      // Deliberate second press while already open -> toggle closed cleanly
      if (opts && opts.fromGlobal) {
        close(false);
        return;
      }
    }
    if (focusTimer) {
      clearTimeout(focusTimer);
      focusTimer = null;
    }
    if (releaseClearTimer) {
      clearTimeout(releaseClearTimer);
      releaseClearTimer = null;
    }
    if (opts && opts.standalone) {
      document.body.classList.add('palette-only-mode');
    } else {
      document.body.classList.remove('palette-only-mode');
    }
    overlay.style.display = 'flex';
    activeIndex = 0;
    input.value = '';
    openedAt = Date.now();
    suppressTriggerKey =
      opts && opts.fromGlobal && typeof opts.triggerKey === 'string'
        ? opts.triggerKey.trim().toLowerCase()
        : '';
    render();
    const delay = opts && opts.fromGlobal ? 140 : 0;
    focusTimer = setTimeout(() => {
      focusTimer = null;
      if (!isOpen()) return;
      input.value = '';
      input.focus();
      input.select();
    }, delay);
  }

  document.addEventListener('keyup', (e) => {
    if (!suppressTriggerKey) return;
    if ((e.key || '').toLowerCase() === suppressTriggerKey) {
      // Wait 140ms after keyup before lifting suppression so X11 synthetic
      // autorepeat keyup/keydown pairs don't prematurely lift the guard.
      if (releaseClearTimer) clearTimeout(releaseClearTimer);
      releaseClearTimer = setTimeout(() => {
        suppressTriggerKey = '';
        releaseClearTimer = null;
      }, 140);
    }
  });

  input.addEventListener('beforeinput', (e) => {
    if (!suppressTriggerKey) return;
    const ch = (e.data || '').toLowerCase();
    if (ch && ch === suppressTriggerKey) {
      if (releaseClearTimer) {
        clearTimeout(releaseClearTimer);
        releaseClearTimer = null;
      }
      e.preventDefault();
      return;
    }
    if (ch && ch !== suppressTriggerKey) {
      suppressTriggerKey = '';
    }
  });

  input.addEventListener('input', () => {
    // Secondary safety net: strip pure repeated trigger-key leaks if WebKitGTK
    // bypassed beforeinput during XWayland synthetic key-repeat.
    if (suppressTriggerKey && input.value) {
      const valLower = input.value.toLowerCase();
      if ([...valLower].every((c) => c === suppressTriggerKey)) {
        input.value = '';
        return;
      }
      suppressTriggerKey = '';
    }
    activeIndex = 0;
    render();
  });

  input.addEventListener('keydown', (e) => {
    // Guard against held-down global shortcut keys (e.g. Super+Ctrl+Shift+N / Alt+Shift+H)
    // leaking repeated trigger characters into the freshly focused input, including
    // Linux X11/XWayland synthetic autorepeat events where e.repeat can be false.
    const elapsed = Date.now() - openedAt;
    const keyLower = (e.key || '').toLowerCase();
    if (suppressTriggerKey) {
      if (keyLower === suppressTriggerKey) {
        if (releaseClearTimer) {
          clearTimeout(releaseClearTimer);
          releaseClearTimer = null;
        }
        e.preventDefault();
        return;
      }
      if (keyLower.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        suppressTriggerKey = '';
      }
    }
    if (e.repeat && elapsed < 700) {
      e.preventDefault();
      return;
    }
    if (elapsed < 220 && (e.ctrlKey || e.metaKey || e.altKey)) {
      e.preventDefault();
      return;
    }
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

  if (scopeBar) {
    scopeBar.addEventListener('click', (e) => {
      const chip = e.target.closest('.cp-scope-chip');
      if (!chip) return;
      const nextPrefix = chip.getAttribute('data-cp-prefix') || '';
      const { term } = parsePaletteQuery(input.value);
      input.value = nextPrefix ? `${nextPrefix}${term ? ' ' + term : ''}` : term;
      activeIndex = 0;
      render();
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    });
  }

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
