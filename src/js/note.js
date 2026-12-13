import { setupWindowResizeHandles } from './shared/window-resize.js';
import { initPointerScroll } from './shared/pointer-scroll.js';
import { applyPlatformLabelsToDOM, hydratePlatformInfo } from './shared/platform.js';
import {
  invoke,
  listen,
  appWindow,
  state,
  isReadOnly,
  getEditorContent,
  loadLatestNotes,
  persistNotes,
  persistNoteGeometry,
  markUnsavedChanges,
  clearUnsavedChanges,
  saveNoteManual,
  scheduleAutosave,
  syncEditorContent,
} from './note/state.js';
import {
  applyEditorTypography,
  buildColorDropdownMenu,
  buildFontDropdownMenu,
  applyColor,
  applyFontFamily,
  applyFontSize,
} from './note/theme.js';
import { formatDoc, updateFormatStates } from './note/formatting.js';
import { openNoteFindBar, initNoteFindBar } from './note/find.js';
import { setupDropdowns, initCarrotMenu, applyPinnedToolsUI, openToolDropdown } from './note/carrot-menu.js';
import { initTagsAndReminders, refreshTagsUI, refreshReminderUI } from './note/tags-reminders.js';
import { initNoteContextMenu } from './note/context-menu.js';
import { initSelectionToolbar, updateSelectionToolbar, hideSelectionToolbar } from './note/selection-toolbar.js';

function updateTemporaryIndicator() {
  const editTitleBtn = document.getElementById('edit-title-btn');
  if (!editTitleBtn || !state.noteData) return;
  const isTemp = !!state.noteData.isTemporary;
  editTitleBtn.classList.toggle('temp-note-indicator', isTemp);
  editTitleBtn.title = isTemp ? 'Temporary note — excluded from sync' : 'Rename Note';
}

function setEditorEditable(editable) {
  if (!state.noteEditor) return;
  state.noteEditor.setEditable(editable);
}

function updateAlwaysOnTopUI() {
  const alwaysTopBtn = document.getElementById('always-top-btn');
  if (alwaysTopBtn) {
    alwaysTopBtn.classList.toggle('active', !!state.isAlwaysOnTop);
  }
  document.querySelector('#carrot-menu [data-carrot-action="aot"]')?.classList.toggle('active', !!state.isAlwaysOnTop);
}

function updateArchiveMenuUI() {
  const row = document.getElementById('carrot-archive-row');
  const label = document.getElementById('carrot-archive-label');
  const hint = document.getElementById('carrot-archive-hint');
  if (!row) return;
  const showRow = state.settings.showArchiveInNoteMenu !== false;
  const isArchived = !!state.noteData?.archived;
  row.style.display = showRow ? '' : 'none';
  row.classList.toggle('active', isArchived);
  if (label) {
    label.textContent = isArchived ? 'Unarchive Note' : 'Archive Note';
  }
  if (hint) {
    hint.style.display = !isArchived && state.settings.closeNoteOnArchive !== false ? '' : 'none';
  }
}

function isShadeFeatureEnabled() {
  return state.settings.enableShadeMode !== false;
}

function isChecklistFeatureEnabled() {
  if (state.settings.enableChecklistProgress !== undefined) {
    return state.settings.enableChecklistProgress !== false;
  }
  return state.settings.showChecklistProgress !== false;
}

function isChecklistBarEnabled() {
  if (!isChecklistFeatureEnabled()) return false;
  if (state.noteData && typeof state.noteData.showChecklistProgress === 'boolean') {
    return state.noteData.showChecklistProgress;
  }
  return state.settings.defaultChecklistProgress !== false;
}

function getLinkHintText() {
  if (isReadOnly()) return 'Click to open link';
  const isMac = !!(navigator.platform && /mac/i.test(navigator.platform));
  return isMac ? '⌘+Click to open link' : 'Ctrl+Click to open link';
}

function updateShadeUI() {
  const noteCardEl = document.getElementById('note-card');
  const shadeBtn = document.getElementById('shade-btn');
  const shadeRow = document.getElementById('carrot-shade-row');
  const shadeLabel = document.getElementById('carrot-shade-label');
  const enabled = isShadeFeatureEnabled();
  const shaded = enabled && !!state.isShaded;

  if (shadeRow) {
    shadeRow.style.display = enabled ? '' : 'none';
    shadeRow.classList.toggle('active', shaded);
  }
  if (enabled) {
    applyPinnedToolsUI();
  } else if (shadeBtn) {
    shadeBtn.style.display = 'none';
  }
  if (shadeLabel) {
    shadeLabel.textContent = shaded ? 'Expand Note' : 'Roll Up Note';
  }

  noteCardEl?.classList.toggle('shaded', shaded);
  document.body.classList.toggle('note-shaded', shaded);
  if (shadeBtn) {
    shadeBtn.classList.toggle('active', shaded);
    shadeBtn.title = shaded ? 'Expand note (double-click header)' : 'Roll up note (double-click header)';
    shadeBtn.setAttribute('aria-label', shaded ? 'Expand note' : 'Roll up note');
    shadeBtn.innerHTML = shaded
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"></polyline></svg>';
  }
  updateChecklistBar();
}

function showNoteToast(message) {
  const toastEl = document.getElementById('format-toast');
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toastEl._hideTimer);
  toastEl._hideTimer = setTimeout(() => toastEl.classList.remove('show'), 1500);
}

