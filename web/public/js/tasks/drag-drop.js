// Menyeret tugas untuk mengubah urutannya.
import { dom } from './elements.js';
import { moveTask } from './task-actions.js';

let draggedId = null;

export function setupDragDrop() {
  dom.list.addEventListener('pointerdown', onPointerDown);
  dom.list.addEventListener('pointerup', () => { if (!draggedId) onDragEnd(); });
  dom.list.addEventListener('dragstart', onDragStart);
  dom.list.addEventListener('dragover', onDragOver);
  dom.list.addEventListener('drop', onDrop);
  dom.list.addEventListener('dragend', onDragEnd);
}

// Baris baru bisa diseret setelah pegangannya ditekan, supaya teks judul
// tetap bisa diblok dengan mouse seperti biasa.
function onPointerDown(event) {
  const handle = event.target.closest('.drag-handle');
  if (handle) handle.closest('.task').setAttribute('draggable', 'true');
}

function onDragStart(event) {
  const row = event.target.closest('.task');
  if (!row) return;
  draggedId = row.dataset.id;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', draggedId);
  requestAnimationFrame(() => row.classList.add('is-dragging'));
}

function onDragOver(event) {
  if (!draggedId) return;
  const row = event.target.closest('.task');
  if (!row || row.dataset.id === draggedId) return;
  event.preventDefault(); // tanda bahwa tugas boleh dilepas di sini
  const box = row.getBoundingClientRect();
  const lowerHalf = event.clientY > box.top + box.height / 2;
  clearDropMarks();
  row.classList.add(lowerHalf ? 'drop-after' : 'drop-before');
}

function onDrop(event) {
  const row = event.target.closest('.task');
  if (!draggedId || !row) return;
  event.preventDefault();
  const after = row.classList.contains('drop-after');
  clearDropMarks();
  if (row.dataset.id !== draggedId) moveTask(draggedId, row.dataset.id, { after });
}

function onDragEnd() {
  clearDropMarks();
  dom.list.querySelectorAll('[draggable]').forEach((row) => {
    row.removeAttribute('draggable');
    row.classList.remove('is-dragging');
  });
  draggedId = null;
}

function clearDropMarks() {
  dom.list.querySelectorAll('.drop-before, .drop-after').forEach((row) => row.classList.remove('drop-before', 'drop-after'));
}
