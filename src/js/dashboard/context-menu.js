import { state } from './state.js';
import {
  createNewNote,
  togglePinStickyNote,
  toggleArchiveStickyNote,
  toggleStickyWindowState,
  duplicateStickyNote,
  deleteStickyNote,
  clearNoteReminder,
} from './notes.js';

const ICONS = {
  plus: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>',
  search: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>',
  pin: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="17" x2="12" y2="22"></line><path d="M5 17h14v-1.76a2 2 0 0 0-.44-1.24l-2.78-3.55A2 2 0 0 1 15 9.21V5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v4.21a2 2 0 0 1-.78 1.24L5.44 14a2 2 0 0 0-.44 1.24V17z"></path></svg>',
  window: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>',
  closeWindow: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="9" y1="9" x2="15" y2="15"></line><line x1="15" y1="9" x2="9" y2="15"></line></svg>',
  copy: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>',
  cut: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><circle cx="6" cy="6" r="3"></circle><circle cx="6" cy="18" r="3"></circle><line x1="20" y1="4" x2="8.12" y2="15.88"></line><line x1="14.47" y1="14.48" x2="20" y2="20"></line><line x1="8.12" y1="8.12" x2="12" y2="12"></line></svg>',
  paste: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><rect x="8" y="2" width="8" height="4" rx="1" ry="1"></rect></svg>',
  selectAll: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="2"></rect><path d="M7 8h10"></path><path d="M7 12h10"></path><path d="M7 16h6"></path></svg>',
  edit: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>',
  bellOff: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M13.73 21a2 2 0 0 1-3.46 0"></path><path d="M18.63 13A17.89 17.89 0 0 1 18 8"></path><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"></path><path d="M18 8a6 6 0 0 0-9.33-5"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>',
  trash: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>',
  archive: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="21 8 21 21 3 21 3 8"></polyline><rect x="1" y="3" width="22" height="5"></rect><line x1="10" y1="12" x2="14" y2="12"></line></svg>',
  tab: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect></svg>',
};

function getMenuEl() {
  return document.getElementById('dashboard-context-menu');
}

export function closeDashboardContextMenu() {
  const menu = getMenuEl();
  if (menu) menu.style.display = 'none';
}

function addItem(menu, { icon, label, shortcut, danger, disabled, onClick }) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `dash-ctx-item${danger ? ' is-danger' : ''}`;
  btn.setAttribute('role', 'menuitem');
  btn.disabled = Boolean(disabled);

  const left = document.createElement('span');
  left.className = 'dash-ctx-label';
  left.innerHTML = `${icon || ''}<span></span>`;
  left.querySelector('span').textContent = label;
  btn.appendChild(left);

  if (shortcut) {
    const kbd = document.createElement('span');
    kbd.className = 'dash-ctx-shortcut';
    kbd.textContent = shortcut;
    btn.appendChild(kbd);
  }

  btn.addEventListener('click', () => {
    closeDashboardContextMenu();
    onClick();
  });
  menu.appendChild(btn);
}

function addSeparator(menu) {
  const sep = document.createElement('div');
  sep.className = 'dash-ctx-sep';
  menu.appendChild(sep);
}

function positionMenu(menu, clientX, clientY) {
  menu.style.display = 'block';
  menu.style.left = '0px';
  menu.style.top = '0px';

  const pad = 8;
  const rect = menu.getBoundingClientRect();
  const maxX = Math.max(pad, window.innerWidth - rect.width - pad);
  const maxY = Math.max(pad, window.innerHeight - rect.height - pad);
  menu.style.left = `${Math.min(Math.max(pad, clientX), maxX)}px`;
  menu.style.top = `${Math.min(Math.max(pad, clientY), maxY)}px`;
}

