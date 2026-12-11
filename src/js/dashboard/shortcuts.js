import { invoke } from './state.js';
import { saveSettings } from './settings.js';
import { getPlatformInfo, formatShortcutForDisplay } from '../shared/platform.js';

const SHORTCUT_MOD_ORDER = ['Ctrl', 'Alt', 'Shift', 'Super'];

function mapKeyboardEventToShortcutKey(e) {
  const code = e.code || '';
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code;
  const directMap = {
    Space: 'Space',
    Enter: 'Enter',
    Tab: 'Tab',
    Backspace: 'Backspace',
    Delete: 'Delete',
    Insert: 'Insert',
    Home: 'Home',
    End: 'End',
    PageUp: 'PageUp',
    PageDown: 'PageDown',
    ArrowUp: 'ArrowUp',
    ArrowDown: 'ArrowDown',
    ArrowLeft: 'ArrowLeft',
    ArrowRight: 'ArrowRight',
    Minus: 'Minus',
    Equal: 'Equal',
    BracketLeft: 'BracketLeft',
    BracketRight: 'BracketRight',
    Backslash: 'Backslash',
    Semicolon: 'Semicolon',
    Quote: 'Quote',
    Backquote: 'Backquote',
    Comma: 'Comma',
    Period: 'Period',
    Slash: 'Slash',
  };
  return directMap[code] || null;
}

function parseShortcutParts(combo) {
  const parts = String(combo || 'Alt+Shift+N').split('+').map((p) => p.trim()).filter(Boolean);
  const mods = new Set();
  let key = 'N';
  parts.forEach((p) => {
    if (p === 'Control' || p === 'Ctrl') mods.add('Ctrl');
    else if (p === 'Alt') mods.add('Alt');
    else if (p === 'Shift') mods.add('Shift');
    else if (p === 'Super' || p === 'Meta' || p === 'Cmd' || p === 'Command') mods.add('Super');
    else key = p;
  });
  return { mods, key };
}

function formatShortcutCombo(modsSet, key) {
  const ordered = SHORTCUT_MOD_ORDER.filter((m) => modsSet.has(m));
  return [...ordered, key].join('+');
}

export function syncShortcutModPills(combo) {
  const { mods } = parseShortcutParts(combo);
  document.querySelectorAll('#shortcut-mod-pills .shortcut-mod-pill').forEach((pill) => {
    pill.classList.toggle('active', mods.has(pill.dataset.mod));
  });
}

export async function updateGlobalShortcutSetting() {
  const gsToggle = document.getElementById('global-shortcut-toggle');
  const gsRecorder = document.getElementById('global-shortcut-recorder');
  const gsAction = document.getElementById('global-shortcut-action');
  const gsConfig = document.getElementById('global-shortcut-config');
  const gsStatus = document.getElementById('global-shortcut-status');
  if (!gsToggle || !gsRecorder || !gsAction) return;

  const enabled = gsToggle.checked;
  const shortcut = gsRecorder.dataset.shortcut || 'Alt+Shift+N';
  const action = gsAction.value;
  if (gsConfig) gsConfig.style.display = enabled ? 'block' : 'none';

  if (invoke) {
    try {
      const msg = await invoke('apply_global_shortcut', { enabled, shortcut, action });
      if (gsStatus) {
        gsStatus.textContent = enabled
          ? String(msg).replace(shortcut, formatShortcutForDisplay(shortcut))
          : msg;
        gsStatus.className = enabled ? 'global-shortcut-status ok' : 'global-shortcut-status';
      }
    } catch (e) {
      console.error('Failed to apply global shortcut:', e);
      if (gsStatus) {
        gsStatus.textContent = String(e);
        gsStatus.className = 'global-shortcut-status error';
      }
    }
  }
  saveSettings();
}

