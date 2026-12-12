import { state, isReadOnly, persistNotes } from './state.js';

const MONTH_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

let pickerYear = new Date().getFullYear();
let pickerMonth = new Date().getMonth(); // 0..11
let selectedDate = new Date();
let selectedPeriod = 'AM';
let calMode = 'days'; // 'days' | 'months' | 'years'
let editingReminderId = null;

function normalizeTag(raw) {
  return String(raw || '')
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, '-')
    .toLowerCase()
    .slice(0, 28);
}

/** Normalize legacy single `reminderAt` into `note.reminders[]` seamlessly. */
export function getNoteReminders(note = state.noteData) {
  if (!note) return [];
  if (Array.isArray(note.reminders)) {
    return note.reminders
      .filter((r) => r && typeof r.at === 'number' && Number.isFinite(r.at))
      .sort((a, b) => a.at - b.at);
  }
  if (typeof note.reminderAt === 'number' && note.reminderAt > 0) {
    return [{ id: 'rem_legacy', at: note.reminderAt, fired: Boolean(note.reminderFired) }];
  }
  return [];
}

function writeNoteReminders(list) {
  if (!state.noteData) return;
  const sorted = [...list].sort((a, b) => a.at - b.at);
  state.noteData.reminders = sorted;
  // Keep legacy fields cleared so everything uses `reminders`
  delete state.noteData.reminderAt;
  delete state.noteData.reminderFired;
  persistNotes();
  refreshReminderUI();
}

function formatReminderLabel(epochMs) {
  const d = new Date(epochMs);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return `Today, ${timeStr}`;
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (d.toDateString() === tomorrow.toDateString()) return `Tomorrow, ${timeStr}`;
  const sameYear = d.getFullYear() === now.getFullYear();
  const dateStr = d.toLocaleDateString([], sameYear
    ? { month: 'short', day: 'numeric' }
    : { month: 'short', day: 'numeric', year: 'numeric' });
  return `${dateStr}, ${timeStr}`;
}

function syncPeriodButtons() {
  document.querySelectorAll('#note-reminder-bar .rem-ampm-opt').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-period') === selectedPeriod);
  });
}

function syncPickerFromDate(d) {
  selectedDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  pickerYear = d.getFullYear();
  pickerMonth = d.getMonth();

  const hourEl = document.getElementById('note-reminder-hour');
  const minEl = document.getElementById('note-reminder-minute');

  const h24 = d.getHours();
  selectedPeriod = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;

  if (hourEl) hourEl.value = String(h12).padStart(2, '0');
  if (minEl) minEl.value = String(d.getMinutes()).padStart(2, '0');
  syncPeriodButtons();
  renderCalendarView();
}

function renderCalendarView() {
  const monthText = document.getElementById('note-cal-month-text');
  const yearText = document.getElementById('note-cal-year-text');
  const monthBtn = document.getElementById('note-cal-month-btn');
  const yearBtn = document.getElementById('note-cal-year-btn');
  const monthsGrid = document.getElementById('note-cal-months-grid');
  const yearsGrid = document.getElementById('note-cal-years-grid');
  const daysView = document.getElementById('note-cal-days-view');

  if (monthText) monthText.textContent = MONTH_FULL[pickerMonth] || '';
  if (yearText) yearText.textContent = String(pickerYear);
  monthBtn?.classList.toggle('is-open', calMode === 'months');
  yearBtn?.classList.toggle('is-open', calMode === 'years');

  if (monthsGrid) monthsGrid.style.display = calMode === 'months' ? 'grid' : 'none';
  if (yearsGrid) yearsGrid.style.display = calMode === 'years' ? 'grid' : 'none';
  if (daysView) daysView.style.display = calMode === 'days' ? 'block' : 'none';

  if (calMode === 'months' && monthsGrid) {
    monthsGrid.innerHTML = '';
    MONTH_SHORT.forEach((label, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `rem-grid-item${idx === pickerMonth ? ' is-selected' : ''}`;
      btn.textContent = label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        pickerMonth = idx;
        calMode = 'days';
        renderCalendarView();
      });
      monthsGrid.appendChild(btn);
    });
    return;
  }

  if (calMode === 'years' && yearsGrid) {
    yearsGrid.innerHTML = '';
    const startY = Math.min(new Date().getFullYear() - 1, pickerYear - 1);
    for (let y = startY; y < startY + 12; y++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `rem-grid-item${y === pickerYear ? ' is-selected' : ''}`;
      btn.textContent = String(y);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        pickerYear = y;
        calMode = 'days';
        renderCalendarView();
      });
      yearsGrid.appendChild(btn);
    }
    return;
  }

  const daysEl = document.getElementById('note-cal-days');
  if (!daysEl) return;

  const firstDay = new Date(pickerYear, pickerMonth, 1);
  const startDow = firstDay.getDay();
  const daysInMonth = new Date(pickerYear, pickerMonth + 1, 0).getDate();
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();

  daysEl.innerHTML = '';

  for (let i = 0; i < startDow; i++) {
    const empty = document.createElement('span');
    empty.className = 'rem-cal-empty';
    daysEl.appendChild(empty);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const cellDate = new Date(pickerYear, pickerMonth, day);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rem-cal-day';
    btn.textContent = String(day);

    if (cellDate.toDateString() === today.toDateString()) {
      btn.classList.add('is-today');
    }
    if (cellDate.toDateString() === selectedDate.toDateString()) {
      btn.classList.add('is-selected');
    }
    if (cellDate.getTime() < todayStart) {
      btn.classList.add('is-past');
    }

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      selectedDate = cellDate;
      renderCalendarView();
    });

    daysEl.appendChild(btn);
  }
}

