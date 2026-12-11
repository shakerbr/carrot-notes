import { invoke, emit, state, escapeHtml } from './state.js';
import { showCustomAlert, showCustomConfirm, showTypedConfirm, initCustomSelects } from './dialogs.js';
import { persistNotes, loadAllNotes } from './notes.js';

const restoreReasonLabels = {
  deleted_locally: 'Deleted in app — still in sync source',
  modified_locally: 'Changed in app — older copy in sync source',
  archived: 'Archived in sync deleted folder',
};

export function updateSyncDisabledStates() {
  const localEnabled = document.getElementById('local-sync-toggle').checked;
  document.getElementById('local-sync-dir').disabled = !localEnabled;
  document.getElementById('local-sync-mode').disabled = !localEnabled;
  document.getElementById('local-sync-interval').disabled = !localEnabled;
  const localBtn = document.getElementById('sync-local-now-btn');
  if (localBtn) {
    localBtn.disabled = !localEnabled;
    localBtn.classList.toggle('disabled-btn', !localEnabled);
  }

  const cloudEnabled = document.getElementById('cloud-sync-toggle').checked;
  document.getElementById('cloud-sync-endpoint').disabled = !cloudEnabled;
  document.getElementById('cloud-sync-token').disabled = !cloudEnabled;
  document.getElementById('cloud-sync-mode').disabled = !cloudEnabled;
  document.getElementById('cloud-sync-interval').disabled = !cloudEnabled;
  const cloudBtn = document.getElementById('sync-cloud-now-btn');
  if (cloudBtn) {
    cloudBtn.disabled = !cloudEnabled;
    cloudBtn.classList.toggle('disabled-btn', !cloudEnabled);
  }
  initCustomSelects();
}

export function updateIntervalVisibility() {
  const localMode = document.getElementById('local-sync-mode').value;
  document.getElementById('local-interval-group').style.display = localMode === 'scheduled' ? 'block' : 'none';

  const cloudMode = document.getElementById('cloud-sync-mode').value;
  document.getElementById('cloud-interval-group').style.display = cloudMode === 'scheduled' ? 'block' : 'none';

  const autosave = document.getElementById('autosave-toggle').checked;
  document.getElementById('autosave-interval-group').style.display = autosave ? 'block' : 'none';
}

export function triggerSyncIfOnSave(notesJson) {
  if (state.settings.localSync.enabled && state.settings.localSync.mode === 'on_save') {
    if (invoke) {
      invoke('sync_to_local_directory', { dirPath: state.settings.localSync.dir, notesJson })
        .catch(console.error);
    }
  }
  if (state.settings.cloudSync.enabled && state.settings.cloudSync.mode === 'on_save') {
    if (invoke) {
      invoke('sync_notes_to_cloud', {
        endpoint: state.settings.cloudSync.endpoint,
        token: state.settings.cloudSync.token,
        notesJson,
      }).catch(console.error);
    }
  }
}

export function startSyncSchedulers() {
  clearInterval(state.localSyncTimer);
  clearInterval(state.cloudSyncTimer);

  if (state.settings.localSync.enabled && state.settings.localSync.mode === 'scheduled') {
    const intervalSec = parseInt(state.settings.localSync.interval, 10) || 60;
    state.localSyncTimer = setInterval(() => {
      syncLocalNow();
    }, intervalSec * 1000);
  }

  if (state.settings.cloudSync.enabled && state.settings.cloudSync.mode === 'scheduled') {
    const intervalSec = parseInt(state.settings.cloudSync.interval, 10) || 60;
    state.cloudSyncTimer = setInterval(() => {
      syncCloudNow();
    }, intervalSec * 1000);
  }
}

export async function syncLocalNow() {
  if (!state.settings.localSync.enabled) return;
  const statusEl = document.getElementById('local-sync-status');
  const dirPath = state.settings.localSync.dir;

  if (!dirPath) {
    statusEl.textContent = 'Status: Error - Missing local folder path';
    statusEl.style.color = '#ff4d4d';
    return;
  }

  statusEl.textContent = 'Status: Syncing...';
  statusEl.style.color = '';

  const notesJson = localStorage.getItem('carrotnotes_notes') || '[]';

  if (invoke) {
    invoke('sync_to_local_directory', { dirPath, notesJson })
      .then(() => {
        statusEl.textContent = `Status: Sync success - ${new Date().toLocaleTimeString()}`;
        statusEl.style.color = '#3cd69e';
      })
      .catch((err) => {
        statusEl.textContent = `Status: Error - ${err}`;
        statusEl.style.color = '#ff4d4d';
      });
  } else {
    setTimeout(() => {
      statusEl.textContent = `Status: Mock Sync Success (Web Sandbox) - ${new Date().toLocaleTimeString()}`;
      statusEl.style.color = '#3cd69e';
    }, 1000);
  }
}

