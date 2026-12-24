// Status selesai, prioritas, tenggat, dan riwayat tugas di panel detail.
import { addDays, formatDateTime, formatLongDate, formatRelative, todayISO } from '../../shared/date.js';
import { byId, el } from '../../shared/dom.js';
import { openTask, saveChanges } from './save.js';

const done = byId('drawer-done');
const doneButton = byId('drawer-done-btn');
const priority = byId('drawer-priority');
const due = byId('drawer-due');

export function setupFields() {
  done.addEventListener('change', () => saveChanges({ done: done.checked }));
  doneButton.addEventListener('click', () => {
    const task = openTask();
    if (task) saveChanges({ done: !task.done });
  });

  priority.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-value]');
    if (button) saveChanges({ priority: button.dataset.value });
  });

  due.addEventListener('change', () => saveChanges({ dueDate: due.value || null }));
  // Tombol cepat: data-due berisi jarak hari ("0", "1", "7") atau "clear"
  document.querySelectorAll('[data-due]').forEach((button) => {
    button.addEventListener('click', () => {
      const value = button.dataset.due;
      saveChanges({ dueDate: value === 'clear' ? null : addDays(todayISO(), Number(value)) });
    });
  });
}

export function fillFields(task) {
  done.checked = task.done;
  doneButton.textContent = task.done ? 'Buka lagi' : 'Tandai selesai';
  priority.querySelectorAll('button').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.value === task.priority));
  });
  due.value = task.dueDate || '';
  byId('drawer-meta').replaceChildren(...historyRows(task).map(([label, value]) =>
    el('div', null, [el('dt', { text: label }), el('dd', { text: value })])));
}

function historyRows(task) {
  const rows = [
    ['Dibuat', formatDateTime(task.createdAt)],
    ['Terakhir diubah', formatRelative(task.updatedAt)],
  ];
  if (task.completedAt) rows.push(['Diselesaikan', formatDateTime(task.completedAt)]);
  if (task.dueDate) rows.push(['Tenggat', formatLongDate(task.dueDate)]);
  return rows;
}
