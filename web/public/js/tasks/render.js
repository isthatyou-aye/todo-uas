// Menggambar ulang halaman. Setiap bagian (sidebar, daftar, ...) mendaftar
// lewat on('render', ...), lalu digambar dari `state` yang terbaru.
import { emit } from './events.js';
import { visibleLists } from './filter.js';

let timer = null;

export function render() {
  clearTimeout(timer);
  emit('render', visibleLists());
}

// Ditunda sebentar, supaya animasi yang sedang berjalan sempat selesai
export function renderLater(delay) {
  clearTimeout(timer);
  timer = setTimeout(render, delay);
}