export async function syncCloudNow() {
  if (!state.settings.cloudSync.enabled) return;
  const statusEl = document.getElementById('cloud-sync-status');
  const endpoint = state.settings.cloudSync.endpoint;
  const token = state.settings.cloudSync.token;

  if (!endpoint) {
    statusEl.textContent = 'Status: Error - Missing URL endpoint';
    statusEl.style.color = '#ff4d4d';
    return;
  }

  statusEl.textContent = 'Status: Syncing...';
  statusEl.style.color = '';

  const notesJson = localStorage.getItem('carrotnotes_notes') || '[]';

  if (invoke) {
    invoke('sync_notes_to_cloud', { endpoint, token, notesJson })
      .then(() => {
        statusEl.textContent = `Status: Sync success - ${new Date().toLocaleTimeString()}`;
        statusEl.style.color = '#3cd69e';
      })
      .catch((err) => {
        statusEl.textContent = `Status: Error - ${err}`;
        statusEl.style.color = '#ff4d4d';
      });
  } else {
    setTimeout(() => {
      statusEl.textContent = `Status: Mock Sync Success (Web Sandbox) - ${new Date().toLocaleTimeString()}`;
      statusEl.style.color = '#3cd69e';
    }, 1000);
  }
}

function getRestoreSyncSource() {
  return document.getElementById('restore-sync-source')?.value || 'local';
}

function setRestoreStatus(message, color = '') {
  const statusEl = document.getElementById('restore-status');
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.style.color = color;
}

function renderRestoreItem(item) {
  const reason = restoreReasonLabels[item.reason] || item.reason;
  return `
    <div class="restore-item">
      <div class="restore-item-info">
        <div class="restore-item-title">${escapeHtml(item.title || 'Untitled Note')}</div>
        <div class="restore-item-meta">${escapeHtml(reason)}</div>
      </div>
      <button type="button" class="btn-restore no-drag" data-restore-id="${escapeHtml(item.id)}" data-restore-source="${escapeHtml(item.source)}">Restore</button>
    </div>
  `;
}

function renderRestoreGroup(label, items, withSeparator) {
  if (!items.length) return '';
  return `
    <div class="restore-group">
      ${withSeparator ? '<div class="restore-group-separator"></div>' : ''}
      <div class="restore-group-label">${escapeHtml(label)}</div>
      <div class="restore-group-list">
        ${items.map(renderRestoreItem).join('')}
      </div>
    </div>
  `;
}

function renderRestorableNotes(items) {
  const listEl = document.getElementById('restore-list');
  if (!listEl) return;

  if (!items.length) {
    listEl.innerHTML = '<div class="restore-empty">No restorable notes found for the selected sync source.</div>';
    return;
  }

  const syncItems = items.filter((item) => item.source !== 'deleted');
  const deletedItems = items.filter((item) => item.source === 'deleted');

  listEl.innerHTML =
    renderRestoreGroup('Sync copy', syncItems, false) +
    renderRestoreGroup('Trash', deletedItems, syncItems.length > 0);
}

