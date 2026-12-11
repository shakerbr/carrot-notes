import { escapeHtml } from './state.js';

function normalizeText(value) {
  return String(value ?? '').replace(/\r\n/g, '\n').trim();
}

function normalizeTags(tags) {
  if (!Array.isArray(tags)) return [];
  return [...new Set(tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean))].sort();
}

function notesDiffer(localNote, remoteNote) {
  if (normalizeText(localNote.title) !== normalizeText(remoteNote.title)) return true;
  if (normalizeText(localNote.content) !== normalizeText(remoteNote.content)) return true;
  const lt = normalizeTags(localNote.tags).join(',');
  const rt = normalizeTags(remoteNote.tags).join(',');
  return lt !== rt;
}

function buildSnippet(content) {
  const clean = normalizeText(content).replace(/\s+/g, ' ');
  if (!clean) return '(Empty note)';
  return clean.length > 180 ? `${clean.slice(0, 177)}...` : clean;
}

export function reconcileRemoteNotes(localNotes, remoteNotes) {
  const safeLocal = Array.isArray(localNotes) ? localNotes.map((n) => ({ ...n })) : [];
  const safeRemote = Array.isArray(remoteNotes) ? remoteNotes : [];

  const localById = new Map();
  safeLocal.forEach((n) => {
    if (n && typeof n.id === 'string' && n.id) {
      localById.set(n.id, n);
    }
  });

  const merged = [...safeLocal];
  const conflicts = [];
  let remoteAddedCount = 0;

  for (const remote of safeRemote) {
    if (!remote || typeof remote !== 'object' || !remote.id || remote.isTemporary) {
      continue;
    }
    const existing = localById.get(remote.id);
    if (!existing) {
      merged.push({ ...remote, isOpen: false, isTemporary: false });
      localById.set(remote.id, remote);
      remoteAddedCount++;
    } else if (!existing.isTemporary && notesDiffer(existing, remote)) {
      conflicts.push({
        id: remote.id,
        local: existing,
        remote,
      });
    }
  }

  return { merged, conflicts, remoteAddedCount };
}

export function applyConflictResolutions(merged, conflicts, choices) {
  const result = merged.map((n) => ({ ...n }));
  let changedLocal = false;
  const now = Date.now();

  conflicts.forEach((conflict, idx) => {
    const choice = choices.get(conflict.id) || 'local';
    if (choice === 'local') return;

    const existingIdx = result.findIndex((n) => n.id === conflict.id);
    if (choice === 'remote') {
      const wasOpen = existingIdx >= 0 ? Boolean(result[existingIdx].isOpen) : false;
      const replacement = { ...conflict.remote, isOpen: wasOpen, isTemporary: false };
      if (existingIdx >= 0) {
        result[existingIdx] = replacement;
      } else {
        result.push(replacement);
      }
      changedLocal = true;
    } else if (choice === 'both') {
      const baseTitle = (conflict.remote.title || 'Untitled Note').trim();
      const copyTitle = baseTitle.endsWith('(Remote Copy)') ? baseTitle : `${baseTitle} (Remote Copy)`;
      result.push({
        ...conflict.remote,
        id: `note_${now}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
        title: copyTitle,
        isOpen: false,
        isTemporary: false,
      });
      changedLocal = true;
    }
  });

  return { notes: result, changedLocal };
}

export function resolveConflictsModal(conflicts, sourceLabel = 'Remote') {
  return new Promise((resolve) => {
    const overlay = document.getElementById('conflict-modal-overlay');
    const listEl = document.getElementById('conflict-list');
    const subtitleEl = document.getElementById('conflict-modal-subtitle');
    const cancelBtn = document.getElementById('conflict-cancel-btn');
    const applyBtn = document.getElementById('conflict-apply-btn');

    if (!overlay || !listEl || !cancelBtn || !applyBtn) {
      resolve(null);
      return;
    }

    const choices = new Map();
    conflicts.forEach((c) => choices.set(c.id, 'local'));

    if (subtitleEl) {
      const count = conflicts.length;
      subtitleEl.textContent = `${count} note${count === 1 ? '' : 's'} differ between this device and ${sourceLabel}. Choose which version to keep.`;
    }

    listEl.innerHTML = conflicts
      .map((c) => {
        const localTitle = escapeHtml(c.local.title || 'Untitled Note');
        const remoteTitle = escapeHtml(c.remote.title || 'Untitled Note');
        const localSnippet = escapeHtml(buildSnippet(c.local.content));
        const remoteSnippet = escapeHtml(buildSnippet(c.remote.content));
        const safeId = escapeHtml(c.id);
        return `
          <div class="conflict-card" data-conflict-id="${safeId}">
            <div class="conflict-card-header">${localTitle}</div>
            <div class="conflict-columns">
              <div class="conflict-col">
                <div class="conflict-col-label">This Device</div>
                <div class="conflict-col-title">${localTitle}</div>
                <div class="conflict-col-snippet">${localSnippet}</div>
              </div>
              <div class="conflict-col">
                <div class="conflict-col-label">${escapeHtml(sourceLabel)}</div>
                <div class="conflict-col-title">${remoteTitle}</div>
                <div class="conflict-col-snippet">${remoteSnippet}</div>
              </div>
            </div>
            <div class="conflict-choice-row" role="radiogroup" aria-label="Conflict resolution choice">
              <button type="button" class="conflict-choice-btn is-selected" data-choice="local" data-conflict-id="${safeId}">Keep Local</button>
              <button type="button" class="conflict-choice-btn" data-choice="remote" data-conflict-id="${safeId}">Keep Remote</button>
              <button type="button" class="conflict-choice-btn" data-choice="both" data-conflict-id="${safeId}">Keep Both</button>
            </div>
          </div>
        `;
      })
      .join('');

    const cleanup = () => {
      overlay.style.display = 'none';
      listEl.removeEventListener('click', onListClick);
      cancelBtn.removeEventListener('click', onCancel);
      applyBtn.removeEventListener('click', onApply);
      document.removeEventListener('keydown', onKeyDown);
    };

    const onListClick = (e) => {
      const btn = e.target.closest('button.conflict-choice-btn[data-conflict-id]');
      if (!btn) return;
      const cid = btn.dataset.conflictId;
      const choice = btn.dataset.choice;
      if (!cid || !choice) return;
      choices.set(cid, choice);
      const card = btn.closest('.conflict-card');
      if (card) {
        card.querySelectorAll('.conflict-choice-btn').forEach((b) => {
          b.classList.toggle('is-selected', b === btn);
        });
      }
    };

    const onCancel = () => {
      cleanup();
      resolve(null);
    };

    const onApply = () => {
      cleanup();
      resolve(choices);
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };

    listEl.addEventListener('click', onListClick);
    cancelBtn.addEventListener('click', onCancel);
    applyBtn.addEventListener('click', onApply);
    document.addEventListener('keydown', onKeyDown);
    overlay.style.display = 'flex';
  });
}
