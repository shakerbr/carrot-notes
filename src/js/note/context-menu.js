import { state, isReadOnly, syncEditorContent } from './state.js';
import { formatDoc, updateFormatStates } from './formatting.js';
import { openNoteFindBar } from './find.js';
import { toggleNoteTagsBar, toggleNoteReminderBar } from './tags-reminders.js';

function getMenuEl() {
  return document.getElementById('note-context-menu');
}

export function closeNoteContextMenu() {
  const menu = getMenuEl();
  if (menu) menu.style.display = 'none';
}

function getSelectedText() {
  const active = document.activeElement;
  if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
    const start = active.selectionStart ?? 0;
    const end = active.selectionEnd ?? 0;
    return active.value.slice(start, end);
  }
  const sel = window.getSelection();
  return sel ? sel.toString() : '';
}

function hasTextSelection() {
  return getSelectedText().length > 0;
}

async function copySelection() {
  const text = getSelectedText();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
  } catch (_) {
    document.execCommand('copy');
  }
}

async function cutSelection() {
  if (isReadOnly()) return;
  const text = getSelectedText();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
  } catch (_) {}

  const active = document.activeElement;
  if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
    const start = active.selectionStart ?? 0;
    const end = active.selectionEnd ?? 0;
    active.setRangeText('', start, end, 'start');
    active.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }

  if (state.noteEditor && !state.noteEditor.state.selection.empty) {
    state.noteEditor.chain().focus().deleteSelection().run();
    syncEditorContent();
  } else {
    document.execCommand('cut');
  }
}

async function pasteClipboard() {
  if (isReadOnly()) return;
  let text = '';
  try {
    text = await navigator.clipboard.readText();
  } catch (_) {
    document.execCommand('paste');
    return;
  }
  if (!text) return;

  const active = document.activeElement;
  if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
    const start = active.selectionStart ?? active.value.length;
    const end = active.selectionEnd ?? active.value.length;
    active.setRangeText(text, start, end, 'end');
    active.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }

  if (state.noteEditor) {
    state.noteEditor.chain().focus().insertContent(text).run();
    syncEditorContent();
  }
}

function selectAllContent() {
  const active = document.activeElement;
  if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
    active.select();
    return;
  }
  if (state.noteEditor) {
    state.noteEditor.chain().focus().selectAll().run();
  }
}

function updateMenuItemStates() {
  const menu = getMenuEl();
  if (!menu) return;

  const locked = isReadOnly();
  const hasSel = hasTextSelection();

  const cutBtn = menu.querySelector('[data-ctx-action="cut"]');
  const copyBtn = menu.querySelector('[data-ctx-action="copy"]');
  const pasteBtn = menu.querySelector('[data-ctx-action="paste"]');
  const fmtRow = document.getElementById('note-ctx-format-row');

  if (cutBtn) cutBtn.disabled = locked || !hasSel;
  if (copyBtn) copyBtn.disabled = !hasSel;
  if (pasteBtn) pasteBtn.disabled = locked;

  if (fmtRow) {
    fmtRow.querySelectorAll('.note-ctx-fmt-btn').forEach((btn) => {
      btn.disabled = locked;
      const fmt = btn.getAttribute('data-ctx-format');
      let active = false;
      if (state.noteEditor && !locked) {
        try {
          if (fmt === 'bold') active = state.noteEditor.isActive('bold');
          else if (fmt === 'italic') active = state.noteEditor.isActive('italic');
          else if (fmt === 'strike') active = state.noteEditor.isActive('strike');
          else if (fmt === 'code') active = state.noteEditor.isActive('code');
          else if (fmt === 'taskList') active = state.noteEditor.isActive('taskList');
        } catch (_) {}
      }
      btn.classList.toggle('is-active', active);
    });
  }
}

function openNoteContextMenu(clientX, clientY) {
  const menu = getMenuEl();
  if (!menu) return;

  updateMenuItemStates();
  menu.style.display = 'block';
  menu.style.left = '0px';
  menu.style.top = '0px';

  const pad = 8;
  const rect = menu.getBoundingClientRect();
  const maxX = Math.max(pad, window.innerWidth - rect.width - pad);
  const maxY = Math.max(pad, window.innerHeight - rect.height - pad);
  const x = Math.min(Math.max(pad, clientX), maxX);
  const y = Math.min(Math.max(pad, clientY), maxY);

  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;
}

export function initNoteContextMenu() {
  const menu = getMenuEl();
  if (!menu) return;

  if (navigator.platform && /mac/i.test(navigator.platform)) {
    menu.querySelectorAll('.note-ctx-shortcut').forEach((el) => {
      el.textContent = el.textContent.replace(/^Ctrl\+/, '⌘');
    });
  }

  document.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    openNoteContextMenu(e.clientX, e.clientY);
  });

  menu.addEventListener('mousedown', (e) => {
    // Keep editor selection intact while clicking menu buttons
    e.preventDefault();
  });

  menu.addEventListener('click', (e) => {
    const actionBtn = e.target.closest('[data-ctx-action]');
    if (actionBtn && !actionBtn.disabled) {
      const action = actionBtn.getAttribute('data-ctx-action');
      closeNoteContextMenu();
      switch (action) {
        case 'cut':
          cutSelection();
          break;
        case 'copy':
          copySelection();
          break;
        case 'paste':
          pasteClipboard();
          break;
        case 'select-all':
          selectAllContent();
          break;
        case 'find':
          openNoteFindBar();
          break;
        case 'tags':
          toggleNoteTagsBar();
          break;
        case 'reminder':
          toggleNoteReminderBar();
          break;
      }
      return;
    }

    const fmtBtn = e.target.closest('[data-ctx-format]');
    if (fmtBtn && !fmtBtn.disabled && state.noteEditor) {
      const fmt = fmtBtn.getAttribute('data-ctx-format');
      closeNoteContextMenu();
      switch (fmt) {
        case 'bold':
          formatDoc('bold');
          break;
        case 'italic':
          formatDoc('italic');
          break;
        case 'strike':
          formatDoc('strikeThrough');
          break;
        case 'code':
          state.noteEditor.chain().focus().toggleCode().run();
          syncEditorContent();
          updateFormatStates();
          break;
        case 'taskList':
          formatDoc('insertChecklist');
          break;
      }
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#note-context-menu')) {
      closeNoteContextMenu();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeNoteContextMenu();
    }
  });

  window.addEventListener('blur', closeNoteContextMenu);
  window.addEventListener('resize', closeNoteContextMenu);
}
