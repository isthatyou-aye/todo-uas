// Berpindah daftar, tag, dan melepas filter.
import { byId } from '../shared/dom.js';
import { dom } from './elements.js';
import { render } from './render.js';
import { state, syncUrl } from './state.js';

export function setView(view) {
  if (state.view === view) return;
  state.view = view;
  syncUrl();
  render();
  playEnter();
}

export function setTag(tag) {
  state.tag = tag;
  syncUrl();
  render();
  playEnter();
}

// Mengosongkan pencarian dan filter prioritas, termasuk isian di toolbar
export function resetToolbarFilters() {
  state.search = '';
  state.priority = 'any';
  dom.search.value = '';
  dom.priority.value = 'any';
}

export function clearFilters() {
  state.tag = null;
  resetToolbarFilters();
  syncUrl();
  render();
}

// Animasi masuk singkat saat berpindah daftar
export function playEnter() {
  for (const node of [byId('main-sheet'), byId('list-head')]) {
    node.classList.remove('is-entering');
    void node.offsetWidth; // memaksa browser memulai ulang animasi
    node.classList.add('is-entering');
  }
}
