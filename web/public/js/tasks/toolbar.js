// Toolbar di atas daftar: pencarian, filter prioritas, dan pilihan urutan.
import { byId } from '../shared/dom.js';
import { dom } from './elements.js';
import { render } from './render.js';
import { savePrefs, state } from './state.js';

const SEARCH_DELAY_MS = 120; // menunggu jeda mengetik, supaya tidak render di tiap huruf

export function setupToolbar() {
  let timer;
  dom.search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.search = dom.search.value.trim();
      render();
    }, SEARCH_DELAY_MS);
  });

  dom.priority.addEventListener('change', () => {
    state.priority = dom.priority.value;
    render();
  });

  const sort = byId('sort');
  sort.value = state.sort;
  sort.addEventListener('change', () => {
    state.sort = sort.value;
    savePrefs();
    render();
  });
}
