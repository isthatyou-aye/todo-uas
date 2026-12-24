// Sidebar: daftar pintar ("Hari ini", "Terlambat", ...) dan tag.
import { todayISO } from '../shared/date.js';
import { byId, el } from '../shared/dom.js';
import { icon } from '../shared/icons.js';
import { on } from './events.js';
import { matchesView } from './filter.js';
import { setTag, setView } from './navigation.js';
import { VIEWS, liveTasks, state } from './state.js';

const viewList = byId('view-list');
const tagList = byId('tag-list');
const indicator = byId('view-indicator');
let indicatorReady = false;

export function setupSidebar() {
  on('render', renderSidebar);
  window.addEventListener('resize', positionIndicator);
}

function renderSidebar() {
  const tasks = liveTasks();
  viewList.replaceChildren(...VIEWS.map((view) => viewItem(view, tasks)));
  positionIndicator();

  const counts = countActiveByTag(tasks);
  const tags = [...counts.keys()].sort((a, b) => a.localeCompare(b));
  byId('tag-empty').hidden = tags.length > 0;
  tagList.replaceChildren(...tags.map((tag) => tagItem(tag, counts.get(tag))));
}

function viewItem(view, tasks) {
  const today = todayISO();
  const count = view.id === 'done'
    ? tasks.filter((t) => t.done).length
    : tasks.filter((t) => !t.done && matchesView(t, view.id, today)).length;

  return el('li', null, el('button', {
    type: 'button',
    class: 'side-link' + (view.danger && count > 0 ? ' is-danger' : ''),
    'aria-current': state.view === view.id ? 'true' : 'false',
    onclick: () => setView(view.id),
  }, [icon(view.icon), el('span', { text: view.label }), countBadge(count)]));
}

function tagItem(tag, count) {
  const active = state.tag === tag;
  return el('li', null, el('button', {
    type: 'button',
    class: 'side-link',
    'aria-current': active ? 'true' : 'false',
    title: active ? 'Klik lagi untuk melepas filter tag' : 'Tampilkan tugas bertag ' + tag,
    onclick: () => setTag(active ? null : tag),
  }, [el('span', { class: 'tag-hash', text: '#' }), el('span', { text: tag }), countBadge(count)]));
}

function countBadge(count) {
  return el('span', { class: 'count' + (count ? '' : ' is-zero'), text: count });
}

// Tag yang semua tugasnya sudah selesai tetap ditampilkan, dengan jumlah 0
function countActiveByTag(tasks) {
  const counts = new Map();
  for (const task of tasks) {
    for (const tag of task.tags) counts.set(tag, (counts.get(tag) || 0) + (task.done ? 0 : 1));
  }
  return counts;
}

// Menggeser "pil" penanda ke daftar yang sedang aktif
function positionIndicator() {
  const active = viewList.querySelector('[aria-current="true"]');
  if (!active) return;
  // Pertama kali: langsung di tempatnya, tanpa animasi meluncur
  if (!indicatorReady) indicator.classList.add('no-anim');
  indicator.style.transform = 'translateY(' + active.offsetTop + 'px)';
  indicator.style.height = active.offsetHeight + 'px';
  indicator.classList.add('is-visible');
  if (!indicatorReady) {
    indicatorReady = true;
    requestAnimationFrame(() => requestAnimationFrame(() => indicator.classList.remove('no-anim')));
  }
}
