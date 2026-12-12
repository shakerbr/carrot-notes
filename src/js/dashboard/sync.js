import { invoke, emit, state, escapeHtml } from './state.js';
import { showCustomAlert, showCustomConfirm, showTypedConfirm, initCustomSelects } from './dialogs.js';
import { persistNotes, loadAllNotes } from './notes.js';
import {
  reconcileRemoteNotes,
  resolveConflictsModal,
  applyConflictResolutions,
} from './conflicts.js';

const restoreReasonLabels = {
  deleted_locally: 'Deleted in app — still in sync source',
  modified_locally: 'Changed in app — older copy in sync source',
  archived: 'Archived in sync deleted folder',
};

function isProviderConfigured(provider) {
  if (provider === 'local') {
    return Boolean(document.getElementById('local-sync-dir')?.value.trim());
  }
  if (provider === 'webdav') {
    return Boolean(document.getElementById('webdav-sync-url')?.value.trim());
  }
  if (provider === 'cloud') {
    return Boolean(document.getElementById('cloud-sync-endpoint')?.value.trim());
  }
  return false;
}

export function updateSyncDot(provider) {
  const dot = document.getElementById(`sync-dot-${provider}`);
  if (!dot) return;

  const toggleId = provider === 'local'
    ? 'local-sync-toggle'
    : provider === 'webdav'
      ? 'webdav-sync-toggle'
      : 'cloud-sync-toggle';
  const enabled = Boolean(document.getElementById(toggleId)?.checked);

  dot.classList.remove('status-ok', 'status-pending', 'status-error');
  if (!enabled) {
    dot.title = 'Disabled';
    return;
  }

  const configured = isProviderConfigured(provider);
  const health = state.syncHealth?.[provider] || 'untested';
  if (health === 'error') {
    dot.classList.add('status-error');
    dot.title = 'Last test or sync failed';
  } else if (configured && health === 'ok') {
    dot.classList.add('status-ok');
    dot.title = 'Connected';
  } else {
    dot.classList.add('status-pending');
    dot.title = configured ? 'Enabled — not tested yet' : 'Enabled — not configured yet';
  }
}

export function setSyncHealth(provider, status) {
  if (!state.syncHealth) {
    state.syncHealth = { local: 'untested', webdav: 'untested', cloud: 'untested' };
  }
  state.syncHealth[provider] = status;
  updateSyncDot(provider);
}

function syncSourceSelectAvailability(selectEl, enabledMap) {
  if (!selectEl) return false;
  let firstEnabled = null;
  Array.from(selectEl.options).forEach((opt) => {
    const isEnabled = Boolean(enabledMap[opt.value]);
    opt.disabled = !isEnabled;
    if (isEnabled && !firstEnabled) {
      firstEnabled = opt.value;
    }
  });

  if (firstEnabled) {
    selectEl.disabled = false;
    const currentOpt = selectEl.options[selectEl.selectedIndex];
    if (!currentOpt || currentOpt.disabled) {
      selectEl.value = firstEnabled;
    }
    return true;
  }

  selectEl.disabled = true;
  return false;
}

export function initSyncProviderTabs() {
  const tabs = document.querySelectorAll('.sync-provider-tab[data-sync-provider]');
  const panels = document.querySelectorAll('.sync-provider-panel[data-sync-panel]');
  if (!tabs.length || !panels.length) return;

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.syncProvider;
      tabs.forEach((t) => {
        const active = t.dataset.syncProvider === target;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      panels.forEach((p) => {
        p.classList.toggle('active', p.dataset.syncPanel === target);
      });
    });
  });

  // Reset provider health to pending (yellow) whenever its config inputs change
  const resetBindings = [
    ['local-sync-dir', 'local'],
    ['webdav-sync-url', 'webdav'],
    ['webdav-sync-username', 'webdav'],
    ['webdav-sync-password', 'webdav'],
    ['cloud-sync-endpoint', 'cloud'],
    ['cloud-sync-token', 'cloud'],
  ];
  resetBindings.forEach(([id, provider]) => {
    document.getElementById(id)?.addEventListener('input', () => {
      setSyncHealth(provider, 'untested');
    });
  });
}