function updateChecklistBar() {
  const bar = document.getElementById('checklist-bar');
  const fill = document.getElementById('checklist-bar-fill');
  const text = document.getElementById('checklist-bar-text');
  const clearBtn = document.getElementById('checklist-clear-btn');
  const editorHost = document.getElementById('editor-host');
  const checklistRow = document.getElementById('carrot-checklist-row');
  const featureEnabled = isChecklistFeatureEnabled();
  const enabled = isChecklistBarEnabled();

  if (checklistRow) {
    checklistRow.style.display = featureEnabled ? '' : 'none';
    checklistRow.classList.toggle('active', enabled);
  }
  if (!bar || !editorHost) return;

  if (state.isShaded || !enabled) {
    bar.style.display = 'none';
    return;
  }

  const items = editorHost.querySelectorAll('li[data-type="taskItem"]');
  const total = items.length;
  if (total === 0) {
    bar.style.display = 'none';
    return;
  }

  let done = 0;
  items.forEach((item) => {
    if (item.getAttribute('data-checked') === 'true') done += 1;
  });

  bar.style.display = 'flex';
  const pct = Math.round((done / total) * 100);
  if (fill) fill.style.width = `${pct}%`;
  if (text) text.textContent = `${done}/${total} done`;
  if (clearBtn) {
    clearBtn.style.display = done > 0 && !isReadOnly() ? 'inline-flex' : 'none';
  }
}

function clearCompletedChecklistItems() {
  if (isReadOnly() || !state.noteEditor) return;
  const { state: edState, view } = state.noteEditor;
  const ranges = [];
  edState.doc.descendants((node, pos) => {
    if (node.type.name === 'taskItem' && node.attrs?.checked) {
      ranges.push({ from: pos, to: pos + node.nodeSize });
      return false;
    }
    return true;
  });
  if (ranges.length === 0) return;

  let tr = edState.tr;
  for (let i = ranges.length - 1; i >= 0; i -= 1) {
    tr = tr.delete(ranges[i].from, ranges[i].to);
  }
  view.dispatch(tr);
  syncEditorContent();
  updateChecklistBar();
  showNoteToast(`Cleared ${ranges.length} completed item${ranges.length === 1 ? '' : 's'}`);
}

function extractUrlAtPoint(clientX, clientY) {
  let node = null;
  let offset = 0;
  if (document.caretPositionFromPoint) {
    const pos = document.caretPositionFromPoint(clientX, clientY);
    if (pos) {
      node = pos.offsetNode;
      offset = pos.offset;
    }
  } else if (document.caretRangeFromPoint) {
    const range = document.caretRangeFromPoint(clientX, clientY);
    if (range) {
      node = range.startContainer;
      offset = range.startOffset;
    }
  }
  if (!node || node.nodeType !== Node.TEXT_NODE) return null;
  const text = node.textContent || '';
  const urlRegex = /https?:\/\/[^\s<>()"']+/gi;
  let match;
  while ((match = urlRegex.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    if (offset >= start && offset <= end) {
      return match[0].replace(/[.,;:!?)\]]+$/, '');
    }
  }
  return null;
}

function handleEditorLinkClick(e) {
  const anchor = e.target?.closest?.('a[href]');
  const modPressed = e.ctrlKey || e.metaKey;
  const allowClick = modPressed || isReadOnly();
  let url = null;

  if (anchor) {
    const href = anchor.getAttribute('href') || '';
    if (/^https?:\/\//i.test(href)) {
      if (allowClick) {
        url = href;
      } else {
        e.preventDefault();
        showNoteToast(getLinkHintText());
        return;
      }
    }
  } else if (allowClick) {
    url = extractUrlAtPoint(e.clientX, e.clientY);
  }

  if (url && invoke) {
    e.preventDefault();
    e.stopPropagation();
    invoke('open_external_url', { url }).catch((err) => {
      console.error('open_external_url failed:', err);
    });
    showNoteToast('Opening link…');
  }
}

function handleEditorLinkHover(e) {
  const hintEl = document.getElementById('link-hover-hint');
  const editorHost = document.getElementById('editor-host');
  if (!hintEl || !editorHost) return;

  const anchor = e.target?.closest?.('a[href]');
  let hoveredUrl = null;
  if (anchor && /^https?:\/\//i.test(anchor.getAttribute('href') || '')) {
    hoveredUrl = anchor.getAttribute('href');
  } else {
    hoveredUrl = extractUrlAtPoint(e.clientX, e.clientY);
  }

  if (hoveredUrl) {
    editorHost.classList.add('url-hover');
    hintEl.textContent = getLinkHintText();
    hintEl.style.display = 'block';
  } else {
    editorHost.classList.remove('url-hover');
    hintEl.style.display = 'none';
  }
}

function hideLinkHoverHint() {
  const hintEl = document.getElementById('link-hover-hint');
  const editorHost = document.getElementById('editor-host');
  if (hintEl) hintEl.style.display = 'none';
  if (editorHost) editorHost.classList.remove('url-hover');
}

function updateReadOnlyUI() {
  const readOnlyActive = isReadOnly();
  const noteTitleInput = document.getElementById('note-title-input');
  const lockBtn = document.getElementById('lock-btn');

  if (readOnlyActive) {
    setEditorEditable(false);
    if (noteTitleInput) noteTitleInput.disabled = true;
    lockBtn?.classList.add('active');

    document.getElementById('font-dropdown-btn')?.classList.add('controls-disabled');
    document.getElementById('color-dropdown-btn')?.classList.add('controls-disabled');
    document.getElementById('format-dropdown-btn')?.classList.add('controls-disabled');
    document.getElementById('save-btn')?.classList.add('controls-disabled');

    if (lockBtn) {
      lockBtn.innerHTML = `
        <svg id="lock-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
          <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
        </svg>
      `;
    }
  } else {
    setEditorEditable(true);
    if (noteTitleInput) noteTitleInput.disabled = false;
    lockBtn?.classList.remove('active');

    document.getElementById('font-dropdown-btn')?.classList.remove('controls-disabled');
    document.getElementById('color-dropdown-btn')?.classList.remove('controls-disabled');
    document.getElementById('format-dropdown-btn')?.classList.remove('controls-disabled');
    document.getElementById('save-btn')?.classList.remove('controls-disabled');

    if (lockBtn) {
      lockBtn.innerHTML = `
        <svg id="lock-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
          <path d="M7 11V7a5 5 0 0 1 9.9-1"></path>
        </svg>
      `;
    }
  }
  initPointerScroll();
  document.querySelector('#carrot-menu [data-carrot-action="lock"]')?.classList.toggle('active', readOnlyActive);
  const lockHint = document.getElementById('carrot-lock-hint');
  if (lockHint) lockHint.style.display = state.settings.readOnlyMode ? '' : 'none';
  updateFormatStates();
  updateChecklistBar();
  updateSelectionToolbar();
}

