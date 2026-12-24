// Elemen halaman yang dipakai oleh lebih dari satu modul.
import { byId } from '../shared/dom.js';

export const dom = {
  composerInput: byId('composer-input'),
  search: byId('search'),
  priority: byId('priority-filter'),
  list: byId('task-list'),
  doneList: byId('done-list'),
  menu: byId('action-menu'),
  menuBtn: byId('menu-btn'),
  shortcutDialog: byId('shortcut-dialog'),
};

// Baris tugas di layar, atau null kalau sedang tidak terlihat
export const findRow = (id) => document.querySelector('.task[data-id="' + CSS.escape(id) + '"]');
