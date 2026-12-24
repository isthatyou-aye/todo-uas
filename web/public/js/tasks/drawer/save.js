// Menyimpan perubahan dari panel detail, beserta tulisan statusnya
// ("Menyimpan...", "Tersimpan") di pojok panel.
import { byId } from '../../shared/dom.js';
import { findTask, state } from '../state.js';
import { patchTask } from '../task-actions.js';

const saveState = byId('save-state');

// Tugas yang sedang terbuka di panel
export const openTask = () => findTask(state.drawerId);

// kind: 'saving' atau 'error' mengubah warnanya
export function setSaveState(text, kind) {
  saveState.textContent = text;
  saveState.className = 'save-state' + (kind ? ' is-' + kind : '');
}

export async function saveChanges(changes) {
  const id = state.drawerId;
  if (!id) return;
  // Sebelum jawaban server datang, panel bisa saja sudah membuka tugas lain
  const stillOpen = () => state.drawerId === id;

  setSaveState('Menyimpan...', 'saving');
  try {
    await patchTask(id, changes);
    if (stillOpen()) setSaveState('Tersimpan');
  } catch (err) {
    if (stillOpen()) setSaveState('Gagal menyimpan', 'error');
  }
}