function readPickerEpochMs() {
  const hourEl = document.getElementById('note-reminder-hour');
  const minEl = document.getElementById('note-reminder-minute');

  let h12 = parseInt(hourEl?.value || '9', 10);
  if (!Number.isFinite(h12) || h12 < 1 || h12 > 12) h12 = 9;
  let mins = parseInt(minEl?.value || '0', 10);
  if (!Number.isFinite(mins) || mins < 0 || mins > 59) mins = 0;

  let h24 = h12 % 12;
  if (selectedPeriod === 'PM') h24 += 12;

  const d = new Date(
    selectedDate.getFullYear(),
    selectedDate.getMonth(),
    selectedDate.getDate(),
    h24,
    mins,
    0,
    0
  );
  return d.getTime();
}

function stepTimeByMinutes(deltaMins) {
  const cur = new Date(readPickerEpochMs());
  cur.setMinutes(cur.getMinutes() + deltaMins);
  syncPickerFromDate(cur);
}

export function refreshTagsUI() {
  const chipsEl = document.getElementById('note-tags-chips');
  const countEl = document.getElementById('note-tags-menu-count');
  const datalistEl = document.getElementById('note-existing-tags-list');
  const tags = Array.isArray(state.noteData?.tags) ? state.noteData.tags : [];

  if (countEl) {
    countEl.textContent = String(tags.length);
    countEl.style.display = tags.length > 0 ? 'inline-block' : 'none';
  }

  if (chipsEl) {
    chipsEl.innerHTML = '';
    chipsEl.style.display = tags.length > 0 ? 'flex' : 'none';
    tags.forEach((tag) => {
      const chip = document.createElement('span');
      chip.className = 'note-tag-chip';
      const label = document.createElement('span');
      label.textContent = `#${tag}`;
      chip.appendChild(label);

      if (!isReadOnly()) {
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'note-tag-chip-remove';
        rm.title = `Remove #${tag}`;
        rm.setAttribute('aria-label', `Remove #${tag}`);
        rm.innerHTML = '<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
        rm.addEventListener('click', (e) => {
          e.stopPropagation();
          removeTag(tag);
        });
        chip.appendChild(rm);
      }
      chipsEl.appendChild(chip);
    });
  }

  if (datalistEl) {
    const allTags = new Set();
    try {
      const saved = JSON.parse(localStorage.getItem('carrotnotes_notes') || '[]');
      saved.forEach((n) => {
        if (Array.isArray(n.tags)) n.tags.forEach((t) => allTags.add(t));
      });
    } catch (_) {}
    datalistEl.innerHTML = '';
    allTags.forEach((t) => {
      if (!tags.includes(t)) {
        const opt = document.createElement('option');
        opt.value = t;
        datalistEl.appendChild(opt);
      }
    });
  }
}