export function updateSyncDisabledStates() {
  const localEnabled = document.getElementById('local-sync-toggle').checked;
  document.getElementById('local-sync-dir').disabled = !localEnabled;
  const localBrowseBtn = document.getElementById('local-sync-browse-btn');
  if (localBrowseBtn) localBrowseBtn.disabled = !localEnabled;
  document.getElementById('local-sync-mode').disabled = !localEnabled;
  document.getElementById('local-sync-interval').disabled = !localEnabled;
  const localTestBtn = document.getElementById('local-test-btn');
  if (localTestBtn) {
    localTestBtn.disabled = !localEnabled;
    localTestBtn.classList.toggle('disabled-btn', !localEnabled);
  }
  const localBtn = document.getElementById('sync-local-now-btn');
  if (localBtn) {
    localBtn.disabled = !localEnabled;
    localBtn.classList.toggle('disabled-btn', !localEnabled);
  }
  updateSyncDot('local');

  const cloudEnabled = document.getElementById('cloud-sync-toggle').checked;
  document.getElementById('cloud-sync-endpoint').disabled = !cloudEnabled;
  document.getElementById('cloud-sync-token').disabled = !cloudEnabled;
  document.getElementById('cloud-sync-mode').disabled = !cloudEnabled;
  document.getElementById('cloud-sync-interval').disabled = !cloudEnabled;
  const cloudTestBtn = document.getElementById('cloud-test-btn');
  if (cloudTestBtn) {
    cloudTestBtn.disabled = !cloudEnabled;
    cloudTestBtn.classList.toggle('disabled-btn', !cloudEnabled);
  }
  const cloudBtn = document.getElementById('sync-cloud-now-btn');
  if (cloudBtn) {
    cloudBtn.disabled = !cloudEnabled;
    cloudBtn.classList.toggle('disabled-btn', !cloudEnabled);
  }
  updateSyncDot('cloud');

  let webdavEnabled = false;
  const webdavToggle = document.getElementById('webdav-sync-toggle');
  if (webdavToggle) {
    webdavEnabled = webdavToggle.checked;
    document.getElementById('webdav-sync-url').disabled = !webdavEnabled;
    document.getElementById('webdav-sync-username').disabled = !webdavEnabled;
    document.getElementById('webdav-sync-password').disabled = !webdavEnabled;
    document.getElementById('webdav-sync-mode').disabled = !webdavEnabled;
    document.getElementById('webdav-sync-interval').disabled = !webdavEnabled;
    const wdTestBtn = document.getElementById('webdav-test-btn');
    if (wdTestBtn) {
      wdTestBtn.disabled = !webdavEnabled;
      wdTestBtn.classList.toggle('disabled-btn', !webdavEnabled);
    }
    const wdSyncBtn = document.getElementById('sync-webdav-now-btn');
    if (wdSyncBtn) {
      wdSyncBtn.disabled = !webdavEnabled;
      wdSyncBtn.classList.toggle('disabled-btn', !webdavEnabled);
    }
    updateSyncDot('webdav');
  }

  const enabledMap = { local: localEnabled, webdav: webdavEnabled, cloud: cloudEnabled };
  const hasRestoreSource = syncSourceSelectAvailability(document.getElementById('restore-sync-source'), enabledMap);
  const scanBtn = document.getElementById('scan-restorable-btn');
  if (scanBtn) {
    scanBtn.disabled = !hasRestoreSource;
    scanBtn.classList.toggle('disabled-btn', !hasRestoreSource);
  }

  syncSourceSelectAvailability(document.getElementById('danger-sync-source'), enabledMap);
  updateDangerZoneUI();
  initCustomSelects();
}

