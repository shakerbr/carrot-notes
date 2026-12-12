import { invoke, appWindow, isReadOnly, saveNoteManual } from './state.js';
import { closeAllDropdowns } from './theme.js';
import { formatDoc, updateFormatStates } from './formatting.js';
import { openNoteFindBar } from './find.js';
import { toggleNoteTagsBar, toggleNoteReminderBar } from './tags-reminders.js';

const DEFAULT_PINNED_TOOLS = {
  dashboard: false,
  find: false,
  save: true,
  lock: true,
  aot: true,
  shade: false,
};

function loadPinnedTools() {
  try {
    const raw = localStorage.getItem('carrotnotes_pinned_tools');
    if (raw) {
      return { ...DEFAULT_PINNED_TOOLS, ...JSON.parse(raw) };
    }
  } catch (_) {}
  return { ...DEFAULT_PINNED_TOOLS };
}

export function applyPinnedToolsUI() {
  const pinned = loadPinnedTools();
  Object.entries(pinned).forEach(([toolId, isPinned]) => {
    const barBtn = document.querySelector(`[data-tool-id="${toolId}"]`);
    if (barBtn) {
      barBtn.style.display = isPinned ? '' : 'none';
    }
    const pinBtn = document.querySelector(`[data-pin-tool="${toolId}"]`);
    if (pinBtn) {
      pinBtn.classList.toggle('pinned', !!isPinned);
      pinBtn.title = isPinned ? 'Unpin from toolbar' : 'Pin to toolbar';
    }
  });
}

function togglePinnedTool(toolId) {
  const pinned = loadPinnedTools();
  pinned[toolId] = !pinned[toolId];
  localStorage.setItem('carrotnotes_pinned_tools', JSON.stringify(pinned));
  applyPinnedToolsUI();
}

function executeCarrotAction(action) {
  if (action === 'dashboard') {
    if (invoke) invoke('open_dashboard').catch(console.error);
  } else if (action === 'find') {
    openNoteFindBar();
  } else if (action === 'tags') {
    toggleNoteTagsBar();
  } else if (action === 'reminder') {
    toggleNoteReminderBar();
  } else if (action === 'save') {
    if (!isReadOnly()) saveNoteManual();
  } else if (action === 'lock') {
    document.getElementById('lock-btn')?.click();
  } else if (action === 'aot') {
    document.getElementById('always-top-btn')?.click();
  } else if (action === 'shade') {
    if (typeof window.__carrotToggleShade === 'function') {
      window.__carrotToggleShade();
    }
  } else if (action === 'checklist-bar') {
    if (typeof window.__carrotToggleChecklistBar === 'function') {
      window.__carrotToggleChecklistBar();
    }
  } else if (action === 'selection-toolbar') {
    if (typeof window.__carrotToggleSelectionToolbar === 'function') {
      window.__carrotToggleSelectionToolbar();
    }
  } else if (action === 'archive') {
    if (typeof window.__carrotToggleArchive === 'function') {
      window.__carrotToggleArchive();
    }
  } else if (action === 'close') {
    if (appWindow) appWindow.close();
  }
}

export function setupDropdowns() {
  const toggleDropdown = (btnId, menuId) => {
    const btn = document.getElementById(btnId);
    const menu = document.getElementById(menuId);
    btn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isReadOnly()) return;
      const isShow = menu.classList.contains('show');
      closeAllDropdowns();
      if (!isShow) {
        menu.classList.add('show');
      }
    });
  };

  const fmtBtn = document.getElementById('format-dropdown-btn');
  fmtBtn?.addEventListener('mousedown', (e) => e.preventDefault());

  toggleDropdown('color-dropdown-btn', 'color-dropdown-menu');
  toggleDropdown('font-dropdown-btn', 'font-dropdown-menu');
  toggleDropdown('format-dropdown-btn', 'format-dropdown-menu');

  const formatMenu = document.getElementById('format-dropdown-menu');
  if (fmtBtn && formatMenu) {
    fmtBtn.addEventListener('click', () => {
      if (formatMenu.classList.contains('show')) {
        updateFormatStates();
      }
    });
  }

  document.addEventListener('click', () => {
    closeAllDropdowns();
  });

  document.querySelectorAll('.format-option').forEach((el) => {
    el.addEventListener('mousedown', (e) => e.preventDefault());
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      formatDoc(el.getAttribute('data-cmd'));
      closeAllDropdowns();
    });
  });
}

export function initCarrotMenu() {
  applyPinnedToolsUI();

  const isMac = !!(navigator.platform && /mac/i.test(navigator.platform));
  const modPrefix = isMac ? '⌘' : 'Ctrl+';
  document.querySelectorAll('#carrot-menu .carrot-menu-shortcut').forEach((el) => {
    const key = el.getAttribute('data-shortcut-key');
    if (key) el.textContent = `${modPrefix}${key}`;
  });
  if (isMac) {
    document.querySelectorAll('#format-dropdown-menu .shortcut').forEach((el) => {
      if (el.textContent) {
        el.textContent = el.textContent.replace(/Ctrl\+Shift\+/g, '⌘⇧').replace(/Ctrl\+/g, '⌘');
      }
    });
  }
  const findBtnEl = document.getElementById('find-btn');
  if (findBtnEl) findBtnEl.title = `Find in Note (${modPrefix}F)`;
  const saveBtnEl = document.getElementById('save-btn');
  if (saveBtnEl) saveBtnEl.title = `Save changes (${modPrefix}S)`;

  window.addEventListener('storage', (e) => {
    if (e.key === 'carrotnotes_pinned_tools') {
      applyPinnedToolsUI();
    }
  });

  const carrotBtn = document.getElementById('carrot-menu-btn');
  const carrotMenu = document.getElementById('carrot-menu');
  carrotBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const isOpen = carrotMenu?.classList.contains('show');
    document.querySelectorAll('.dropdown-menu.show').forEach((m) => m.classList.remove('show'));
    if (!isOpen && carrotMenu) {
      carrotMenu.classList.add('show');
    }
  });

  carrotMenu?.querySelectorAll('.carrot-menu-row').forEach((row) => {
    row.addEventListener('click', (e) => {
      if (e.target.closest('.carrot-pin-btn')) return;
      e.preventDefault();
      e.stopPropagation();
      carrotMenu.classList.remove('show');
      executeCarrotAction(row.getAttribute('data-carrot-action'));
    });
  });

  carrotMenu?.querySelectorAll('.carrot-pin-btn').forEach((pinBtn) => {
    pinBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      togglePinnedTool(pinBtn.getAttribute('data-pin-tool'));
    });
  });

  document.getElementById('dashboard-bar-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (invoke) {
      invoke('open_dashboard').catch(console.error);
    }
  });
}