function addTag(raw) {
  if (isReadOnly() || !state.noteData) return;
  const tag = normalizeTag(raw);
  if (!tag) return;
  if (!Array.isArray(state.noteData.tags)) state.noteData.tags = [];
  if (!state.noteData.tags.includes(tag)) {
    state.noteData.tags.push(tag);
    persistNotes();
    refreshTagsUI();
  }
}

function removeTag(tag) {
  if (isReadOnly() || !state.noteData || !Array.isArray(state.noteData.tags)) return;
  state.noteData.tags = state.noteData.tags.filter((t) => t !== tag);
  persistNotes();
  refreshTagsUI();
}

export function toggleNoteTagsBar() {
  const bar = document.getElementById('note-tags-bar');
  const remBar = document.getElementById('note-reminder-bar');
  const remStrip = document.getElementById('note-reminders-strip');
  const findBar = document.getElementById('note-find-bar');
  if (!bar) return;
  if (remBar) remBar.style.display = 'none';
  if (remStrip) remStrip.style.display = 'none';
  if (findBar) findBar.style.display = 'none';
  const show = bar.style.display === 'none';
  bar.style.display = show ? 'flex' : 'none';
  if (show) {
    refreshTagsUI();
    document.getElementById('note-tag-input')?.focus();
  }
}

export function refreshReminderUI() {
  const dotEl = document.getElementById('note-reminder-menu-dot');
  const clearBtn = document.getElementById('note-reminder-clear');
  const pillsEl = document.getElementById('note-reminders-pills');
  const countEl = document.getElementById('note-rem-bar-count');

  const reminders = getNoteReminders();
  const hasAny = reminders.length > 0;

  if (dotEl) dotEl.style.display = 'none';
  document.querySelector('#carrot-menu [data-carrot-action="reminder"]')?.classList.toggle('active', hasAny);
  if (clearBtn) clearBtn.style.display = hasAny ? 'inline-flex' : 'none';
  if (countEl) {
    countEl.textContent = String(reminders.length);
    countEl.style.display = hasAny ? 'inline-flex' : 'none';
  }

  if (pillsEl) {
    pillsEl.innerHTML = '';
    if (!hasAny) {
      const empty = document.createElement('div');
      empty.className = 'note-rem-empty';
      empty.textContent = 'No reminders scheduled';
      pillsEl.appendChild(empty);
    } else {
      const now = Date.now();
      reminders.forEach((rem) => {
        const isOverdue = Boolean(rem.fired) || rem.at <= now;
        const row = document.createElement('div');
        row.className = `note-rem-item${isOverdue ? ' is-overdue' : ''}`;

        const mainBtn = document.createElement('button');
        mainBtn.type = 'button';
        mainBtn.className = 'note-rem-item-main';
        mainBtn.title = isOverdue ? 'Outdated reminder — click to reschedule' : 'Click to edit reminder';
        mainBtn.innerHTML = '<span class="note-rem-dot" aria-hidden="true"></span><span class="note-rem-time-text"></span>';
        mainBtn.querySelector('.note-rem-time-text').textContent = formatReminderLabel(rem.at);
        mainBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          openReminderPopover(rem);
        });
        row.appendChild(mainBtn);

        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'note-rem-item-remove';
        rm.title = 'Remove reminder';
        rm.setAttribute('aria-label', 'Remove reminder');
        rm.innerHTML = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
        rm.addEventListener('click', (e) => {
          e.stopPropagation();
          removeReminderById(rem.id);
        });
        row.appendChild(rm);

        pillsEl.appendChild(row);
      });
    }
  }
}

function addOrUpdateReminder(epochMs, closeAfter = true) {
  if (!state.noteData || !Number.isFinite(epochMs)) return;
  const list = getNoteReminders();
  if (editingReminderId) {
    const idx = list.findIndex((r) => r.id === editingReminderId);
    if (idx >= 0) {
      list[idx] = { id: editingReminderId, at: epochMs, fired: false };
    } else {
      list.push({ id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, at: epochMs, fired: false });
    }
  } else {
    list.push({ id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, at: epochMs, fired: false });
  }
  editingReminderId = null;
  writeNoteReminders(list);
  if (closeAfter) {
    const bar = document.getElementById('note-reminder-bar');
    if (bar) bar.style.display = 'none';
  }
}

