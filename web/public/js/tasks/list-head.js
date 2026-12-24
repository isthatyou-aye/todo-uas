// Kepala daftar: judul, kalimat ringkasan, dan keterangan filter.
import { formatLongDate, todayISO } from '../shared/date.js';
import { byId, el } from '../shared/dom.js';
import { PRIORITY_LABEL } from '../shared/labels.js';
import { on } from './events.js';
import { clearFilters } from './navigation.js';
import { VIEWS, state } from './state.js';

export function setupListHead() {
  on('render', renderListHead);
}

function renderListHead(lists) {
  const view = VIEWS.find((v) => v.id === state.view);
  byId('list-title').textContent = state.tag && state.view === 'all' ? '#' + state.tag : view.label;

  const showDate = state.view === 'all' || state.view === 'today';
  const sentence = (showDate ? formatLongDate(todayISO()) + '. ' : '') + summarySentence(lists);
  byId('list-sub').replaceChildren(sentence, ...filterNote());
}

function summarySentence({ active, done }) {
  if (state.loading) return 'Memuat tugas...';
  if (state.loadError && state.tasks.length === 0) return 'Daftar tugas belum bisa dimuat.';
  if (state.view === 'done') return active.length + ' tugas sudah selesai.';

  const overdue = active.filter((t) => t.dueDate && t.dueDate < todayISO()).length;
  const parts = [active.length + ' belum selesai'];
  if (done.length) parts.push(done.length + ' selesai');
  if (overdue && state.view !== 'overdue') parts.push(overdue + ' terlambat');
  return parts.join(', ') + '.';
}

function filterNote() {
  const filters = [];
  if (state.priority !== 'any') filters.push('prioritas ' + PRIORITY_LABEL[state.priority].toLowerCase());
  if (state.search) filters.push('kata "' + state.search + '"');
  // Di "Semua tugas" tag sudah menjadi judul, jadi tidak diulang di samping filter lain
  const tagIsTitle = state.view === 'all' && filters.length > 0;
  if (state.tag && !tagIsTitle) filters.unshift('#' + state.tag);

  if (!filters.length) return [];
  return [
    ' Filter: ' + filters.join(', ') + '. ',
    el('button', { type: 'button', class: 'badge-tag', text: 'Hapus filter', onclick: clearFilters }),
  ];
}