function onEditorDocChanged() {
  if (isReadOnly() || !state.noteData) return;
  state.noteData.content = getEditorContent();
  updateChecklistBar();
  if (state.settings.autosave) {
    scheduleAutosave();
  } else {
    markUnsavedChanges();
  }
}

function initWysiwygEditor(initialContent) {
  const editorHostEl = document.getElementById('editor-host');
  if (!window.CarrotEditor || !editorHostEl) return;

  window.__carrotSave = () => {
    if (!isReadOnly()) saveNoteManual();
  };
  window.__carrotApplyLineFormat = (format) => {
    if (isReadOnly() || !state.noteEditor || !window.CarrotLineFormat) return;
    window.CarrotLineFormat.apply(state.noteEditor, format);
    syncEditorContent();
    updateFormatStates();
  };
  window.__carrotUpdateFormatStates = () => updateFormatStates();

  const {
    Editor, StarterKit, Underline, Highlight, TaskList, TaskItem, Placeholder, Markdown,
    CarrotImage, CarrotShortcuts, CarrotInputRules, CarrotSearchHighlight, BulletListNoInput, OrderedListNoInput,
  } = window.CarrotEditor;

  state.noteEditor = new Editor({
    element: editorHostEl,
    content: initialContent || '',
    contentType: 'markdown',
    editable: true,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        bulletList: false,
        orderedList: false,
      }),
      BulletListNoInput,
      OrderedListNoInput,
      Underline,
      Highlight.configure({ multicolor: false }),
      CarrotSearchHighlight,
      TaskList.configure({
        HTMLAttributes: { class: 'carrot-task-list', 'data-type': 'taskList' },
      }),
      TaskItem.configure({
        nested: true,
        HTMLAttributes: { class: 'carrot-task-item', 'data-type': 'taskItem' },
      }),
      Placeholder.configure({
        placeholder: 'Type thoughts here...',
      }),
      CarrotImage,
      Markdown,
      CarrotInputRules,
      CarrotShortcuts,
    ],
    editorProps: {
      attributes: {
        class: 'tiptap',
      },
      handlePaste(view, event, slice) {
        if (isReadOnly()) return false;
        // 1. Intercept WebKitGTK/native pastes where clipboardData was hidden from JS
        //    and the file manager's file path / file:// URI was injected into the slice.
        try {
          const sliceText = slice.content.textBetween(0, slice.content.size, '\n').trim();
          const slicePaths = extractLocalImagePathsFromText(sliceText, true);
          if (slicePaths.length > 0) {
            (async () => {
              for (const p of slicePaths) {
                await attachImagePathToEditor(p);
              }
            })();
            return true;
          }
          // Check link marks on pasted slice (e.g. file:///... anchor pasted by OS)
          const linkHrefs = [];
          slice.content.descendants((node) => {
            if (node.isText && node.marks?.length) {
              for (const m of node.marks) {
                if (m.type?.name === 'link' && m.attrs?.href) {
                  linkHrefs.push(m.attrs.href);
                }
              }
            }
          });
          if (linkHrefs.length > 0) {
            const hrefPaths = linkHrefs.map((h) => normalizePastedFilePath(h)).filter(Boolean);
            if (hrefPaths.length === linkHrefs.length) {
              (async () => {
                for (const p of hrefPaths) {
                  await attachImagePathToEditor(p);
                }
              })();
              return true;
            }
          }
        } catch (_) {}

        // 2. Intercept pasted fenced markdown code blocks (```lang\n...\n```)
        try {
          const plain = (
            event?.clipboardData?.getData('text/plain') ||
            slice.content.textBetween(0, slice.content.size, '\n') ||
            ''
          ).trim();
          const fenceMatch = plain.match(/^```([a-zA-Z0-9_+-]*)\r?\n([\s\S]*?)\r?\n```$/);
          if (fenceMatch && state.noteEditor) {
            const language = fenceMatch[1] || null;
            const code = fenceMatch[2];
            state.noteEditor
              .chain()
              .focus()
              .insertContent({
                type: 'codeBlock',
                attrs: language ? { language } : {},
                content: code ? [{ type: 'text', text: code }] : [],
              })
              .run();
            onEditorDocChanged();
            return true;
          }
        } catch (_) {}

        return false;
      },
    },
    onUpdate: () => {
      onEditorDocChanged();
      updateSelectionToolbar();
    },
    onSelectionUpdate: () => {
      updateFormatStates();
      updateSelectionToolbar();
    },
    onFocus: () => {
      updateFormatStates();
      updateSelectionToolbar();
    },
    onBlur: () => {
      updateFormatStates();
      hideSelectionToolbar();
    },
    onTransaction: () => updateFormatStates(),
  });

  applyEditorTypography();
  setupImageAttachments(editorHostEl);
  initSelectionToolbar();
}

const attachmentDataUrlCache = new Map();

window.__carrotResolveImage = async function resolveCarrotImage(filename) {
  if (!filename) return '';
  if (filename.startsWith('data:') || filename.startsWith('blob:')) return filename;
  if (attachmentDataUrlCache.has(filename)) {
    return attachmentDataUrlCache.get(filename);
  }
  if (!invoke || !state.noteData?.id) return '';
  try {
    const dataUrl = await invoke('read_note_attachment', {
      noteId: state.noteData.id,
      filename,
    });
    if (dataUrl) {
      attachmentDataUrlCache.set(filename, dataUrl);
      return dataUrl;
    }
  } catch (err) {
    console.warn('Failed to resolve image attachment:', filename, err);
  }
  return '';
};

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