export function updateIntervalVisibility() {
  const localMode = document.getElementById('local-sync-mode').value;
  document.getElementById('local-interval-group').style.display = localMode === 'scheduled' ? 'block' : 'none';

  const cloudMode = document.getElementById('cloud-sync-mode').value;
  document.getElementById('cloud-interval-group').style.display = cloudMode === 'scheduled' ? 'block' : 'none';

  const webdavModeEl = document.getElementById('webdav-sync-mode');
  const webdavIntervalEl = document.getElementById('webdav-interval-group');
  if (webdavModeEl && webdavIntervalEl) {
    webdavIntervalEl.style.display = webdavModeEl.value === 'scheduled' ? 'block' : 'none';
  }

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
  if (state.settings.webdavSync?.enabled && state.settings.webdavSync.mode === 'on_save') {
    if (invoke && state.settings.webdavSync.url) {
      invoke('webdav_push_notes', {
        url: state.settings.webdavSync.url,
        username: state.settings.webdavSync.username || '',
        password: state.settings.webdavSync.password || '',
        notesJson,
      }).catch(console.error);
    }
  }
}

export function startSyncSchedulers() {
  clearInterval(state.localSyncTimer);
  clearInterval(state.cloudSyncTimer);
  clearInterval(state.webdavSyncTimer);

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

  if (state.settings.webdavSync?.enabled && state.settings.webdavSync.mode === 'scheduled') {
    const intervalSec = parseInt(state.settings.webdavSync.interval, 10) || 60;
    state.webdavSyncTimer = setInterval(() => {
      syncWebdavNow();
    }, intervalSec * 1000);
  }
}

export async function autoTestEnabledSyncProviders() {
  if (!invoke) return;
  const tasks = [];
  if (state.settings.localSync?.enabled && state.settings.localSync.dir?.trim()) {
    tasks.push(testLocalSyncDir());
  }
  if (state.settings.webdavSync?.enabled && state.settings.webdavSync.url?.trim()) {
    tasks.push(testWebdavConnection());
  }
  if (state.settings.cloudSync?.enabled && state.settings.cloudSync.endpoint?.trim()) {
    tasks.push(testCloudConnection());
  }
  if (tasks.length) {
    await Promise.allSettled(tasks);
  }
}

export async function testLocalSyncDir() {
  if (!state.settings.localSync.enabled) return;
  const statusEl = document.getElementById('local-sync-status');
  const dirPath = state.settings.localSync.dir?.trim();

  if (!dirPath) {
    statusEl.textContent = 'Status: Error - Missing local folder path';
    statusEl.style.color = '#ff4d4d';
    setSyncHealth('local', 'error');
    return;
  }

  if (!invoke) {
    statusEl.textContent = 'Status: Folder OK (Web Sandbox)';
    statusEl.style.color = '#3cd69e';
    setSyncHealth('local', 'ok');
    return;
  }

  statusEl.textContent = 'Status: Checking folder...';
  statusEl.style.color = '';

  try {
    const msg = await invoke('test_local_sync_dir', { dirPath });
    statusEl.textContent = `Status: ${msg}`;
    statusEl.style.color = '#3cd69e';
    setSyncHealth('local', 'ok');
  } catch (err) {
    statusEl.textContent = `Status: Error - ${err}`;
    statusEl.style.color = '#ff4d4d';
    setSyncHealth('local', 'error');
  }
}

export async function browseLocalSyncDir() {
  const dirInput = document.getElementById('local-sync-dir');
  if (!dirInput || !invoke) return;
  try {
    const picked = await invoke('pick_sync_directory', {
      initialDir: dirInput.value.trim() || null,
    });
    if (picked) {
      dirInput.value = picked;
      dirInput.dispatchEvent(new Event('input', { bubbles: true }));
      if (state.settings.localSync.enabled) {
        await testLocalSyncDir();
      }
    }
  } catch (err) {
    console.error('Failed to pick sync directory:', err);
  }
}

