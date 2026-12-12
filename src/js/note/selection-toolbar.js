import { state, isReadOnly, persistNotes } from './state.js';
import { formatDoc } from './formatting.js';

let initialized = false;
let toolbarEl = null;
let noteCardEl = null;

export function isSelectionToolbarFeatureEnabled() {
  return state.settings.enableSelectionToolbar !== false;
}

export function isSelectionToolbarEnabled() {
  if (!isSelectionToolbarFeatureEnabled()) return false;
  if (state.noteData && typeof state.noteData.showSelectionToolbar === 'boolean') {
    return state.noteData.showSelectionToolbar;
  }
  return true;
}

export function updateSelectionToolbarMenuUI() {
  const row = document.getElementById('carrot-selection-toolbar-row');
  if (!row) return;
  const featureOn = isSelectionToolbarFeatureEnabled();
  const active = isSelectionToolbarEnabled();
  row.style.display = featureOn ? '' : 'none';
  row.classList.toggle('active', active);
}

export function hideSelectionToolbar() {
  if (toolbarEl) {
    toolbarEl.classList.remove('visible');
  }
}

export function updateSelectionToolbar() {
  updateSelectionToolbarMenuUI();
  if (!toolbarEl || !noteCardEl) return;

  if (
    !isSelectionToolbarEnabled() ||
    isReadOnly() ||
    state.isShaded ||
    state.isWindowDragging ||
    !state.noteEditor ||
    !state.noteEditor.isFocused
  ) {
    hideSelectionToolbar();
    return;
  }

  const { selection } = state.noteEditor.state;
  if (!selection || selection.empty || selection.from === selection.to) {
    hideSelectionToolbar();
    return;
  }

  // Don't pop up over code blocks or node selections (e.g. clicking an image)
  if (state.noteEditor.isActive('codeBlock') || selection.node) {
    hideSelectionToolbar();
    return;
  }

  const domSel = window.getSelection();
  if (!domSel || domSel.rangeCount === 0 || domSel.isCollapsed) {
    hideSelectionToolbar();
    return;
  }

  const range = domSel.getRangeAt(0);
  const selRect = range.getBoundingClientRect();
  if (!selRect || (selRect.width === 0 && selRect.height === 0)) {
    hideSelectionToolbar();
    return;
  }

  const cardRect = noteCardEl.getBoundingClientRect();
  const margin = 8;

  // Sync active button highlights
  const activeMap = {
    bold: state.noteEditor.isActive('bold'),
    italic: state.noteEditor.isActive('italic'),
    underline: state.noteEditor.isActive('underline'),
    strikeThrough: state.noteEditor.isActive('strike'),
    highlight: state.noteEditor.isActive('highlight'),
    code: state.noteEditor.isActive('code'),
  };
  toolbarEl.querySelectorAll('.sel-tb-btn[data-sel-cmd]').forEach((btn) => {
    const cmd = btn.getAttribute('data-sel-cmd');
    if (cmd && Object.prototype.hasOwnProperty.call(activeMap, cmd)) {
      btn.classList.toggle('active', !!activeMap[cmd]);
    }
  });

  // Measure toolbar dimensions (element is always layout-measurable via visibility/opacity)
  const tbWidth = toolbarEl.offsetWidth || 196;
  const tbHeight = toolbarEl.offsetHeight || 30;

  const relLeftCenter = selRect.left - cardRect.left + selRect.width / 2;
  let left = relLeftCenter - tbWidth / 2;
  left = Math.max(margin, Math.min(left, cardRect.width - tbWidth - margin));

  const relTop = selRect.top - cardRect.top;
  const relBottom = selRect.bottom - cardRect.top;
  const headerGuard = 42;
  let top = relTop - tbHeight - 8;
  if (top < headerGuard) {
    top = relBottom + 8;
  }
  top = Math.max(margin, Math.min(top, cardRect.height - tbHeight - margin));

  toolbarEl.style.left = `${Math.round(left)}px`;
  toolbarEl.style.top = `${Math.round(top)}px`;
  toolbarEl.classList.add('visible');
}

export function initSelectionToolbar() {
  if (initialized) return;
  initialized = true;

  toolbarEl = document.getElementById('selection-format-toolbar');
  noteCardEl = document.getElementById('note-card');
  if (!toolbarEl || !noteCardEl) return;

  // Prevent mousedown from collapsing the editor selection
  toolbarEl.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });

  toolbarEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.sel-tb-btn[data-sel-cmd]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const cmd = btn.getAttribute('data-sel-cmd');
    if (cmd) {
      formatDoc(cmd);
      requestAnimationFrame(() => updateSelectionToolbar());
    }
  });

  // Hide on Escape or editor scroll
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && toolbarEl?.classList.contains('visible')) {
      hideSelectionToolbar();
    }
  });

  const editorHost = document.getElementById('editor-host');
  editorHost?.addEventListener('scroll', () => hideSelectionToolbar(), { passive: true, capture: true });

  window.__carrotToggleSelectionToolbar = () => {
    if (!state.noteData || !isSelectionToolbarFeatureEnabled()) return;
    const next = !isSelectionToolbarEnabled();
    state.noteData.showSelectionToolbar = next;
    persistNotes();
    updateSelectionToolbar();
  };

  updateSelectionToolbarMenuUI();
}
