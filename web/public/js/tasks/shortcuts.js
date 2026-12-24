// Pintasan keyboard yang berlaku di seluruh halaman, dan dialog bantuannya.
// Pintasan untuk baris tugas (spasi, E, Delete, ...) ada di list-events.js.
import { byId, isTypingTarget } from '../shared/dom.js';
import { closeDrawer } from './drawer/panel.js';
import { dom } from './elements.js';
import { toggleMenu } from './menu.js';
import { render } from './render.js';
import { state } from './state.js';

export function setupShortcuts() {
  const dialog = dom.shortcutDialog;
  byId('shortcut-btn').addEventListener('click', () => dialog.showModal());
  dialog.addEventListener('click', (event) => {
    const onBackdrop = event.target === dialog;
    if (onBackdrop || event.target.closest('[data-close]')) dialog.close();
  });
  document.addEventListener('keydown', onKeydown);
}

function onKeydown(event) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey) return;
  if (event.key === 'Escape') {
    onEscape();
    return;
  }
  if (event.altKey || isTypingTarget(event.target) || dom.shortcutDialog.open || state.drawerId) return;

  const keys = {
    n: () => dom.composerInput.focus(),
    N: () => dom.composerInput.focus(),
    '/': () => dom.search.focus(),
    '?': () => dom.shortcutDialog.showModal(),
  };
  // Masuk ke daftar tugas, kalau fokusnya belum ada di sana
  const firstTask = dom.list.querySelector('.task');
  if (firstTask && !event.target.closest('.task')) {
    keys.ArrowDown = () => firstTask.focus();
    keys.j = keys.ArrowDown;
  }

  const action = keys[event.key];
  if (!action) return;
  event.preventDefault();
  action();
}

// Escape menutup satu hal setiap kali ditekan, dari yang paling depan
function onEscape() {
  if (!dom.menu.hidden) {
    toggleMenu(false);
    dom.menuBtn.focus();
  } else if (state.drawerId) {
    closeDrawer();
  } else if (document.activeElement === dom.search && dom.search.value) {
    dom.search.value = '';
    state.search = '';
    render();
  } else if (isTypingTarget(document.activeElement)) {
    document.activeElement.blur();
  }
}
