import { invoke, state } from './state.js';
import { persistNotes, renderNotesList } from './notes.js';

function plainPreview(content) {
  if (!content) return 'Reminder due now.';
  const text = window.CarrotMarkdown
    ? window.CarrotMarkdown.plainTextPreview(content)
    : String(content);
  const trimmed = text.trim();
  if (!trimmed) return 'Reminder due now.';
  return trimmed.length > 140 ? trimmed.slice(0, 140) + '…' : trimmed;
}

export function checkDueReminders() {
  const now = Date.now();
  let changed = false;

  for (const note of state.notes) {
    const title = `Reminder: ${note.title || 'Untitled Note'}`;
    const body = plainPreview(note.content);

    if (Array.isArray(note.reminders)) {
      for (const rem of note.reminders) {
        if (rem && typeof rem.at === 'number' && !rem.fired && now >= rem.at) {
          rem.fired = true;
          changed = true;
          if (invoke) {
            invoke('send_reminder_notification', { title, body }).catch(console.error);
          }
        }
      }
    } else if (
      typeof note.reminderAt === 'number' &&
      !note.reminderFired &&
      now >= note.reminderAt
    ) {
      note.reminderFired = true;
      changed = true;
      if (invoke) {
        invoke('send_reminder_notification', { title, body }).catch(console.error);
      }
    }
  }

  if (changed) {
    persistNotes();
    renderNotesList();
  }
}

export function startReminderScheduler() {
  if (state.reminderTimer) {
    clearInterval(state.reminderTimer);
  }
  checkDueReminders();
  state.reminderTimer = setInterval(checkDueReminders, 15000);
}
