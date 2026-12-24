// Daftar tugas utama dan grup "Selesai" di bawahnya.
import { byId, el } from '../shared/dom.js';
import { dom, findRow } from './elements.js';
import { emptyMessage } from './empty-message.js';
import { on } from './events.js';
import { canReorder } from './filter.js';
import { render } from './render.js';
import { savePrefs, state } from './state.js';
import { taskRow } from './task-row.js';

const SKELETON_ROWS = 3;

export function setupTaskList() {
  on('render', renderActive);
  on('render', renderDone);
  byId('done-toggle').addEventListener('click', () => {
    state.showDone = !state.showDone;
    savePrefs();
    render();
  });
}

function renderActive(lists) {
  const empty = byId('list-empty');
  if (state.loading) {
    dom.list.replaceChildren(...Array.from({ length: SKELETON_ROWS }, () =>
      el('li', { class: 'skeleton-row', 'aria-hidden': 'true' })));
    empty.hidden = true;
    return;
  }

  // Baris dibuat ulang, jadi fokus keyboard perlu dikembalikan sesudahnya
  const focusedId = document.activeElement?.closest?.('.task')?.dataset.id;

  if (!lists.active.some((t) => t.id === state.selectedId)) {
    state.selectedId = lists.active[0]?.id || null;
  }
  dom.list.replaceChildren(...lists.active.map((task) => taskRow(task, canReorder())));
  dom.list.setAttribute('aria-label', state.view === 'done' ? 'Tugas selesai' : 'Tugas belum selesai');
  state.justAddedId = null;

  const message = lists.active.length ? null : emptyMessage(lists);
  empty.hidden = !message;
  empty.replaceChildren(...(message ? [message] : []));

  if (focusedId) findRow(focusedId)?.focus({ preventScroll: true });
}

function renderDone({ done }) {
  const show = !state.loading && done.length > 0;
  byId('done-group').hidden = !show;
  if (!show) return;
  byId('done-label').textContent = 'Selesai (' + done.length + ')';
  byId('done-toggle').setAttribute('aria-expanded', String(state.showDone));
  byId('done-sheet').hidden = !state.showDone;
  if (state.showDone) dom.doneList.replaceChildren(...done.map((task) => taskRow(task, false)));
}
