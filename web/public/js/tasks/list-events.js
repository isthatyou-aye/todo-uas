// Klik dan tombol keyboard di baris tugas. Pendengarnya dipasang di daftar,
// bukan di tiap baris, karena baris selalu dibuat ulang saat render.
import { PRIORITY_LABEL } from '../shared/labels.js';
import { toast } from '../shared/toast.js';
import { cancelOpenDrawer, closeDrawer, openDrawerSoon } from './drawer/panel.js';
import { dom } from './elements.js';
import { startInlineEdit } from './inline-edit.js';
import { setTag } from './navigation.js';
import { findTask, state } from './state.js';
import { deleteTasks, moveTaskBy, patchTask, toggleDone } from './task-actions.js';

const PRIORITY_KEYS = { 1: 'high', 2: 'medium', 3: 'low', 0: 'none' };

let firstClickedId = null; // tugas yang judulnya terakhir diklik

export function setupListEvents() {
  for (const list of [dom.list, dom.doneList]) {
    list.addEventListener('click', onClick);
    list.addEventListener('change', onCheckboxChange);
    list.addEventListener('keydown', onKeydown);
  }
  // Dipasang di document, bukan di daftar: pada dobel klik yang lambat, panel
  // detail sudah telanjur terbuka dan klik keduanya jatuh di latar panel.
  document.addEventListener('click', rememberFirstClick, true);
  document.addEventListener('dblclick', onDoubleClick);
}

function onClick(event) {
  const row = event.target.closest('.task');
  if (!row) return;
  const { id } = row.dataset;
  state.selectedId = id;

  const tagButton = event.target.closest('[data-tag]');
  const action = event.target.closest('[data-act]')?.dataset.act;
  if (tagButton) setTag(tagButton.dataset.tag);
  else if (action === 'delete') deleteTasks([id], 'Tugas dihapus.');
  else if (action === 'open' || event.target.closest('.task-body')) openDrawerSoon(id);
}

function onCheckboxChange(event) {
  if (!event.target.matches('.check')) return;
  toggleDone(event.target.closest('.task').dataset.id, event.target.checked);
}

// detail = klik ke berapa secara beruntun. Yang diingat hanya klik pertama.
function rememberFirstClick(event) {
  if (event.detail !== 1) return;
  const title = event.target.closest('.task-title');
  firstClickedId = title ? title.closest('.task').dataset.id : null;
}

// Dobel klik di judul: ubah judulnya langsung, tanpa membuka panel
function onDoubleClick() {
  if (!firstClickedId) return;
  cancelOpenDrawer();
  closeDrawer({ restoreFocus: false });
  startInlineEdit(firstClickedId);
}

function onKeydown(event) {
  const row = event.target.closest('.task');
  if (!row || event.target !== row) return; // fokus di dalam baris, bukan di barisnya
  const { id } = row.dataset;
  const rows = [...document.querySelectorAll('#task-list .task, #done-list .task')];
  const index = rows.indexOf(row);

  const keys = {
    ArrowDown: () => focusRow(rows, index + 1),
    ArrowUp: () => focusRow(rows, index - 1),
    Home: () => focusRow(rows, 0),
    End: () => focusRow(rows, rows.length - 1),
    ' ': () => toggleDone(id, !findTask(id).done),
    Enter: () => openDrawerSoon(id),
    e: () => startInlineEdit(id),
    Delete: () => deleteRow(rows, index),
  };
  keys.j = keys.ArrowDown;
  keys.k = keys.ArrowUp;
  keys.x = keys[' '];
  keys.Backspace = keys.Delete;

  let action = keys[event.key];
  if (event.key in PRIORITY_KEYS) action = () => setPriority(id, PRIORITY_KEYS[event.key]);
  if (event.altKey && event.key === 'ArrowUp') action = () => moveTaskBy(id, -1);
  if (event.altKey && event.key === 'ArrowDown') action = () => moveTaskBy(id, 1);
  if (!action) return;

  event.preventDefault();
  action();
}

function focusRow(rows, index) {
  const row = rows[index];
  if (!row) return;
  rows.forEach((r) => r.setAttribute('tabindex', '-1'));
  row.setAttribute('tabindex', '0');
  state.selectedId = row.dataset.id;
  row.focus();
}

// Setelah dihapus, pilihan pindah ke baris berikutnya (atau sebelumnya)
function deleteRow(rows, index) {
  const { id } = rows[index].dataset;
  const next = rows[index + 1] || rows[index - 1];
  state.selectedId = next ? next.dataset.id : null;
  deleteTasks([id], 'Tugas dihapus.');
}

function setPriority(id, priority) {
  patchTask(id, { priority })
    .then(() => toast('Prioritas: ' + PRIORITY_LABEL[priority].toLowerCase() + '.'))
    .catch(() => {});
}