const IMAGE_FILE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;

function isImageFileLike(file) {
  if (!file) return false;
  if (file.type && file.type.startsWith('image/')) return true;
  if (file.name && IMAGE_FILE_EXT_RE.test(file.name)) return true;
  return false;
}

function isImagePath(filePath) {
  return typeof filePath === 'string' && IMAGE_FILE_EXT_RE.test(filePath.trim());
}

function normalizePastedFilePath(rawLine) {
  let line = (rawLine || '').replace(/\0/g, '').trim();
  if (!line || line.startsWith('#')) return null;
  if (
    (line.startsWith('"') && line.endsWith('"')) ||
    (line.startsWith("'") && line.endsWith("'"))
  ) {
    line = line.slice(1, -1).trim();
  }
  if (/^file:\/\//i.test(line)) {
    let decoded = line.replace(/^file:\/\/localhost/i, '').replace(/^file:\/\//i, '');
    try {
      decoded = decodeURIComponent(decoded);
    } catch (_) {}
    // Windows file:///C:/... -> C:/...
    if (/^\/[A-Za-z]:[\\/]/.test(decoded)) {
      decoded = decoded.slice(1);
    }
    line = decoded.replace(/\0/g, '').trim();
  }
  const isAbsLocalPath = line.startsWith('/') || /^[A-Za-z]:[\\/]/.test(line);
  if (!isAbsLocalPath || !isImagePath(line)) return null;
  return line;
}

function extractLocalImagePathsFromText(text, allowActionHeader = false) {
  if (!text || typeof text !== 'string') return [];
  const rawLines = text
    .replace(/\0/g, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  if (rawLines.length === 0) return [];
  if (allowActionHeader && (rawLines[0] === 'copy' || rawLines[0] === 'cut')) {
    rawLines.shift();
    if (rawLines.length === 0) return [];
  }
  const paths = [];
  for (const line of rawLines) {
    const normalized = normalizePastedFilePath(line);
    if (!normalized) return [];
    paths.push(normalized);
  }
  return paths;
}

function extractLocalImagePathsFromClipboard(dt) {
  if (!dt) return [];
  const candidates = [
    [dt.getData('x-special/gnome-copied-files'), true],
    [dt.getData('text/uri-list'), false],
    [dt.getData('text/plain'), true],
  ];
  for (const [raw, allowHeader] of candidates) {
    const found = extractLocalImagePathsFromText(raw, allowHeader);
    if (found.length > 0) return found;
  }
  const html = dt.getData('text/html');
  if (html && /file:\/\//i.test(html)) {
    const matches = Array.from(html.matchAll(/(?:href|src)=["'](file:\/\/[^"']+)["']/gi))
      .map((m) => normalizePastedFilePath(m[1]))
      .filter(Boolean);
    if (matches.length > 0) return matches;
  }
  return [];
}

window.__carrotOnImageRemoved = function onCarrotImageRemoved(rawFilename) {
  if (rawFilename) {
    attachmentDataUrlCache.delete(rawFilename);
    if (
      invoke &&
      state.noteData?.id &&
      !rawFilename.startsWith('data:') &&
      !rawFilename.startsWith('blob:')
    ) {
      invoke('delete_note_attachment', {
        noteId: state.noteData.id,
        filename: rawFilename,
      }).catch(() => {});
    }
  }
  onEditorDocChanged();
};

function closeImageLightbox() {
  const existing = document.getElementById('carrot-image-lightbox');
  if (existing) existing.remove();
}

window.__carrotOpenImageExternal = async function openCarrotImageExternal(rawFilename) {
  if (!rawFilename || !invoke || !state.noteData?.id) return;
  if (rawFilename.startsWith('data:') || rawFilename.startsWith('blob:')) return;
  try {
    await invoke('open_note_attachment', {
      noteId: state.noteData.id,
      filename: rawFilename,
    });
  } catch (err) {
    console.warn('Failed to open image externally:', rawFilename, err);
  }
};

window.__carrotPreviewImage = function previewCarrotImage(displaySrc, rawFilename, alt) {
  if (!displaySrc) return;
  closeImageLightbox();

  const overlay = document.createElement('div');
  overlay.id = 'carrot-image-lightbox';
  overlay.className = 'carrot-image-lightbox';

  const img = document.createElement('img');
  img.className = 'carrot-lightbox-img';
  img.src = displaySrc;
  img.alt = alt || 'Image preview';

  const bar = document.createElement('div');
  bar.className = 'carrot-lightbox-bar';

  const caption = document.createElement('span');
  caption.className = 'carrot-lightbox-caption';
  caption.textContent = alt || rawFilename || 'Image';

  const actions = document.createElement('div');
  actions.className = 'carrot-lightbox-actions';

  if (invoke && state.noteData?.id && rawFilename && !rawFilename.startsWith('data:') && !rawFilename.startsWith('blob:')) {
    const openExtBtn = document.createElement('button');
    openExtBtn.type = 'button';
    openExtBtn.className = 'carrot-lightbox-btn';
    openExtBtn.textContent = 'Open Full Size';
    openExtBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      window.__carrotOpenImageExternal?.(rawFilename);
    });
    actions.appendChild(openExtBtn);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'carrot-lightbox-btn carrot-lightbox-close';
  closeBtn.textContent = '×';
  closeBtn.title = 'Close preview (Esc)';
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeImageLightbox();
  });
  actions.appendChild(closeBtn);

  bar.appendChild(caption);
  bar.appendChild(actions);

  overlay.appendChild(img);
  overlay.appendChild(bar);

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay || e.target === img) {
      closeImageLightbox();
    }
  });

  const onEsc = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeImageLightbox();
      document.removeEventListener('keydown', onEsc, true);
    }
  };
  document.addEventListener('keydown', onEsc, true);

  document.body.appendChild(overlay);
};