export async function syncLocalNow() {
  if (!state.settings.localSync.enabled) return;
  const statusEl = document.getElementById('local-sync-status');
  const dirPath = state.settings.localSync.dir;

  if (!dirPath) {
    statusEl.textContent = 'Status: Error - Missing local folder path';
    statusEl.style.color = '#ff4d4d';
    setSyncHealth('local', 'error');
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
        setSyncHealth('local', 'ok');
      })
      .catch((err) => {
        statusEl.textContent = `Status: Error - ${err}`;
        statusEl.style.color = '#ff4d4d';
        setSyncHealth('local', 'error');
      });
  } else {
    setTimeout(() => {
      statusEl.textContent = `Status: Mock Sync Success (Web Sandbox) - ${new Date().toLocaleTimeString()}`;
      statusEl.style.color = '#3cd69e';
      setSyncHealth('local', 'ok');
    }, 1000);
  }
}

async function runTwoWaySync({ provider, sourceLabel, statusEl, pullRemote, pushRemote }) {
  statusEl.textContent = 'Status: Checking remote...';
  statusEl.style.color = '';

  try {
    const remoteJson = await pullRemote();
    let remoteNotes = [];
    try {
      const parsed = JSON.parse(remoteJson || '[]');
      if (Array.isArray(parsed)) remoteNotes = parsed;
    } catch (_) {
      remoteNotes = [];
    }

    const { merged, conflicts, remoteAddedCount } = reconcileRemoteNotes(state.notes, remoteNotes);
    let finalNotes = merged;
    let changedLocal = remoteAddedCount > 0;

    if (conflicts.length > 0) {
      statusEl.textContent = `Status: ${conflicts.length} conflict${conflicts.length === 1 ? '' : 's'} — waiting for choice...`;
      const choices = await resolveConflictsModal(conflicts, sourceLabel);
      if (!choices) {
        statusEl.textContent = 'Status: Sync cancelled';
        statusEl.style.color = '';
        return;
      }
      const applied = applyConflictResolutions(merged, conflicts, choices);
      finalNotes = applied.notes;
      if (applied.changedLocal) changedLocal = true;
    }

    if (changedLocal) {
      state.notes = finalNotes;
      persistNotes();
      loadAllNotes(false);
      if (emit) {
        emit('notes-changed');
      }
    }

    statusEl.textContent = 'Status: Uploading...';
    const notesJson = JSON.stringify(finalNotes);
    await pushRemote(notesJson);

    const summary = remoteAddedCount > 0
      ? `Synced (+${remoteAddedCount} from remote)`
      : conflicts.length > 0
        ? `Synced (${conflicts.length} resolved)`
        : 'Sync success';
    statusEl.textContent = `Status: ${summary} - ${new Date().toLocaleTimeString()}`;
    statusEl.style.color = '#3cd69e';
    setSyncHealth(provider, 'ok');
  } catch (err) {
    statusEl.textContent = `Status: Error - ${err}`;
    statusEl.style.color = '#ff4d4d';
    setSyncHealth(provider, 'error');
  }
}

export async function testCloudConnection() {
  if (!state.settings.cloudSync.enabled) return;
  const statusEl = document.getElementById('cloud-sync-status');
  const endpoint = state.settings.cloudSync.endpoint?.trim();
  const token = state.settings.cloudSync.token || '';

  if (!endpoint) {
    statusEl.textContent = 'Status: Error - Missing URL endpoint';
    statusEl.style.color = '#ff4d4d';
    setSyncHealth('cloud', 'error');
    return;
  }

  if (!invoke) {
    statusEl.textContent = 'Status: Connection OK (Web Sandbox)';
    statusEl.style.color = '#3cd69e';
    setSyncHealth('cloud', 'ok');
    return;
  }

  statusEl.textContent = 'Status: Testing connection...';
  statusEl.style.color = '';

  try {
    const msg = await invoke('test_cloud_sync_connection', { endpoint, token });
    statusEl.textContent = `Status: ${msg}`;
    statusEl.style.color = '#3cd69e';
    setSyncHealth('cloud', 'ok');
  } catch (err) {
    statusEl.textContent = `Status: Error - ${err}`;
    statusEl.style.color = '#ff4d4d';
    setSyncHealth('cloud', 'error');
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
    setSyncHealth('cloud', 'error');
    return;
  }

  if (!invoke) {
    statusEl.textContent = `Status: Mock Sync Success (Web Sandbox) - ${new Date().toLocaleTimeString()}`;
    statusEl.style.color = '#3cd69e';
    setSyncHealth('cloud', 'ok');
    return;
  }

  await runTwoWaySync({
    provider: 'cloud',
    sourceLabel: 'Cloud Server',
    statusEl,
    pullRemote: () => invoke('cloud_pull_notes', { endpoint, token }),
    pushRemote: (notesJson) => invoke('sync_notes_to_cloud', { endpoint, token, notesJson }),
  });
}

