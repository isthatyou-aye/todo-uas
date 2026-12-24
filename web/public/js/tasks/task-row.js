// Satu baris tugas di daftar.
import { describeDue, formatLongDate, formatRelative } from '../shared/date.js';
import { el } from '../shared/dom.js';
import { icon } from '../shared/icons.js';
import { PRIORITY_LABEL } from '../shared/labels.js';
import { state } from './state.js';

const DUE_CLASS = { overdue: 'badge-overdue', today: 'badge-today' };

export function taskRow(task, draggable) {
  const classes = ['task', 'prio-' + task.priority];
  if (task.done) classes.push('is-done');
  if (task.id === state.justAddedId) classes.push('is-new');

  return el('li', {
    class: classes.join(' '),
    dataset: { id: task.id },
    // Hanya satu baris yang bisa dicapai dengan Tab. Sisanya dengan tombol panah.
    tabindex: task.id === state.selectedId ? '0' : '-1',
    'aria-label': task.title + (task.done ? ', selesai' : ''),
  }, [
    draggable && el('span', { class: 'drag-handle', title: 'Seret untuk mengurutkan', 'aria-hidden': 'true' }, icon('grip')),
    checkbox(task),
    el('div', { class: 'task-body' }, [
      el('span', { class: 'task-title' }, el('span', { class: 'ink' }, highlightSearch(task.title))),
      el('div', { class: 'task-meta' }, metaItems(task)),
    ]),
    el('div', { class: 'task-actions' }, [
      actionButton('open', 'edit', 'Buka detail', task),
      actionButton('delete', 'trash', 'Hapus', task),
    ]),
  ]);
}

function checkbox(task) {
  return el('div', { class: 'task-check-cell' }, el('input', {
    type: 'checkbox',
    class: 'check',
    checked: task.done,
    'aria-label': (task.done ? 'Batal selesai: ' : 'Tandai selesai: ') + task.title,
    tabindex: '-1',
  }));
}

// data-act dibaca oleh onClick di list-events.js
function actionButton(act, iconName, label, task) {
  return el('button', {
    type: 'button',
    class: 'icon-btn ' + (act === 'delete' ? 'is-danger' : 'btn-edit'),
    dataset: { act },
    title: label,
    'aria-label': label + ' ' + task.title,
    tabindex: '-1',
  }, icon(iconName));
}

// Keterangan kecil di bawah judul: tenggat, prioritas, subtugas, catatan, tag
function metaItems(task) {
  const due = task.dueDate && !task.done ? describeDue(task.dueDate) : null;
  const subtasksDone = task.subtasks.filter((s) => s.done).length;

  return [
    due && el('span', {
      class: 'badge ' + (DUE_CLASS[due.kind] || 'badge-due'),
      title: 'Tenggat ' + formatLongDate(task.dueDate),
    }, [icon('calendar'), due.label]),
    task.done && task.completedAt && el('span', { class: 'meta-item', text: 'Selesai ' + formatRelative(task.completedAt) }),
    task.priority !== 'none' && el('span', { class: 'badge badge-' + task.priority }, [icon('flag'), PRIORITY_LABEL[task.priority]]),
    task.subtasks.length > 0 && el('span', { class: 'meta-item', title: 'Subtugas' }, [icon('subtasks'), subtasksDone + '/' + task.subtasks.length]),
    task.notes && el('span', { class: 'meta-item', title: 'Ada catatan' }, [icon('notes'), el('span', { class: 'sr-only', text: 'Ada catatan' })]),
    ...task.tags.map((tag) => el('button', { type: 'button', class: 'badge badge-tag', dataset: { tag }, text: '#' + tag })),
  ];
}

// Judul dengan kata pencarian ditandai <mark>
function highlightSearch(title) {
  const needle = state.search.trim().toLowerCase();
  if (!needle) return [title];

  const lower = title.toLowerCase();
  const nodes = [];
  let start = 0;
  let index = lower.indexOf(needle);
  while (index !== -1) {
    const end = index + needle.length;
    nodes.push(title.slice(start, index), el('mark', { text: title.slice(index, end) }));
    start = end;
    index = lower.indexOf(needle, start);
  }
  nodes.push(title.slice(start));
  return nodes;
}
