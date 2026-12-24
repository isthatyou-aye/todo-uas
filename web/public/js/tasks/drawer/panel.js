// Panel detail tugas di sisi kanan: membuka, menutup, dan mengisi isinya.
// Setiap bagian panel punya file sendiri di folder ini.
import { byId } from '../../shared/dom.js';
import { findRow } from '../elements.js';
import { on } from '../events.js';
import { findTask, state, syncUrl } from '../state.js';
import { deleteTasks } from '../task-actions.js';
import { fillFields, setupFields } from './fields.js';
import { setSaveState } from './save.js';
import { fillSubtasks, setupSubtasks } from './subtasks.js';
import { fillTags, setupTags } from './tags.js';
import { fillTextFields, flushText, setupTextFields } from './text-fields.js';

const DOUBLE_CLICK_MS = 180;

const panel = byId('drawer');
const backdrop = byId('drawer-backdrop');
let openTimer = null;
let focusAfterClose = null;

export function setupDrawer() {
  setupTextFields();
  setupFields();
  setupTags();
  setupSubtasks();

  backdrop.addEventListener('click', () => closeDrawer());
  byId('drawer-close').addEventListener('click', () => closeDrawer());
  byId('drawer-delete').addEventListener('click', () => {
    if (state.drawerId) deleteTasks([state.drawerId], 'Tugas dihapus.');
  });
  panel.addEventListener('keydown', keepTabInside);

  on('task-changed', (task) => {
    if (task.id === state.drawerId) fillDrawer(task, { keepFocused: true });
  });
  on('tasks-removed', (ids) => {
    if (ids.includes(state.drawerId)) closeDrawer({ restoreFocus: false });
  });
}

// Ditunda sebentar, supaya dobel klik (ubah judul langsung) tidak ikut membuka panel
export function openDrawerSoon(id) {
  cancelOpenDrawer();
  openTimer = setTimeout(() => openDrawer(id), DOUBLE_CLICK_MS);
}

export function cancelOpenDrawer() {
  clearTimeout(openTimer);
}

export function openDrawer(id) {
  const task = findTask(id);
  if (!task) return;
  if (state.drawerId && state.drawerId !== id) flushText();
  focusAfterClose = findRow(id) || document.activeElement;
  state.drawerId = id;
  state.selectedId = id;
  fillDrawer(task, { keepFocused: false });
  setSaveState('');
  panel.classList.add('is-open');
  backdrop.classList.add('is-open');
  syncUrl();
  setTimeout(() => {
    if (state.drawerId === id) panel.focus();
  }, 60); // setelah panel mulai terlihat, kalau belum ditutup lagi
}

export function closeDrawer({ restoreFocus = true } = {}) {
  if (!state.drawerId) return;
  flushText();
  state.drawerId = null;
  panel.classList.remove('is-open');
  backdrop.classList.remove('is-open');
  syncUrl();
  if (restoreFocus && focusAfterClose?.isConnected) focusAfterClose.focus();
}

// keepFocused: jangan menimpa isian yang sedang diketik pengguna
function fillDrawer(task, { keepFocused }) {
  fillTextFields(task, { keepFocused });
  fillFields(task);
  fillTags(task);
  fillSubtasks(task, { keepFocused });
}

// Tab berputar di dalam panel selama panel terbuka
function keepTabInside(event) {
  if (event.key !== 'Tab') return;
  const focusables = [...panel.querySelectorAll('button, input, textarea, select')]
    .filter((node) => !node.disabled && node.offsetParent !== null);
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}