function removeReminderById(id) {
  const next = getNoteReminders().filter((r) => r.id !== id);
  writeNoteReminders(next);
}

function clearAllReminders() {
  editingReminderId = null;
  writeNoteReminders([]);
}

function openReminderPopover(existingRem = null) {
  const bar = document.getElementById('note-reminder-bar');
  const tagsBar = document.getElementById('note-tags-bar');
  const findBar = document.getElementById('note-find-bar');
  const summaryEl = document.getElementById('note-reminder-summary');
  const setBtn = document.getElementById('note-reminder-set');
  if (!bar) return;

  if (tagsBar) tagsBar.style.display = 'none';
  if (findBar) findBar.style.display = 'none';

  calMode = 'days';
  editingReminderId = existingRem ? existingRem.id : null;
  if (summaryEl) summaryEl.textContent = existingRem ? 'Edit Reminder' : 'Add Reminder';
  if (setBtn) setBtn.textContent = existingRem ? 'Save' : 'Add';

  if (existingRem && typeof existingRem.at === 'number') {
    syncPickerFromDate(new Date(existingRem.at));
  } else {
    const defaultDate = new Date(Date.now() + 60 * 60 * 1000);
    defaultDate.setMinutes(Math.ceil(defaultDate.getMinutes() / 5) * 5, 0, 0);
    syncPickerFromDate(defaultDate);
  }

  bar.style.display = 'flex';
}

export function toggleNoteReminderBar() {
  const strip = document.getElementById('note-reminders-strip');
  const popover = document.getElementById('note-reminder-bar');
  const tagsBar = document.getElementById('note-tags-bar');
  const findBar = document.getElementById('note-find-bar');
  if (!strip) return;

  const isOpen = strip.style.display !== 'none';
  if (isOpen) {
    strip.style.display = 'none';
    if (popover) popover.style.display = 'none';
    editingReminderId = null;
    return;
  }

  if (tagsBar) tagsBar.style.display = 'none';
  if (findBar) findBar.style.display = 'none';
  refreshReminderUI();
  strip.style.display = 'flex';

  // If no reminders exist yet, open the Date & Time picker immediately for zero extra clicks
  if (getNoteReminders().length === 0) {
    openReminderPopover(null);
  }
}

function wireTimeInput(el, min, max) {
  if (!el) return;
  const clampPad = () => {
    let val = parseInt(el.value.replace(/\D/g, ''), 10);
    if (!Number.isFinite(val)) val = min;
    if (val < min) val = max;
    if (val > max) val = min;
    el.value = String(val).padStart(2, '0');
  };
  el.addEventListener('focus', () => el.select());
  el.addEventListener('blur', clampPad);
  el.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      let val = parseInt(el.value, 10);
      if (!Number.isFinite(val)) val = min;
      val += e.key === 'ArrowUp' ? 1 : -1;
      if (val < min) val = max;
      if (val > max) val = min;
      el.value = String(val).padStart(2, '0');
    } else if (e.key === 'Enter') {
      e.preventDefault();
      clampPad();
      addOrUpdateReminder(readPickerEpochMs(), true);
    }
  });
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    let val = parseInt(el.value, 10);
    if (!Number.isFinite(val)) val = min;
    val += e.deltaY < 0 ? 1 : -1;
    if (val < min) val = max;
    if (val > max) val = min;
    el.value = String(val).padStart(2, '0');
  }, { passive: false });
}

