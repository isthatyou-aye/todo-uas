// Pesan saat daftar kosong, disesuaikan dengan penyebabnya.
import { el } from '../shared/dom.js';
import { icon } from '../shared/icons.js';
import { dom } from './elements.js';
import { hasFilters } from './filter.js';
import { clearFilters } from './navigation.js';
import { liveTasks, state } from './state.js';
import { loadTasks } from './task-actions.js';

const VIEW_MESSAGES = {
  all: ['done', 'Semua beres', 'Tidak ada tugas yang tersisa. Tambahkan yang baru, atau lihat progresmu di Ringkasan.'],
  today: ['today', 'Hari ini kosong', 'Tidak ada tugas bertenggat hari ini. Tugas yang kamu tambah dari sini otomatis bertenggat hari ini.'],
  upcoming: ['clock', 'Minggu ini lowong', 'Tidak ada tenggat dalam 7 hari ke depan. Tugas yang kamu tambah dari sini otomatis bertenggat besok.'],
  overdue: ['done', 'Tidak ada yang terlambat', 'Semua tugas masih sesuai jadwal. Pertahankan.'],
  nodate: ['calendar', 'Semua sudah terjadwal', 'Setiap tugas yang belum selesai sudah punya tenggat.'],
  done: ['done', 'Belum ada yang selesai', 'Tugas yang kamu centang akan muncul di sini.'],
};

export function emptyMessage(lists) {
  // API tidak bisa dihubungi: jangan bilang "kosong", karena datanya tetap
  // aman di database, hanya belum bisa dimuat.
  if (state.loadError && state.tasks.length === 0) {
    return message('alert', 'Daftar tugas belum bisa dimuat',
      'Server atau database sedang tidak bisa dihubungi. Tunggu sebentar, lalu coba lagi. Tugas yang sudah tersimpan tidak terpengaruh.',
      button('btn btn-quiet', 'Coba lagi', () => loadTasks()));
  }
  if (liveTasks().length === 0) {
    return message('edit', 'Halaman masih kosong',
      'Tulis tugas pertamamu di kolom di atas. Coba ketik: Kerjakan laporan #uas !tinggi @besok',
      button('btn', 'Tulis tugas pertama', () => dom.composerInput.focus()));
  }
  if (hasFilters()) {
    const clearButton = button('btn btn-quiet', 'Hapus filter', clearFilters);
    return lists.done.length
      ? message('done', 'Yang cocok sudah selesai semua',
        'Lihat di grup Selesai di bawah, atau lepas filter untuk melihat tugas lain.', clearButton)
      : message('search', 'Tidak ada tugas yang cocok',
        'Coba kata kunci lain, atau lepas filter untuk melihat semua tugas.', clearButton);
  }
  if (state.view === 'today' && lists.done.length) {
    return message('done', 'Beres untuk hari ini', 'Semua tugas bertenggat hari ini sudah selesai.');
  }
  return message(...VIEW_MESSAGES[state.view]);
}

function message(iconName, title, text, action) {
  return el('div', { class: 'empty' }, [
    el('div', { class: 'empty-mark' }, icon(iconName)),
    el('h2', { class: 'empty-title', text: title }),
    el('p', { text }),
    action,
  ]);
}

function button(className, text, onclick) {
  return el('button', { type: 'button', class: className, text, onclick });
}
