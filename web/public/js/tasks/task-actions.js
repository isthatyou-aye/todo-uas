// Semua perubahan pada tugas: memuat, mengubah, menghapus, dan mengurutkan.
// Layar diubah lebih dulu supaya terasa cepat, lalu disimpan ke server.
// Kalau server menolak, layar dikembalikan ke keadaan semula.
import { api } from '../shared/api.js';
import { loadAppInfo } from '../shared/app-info.js';
import { toast } from '../shared/toast.js';
import { hideBanner, showBanner } from './banner.js';
import { findRow } from './elements.js';
import { emit } from './events.js';
import { canReorder, visibleLists } from './filter.js';
import { render, renderLater } from './render.js';
import { findTask, state } from './state.js';

const UNDO_MS = 5000;         // lama tombol "Batalkan" tersedia
const STRIKE_THROUGH_MS = 700; // lama animasi coretan saat tugas dicentang

// Hasilnya true kalau berhasil. quiet = tanpa banner saat gagal.
export async function loadTasks({ quiet = false } = {}) {
  try {
    state.tasks = await api('/tasks');
    // Baru pulih dari error: nama dan versi aplikasi juga belum termuat
    if (state.loadError) loadAppInfo();
    state.loadError = null;
    hideBanner();
  } catch (err) {
    state.loadError = err.message;
    if (!quiet) showBanner(err.message);
  }
  state.loading = false;
  render();
  return state.loadError === null;
}

// ---------- Mengubah satu tugas ----------

export async function patchTask(id, changes, { renderDelay = 0 } = {}) {
  const task = findTask(id);
  if (!task) return;
  const before = structuredClone(task);

  Object.assign(task, changes);
  if (changes.done !== undefined) task.completedAt = changes.done ? new Date().toISOString() : null;
  if (renderDelay) renderLater(renderDelay); else render();
  emit('task-changed', task);

  try {
    const saved = await api('/tasks/' + encodeURIComponent(id), { method: 'PATCH', body: changes });
    Object.assign(task, saved);
    emit('task-changed', task);
  } catch (err) {
    Object.assign(task, before);
    render();
    emit('task-changed', task);
    toast(err.message, { error: true });
    throw err;
  }
}

export function toggleDone(id, done) {
  findRow(id)?.classList.toggle('is-done', done);
  // Coretannya selesai dulu, baru tugas pindah ke grup "Selesai"
  patchTask(id, { done }, { renderDelay: STRIKE_THROUGH_MS }).catch(() => {});
}

// ---------- Menghapus (bisa dibatalkan) ----------

// Tugas langsung hilang dari layar, tetapi baru dihapus di server setelah
// waktu untuk membatalkan habis.
export function deleteTasks(ids, message) {
  ids.forEach((id) => state.pendingDeletes.add(id));
  emit('tasks-removed', ids);
  render();

  toast(message, {
    duration: UNDO_MS,
    action: {
      label: 'Batalkan',
      onClick: () => {
        ids.forEach((id) => state.pendingDeletes.delete(id));
        render();
      },
    },
    onTimeout: () => commitDeletes(ids),
  });
}

// keepalive: request tetap dikirim walaupun halamannya sedang ditutup
async function commitDeletes(ids, { keepalive = false } = {}) {
  const targets = ids.filter((id) => state.pendingDeletes.has(id));
  if (!targets.length) return;
  try {
    await api('/tasks/bulk', { method: 'POST', body: { action: 'delete', ids: targets }, keepalive });
    state.tasks = state.tasks.filter((t) => !targets.includes(t.id));
  } catch (err) {
    toast('Gagal menghapus: ' + err.message, { error: true });
  }
  targets.forEach((id) => state.pendingDeletes.delete(id));
  render();
}

export function commitPendingDeletes() {
  commitDeletes([...state.pendingDeletes], { keepalive: true });
}

// ---------- Mengurutkan ----------

// Memindahkan tugas ke sebelum atau sesudah tugas lain
export function moveTask(id, targetId, { after }) {
  const ordered = [...state.tasks].sort((a, b) => a.order - b.order).map((t) => t.id).filter((x) => x !== id);
  const targetIndex = ordered.indexOf(targetId);
  if (targetIndex === -1) return;
  ordered.splice(after ? targetIndex + 1 : targetIndex, 0, id);
  ordered.forEach((taskId, i) => { findTask(taskId).order = i; });

  state.selectedId = id;
  render();
  findRow(id)?.focus();

  api('/tasks/order', { method: 'PUT', body: { ids: ordered } }).catch((err) => {
    toast('Urutan gagal disimpan: ' + err.message, { error: true });
    loadTasks({ quiet: true });
  });
}

// Menggeser satu langkah. direction: -1 = naik, 1 = turun
export function moveTaskBy(id, direction) {
  state.selectedId = id;
  if (!canReorder()) {
    toast('Ubah urutan hanya bisa saat diurutkan "Urutan saya".');
    return;
  }
  const list = visibleLists().active;
  const index = list.findIndex((t) => t.id === id);
  const target = list[index + direction];
  if (index === -1 || !target) return;
  moveTask(id, target.id, { after: direction > 0 });
}