export function initGlobalShortcutRecorder() {
  const recorder = document.getElementById('global-shortcut-recorder');
  const resetBtn = document.getElementById('global-shortcut-reset');
  const statusEl = document.getElementById('global-shortcut-status');
  const modPills = document.querySelectorAll('#shortcut-mod-pills .shortcut-mod-pill');
  if (!recorder) return;

  let isRecording = false;
  let superHeld = false;

  const applyCombo = (combo) => {
    recorder.dataset.shortcut = combo;
    recorder.textContent = formatShortcutForDisplay(combo);
    syncShortcutModPills(combo);
    updateGlobalShortcutSetting();
  };

  const stopRecording = (restoreLabel = true) => {
    isRecording = false;
    superHeld = false;
    recorder.classList.remove('recording');
    if (restoreLabel) {
      recorder.textContent = formatShortcutForDisplay(recorder.dataset.shortcut || 'Alt+Shift+N');
    }
  };

  syncShortcutModPills(recorder.dataset.shortcut || 'Alt+Shift+N');

  modPills.forEach((pill) => {
    pill.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const mod = pill.dataset.mod;
      const current = parseShortcutParts(recorder.dataset.shortcut || 'Alt+Shift+N');
      if (current.mods.has(mod)) {
        if (current.mods.size <= 1) {
          if (statusEl) {
            statusEl.textContent = 'At least one modifier is required';
            statusEl.className = 'global-shortcut-status error';
          }
          return;
        }
        current.mods.delete(mod);
      } else {
        current.mods.add(mod);
      }
      const combo = formatShortcutCombo(current.mods, current.key);
      if (isRecording) {
        recorder.dataset.shortcut = combo;
        syncShortcutModPills(combo);
        const modPreview = formatShortcutForDisplay(
          SHORTCUT_MOD_ORDER.filter((m) => current.mods.has(m)).join('+')
        );
        recorder.textContent = `${modPreview}+…`;
      } else {
        applyCombo(combo);
      }
    });
  });

  recorder.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isRecording) {
      stopRecording(true);
      return;
    }
    isRecording = true;
    recorder.classList.add('recording');
    recorder.textContent = 'Press shortcut…';
    if (statusEl) {
      const { superKeyLabel } = getPlatformInfo();
      statusEl.textContent = `Press keys (or toggle ${superKeyLabel} pill + press a key; Esc cancels)`;
      statusEl.className = 'global-shortcut-status';
    }
  });

  document.addEventListener('keyup', (e) => {
    if (e.code === 'MetaLeft' || e.code === 'MetaRight' || e.key === 'Meta' || e.key === 'Super' || e.key === 'OS') {
      superHeld = false;
    }
  }, true);

  document.addEventListener('keydown', (e) => {
    if (!isRecording) return;
    e.preventDefault();
    e.stopPropagation();

    if (e.key === 'Escape') {
      stopRecording(true);
      if (statusEl) statusEl.textContent = '';
      return;
    }

    if (e.code === 'MetaLeft' || e.code === 'MetaRight' || e.key === 'Meta' || e.key === 'Super' || e.key === 'OS') {
      superHeld = true;
      return;
    }

    if (['Control', 'Alt', 'Shift'].includes(e.key)) {
      return;
    }

    const keyName = mapKeyboardEventToShortcutKey(e);
    if (!keyName) {
      if (statusEl) {
        statusEl.textContent = `Unsupported key: ${e.code || e.key}`;
        statusEl.className = 'global-shortcut-status error';
      }
      return;
    }

    const mods = new Set();
    if (e.ctrlKey || (e.getModifierState && e.getModifierState('Control'))) mods.add('Ctrl');
    if (e.altKey || (e.getModifierState && e.getModifierState('Alt'))) mods.add('Alt');
    if (e.shiftKey || (e.getModifierState && e.getModifierState('Shift'))) mods.add('Shift');
    if (
      superHeld
      || e.metaKey
      || (e.getModifierState && (e.getModifierState('Meta') || e.getModifierState('Super') || e.getModifierState('OS')))
    ) {
      mods.add('Super');
    }

    if (mods.size === 0) {
      modPills.forEach((pill) => {
        if (pill.classList.contains('active')) mods.add(pill.dataset.mod);
      });
    }

    if (mods.size === 0) {
      if (statusEl) {
        const { altKeyLabel, superKeyLabel } = getPlatformInfo();
        statusEl.textContent = `Include at least one modifier (Ctrl, ${altKeyLabel}, Shift, or ${superKeyLabel})`;
        statusEl.className = 'global-shortcut-status error';
      }
      return;
    }

    const combo = formatShortcutCombo(mods, keyName);
    stopRecording(false);
    applyCombo(combo);
  }, true);

  document.addEventListener('click', (e) => {
    if (isRecording && e.target !== recorder && !e.target.closest('#shortcut-mod-pills')) {
      stopRecording(true);
    }
  });

  resetBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    stopRecording(false);
    applyCombo('Alt+Shift+N');
  });
}
