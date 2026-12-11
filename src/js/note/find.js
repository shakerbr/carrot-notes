import { state, isReadOnly } from './state.js';

let noteFindMatches = [];
let noteFindIndex = -1;

function collectNoteFindMatches(query) {
  noteFindMatches = [];
  if (!state.noteEditor || !query) return;
  const needle = query.toLowerCase();
  state.noteEditor.state.doc.descendants((node, pos) => {
    if (!node.isTextblock) return;
    let fullText = '';
    const posMap = [];
    node.forEach((child, offset) => {
      if (child.isText && child.text) {
        const basePos = pos + 1 + offset;
        for (let i = 0; i < child.text.length; i++) {
          fullText += child.text[i];
          posMap.push(basePos + i);
        }
      }
    });
    const textLower = fullText.toLowerCase();
    let searchFrom = 0;
    while (searchFrom <= textLower.length - needle.length) {
      const idx = textLower.indexOf(needle, searchFrom);
      if (idx === -1) break;
      const from = posMap[idx];
      const to = posMap[idx + needle.length - 1] + 1;
      noteFindMatches.push({ from, to });
      searchFrom = idx + Math.max(needle.length, 1);
    }
    return false;
  });
}

function updateNoteFindCountUI() {
  const countEl = document.getElementById('note-find-count');
  if (!countEl) return;
  if (noteFindMatches.length === 0) {
    countEl.textContent = '0/0';
  } else {
    countEl.textContent = `${noteFindIndex + 1}/${noteFindMatches.length}`;
  }
}

function applyNoteFindDecorations() {
  if (!state.noteEditor) return;
  try {
    if (state.noteEditor.commands && typeof state.noteEditor.commands.setCarrotSearchMatches === 'function') {
      state.noteEditor.commands.setCarrotSearchMatches(noteFindMatches, noteFindIndex);
    }
  } catch (err) {
    console.error('Failed to apply search highlights:', err);
  }
}

export function jumpToNoteFindMatch(index, focusInput = false) {
  if (!state.noteEditor || noteFindMatches.length === 0) {
    noteFindIndex = -1;
    applyNoteFindDecorations();
    updateNoteFindCountUI();
    return;
  }
  const len = noteFindMatches.length;
  noteFindIndex = ((index % len) + len) % len;
  const match = noteFindMatches[noteFindIndex];
  applyNoteFindDecorations();
  try {
    const domInfo = state.noteEditor.view.domAtPos(match.from);
    const node = domInfo && domInfo.node;
    const el = node && (node.nodeType === 3 ? node.parentElement : node);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  } catch (err) {
    console.error('Failed to scroll to find match:', err);
  }
  updateNoteFindCountUI();
  if (focusInput) {
    document.getElementById('note-find-input')?.focus();
  }
}

export function runNoteFind(jumpFirst = true) {
  const input = document.getElementById('note-find-input');
  const query = input ? input.value : '';
  collectNoteFindMatches(query);
  if (noteFindMatches.length === 0) {
    noteFindIndex = -1;
    applyNoteFindDecorations();
    updateNoteFindCountUI();
    return;
  }
  if (jumpFirst) {
    jumpToNoteFindMatch(0, true);
  } else {
    if (noteFindIndex >= noteFindMatches.length) noteFindIndex = 0;
    applyNoteFindDecorations();
    updateNoteFindCountUI();
  }
}

export function openNoteFindBar() {
  const bar = document.getElementById('note-find-bar');
  const input = document.getElementById('note-find-input');
  if (!bar || !input) return;
  const tagsBar = document.getElementById('note-tags-bar');
  const remBar = document.getElementById('note-reminder-bar');
  const remStrip = document.getElementById('note-reminders-strip');
  if (tagsBar) tagsBar.style.display = 'none';
  if (remBar) remBar.style.display = 'none';
  if (remStrip) remStrip.style.display = 'none';
  bar.style.display = 'flex';
  if (state.noteEditor && !state.noteEditor.state.selection.empty) {
    const selected = state.noteEditor.state.doc.textBetween(
      state.noteEditor.state.selection.from,
      state.noteEditor.state.selection.to,
      ' '
    ).trim();
    if (selected && !selected.includes('\n')) {
      input.value = selected;
    }
  }
  input.focus();
  input.select();
  runNoteFind(true);
}

export function closeNoteFindBar() {
  const bar = document.getElementById('note-find-bar');
  if (bar) bar.style.display = 'none';
  noteFindMatches = [];
  noteFindIndex = -1;
  applyNoteFindDecorations();
  if (state.noteEditor && !isReadOnly()) {
    state.noteEditor.commands.focus();
  }
}

export function initNoteFindBar() {
  document.getElementById('find-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const bar = document.getElementById('note-find-bar');
    if (bar && bar.style.display !== 'none') {
      closeNoteFindBar();
    } else {
      openNoteFindBar();
    }
  });

  const findInput = document.getElementById('note-find-input');
  findInput?.addEventListener('input', () => runNoteFind(true));
  findInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeNoteFindBar();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (noteFindMatches.length === 0) {
        runNoteFind(true);
      } else {
        jumpToNoteFindMatch(noteFindIndex + (e.shiftKey ? -1 : 1), true);
      }
    }
  });

  document.getElementById('note-find-prev')?.addEventListener('click', (e) => {
    e.preventDefault();
    jumpToNoteFindMatch(noteFindIndex - 1, true);
  });
  document.getElementById('note-find-next')?.addEventListener('click', (e) => {
    e.preventDefault();
    jumpToNoteFindMatch(noteFindIndex + 1, true);
  });
  document.getElementById('note-find-close')?.addEventListener('click', (e) => {
    e.preventDefault();
    closeNoteFindBar();
  });
}