function insertImageIntoEditor(src, alt = 'image') {
  if (!src || !state.noteEditor || isReadOnly()) return;
  state.noteEditor
    .chain()
    .focus()
    .insertContent({ type: 'image', attrs: { src, alt } })
    .run();
  onEditorDocChanged();
}

async function attachImageFileToEditor(file) {
  if (!isImageFileLike(file) || !state.noteEditor || isReadOnly()) return;
  try {
    const dataUrl = await readFileAsDataUrl(file);
    if (!dataUrl) return;

    let src = dataUrl;
    const alt = (file.name || 'image').replace(/\.[^.]+$/, '');
    if (invoke && state.noteData?.id) {
      const savedFilename = await invoke('save_note_attachment', {
        noteId: state.noteData.id,
        filename: file.name || 'clipboard.png',
        base64Data: dataUrl,
      });
      if (savedFilename) {
        attachmentDataUrlCache.set(savedFilename, dataUrl);
        src = savedFilename;
      }
    }

    insertImageIntoEditor(src, alt);
  } catch (err) {
    console.error('Failed to attach image:', err);
  }
}

async function attachImagePathToEditor(filePath) {
  if (!isImagePath(filePath) || !invoke || !state.noteData?.id || !state.noteEditor || isReadOnly()) {
    return;
  }
  try {
    const resJson = await invoke('save_note_attachment_from_path', {
      noteId: state.noteData.id,
      filePath,
    });
    const res = JSON.parse(resJson || '{}');
    if (res.filename && res.dataUrl) {
      attachmentDataUrlCache.set(res.filename, res.dataUrl);
      insertImageIntoEditor(res.filename, res.alt || 'image');
    }
  } catch (err) {
    console.error('Failed to attach dropped image:', filePath, err);
  }
}

window.__carrotInsertImage = async function pickAndInsertCarrotImage() {
  if (isReadOnly() || !state.noteEditor) return;
  if (invoke && state.noteData?.id) {
    try {
      const resJson = await invoke('pick_and_save_note_attachment', {
        noteId: state.noteData.id,
      });
      const res = JSON.parse(resJson || '{}');
      if (res.cancelled) return;
      if (res.filename && res.dataUrl) {
        attachmentDataUrlCache.set(res.filename, res.dataUrl);
        insertImageIntoEditor(res.filename, res.alt || 'image');
      }
      return;
    } catch (err) {
      console.error('Failed to pick and insert image:', err);
      return;
    }
  }

  // Fallback for browser preview without Tauri
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = () => {
    const f = input.files?.[0];
    if (f) attachImageFileToEditor(f);
  };
  input.click();
};

let imageAttachmentListenersBound = false;

function setupImageAttachments(editorHostEl) {
  if (!editorHostEl || imageAttachmentListenersBound) return;
  imageAttachmentListenersBound = true;

  const noteCard = document.getElementById('note-card');

  // Capture-phase paste listener on window so we intercept clipboard images & file URIs before ProseMirror
  window.addEventListener(
    'paste',
    (e) => {
      if (isReadOnly() || !state.noteEditor) return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') &&
        !editorHostEl.contains(target)
      ) {
        return;
      }

      const dt = e.clipboardData;
      if (!dt) return;

      const imageFiles = [];
      if (dt.items && dt.items.length > 0) {
        for (const item of dt.items) {
          if (item.kind === 'file') {
            const f = item.getAsFile();
            if (isImageFileLike(f)) imageFiles.push(f);
          }
        }
      }
      if (imageFiles.length === 0 && dt.files && dt.files.length > 0) {
        for (const f of dt.files) {
          if (isImageFileLike(f)) imageFiles.push(f);
        }
      }

      if (imageFiles.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        imageFiles.forEach((f) => attachImageFileToEditor(f));
        return;
      }

      // Handle copying an image file in OS file manager (gnome-copied-files, text/uri-list, text/plain, text/html)
      const localPaths = extractLocalImagePathsFromClipboard(dt);
      if (localPaths.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        (async () => {
          for (const p of localPaths) {
            await attachImagePathToEditor(p);
          }
        })();
      }
    },
    true
  );

  // Tauri 2 native OS file drag-and-drop (default dragDropEnabled captures OS drops before HTML5 drop)
  const webview =
    window.__TAURI__?.webview?.getCurrentWebview?.() ||
    window.__TAURI__?.webviewWindow?.getCurrentWebviewWindow?.() ||
    appWindow;

  if (webview && typeof webview.onDragDropEvent === 'function') {
    webview
      .onDragDropEvent((event) => {
        const payload = event?.payload;
        if (!payload) return;
        if (payload.type === 'enter' || payload.type === 'over') {
          if (!isReadOnly()) {
            const paths = Array.isArray(payload.paths) ? payload.paths : [];
            if (paths.length === 0 || paths.some(isImagePath)) {
              noteCard?.classList.add('note-drop-active');
            }
          }
        } else if (payload.type === 'leave' || payload.type === 'cancel') {
          noteCard?.classList.remove('note-drop-active');
        } else if (payload.type === 'drop') {
          noteCard?.classList.remove('note-drop-active');
          if (isReadOnly()) return;
          const paths = (payload.paths || []).filter(isImagePath);
          if (paths.length > 0) {
            (async () => {
              for (const p of paths) {
                await attachImagePathToEditor(p);
              }
            })();
          }
        }
      })
      .catch((err) => console.warn('Failed to bind Tauri drag-drop listener:', err));
  }

  // HTML5 drag-and-drop fallback (e.g. dragging an image from a browser or non-Tauri preview)
  let dragDepth = 0;

  editorHostEl.addEventListener('dragenter', (e) => {
    if (isReadOnly()) return;
    if (Array.from(e.dataTransfer?.types || []).includes('Files')) {
      dragDepth++;
      noteCard?.classList.add('note-drop-active');
    }
  });

  editorHostEl.addEventListener('dragover', (e) => {
    if (isReadOnly()) return;
    if (Array.from(e.dataTransfer?.types || []).includes('Files')) {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    }
  });

  editorHostEl.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) noteCard?.classList.remove('note-drop-active');
  });

  editorHostEl.addEventListener('drop', (e) => {
    dragDepth = 0;
    noteCard?.classList.remove('note-drop-active');
    if (isReadOnly()) return;
    const files = Array.from(e.dataTransfer?.files || []).filter(isImageFileLike);
    if (files.length > 0) {
      e.preventDefault();
      files.forEach((f) => attachImageFileToEditor(f));
    }
  });
}

