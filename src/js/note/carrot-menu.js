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
  color: true,
  font: true,
  format: true,
  aot: true,
  shade: false,
};

const TOOL_DROPDOWN_MAP = {
  color: { btnId: 'color-dropdown-btn', menuId: 'color-dropdown-menu' },
  font: { btnId: 'font-dropdown-btn', menuId: 'font-dropdown-menu' },
  format: { btnId: 'format-dropdown-btn', menuId: 'format-dropdown-menu' },
};

let unpinPopoverEl = null;

function hideUnpinPopover() {
  if (unpinPopoverEl) {
    unpinPopoverEl.remove();
    unpinPopoverEl = null;
  }
}

function showUnpinPopover(toolId, anchorBtn) {
  hideUnpinPopover();
  if (!anchorBtn || !toolId) return;
  const pop = document.createElement('button');
  pop.type = 'button';
  const isDark = document.getElementById('note-card')?.classList.contains('theme-dark');
  pop.className = `toolbar-unpin-popover no-drag${isDark ? ' dark' : ''}`;
  pop.innerHTML =
    '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="2" x2="22" y2="22"></line><line x1="12" y1="17" x2="12" y2="22"></line><path d="M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V17h12"></path><path d="M15 9.34V5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1"></path></svg>' +
    '<span>Unpin from toolbar</span>';
  pop.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    togglePinnedTool(toolId);
    hideUnpinPopover();
  });
  document.body.appendChild(pop);
  const rect = anchorBtn.getBoundingClientRect();
  const popWidth = pop.offsetWidth || 136;
  const left = Math.max(8, Math.min(window.innerWidth - popWidth - 8, rect.right - popWidth));
  const top = Math.min(window.innerHeight - 40, rect.bottom + 4);
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
  unpinPopoverEl = pop;
}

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
      const parentDropdown = barBtn.closest('.dropdown');
      if (parentDropdown && !parentDropdown.classList.contains('carrot-menu-wrap')) {
        parentDropdown.classList.toggle('dropdown-unpinned', !isPinned);
      }
    }
    const hideRow = document.querySelector(`[data-hide-when-pinned="${toolId}"]`);
    if (hideRow) {
      hideRow.style.display = isPinned ? 'none' : '';
    }
    const pinBtn = document.querySelector(`[data-pin-tool="${toolId}"]`);
    if (pinBtn) {
      pinBtn.classList.toggle('pinned', !!isPinned);
      pinBtn.title = isPinned ? 'Unpin from toolbar' : 'Pin to toolbar';
    }
  });

  // Hide separator above style tools if all 3 (color, font, format) are pinned
  const styleSep = document.getElementById('carrot-style-sep');
  if (styleSep) {
    const anyStyleInMenu = !pinned.color || !pinned.font || !pinned.format;
    styleSep.style.display = anyStyleInMenu ? '' : 'none';
  }
}

export function openToolDropdown(toolId) {
  if (isReadOnly()) return;
  const entry = TOOL_DROPDOWN_MAP[toolId];
  if (!entry) return;
  const menu = document.getElementById(entry.menuId);
  const btn = document.getElementById(entry.btnId);
  if (!menu) return;
  const wasOpen = menu.classList.contains('show');
  closeAllDropdowns();
  if (!wasOpen) {
    const isDetached = !btn || btn.style.display === 'none';
    menu.classList.toggle('detached-anchor', isDetached);
    menu.classList.add('show');
    if (toolId === 'format') {
      updateFormatStates();
    }
  }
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
  } else if (action === 'color' || action === 'font' || action === 'format') {
    openToolDropdown(action);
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
  const toggleDropdown = (toolId) => {
    const entry = TOOL_DROPDOWN_MAP[toolId];
    if (!entry) return;
    const btn = document.getElementById(entry.btnId);
    btn?.addEventListener('click', (e) => {
      e.stopPropagation();
      hideUnpinPopover();
      openToolDropdown(toolId);
    });
  };

  const fmtBtn = document.getElementById('format-dropdown-btn');
  fmtBtn?.addEventListener('mousedown', (e) => e.preventDefault());

  toggleDropdown('color');
  toggleDropdown('font');
  toggleDropdown('format');

  document.addEventListener('click', () => {
    closeAllDropdowns();
    hideUnpinPopover();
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
  const formatMod = (key) => {
    if (!isMac) return `Ctrl+${key}`;
    return `⌘${key.replace(/^Shift\+/, '⇧')}`;
  };
  document.querySelectorAll('#carrot-menu .carrot-menu-shortcut').forEach((el) => {
    const key = el.getAttribute('data-shortcut-key');
    if (key) el.textContent = formatMod(key);
  });
  if (isMac) {
    document.querySelectorAll('#format-dropdown-menu .shortcut').forEach((el) => {
      if (el.textContent) {
        el.textContent = el.textContent.replace(/Ctrl\+Shift\+/g, '⌘⇧').replace(/Ctrl\+/g, '⌘');
      }
    });
  }
  const findBtnEl = document.getElementById('find-btn');
  if (findBtnEl) findBtnEl.title = `Find in Note (${formatMod('F')}) — Right-click to unpin`;
  const saveBtnEl = document.getElementById('save-btn');
  if (saveBtnEl) saveBtnEl.title = `Save changes (${formatMod('S')}) — Right-click to unpin`;
  const colorBtnEl = document.getElementById('color-dropdown-btn');
  if (colorBtnEl) colorBtnEl.title = `Change Color (${formatMod('Shift+P')}) — Right-click to unpin`;
  const fontBtnEl = document.getElementById('font-dropdown-btn');
  if (fontBtnEl) fontBtnEl.title = `Font Styles (${formatMod('Shift+F')}) — Right-click to unpin`;
  const formatBtnEl = document.getElementById('format-dropdown-btn');
  if (formatBtnEl) formatBtnEl.title = `Format Text (${formatMod('Shift+M')}) — Right-click to unpin`;

  // Right-click any pinned toolbar button to unpin it directly from the header
  document.querySelectorAll('#actions-list [data-tool-id], #always-top-btn[data-tool-id], #shade-btn[data-tool-id]').forEach((btn) => {
    btn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeAllDropdowns();
      const toolId = btn.getAttribute('data-tool-id');
      if (toolId) showUnpinPopover(toolId, btn);
    });
  });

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
    hideUnpinPopover();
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
