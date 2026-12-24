// Mengubah judul langsung di daftar (dobel klik atau tombol E).
import { el } from '../shared/dom.js';
import { findRow } from './elements.js';
import { render } from './render.js';
import { cleanTitle } from './rules.js';
import { findTask } from './state.js';
import { patchTask } from './task-actions.js';

export const INLINE_EDIT_CLASS = 'task-edit';

export function startInlineEdit(id) {
  const row = findRow(id);
  const task = findTask(id);
  if (!row || !task) return;

  const input = el('input', {
    class: INLINE_EDIT_CLASS, type: 'text', value: task.title, maxlength: '200', 'aria-label': 'Ubah judul tugas',
  });

  // Enter menghapus kolomnya dari layar, yang juga memicu blur. Tanpa
  // penanda ini, judul yang sama tersimpan dua kali.
  let finished = false;
  const finish = ({ save }) => {
    if (finished) return;
    finished = true;
    const title = cleanTitle(input.value);
    if (save && title && title !== task.title) patchTask(id, { title }).catch(() => {});
    else render();
    findRow(id)?.focus();
  };

  input.addEventListener('blur', () => finish({ save: true }));
  input.addEventListener('click', (event) => event.stopPropagation());
  input.addEventListener('keydown', (event) => {
    event.stopPropagation(); // jangan sampai memicu pintasan keyboard
    if (event.key === 'Enter') finish({ save: true });
    if (event.key === 'Escape') finish({ save: false });
  });

  row.querySelector('.task-title').replaceWith(input);
  input.focus();
  input.select();
}
