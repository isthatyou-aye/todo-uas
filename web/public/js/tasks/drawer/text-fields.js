// Judul dan catatan di panel detail. Keduanya tersimpan otomatis setelah
// pengguna berhenti mengetik.
import { byId } from '../../shared/dom.js';
import { toast } from '../../shared/toast.js';
import { MAX_NOTES, cleanTitle } from '../rules.js';
import { openTask, saveChanges, setSaveState } from './save.js';

const AUTOSAVE_MS = 600;

const title = byId('drawer-title');
const notes = byId('drawer-notes');
let unsaved = {}; // teks yang sudah diketik tetapi belum dikirim
let timer = null;

export function setupTextFields() {
  title.addEventListener('input', () => queueSave('title', title.value));
  title.addEventListener('blur', flushText);
  title.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault(); // judul hanya satu baris
    flushText();
  });
  notes.addEventListener('input', () => {
    renderNotesCount();
    queueSave('notes', notes.value);
  });
  notes.addEventListener('blur', flushText);
}

export function fillTextFields(task, { keepFocused }) {
  const canFill = (field, name) => !(name in unsaved) && !(keepFocused && document.activeElement === field);
  if (canFill(title, 'title')) title.value = task.title;
  if (canFill(notes, 'notes')) notes.value = task.notes;
  renderNotesCount();
}

function renderNotesCount() {
  byId('notes-count').textContent = notes.value.length + ' / ' + MAX_NOTES;
}

function queueSave(name, value) {
  unsaved[name] = value;
  setSaveState('Belum tersimpan', 'saving');
  clearTimeout(timer);
  timer = setTimeout(flushText, AUTOSAVE_MS);
}

// Menyimpan teks yang tertunda sekarang juga
export function flushText() {
  clearTimeout(timer);
  const changes = unsaved;
  unsaved = {};
  if (!Object.keys(changes).length) return;

  if ('title' in changes) {
    changes.title = cleanTitle(changes.title);
    if (!changes.title) {
      delete changes.title;
      const task = openTask();
      if (task) title.value = task.title;
      toast('Judul tugas tidak boleh kosong.', { error: true });
    }
  }
  if (Object.keys(changes).length) saveChanges(changes);
  else setSaveState('');
}