async function loadSettings() {
  if (invoke) {
    try {
      const sJson = await invoke('load_settings');
      const loaded = JSON.parse(sJson);
      state.settings = { ...state.settings, ...loaded };
    } catch (e) {
      console.error('Failed to load settings:', e);
    }
  }

  if (state.noteData) {
    buildFontDropdownMenu();
    applyFontFamily(state.noteData.fontFamily || state.settings.defaultFont.family);
    applyFontSize(state.noteData.fontSize || state.settings.defaultFont.size);
    applyEditorTypography();

    buildColorDropdownMenu();
    applyColor(state.noteData.theme || state.settings.defaultColor || 'theme-orange');
    if (!isShadeFeatureEnabled() && state.isShaded) {
      state.isShaded = false;
      state.noteData.shaded = false;
      if (invoke) {
        invoke('set_note_shaded', {
          shaded: false,
          expandedHeight: state.noteData.height || state.settings.defaultSize?.height || 300,
        }).catch(console.error);
      }
      persistNotes();
    }
    updateShadeUI();
    updateChecklistBar();
    updateArchiveMenuUI();
  }
}

// Expose applyColor hook used by scripts/capture-media.mjs demo stage
window.applyColor = applyColor;
window.formatDoc = formatDoc;
window.saveNoteManual = saveNoteManual;