export function initTagsAndReminders() {
  const tagInput = document.getElementById('note-tag-input');
  tagInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(tagInput.value);
      tagInput.value = '';
    } else if (e.key === 'Backspace' && !tagInput.value) {
      const tags = state.noteData?.tags;
      if (Array.isArray(tags) && tags.length > 0) {
        removeTag(tags[tags.length - 1]);
      }
    } else if (e.key === 'Escape') {
      document.getElementById('note-tags-bar').style.display = 'none';
    }
  });

  document.getElementById('note-tags-close')?.addEventListener('click', () => {
    const bar = document.getElementById('note-tags-bar');
    if (bar) bar.style.display = 'none';
  });

  document.getElementById('note-reminders-add-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const popover = document.getElementById('note-reminder-bar');
    if (popover && popover.style.display !== 'none' && !editingReminderId) {
      popover.style.display = 'none';
    } else {
      openReminderPopover(null);
    }
  });

  document.getElementById('note-reminders-strip-close')?.addEventListener('click', () => {
    const strip = document.getElementById('note-reminders-strip');
    const popover = document.getElementById('note-reminder-bar');
    if (strip) strip.style.display = 'none';
    if (popover) popover.style.display = 'none';
    editingReminderId = null;
  });

  // Reminder quick presets
  document.querySelectorAll('#note-reminder-bar [data-reminder-mins]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mins = parseInt(btn.getAttribute('data-reminder-mins'), 10) || 15;
      addOrUpdateReminder(Date.now() + mins * 60 * 1000, true);
    });
  });

  document.querySelector('#note-reminder-bar [data-reminder-preset="tonight6"]')?.addEventListener('click', () => {
    const d = new Date();
    d.setHours(18, 0, 0, 0);
    if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
    addOrUpdateReminder(d.getTime(), true);
  });

  document.querySelector('#note-reminder-bar [data-reminder-preset="tomorrow9"]')?.addEventListener('click', () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    addOrUpdateReminder(d.getTime(), true);
  });

  // Custom Month & Year grid triggers (no native <select>)
  document.getElementById('note-cal-month-btn')?.addEventListener('click', () => {
    calMode = calMode === 'months' ? 'days' : 'months';
    renderCalendarView();
  });

  document.getElementById('note-cal-year-btn')?.addEventListener('click', () => {
    calMode = calMode === 'years' ? 'days' : 'years';
    renderCalendarView();
  });

  document.getElementById('note-cal-prev')?.addEventListener('click', () => {
    if (calMode === 'years') {
      pickerYear -= 12;
    } else {
      pickerMonth--;
      if (pickerMonth < 0) {
        pickerMonth = 11;
        pickerYear--;
      }
    }
    renderCalendarView();
  });

  document.getElementById('note-cal-next')?.addEventListener('click', () => {
    if (calMode === 'years') {
      pickerYear += 12;
    } else {
      pickerMonth++;
      if (pickerMonth > 11) {
        pickerMonth = 0;
        pickerYear++;
      }
    }
    renderCalendarView();
  });

  // Time controls
  document.getElementById('note-time-dec')?.addEventListener('click', () => stepTimeByMinutes(-15));
  document.getElementById('note-time-inc')?.addEventListener('click', () => stepTimeByMinutes(15));
  wireTimeInput(document.getElementById('note-reminder-hour'), 1, 12);
  wireTimeInput(document.getElementById('note-reminder-minute'), 0, 59);

  document.querySelectorAll('#note-reminder-bar .rem-ampm-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedPeriod = btn.getAttribute('data-period') || 'AM';
      syncPeriodButtons();
    });
  });

  document.getElementById('note-reminder-set')?.addEventListener('click', () => {
    addOrUpdateReminder(readPickerEpochMs(), true);
  });

  document.getElementById('note-reminder-clear')?.addEventListener('click', () => clearAllReminders());
  document.getElementById('note-reminder-close')?.addEventListener('click', () => {
    const bar = document.getElementById('note-reminder-bar');
    if (bar) bar.style.display = 'none';
    editingReminderId = null;
  });

  // Close floating reminder popover on outside click or Escape
  document.addEventListener('click', (e) => {
    const bar = document.getElementById('note-reminder-bar');
    if (!bar || bar.style.display === 'none') return;
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
    if (
      path.includes(bar) ||
      e.target.closest('#note-reminder-bar') ||
      e.target.closest('[data-carrot-action="reminder"]') ||
      e.target.closest('[data-ctx-action="reminder"]') ||
      e.target.closest('#note-reminders-strip')
    ) {
      return;
    }
    bar.style.display = 'none';
    editingReminderId = null;
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const bar = document.getElementById('note-reminder-bar');
      const strip = document.getElementById('note-reminders-strip');
      if (bar && bar.style.display !== 'none') {
        bar.style.display = 'none';
        editingReminderId = null;
      } else if (strip && strip.style.display !== 'none') {
        strip.style.display = 'none';
      }
    }
  });
}