export async function scanRestorableNotes() {
  const listEl = document.getElementById('restore-list');
  const syncSource = getRestoreSyncSource();
  const notesJson = localStorage.getItem('carrotnotes_notes') || '[]';

  if (listEl) {
    listEl.innerHTML = '';
  }
  setRestoreStatus('Status: Scanning...');

  if (!invoke) {
    renderRestorableNotes([]);
    setRestoreStatus('Status: Restore is unavailable outside the desktop app');
    return;
  }

  try {
    let resultJson = '[]';

    if (syncSource === 'cloud') {
      const endpoint = state.settings.cloudSync?.endpoint?.trim();
      const token = state.settings.cloudSync?.token?.trim() || '';
      if (!endpoint) {
        setRestoreStatus('Status: Error - Missing cloud endpoint URL', '#ff4d4d');
        if (listEl) {
          listEl.innerHTML = '<div class="restore-empty">Configure a cloud sync endpoint above first.</div>';
        }
        return;
      }
      resultJson = await invoke('list_restorable_cloud_notes', {
        endpoint,
        token,
        currentNotesJson: notesJson,
      });
    } else {
      const dirPath = state.settings.localSync?.dir?.trim();
      if (!dirPath) {
        setRestoreStatus('Status: Error - Missing local sync folder path', '#ff4d4d');
        if (listEl) {
          listEl.innerHTML = '<div class="restore-empty">Configure a local sync directory above first.</div>';
        }
        return;
      }
      resultJson = await invoke('list_restorable_sync_notes', { dirPath, currentNotesJson: notesJson });
    }

    const items = JSON.parse(resultJson || '[]');
    renderRestorableNotes(Array.isArray(items) ? items : []);
    const count = Array.isArray(items) ? items.length : 0;
    setRestoreStatus(
      count
        ? `Status: Found ${count} restorable note${count === 1 ? '' : 's'} - ${new Date().toLocaleTimeString()}`
        : `Status: No restorable notes found - ${new Date().toLocaleTimeString()}`,
      count ? '#3cd69e' : ''
    );
  } catch (err) {
    if (listEl) {
      listEl.innerHTML = `<div class="restore-empty">Scan failed: ${escapeHtml(String(err))}</div>`;
    }
    setRestoreStatus(`Status: Error - ${err}`, '#ff4d4d');
  }
}

export async function restoreNoteFromSync(noteId, source) {
  if (!invoke) return;

  const syncSource = getRestoreSyncSource();
  const confirmMsg = source === 'deleted'
    ? 'Restore this note from the sync deleted folder?'
    : 'Replace the local version with the copy from your sync source?';

  if (!(await showCustomConfirm(confirmMsg, 'Restore Note'))) return;

  setRestoreStatus('Status: Restoring...');

  try {
    let noteJson;

    if (syncSource === 'cloud') {
      const endpoint = state.settings.cloudSync?.endpoint?.trim();
      const token = state.settings.cloudSync?.token?.trim() || '';
      if (!endpoint) {
        throw new Error('Missing cloud endpoint URL');
      }
      noteJson = await invoke('restore_note_from_cloud', { endpoint, token, noteId });
    } else {
      const dirPath = state.settings.localSync?.dir?.trim();
      if (!dirPath) {
        throw new Error('Missing local sync folder path');
      }
      noteJson = await invoke('restore_note_from_sync', { dirPath, noteId, source });
    }

    const restored = JSON.parse(noteJson);
    const idx = state.notes.findIndex((n) => n.id === noteId);

    if (idx >= 0) {
      const wasOpen = state.notes[idx].isOpen;
      state.notes[idx] = { ...restored, isOpen: wasOpen };
    } else {
      restored.isOpen = false;
      state.notes.push(restored);
    }

    persistNotes();
    loadAllNotes(false);
    await scanRestorableNotes();

    if (emit) {
      emit('notes-changed');
    }

    setRestoreStatus(`Status: Restored "${restored.title || 'Untitled Note'}" - ${new Date().toLocaleTimeString()}`, '#3cd69e');
  } catch (err) {
    setRestoreStatus(`Status: Error - ${err}`, '#ff4d4d');
    await showCustomAlert(String(err), 'Restore Failed');
  }
}

function setDangerZoneStatus(message, color = '') {
  const statusEl = document.getElementById('danger-zone-status');
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.style.color = color;
}

