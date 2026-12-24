// Subtugas di panel detail: langkah-langkah kecil dan bar progresnya.
import { byId, el } from '../../shared/dom.js';
import { icon } from '../../shared/icons.js';
import { toast } from '../../shared/toast.js';
import { MAX_SUBTASKS, cleanTitle } from '../rules.js';
import { openTask, saveChanges } from './save.js';

const list = byId('drawer-subtasks');
const input = byId('drawer-subtask-input');
const progress = byId('subtask-progress');

export function setupSubtasks() {
  byId('subtask-form').addEventListener('submit', (event) => {
    event.preventDefault();
    addSubtask();
  });
  list.addEventListener('change', onChange);
  list.addEventListener('click', onRemoveClick);
  list.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.target.type !== 'text') return;
    event.preventDefault();
    event.target.blur(); // memicu change, yang menyimpan judulnya
  });
}

export function fillSubtasks(task, { keepFocused }) {
  // Jangan ganti baris yang sedang diketik pengguna
  if (!(keepFocused && list.contains(document.activeElement))) {
    list.replaceChildren(...task.subtasks.map(subtaskRow));
  }
  const total = task.subtasks.length;
  const done = task.subtasks.filter((s) => s.done).length;
  progress.hidden = total === 0;
  progress.firstElementChild.style.width = total ? Math.round((done / total) * 100) + '%' : '0%';
}

function subtaskRow(subtask) {
  return el('li', { class: 'subtask' + (subtask.done ? ' is-done' : ''), dataset: { id: subtask.id } }, [
    el('input', { type: 'checkbox', class: 'check', checked: subtask.done, 'aria-label': 'Selesai: ' + subtask.title }),
    el('input', { type: 'text', value: subtask.title, maxlength: '200', 'aria-label': 'Judul subtugas' }),
    el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Hapus subtugas ' + subtask.title, dataset: { remove: '' } }, icon('x')),
  ]);
}

function addSubtask() {
  const title = cleanTitle(input.value);
  const task = openTask();
  if (!title || !task) return;
  if (task.subtasks.length >= MAX_SUBTASKS) {
    toast('Maksimal ' + MAX_SUBTASKS + ' subtugas.', { error: true });
    return;
  }
  input.value = '';
  saveChanges({ subtasks: [...task.subtasks, { title, done: false }] });
}

// Centang atau judul salah satu subtugas berubah
function onChange(event) {
  const row = event.target.closest('.subtask');
  const task = openTask();
  if (!row || !task) return;

  if (event.target.matches('.check')) {
    updateSubtask(task, row.dataset.id, { done: event.target.checked });
    return;
  }
  const title = cleanTitle(event.target.value);
  if (title) updateSubtask(task, row.dataset.id, { title });
  else fillSubtasks(task, { keepFocused: false }); // kosong: kembalikan judul lama
}

function updateSubtask(task, id, changes) {
  saveChanges({ subtasks: task.subtasks.map((s) => (s.id === id ? { ...s, ...changes } : s)) });
}

function onRemoveClick(event) {
  const button = event.target.closest('[data-remove]');
  const task = openTask();
  if (!button || !task) return;
  const { id } = button.closest('.subtask').dataset;
  saveChanges({ subtasks: task.subtasks.filter((s) => s.id !== id) });
}