export async function testWebdavConnection() {
  if (!state.settings.webdavSync?.enabled) return;
  const statusEl = document.getElementById('webdav-sync-status');
  const url = state.settings.webdavSync.url?.trim();
  const username = state.settings.webdavSync.username || '';
  const password = state.settings.webdavSync.password || '';

  if (!url) {
    statusEl.textContent = 'Status: Error - Missing WebDAV URL';
    statusEl.style.color = '#ff4d4d';
    setSyncHealth('webdav', 'error');
    return;
  }

  if (!invoke) {
    statusEl.textContent = 'Status: Connection OK (Web Sandbox)';
    statusEl.style.color = '#3cd69e';
    setSyncHealth('webdav', 'ok');
    return;
  }

  statusEl.textContent = 'Status: Testing connection...';
  statusEl.style.color = '';

  try {
    const msg = await invoke('webdav_test_connection', { url, username, password });
    statusEl.textContent = `Status: ${msg}`;
    statusEl.style.color = '#3cd69e';
    setSyncHealth('webdav', 'ok');
  } catch (err) {
    statusEl.textContent = `Status: Error - ${err}`;
    statusEl.style.color = '#ff4d4d';
    setSyncHealth('webdav', 'error');
  }
}

export async function syncWebdavNow() {
  if (!state.settings.webdavSync?.enabled) return;
  const statusEl = document.getElementById('webdav-sync-status');
  const url = state.settings.webdavSync.url?.trim();
  const username = state.settings.webdavSync.username || '';
  const password = state.settings.webdavSync.password || '';

  if (!url) {
    statusEl.textContent = 'Status: Error - Missing WebDAV URL';
    statusEl.style.color = '#ff4d4d';
    setSyncHealth('webdav', 'error');
    return;
  }

  if (!invoke) {
    statusEl.textContent = `Status: Mock WebDAV Sync Success (Web Sandbox) - ${new Date().toLocaleTimeString()}`;
    statusEl.style.color = '#3cd69e';
    setSyncHealth('webdav', 'ok');
    return;
  }

  await runTwoWaySync({
    provider: 'webdav',
    sourceLabel: 'WebDAV',
    statusEl,
    pullRemote: () => invoke('webdav_pull_notes', { url, username, password }),
    pushRemote: (notesJson) => invoke('webdav_push_notes', { url, username, password, notesJson }),
  });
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
    } else if (syncSource === 'webdav') {
      const url = state.settings.webdavSync?.url?.trim();
      const username = state.settings.webdavSync?.username || '';
      const password = state.settings.webdavSync?.password || '';
      if (!url) {
        setRestoreStatus('Status: Error - Missing WebDAV URL', '#ff4d4d');
        if (listEl) {
          listEl.innerHTML = '<div class="restore-empty">Configure a WebDAV folder URL above first.</div>';
        }
        return;
      }
      resultJson = await invoke('list_restorable_webdav_notes', {
        url,
        username,
        password,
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
    } else if (syncSource === 'webdav') {
      const url = state.settings.webdavSync?.url?.trim();
      const username = state.settings.webdavSync?.username || '';
      const password = state.settings.webdavSync?.password || '';
      if (!url) {
        throw new Error('Missing WebDAV URL');
      }
      noteJson = await invoke('restore_note_from_webdav', { url, username, password, noteId });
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

function getDangerSyncSource() {
  return document.getElementById('danger-sync-source')?.value || 'local';
}

export function updateDangerZoneUI() {
  const selectEl = document.getElementById('danger-sync-source');
  const source = getDangerSyncSource();
  const noneEnabled = !selectEl || selectEl.disabled;
  const trashBtn = document.getElementById('danger-clean-trash-btn');
  const removeBtn = document.getElementById('danger-remove-all-btn');
  const trashDesc = document.getElementById('danger-clean-trash-desc');
  const removeDesc = document.getElementById('danger-remove-all-desc');

  if (noneEnabled) {
    if (trashBtn) trashBtn.disabled = true;
    if (removeBtn) removeBtn.disabled = true;
    if (trashDesc) trashDesc.textContent = 'Enable a sync destination above to manage its trash.';
    if (removeDesc) removeDesc.textContent = 'Enable a sync destination above to remove synced backups.';
    return;
  }

  if (removeBtn) removeBtn.disabled = false;

  if (trashBtn && trashDesc) {
    if (source === 'webdav') {
      trashBtn.disabled = true;
      trashDesc.textContent = 'Not applicable — WebDAV stores a single backup file without a trash folder.';
    } else if (source === 'cloud') {
      trashBtn.disabled = false;
      trashDesc.textContent = 'Permanently delete archived notes on the cloud sync server.';
    } else {
      trashBtn.disabled = false;
      trashDesc.textContent = 'Permanently delete everything in the local sync deleted folder.';
    }
  }

  if (removeDesc) {
    if (source === 'webdav') {
      removeDesc.textContent = 'Delete carrotnotes_backup.json from the configured WebDAV folder.';
    } else if (source === 'cloud') {
      removeDesc.textContent = 'Clear all synced notes from the cloud sync server.';
    } else {
      removeDesc.textContent = 'Delete all synced notes, backup, and deleted folder contents locally.';
    }
  }
}

export function initDangerZoneControls() {
  const sourceSelect = document.getElementById('danger-sync-source');
  const trashBtn = document.getElementById('danger-clean-trash-btn');
  const removeBtn = document.getElementById('danger-remove-all-btn');

  sourceSelect?.addEventListener('change', () => updateDangerZoneUI());
  trashBtn?.addEventListener('click', () => runSyncDangerAction(getDangerSyncSource(), 'trash'));
  removeBtn?.addEventListener('click', () => runSyncDangerAction(getDangerSyncSource(), 'remove'));
  updateDangerZoneUI();
}

export async function runSyncDangerAction(source, action) {
  const isTrash = action === 'trash';
  if (source === 'webdav' && isTrash) return;

  const sourceLabel = source === 'local'
    ? 'local folder sync'
    : source === 'webdav'
      ? 'Nextcloud / WebDAV sync'
      : 'cloud server sync';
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
    } else if (source === 'webdav') {
      const url = state.settings.webdavSync?.url?.trim();
      const username = state.settings.webdavSync?.username || '';
      const password = state.settings.webdavSync?.password || '';
      if (!url) throw new Error('Missing WebDAV URL');

      resultMessage = await invoke('remove_all_webdav_sync', { url, username, password });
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

function setSnapshotsStatus(message, color = '') {
  const statusEl = document.getElementById('snapshots-status');
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.style.color = color;
}

function formatSnapshotTime(ms) {
  if (!ms) return 'Unknown time';
  const d = new Date(ms);
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  let rel = '';
  if (diffSec < 60) rel = 'just now';
  else if (diffSec < 3600) rel = `${Math.floor(diffSec / 60)}m ago`;
  else if (diffSec < 86400) rel = `${Math.floor(diffSec / 3600)}h ago`;
  else rel = `${Math.floor(diffSec / 86400)}d ago`;
  return `${d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} (${rel})`;
}

function formatSnapshotBytes(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export async function loadLocalSnapshots() {
  const listEl = document.getElementById('snapshots-list');
  const badgeEl = document.getElementById('snapshots-count-badge');
  if (!listEl) return;
  if (!invoke) {
    listEl.innerHTML = '<div class="restore-empty">Local snapshots are only available in the desktop app.</div>';
    return;
  }

  try {
    const raw = await invoke('list_local_snapshots');
    const items = JSON.parse(raw || '[]');
    if (badgeEl) {
      badgeEl.textContent = `${items.length} saved`;
    }
    if (!items.length) {
      listEl.innerHTML = '<div class="restore-empty">No local snapshots yet. Click Snapshot Now or edit a note to start history.</div>';
      return;
    }

    listEl.innerHTML = items
      .map((item) => {
        const titles = Array.isArray(item.previewTitles) && item.previewTitles.length
          ? item.previewTitles.join(', ')
          : 'Empty notes list';
        const meta = `${item.noteCount} note${item.noteCount === 1 ? '' : 's'} · ${formatSnapshotBytes(item.sizeBytes)} · ${titles}`;
        return `
          <div class="restore-item snapshot-item">
            <div class="restore-item-info">
              <div class="restore-item-title">${escapeHtml(formatSnapshotTime(item.createdAt))}</div>
              <div class="restore-item-meta" title="${escapeHtml(titles)}">${escapeHtml(meta)}</div>
            </div>
            <div class="snapshot-item-actions">
              <button type="button" class="btn-restore no-drag" data-snapshot-restore="${escapeHtml(item.filename)}">Restore</button>
              <button type="button" class="btn-snapshot-delete no-drag" data-snapshot-delete="${escapeHtml(item.filename)}" title="Delete snapshot" aria-label="Delete snapshot">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
                </svg>
              </button>
            </div>
          </div>
        `;
      })
      .join('');
  } catch (err) {
    setSnapshotsStatus(`Status: Error - ${err}`, '#ff4d4d');
  }
}

export async function createLocalSnapshotNow() {
  if (!invoke) {
    setSnapshotsStatus('Status: Only available in the desktop app', '#ff4d4d');
    return;
  }
  setSnapshotsStatus('Status: Creating snapshot...');
  try {
    await invoke('create_local_snapshot');
    setSnapshotsStatus(`Status: Snapshot saved - ${new Date().toLocaleTimeString()}`, '#3cd69e');
    await loadLocalSnapshots();
  } catch (err) {
    setSnapshotsStatus(`Status: Error - ${err}`, '#ff4d4d');
  }
}

export function initSnapshotsListDelegation() {
  const listEl = document.getElementById('snapshots-list');
  if (!listEl) return;
  listEl.addEventListener('click', async (e) => {
    const restoreBtn = e.target.closest('button[data-snapshot-restore]');
    if (restoreBtn) {
      const filename = restoreBtn.getAttribute('data-snapshot-restore');
      if (!filename || !invoke) return;
      const ok = await showCustomConfirm(
        'Restore this snapshot? Your current notes will be automatically saved as a new snapshot first so you can undo anytime.',
        'Restore Local Snapshot'
      );
      if (!ok) return;
      setSnapshotsStatus('Status: Restoring snapshot...');
      try {
        await invoke('restore_local_snapshot', { filename });
        await loadAllNotes(false);
        await loadLocalSnapshots();
        setSnapshotsStatus(`Status: Restored snapshot - ${new Date().toLocaleTimeString()}`, '#3cd69e');
      } catch (err) {
        setSnapshotsStatus(`Status: Restore failed - ${err}`, '#ff4d4d');
        await showCustomAlert(String(err), 'Restore Failed');
      }
      return;
    }

    const delBtn = e.target.closest('button[data-snapshot-delete]');
    if (delBtn) {
      const filename = delBtn.getAttribute('data-snapshot-delete');
      if (!filename || !invoke) return;
      try {
        await invoke('delete_local_snapshot', { filename });
        await loadLocalSnapshots();
        setSnapshotsStatus('Status: Snapshot deleted');
      } catch (err) {
        setSnapshotsStatus(`Status: Delete failed - ${err}`, '#ff4d4d');
      }
    }
  });
}