export async function runSyncDangerAction(source, action) {
  const isTrash = action === 'trash';
  const sourceLabel = source === 'local' ? 'local folder sync' : 'cloud server sync';
  const actionTitle = isTrash ? 'Clean Trash' : 'Remove Everything';
  const confirmWord = isTrash ? 'clean' : 'delete';

  const firstMessage = isTrash
    ? `This will permanently delete all archived notes in the ${sourceLabel} deleted folder. This cannot be undone.`
    : `This will permanently delete all synced notes from the ${sourceLabel} source, including backups and deleted archives. This cannot be undone.`;

  if (!(await showCustomConfirm(firstMessage, actionTitle))) return;

  const typedMessage = isTrash
    ? `You are about to clean the trash for ${sourceLabel}. Type "${confirmWord}" below to proceed.`
    : `You are about to remove everything synced for ${sourceLabel}. Type "${confirmWord}" below to proceed.`;

  if (!(await showTypedConfirm(typedMessage, 'Final Confirmation', confirmWord))) return;

  if (!invoke) {
    await showCustomAlert('This action is only available in the desktop app.', 'Unavailable');
    return;
  }

  setDangerZoneStatus('Status: Working...');

  try {
    let resultMessage = 'Action completed';

    if (source === 'local') {
      const dirPath = state.settings.localSync?.dir?.trim();
      if (!dirPath) throw new Error('Missing local sync folder path');

      if (isTrash) {
        resultMessage = await invoke('clean_local_sync_trash', { dirPath });
      } else {
        resultMessage = await invoke('remove_all_local_sync', { dirPath });
      }
    } else {
      const endpoint = state.settings.cloudSync?.endpoint?.trim();
      const token = state.settings.cloudSync?.token?.trim() || '';
      if (!endpoint) throw new Error('Missing cloud endpoint URL');

      if (isTrash) {
        resultMessage = await invoke('clean_cloud_sync_trash', { endpoint, token });
      } else {
        resultMessage = await invoke('remove_all_cloud_sync', { endpoint, token });
      }
    }

    setDangerZoneStatus(`Status: ${resultMessage} - ${new Date().toLocaleTimeString()}`, '#3cd69e');

    const restoreList = document.getElementById('restore-list');
    if (restoreList && restoreList.innerHTML.trim()) {
      await scanRestorableNotes();
    }
  } catch (err) {
    setDangerZoneStatus(`Status: Error - ${err}`, '#ff4d4d');
    await showCustomAlert(String(err), 'Action Failed');
  }
}

export function initRestoreListDelegation() {
  const listEl = document.getElementById('restore-list');
  if (!listEl) return;
  listEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-restore-id]');
    if (!btn) return;
    restoreNoteFromSync(btn.dataset.restoreId, btn.dataset.restoreSource);
  });
}

function setPortabilityStatus(message, color = '') {
  const el = document.getElementById('portability-status');
  if (!el) return;
  el.textContent = message;
  el.style.color = color;
}

export async function exportNotesZip() {
  if (!invoke) {
    setPortabilityStatus('Status: Export is only available in the desktop app', '#ff4d4d');
    return;
  }

  const notesJson = JSON.stringify(state.notes);
  setPortabilityStatus('Status: Exporting backup...');

  try {
    const raw = await invoke('export_notes_zip', { notesJson });
    const res = JSON.parse(raw || '{}');
    if (res.cancelled) {
      setPortabilityStatus('Status: Export cancelled');
      return;
    }
    const count = Number(res.count || 0);
    setPortabilityStatus(
      `Status: Exported ${count} note${count === 1 ? '' : 's'} to ${res.path}`,
      '#3cd69e'
    );
  } catch (err) {
    setPortabilityStatus(`Status: Error - ${err}`, '#ff4d4d');
    await showCustomAlert(String(err), 'Export Failed');
  }
}

function mergeImportedNotes(incoming, preserveMetadata = false) {
  const existingIds = new Set(state.notes.map((n) => n.id));
  const existingKeys = new Set(
    state.notes.map((n) => `${(n.title || '').trim().toLowerCase()}\0${(n.content || '').trim()}`)
  );

  let importedCount = 0;
  const now = Date.now();
  for (let i = 0; i < incoming.length; i++) {
    const item = incoming[i];
    if (!item || typeof item !== 'object') continue;
    const title = String(item.title || 'Imported Note').trim() || 'Imported Note';
    const content = String(item.content || '');
    const key = `${title.toLowerCase()}\0${content.trim()}`;
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);

    const tags = Array.isArray(item.tags)
      ? item.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean)
      : [];

    const candidateId = preserveMetadata && typeof item.id === 'string' && item.id && !existingIds.has(item.id)
      ? item.id
      : `note_${now}_${i}_${Math.random().toString(36).slice(2, 8)}`;
    existingIds.add(candidateId);

    const base = {
      id: candidateId,
      title,
      content,
      theme: (preserveMetadata && item.theme) || state.settings.defaultColor || 'theme-orange',
      rotation: (preserveMetadata && item.rotation != null) ? item.rotation : (Math.random() * 3 - 1.5).toFixed(2),
      pinned: preserveMetadata ? Boolean(item.pinned) : false,
      alwaysOnTop: preserveMetadata ? Boolean(item.alwaysOnTop) : false,
      isOpen: false,
      isTemporary: false,
      readOnly: preserveMetadata ? Boolean(item.readOnly) : false,
      tags,
      fontFamily: (preserveMetadata && item.fontFamily) || state.settings.defaultFont.family,
      fontSize: (preserveMetadata && item.fontSize) || state.settings.defaultFont.size,
      width: (preserveMetadata && item.width) || state.settings.defaultSize.width,
      height: (preserveMetadata && item.height) || state.settings.defaultSize.height,
    };
    if (preserveMetadata && Array.isArray(item.reminders)) {
      base.reminders = item.reminders;
    } else if (preserveMetadata && typeof item.reminderAt === 'number') {
      base.reminders = [{ id: `rem_${now}_${i}`, at: item.reminderAt, fired: Boolean(item.reminderFired) }];
    }

    state.notes.push(base);
    importedCount++;
  }

  if (importedCount > 0) {
    persistNotes();
    loadAllNotes(false);
  }
  return importedCount;
}