async function initNoteWindow() {
  applyPlatformLabelsToDOM();
  hydratePlatformInfo(invoke).then(() => applyPlatformLabelsToDOM());
  const noteCardEl = document.getElementById('note-card');
  const noteTitleDisplay = document.getElementById('note-title-display');
  const noteTitleInput = document.getElementById('note-title-input');
  const editTitleBtn = document.getElementById('edit-title-btn');
  const cancelTitleBtn = document.getElementById('cancel-title-btn');

  // Window drag & resize handles
  if (appWindow) {
    const dragHeader = document.getElementById('drag-header');
    dragHeader?.addEventListener('mousedown', (e) => {
      if (!e.target.closest('.no-drag')) {
        if (e.detail >= 2) return;
        state.isWindowDragging = true;
        const sel = window.getSelection();
        if (sel) sel.removeAllRanges();
        appWindow.startDragging();
      }
    });
    dragHeader?.addEventListener('dblclick', (e) => {
      if (!e.target.closest('.no-drag') && isShadeFeatureEnabled()) {
        toggleShadeMode();
      }
    });
    document.addEventListener('mouseup', () => {
      state.isWindowDragging = false;
    });
    setupWindowResizeHandles(appWindow);
  }

  async function toggleShadeMode() {
    if (!state.noteData || !isShadeFeatureEnabled()) return;
    const nextShaded = !state.isShaded;
    if (nextShaded && appWindow) {
      try {
        const size = await appWindow.innerSize();
        const scale = (typeof appWindow.scaleFactor === 'function')
          ? (await appWindow.scaleFactor()) || 1
          : 1;
        const currentH = Math.round(size.height / scale);
        if (currentH >= 200) {
          state.noteData.height = currentH;
        }
      } catch (_) {
        // Keep previously saved height
      }
    }
    state.isShaded = nextShaded;
    state.noteData.shaded = nextShaded;
    updateShadeUI();
    if (invoke) {
      invoke('set_note_shaded', {
        shaded: nextShaded,
        expandedHeight: state.noteData.height || state.settings.defaultSize?.height || 300,
      }).catch((err) => console.error('set_note_shaded failed:', err));
    }
    persistNotes();
  }

  window.__carrotToggleShade = toggleShadeMode;
  window.__carrotToggleChecklistBar = () => {
    if (!state.noteData || !isChecklistFeatureEnabled()) return;
    state.noteData.showChecklistProgress = !isChecklistBarEnabled();
    updateChecklistBar();
    persistNotes();
  };
  window.__carrotToggleArchive = () => {
    if (!state.noteData) return;
    const nextArchived = !state.noteData.archived;
    state.noteData.archived = nextArchived;
    if (nextArchived) {
      state.noteData.pinned = false;
      if (state.settings.closeNoteOnArchive !== false) {
        state.noteData.isOpen = false;
      }
    }
    updateArchiveMenuUI();
    persistNotes();
    if (nextArchived && state.settings.closeNoteOnArchive !== false && appWindow) {
      setTimeout(() => appWindow.close(), 60);
    } else {
      showNoteToast(nextArchived ? 'Note archived' : 'Note unarchived');
    }
  };

  document.getElementById('shade-btn')?.addEventListener('click', () => {
    toggleShadeMode();
  });

  document.getElementById('checklist-clear-btn')?.addEventListener('click', () => {
    clearCompletedChecklistItems();
  });

  const editorHostEl = document.getElementById('editor-host');
  editorHostEl?.addEventListener('click', handleEditorLinkClick);
  editorHostEl?.addEventListener('mousemove', handleEditorLinkHover);
  editorHostEl?.addEventListener('mouseleave', hideLinkHoverHint);

  // Toolbar controls
  document.getElementById('always-top-btn')?.addEventListener('click', () => {
    state.isAlwaysOnTop = !state.isAlwaysOnTop;
    if (state.noteData) state.noteData.alwaysOnTop = state.isAlwaysOnTop;
    updateAlwaysOnTopUI();
    if (appWindow && invoke) {
      invoke('set_always_on_top', { alwaysOnTop: state.isAlwaysOnTop, noteId: state.noteId }).catch(console.error);
    }
    persistNotes();
  });

  document.getElementById('lock-btn')?.addEventListener('click', () => {
    state.isLocked = !state.isLocked;
    if (state.noteData) state.noteData.readOnly = state.isLocked;
    updateReadOnlyUI();
    persistNotes();
  });

  document.getElementById('save-btn')?.addEventListener('click', () => {
    if (isReadOnly()) return;
    saveNoteManual();
  });

  document.getElementById('close-btn')?.addEventListener('click', () => {
    if (appWindow) appWindow.close();
  });

  // Global keyboard shortcuts inside note window
  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && !e.shiftKey && !e.altKey && key === 'k') {
      e.preventDefault();
      if (invoke) invoke('open_command_palette').catch(() => {});
      return;
    }
    if (mod && !e.shiftKey && !e.altKey && key === 'f') {
      e.preventDefault();
      openNoteFindBar();
      return;
    }
    if (mod && !e.shiftKey && !e.altKey && key === 'w') {
      e.preventDefault();
      if (appWindow) appWindow.close();
      return;
    }
    if (mod && e.shiftKey && !e.altKey && key === 't') {
      e.preventDefault();
      if (typeof window.__carrotToggleSelectionToolbar === 'function') {
        window.__carrotToggleSelectionToolbar();
      }
      return;
    }
    if (isReadOnly()) return;
    if (mod && !e.shiftKey && !e.altKey && key === 's') {
      e.preventDefault();
      saveNoteManual();
      return;
    }
    if (mod && e.shiftKey && !e.altKey && key === 'p') {
      e.preventDefault();
      openToolDropdown('color');
      return;
    }
    if (mod && e.shiftKey && !e.altKey && key === 'f') {
      e.preventDefault();
      openToolDropdown('font');
      return;
    }
    if (mod && e.shiftKey && !e.altKey && key === 'm') {
      e.preventDefault();
      openToolDropdown('format');
    }
  });

  initCarrotMenu();
  initNoteFindBar();
  initTagsAndReminders();
  initNoteContextMenu();

  await loadSettings();

  // Load all notes from disk (localStorage only as a fallback)
  state.notes = await loadLatestNotes();

  state.noteData = state.notes.find((n) => n.id === state.noteId);
  if (!state.noteData) {
    let n = 1;
    while (state.notes.some((note) => note.title.trim().toLowerCase() === `note ${n}`)) {
      n++;
    }
    state.noteData = {
      id: state.noteId,
      title: `Note ${n}`,
      content: '',
      theme: state.settings.defaultColor || 'theme-orange',
      rotation: 0,
      pinned: false,
      alwaysOnTop: false,
      isOpen: true,
      isTemporary: true,
    };
    state.notes.push(state.noteData);
  }

  if (state.noteData.isTemporary === undefined) state.noteData.isTemporary = false;
  if (!state.noteData.title) {
    let n = 1;
    while (state.notes.some((note) => note.title.trim().toLowerCase() === `note ${n}`)) {
      n++;
    }
    state.noteData.title = `Note ${n}`;
  }
  if (!state.noteData.fontFamily) state.noteData.fontFamily = state.settings.defaultFont.family;
  if (!state.noteData.fontSize) state.noteData.fontSize = state.settings.defaultFont.size;

  // Title rename controls
  let isCancellingTitleEdit = false;
  noteTitleDisplay.innerText = state.noteData.title;
  noteTitleInput.value = state.noteData.title;
  updateTemporaryIndicator();

  editTitleBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (isReadOnly()) return;
    noteTitleDisplay.style.display = 'none';
    editTitleBtn.style.display = 'none';
    noteTitleInput.style.display = 'inline-block';
    if (cancelTitleBtn) cancelTitleBtn.style.display = 'inline-flex';
    noteTitleInput.focus();
    noteTitleInput.select();
  });

  const cancelTitleEdit = () => {
    isCancellingTitleEdit = true;
    noteTitleInput.value = state.noteData.title;
    noteTitleInput.blur();
    noteTitleInput.style.display = 'none';
    if (cancelTitleBtn) cancelTitleBtn.style.display = 'none';
    noteTitleDisplay.style.display = 'inline-block';
    editTitleBtn.style.display = 'inline-flex';
    updateTemporaryIndicator();
    isCancellingTitleEdit = false;
  };

  if (cancelTitleBtn) {
    cancelTitleBtn.addEventListener('mousedown', () => {
      isCancellingTitleEdit = true;
    });
    cancelTitleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      cancelTitleEdit();
    });
  }

  const saveTitleEdit = () => {
    if (isCancellingTitleEdit) return;
    const newTitle = noteTitleInput.value.trim() || 'Untitled Note';
    state.noteData.title = newTitle;
    state.noteData.isTemporary = false;
    state.noteData.content = getEditorContent();
    noteTitleDisplay.innerText = newTitle;
    noteTitleInput.value = newTitle;

    noteTitleInput.style.display = 'none';
    if (cancelTitleBtn) cancelTitleBtn.style.display = 'none';
    noteTitleDisplay.style.display = 'inline-block';
    editTitleBtn.style.display = 'inline-flex';
    updateTemporaryIndicator();

    clearTimeout(state.typingTimer);
    persistNotes();
    clearUnsavedChanges();
  };

  noteTitleInput.addEventListener('blur', () => {
    if (!isCancellingTitleEdit) saveTitleEdit();
  });
  noteTitleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveTitleEdit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelTitleEdit();
    }
  });

  initWysiwygEditor(state.noteData.content || '');
  applyColor(state.noteData.theme || 'theme-orange');
  buildFontDropdownMenu();
  applyFontFamily(state.noteData.fontFamily);
  applyFontSize(state.noteData.fontSize);

  state.isLocked = state.settings.defaultReadOnly ? true : (state.noteData.readOnly || false);
  updateReadOnlyUI();

  state.isAlwaysOnTop = state.noteData.alwaysOnTop || false;
  updateAlwaysOnTopUI();

  state.isShaded = !!state.noteData.shaded;
  updateShadeUI();
  updateArchiveMenuUI();

  buildColorDropdownMenu();
  setupDropdowns();
  refreshTagsUI();
  refreshReminderUI();

  if (listen) {
    listen('notes-changed', () => {
      const savedNotes = JSON.parse(localStorage.getItem('carrotnotes_notes') || '[]');
      const updatedNote = savedNotes.find((n) => n.id === state.noteId);
      if (updatedNote && state.noteData) {
        if (noteTitleInput.style.display === 'none' && updatedNote.title !== state.noteData.title) {
          state.noteData.title = updatedNote.title;
          noteTitleDisplay.innerText = updatedNote.title;
          noteTitleInput.value = updatedNote.title;
        }
        if (updatedNote.pinned !== state.noteData.pinned) {
          state.noteData.pinned = updatedNote.pinned;
        }
        if (updatedNote.alwaysOnTop !== state.noteData.alwaysOnTop) {
          state.noteData.alwaysOnTop = updatedNote.alwaysOnTop;
          state.isAlwaysOnTop = updatedNote.alwaysOnTop || false;
          updateAlwaysOnTopUI();
          if (appWindow && invoke) {
            invoke('set_always_on_top', { alwaysOnTop: state.isAlwaysOnTop, noteId: state.noteId }).catch(console.error);
          }
        }
        if (updatedNote.readOnly !== state.noteData.readOnly) {
          state.noteData.readOnly = updatedNote.readOnly;
          state.isLocked = updatedNote.readOnly;
          updateReadOnlyUI();
        }
        if (updatedNote.isTemporary !== state.noteData.isTemporary) {
          state.noteData.isTemporary = updatedNote.isTemporary;
          updateTemporaryIndicator();
        }
        if (Boolean(updatedNote.archived) !== Boolean(state.noteData.archived)) {
          state.noteData.archived = Boolean(updatedNote.archived);
          updateArchiveMenuUI();
        }
        const incomingTags = Array.isArray(updatedNote.tags) ? updatedNote.tags : [];
        const currentTags = Array.isArray(state.noteData.tags) ? state.noteData.tags : [];
        if (JSON.stringify(incomingTags) !== JSON.stringify(currentTags)) {
          state.noteData.tags = incomingTags;
          refreshTagsUI();
        }
        if (
          JSON.stringify(updatedNote.reminders || null) !== JSON.stringify(state.noteData.reminders || null) ||
          updatedNote.reminderAt !== state.noteData.reminderAt ||
          updatedNote.reminderFired !== state.noteData.reminderFired
        ) {
          state.noteData.reminders = Array.isArray(updatedNote.reminders) ? updatedNote.reminders : undefined;
          state.noteData.reminderAt = updatedNote.reminderAt ?? null;
          state.noteData.reminderFired = Boolean(updatedNote.reminderFired);
          refreshReminderUI();
        }
      }
    });

    listen('settings-changed', () => loadSettings());
  }

  // Responsive resize collapsing
  const handleResize = () => {
    const width = window.innerWidth;
    const headerControls = document.querySelector('.header-controls');
    const subToolbar = document.getElementById('sub-toolbar');
    const actionsList = document.getElementById('actions-list');
    const moreBtnEl = document.getElementById('more-btn');

    noteCardEl.classList.toggle('very-narrow-layout', width < 220);
    noteCardEl.classList.toggle('tiny-layout', width < 160);

    if (width < 300) {
      noteCardEl.classList.add('narrow-layout');
      if (actionsList && actionsList.parentElement !== subToolbar) {
        subToolbar.appendChild(actionsList);
      }
    } else {
      noteCardEl.classList.remove('narrow-layout');
      subToolbar.classList.remove('show');
      if (actionsList && actionsList.parentElement !== headerControls) {
        headerControls.insertBefore(actionsList, moreBtnEl);
      }
    }
  };

  window.addEventListener('resize', handleResize);
  setTimeout(handleResize, 100);

  const moreBtn = document.getElementById('more-btn');
  const subToolbar = document.getElementById('sub-toolbar');
  moreBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    subToolbar?.classList.toggle('show');
  });

  if (appWindow) {
    let saveTimer;
    const geometryReadyAt = Date.now() + 500;
    const savePositionSize = async () => {
      if (Date.now() < geometryReadyAt) return;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(async () => {
        if (typeof appWindow.isVisible === 'function' && !(await appWindow.isVisible())) {
          return;
        }
        const pos = await appWindow.outerPosition();
        const size = await appWindow.innerSize();
        const scale = (typeof appWindow.scaleFactor === 'function')
          ? (await appWindow.scaleFactor()) || 1
          : 1;
        state.noteData.x = Math.round(pos.x / scale);
        state.noteData.y = Math.round(pos.y / scale);
        state.noteData.width = Math.round(size.width / scale);
        if (!state.isShaded) {
          state.noteData.height = Math.round(size.height / scale);
        }
        persistNoteGeometry();
      }, 300);
    };
    appWindow.onResized(savePositionSize);
    appWindow.onMoved(savePositionSize);
  }

  if (state.noteEditor) {
    state.noteEditor.view.dom.addEventListener('focus', updateFormatStates);
    state.noteEditor.view.dom.addEventListener('blur', updateFormatStates);
  }

  initPointerScroll();
  document.querySelector('#carrot-menu [data-carrot-action="lock"]')?.classList.toggle('active', readOnlyActive);
  const lockHintInit = document.getElementById('carrot-lock-hint');
  if (lockHintInit) lockHintInit.style.display = state.settings.readOnlyMode ? '' : 'none';
  updateFormatStates();
  updateChecklistBar();
  updateSelectionToolbar();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initNoteWindow);
} else {
  initNoteWindow();
}