export function initDashboardContextMenu(switchTabFn) {
  const menu = getMenuEl();
  if (!menu) return;

  const isMac = navigator.platform && /mac/i.test(navigator.platform);
  const mod = isMac ? '⌘' : 'Ctrl+';

  menu.addEventListener('mousedown', (e) => {
    e.preventDefault();
  });

  document.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    menu.innerHTML = '';

    const inputEl = e.target.closest('input[type="text"], input[type="url"], input[type="password"], input[type="number"], textarea');
    if (inputEl && !inputEl.disabled) {
      const start = inputEl.selectionStart ?? 0;
      const end = inputEl.selectionEnd ?? 0;
      const selected = inputEl.value.slice(start, end);
      const hasSel = selected.length > 0;

      addItem(menu, {
        icon: ICONS.cut,
        label: 'Cut',
        shortcut: `${mod}X`,
        disabled: !hasSel,
        onClick: async () => {
          try { await navigator.clipboard.writeText(selected); } catch (_) {}
          inputEl.setRangeText('', start, end, 'start');
          inputEl.dispatchEvent(new Event('input', { bubbles: true }));
        },
      });
      addItem(menu, {
        icon: ICONS.copy,
        label: 'Copy',
        shortcut: `${mod}C`,
        disabled: !hasSel,
        onClick: async () => {
          try { await navigator.clipboard.writeText(selected); } catch (_) {}
        },
      });
      addItem(menu, {
        icon: ICONS.paste,
        label: 'Paste',
        shortcut: `${mod}V`,
        onClick: async () => {
          try {
            const text = await navigator.clipboard.readText();
            if (text) {
              inputEl.focus();
              inputEl.setRangeText(text, start, end, 'end');
              inputEl.dispatchEvent(new Event('input', { bubbles: true }));
            }
          } catch (_) {}
        },
      });
      addItem(menu, {
        icon: ICONS.selectAll,
        label: 'Select All',
        shortcut: `${mod}A`,
        onClick: () => {
          inputEl.focus();
          inputEl.select();
        },
      });

      positionMenu(menu, e.clientX, e.clientY);
      return;
    }

    const card = e.target.closest('.note-card-preview[data-note-id]');
    if (card) {
      const noteId = card.dataset.noteId;
      const note = state.notes.find((n) => n.id === noteId);
      if (note) {
        addItem(menu, {
          icon: note.isOpen ? ICONS.closeWindow : ICONS.window,
          label: note.isOpen ? 'Close Note Window' : 'Float Note',
          onClick: () => toggleStickyWindowState(null, noteId),
        });
        addItem(menu, {
          icon: ICONS.pin,
          label: note.pinned ? 'Unpin Note' : 'Pin Note',
          onClick: () => togglePinStickyNote(null, noteId),
        });
        addItem(menu, {
          icon: ICONS.edit,
          label: 'Rename Note',
          onClick: () => {
            const renameBtn = card.querySelector('[data-action="rename"]');
            renameBtn?.click();
          },
        });
        addItem(menu, {
          icon: ICONS.copy,
          label: 'Duplicate Note',
          onClick: () => duplicateStickyNote(null, noteId),
        });
        addItem(menu, {
          icon: ICONS.archive,
          label: note.archived ? 'Unarchive Note' : 'Archive Note',
          onClick: () => toggleArchiveStickyNote(null, noteId),
        });
        const hasReminders =
          (Array.isArray(note.reminders) && note.reminders.length > 0) ||
          typeof note.reminderAt === 'number';
        if (hasReminders) {
          addItem(menu, {
            icon: ICONS.bellOff,
            label: 'Clear Reminders',
            onClick: () => clearNoteReminder(null, noteId),
          });
        }
        addSeparator(menu);
        addItem(menu, {
          icon: ICONS.trash,
          label: 'Delete Note',
          danger: true,
          onClick: () => deleteStickyNote(null, noteId),
        });

        positionMenu(menu, e.clientX, e.clientY);
        return;
      }
    }

    // Default Dashboard menu
    addItem(menu, {
      icon: ICONS.plus,
      label: 'Create Sticky Note',
      onClick: () => createNewNote(),
    });
    addItem(menu, {
      icon: ICONS.search,
      label: 'Search Notes',
      shortcut: `${mod}F`,
      onClick: () => {
        switchTabFn('tab-notes');
        const search = document.getElementById('notes-search-input');
        search?.focus();
        search?.select();
      },
    });
    addSeparator(menu);
    addItem(menu, {
      icon: ICONS.tab,
      label: 'My Notes',
      onClick: () => switchTabFn('tab-notes'),
    });
    addItem(menu, {
      icon: ICONS.tab,
      label: 'Sync & Cloud',
      onClick: () => switchTabFn('tab-sync'),
    });
    addItem(menu, {
      icon: ICONS.tab,
      label: 'Preferences',
      onClick: () => switchTabFn('tab-preferences'),
    });

    positionMenu(menu, e.clientX, e.clientY);
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#dashboard-context-menu')) {
      closeDashboardContextMenu();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeDashboardContextMenu();
  });
  window.addEventListener('blur', closeDashboardContextMenu);
  window.addEventListener('resize', closeDashboardContextMenu);
}
