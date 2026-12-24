// Menu "Aksi lainnya": selesaikan semua, hapus yang selesai, cadangkan, pulihkan.
import { api } from '../shared/api.js';
import { byId } from '../shared/dom.js';
import { toast } from '../shared/toast.js';
import { dom } from './elements.js';
import { visibleLists } from './filter.js';
import { state } from './state.js';
import { deleteTasks, loadTasks } from './task-actions.js';

const importFile = byId('import-file');

// Kuncinya sama dengan data-action di index.html
const ACTIONS = {
  'complete-visible': completeVisible,
  'clear-done': clearDone,
  'export': exportBackup,
  'import': () => importFile.click(),
};

export function setupMenu() {
  dom.menuBtn.addEventListener('click', () => toggleMenu(dom.menu.hidden));
  dom.menu.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    toggleMenu(false);
    ACTIONS[button.dataset.action]();
  });
  dom.menu.addEventListener('keydown', onKeydown);
  document.addEventListener('click', (event) => {
    if (!dom.menu.hidden && !event.target.closest('.menu-wrap')) toggleMenu(false);
  });
  importFile.addEventListener('change', () => {
    if (importFile.files[0]) importBackup(importFile.files[0]);
  });
}

export function toggleMenu(open) {
  dom.menu.hidden = !open;
  dom.menuBtn.setAttribute('aria-expanded', String(open));
  if (open) dom.menu.querySelector('button').focus();
}

function onKeydown(event) {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const items = [...dom.menu.querySelectorAll('button')];
  const index = items.indexOf(document.activeElement);
  items[(index + step + items.length) % items.length].focus();
}

async function completeVisible() {
  const ids = visibleLists().active.filter((t) => !t.done).map((t) => t.id);
  if (!ids.length) {
    toast('Tidak ada tugas yang belum selesai di daftar ini.');
    return;
  }
  try {
    await api('/tasks/bulk', { method: 'POST', body: { action: 'complete', ids } });
    await loadTasks({ quiet: true });
    toast(ids.length + ' tugas ditandai selesai.', {
      action: { label: 'Batalkan', onClick: () => reopenTasks(ids) },
    });
  } catch (err) {
    toast(err.message, { error: true });
  }
}

async function reopenTasks(ids) {
  try {
    await api('/tasks/bulk', { method: 'POST', body: { action: 'reopen', ids } });
  } catch (err) {
    toast(err.message, { error: true });
  }
  loadTasks({ quiet: true });
}

function clearDone() {
  const lists = visibleLists();
  const done = state.view === 'done' ? lists.active : lists.done;
  if (!done.length) {
    toast('Tidak ada tugas selesai di daftar ini.');
    return;
  }
  deleteTasks(done.map((t) => t.id), done.length + ' tugas selesai dihapus.');
}

function exportBackup() {
  window.location.href = '/api/tasks/export';
  toast('Cadangan sedang diunduh.');
}

async function importBackup(file) {
  try {
    const data = parseBackup(await file.text());
    const result = await api('/tasks/import', { method: 'POST', body: data.tasks || data });
    await loadTasks({ quiet: true });
    toast(result.imported + ' tugas dipulihkan dari cadangan.');
  } catch (err) {
    toast(err.message, { error: true });
  } finally {
    importFile.value = ''; // supaya file yang sama bisa dipilih lagi
  }
}

function parseBackup(text) {
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new Error('File ini bukan JSON yang valid.');
  }
}