export async function importNotesZip() {
  if (!invoke) {
    setPortabilityStatus('Status: Import is only available in the desktop app', '#ff4d4d');
    return;
  }

  setPortabilityStatus('Status: Selecting backup .zip...');

  try {
    const raw = await invoke('import_notes_zip');
    const res = JSON.parse(raw || '{}');
    if (res.cancelled) {
      setPortabilityStatus('Status: Import cancelled');
      return;
    }

    const incoming = Array.isArray(res.notes) ? res.notes : [];
    if (incoming.length === 0) {
      setPortabilityStatus('Status: No notes found in that .zip archive');
      return;
    }

    const importedCount = mergeImportedNotes(incoming, res.kind === 'backup_json');
    const skipped = incoming.length - importedCount;
    const skippedNote = skipped > 0 ? ` (${skipped} duplicate${skipped === 1 ? '' : 's'} skipped)` : '';
    setPortabilityStatus(
      `Status: Imported ${importedCount} note${importedCount === 1 ? '' : 's'} from .zip${skippedNote}`,
      importedCount > 0 ? '#3cd69e' : ''
    );
  } catch (err) {
    setPortabilityStatus(`Status: Error - ${err}`, '#ff4d4d');
    await showCustomAlert(String(err), 'Import Failed');
  }
}

export async function exportMarkdownFolder() {
  if (!invoke) {
    setPortabilityStatus('Status: Export is only available in the desktop app', '#ff4d4d');
    return;
  }

  const notesJson = JSON.stringify(state.notes);
  setPortabilityStatus('Status: Selecting export folder...');

  try {
    const raw = await invoke('export_markdown_folder', { notesJson });
    const res = JSON.parse(raw || '{}');
    if (res.cancelled) {
      setPortabilityStatus('Status: Export cancelled');
      return;
    }
    const count = Number(res.count || 0);
    setPortabilityStatus(
      `Status: Exported ${count} Markdown file${count === 1 ? '' : 's'} to ${res.dir}`,
      '#3cd69e'
    );
  } catch (err) {
    setPortabilityStatus(`Status: Error - ${err}`, '#ff4d4d');
    await showCustomAlert(String(err), 'Export Failed');
  }
}

export async function importMarkdownFolder() {
  if (!invoke) {
    setPortabilityStatus('Status: Import is only available in the desktop app', '#ff4d4d');
    return;
  }

  setPortabilityStatus('Status: Selecting folder...');

  try {
    const raw = await invoke('import_markdown_folder');
    const res = JSON.parse(raw || '{}');
    if (res.cancelled) {
      setPortabilityStatus('Status: Import cancelled');
      return;
    }

    const incoming = Array.isArray(res.notes) ? res.notes : [];
    if (incoming.length === 0) {
      setPortabilityStatus('Status: No Markdown (.md) files found in that folder');
      return;
    }

    const importedCount = mergeImportedNotes(incoming, false);
    const skipped = incoming.length - importedCount;
    const skippedNote = skipped > 0 ? ` (${skipped} duplicate${skipped === 1 ? '' : 's'} skipped)` : '';
    setPortabilityStatus(
      `Status: Imported ${importedCount} note${importedCount === 1 ? '' : 's'}${skippedNote}`,
      importedCount > 0 ? '#3cd69e' : ''
    );
  } catch (err) {
    setPortabilityStatus(`Status: Error - ${err}`, '#ff4d4d');
    await showCustomAlert(String(err), 'Import Failed');
  }
}
