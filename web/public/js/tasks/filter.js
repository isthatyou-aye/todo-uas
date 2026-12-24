// Menentukan tugas mana yang terlihat, dan urutannya.
import { addDays, todayISO } from '../shared/date.js';
import { liveTasks, state } from './state.js';

const PRIORITY_RANK = { high: 0, medium: 1, low: 2, none: 3 };

const byOrder = (a, b) => a.order - b.order;
const byDue = (a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
const byPriority = (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
const byNewestCompleted = (a, b) => (b.completedAt || '').localeCompare(a.completedAt || '');

// Pilihan di menu "Urutkan"
const SORTERS = {
  manual: byOrder,
  due: (a, b) => byDue(a, b) || byPriority(a, b) || byOrder(a, b),
  priority: (a, b) => byPriority(a, b) || byDue(a, b) || byOrder(a, b),
  created: (a, b) => b.createdAt.localeCompare(a.createdAt),
  alpha: (a, b) => a.title.localeCompare(b.title, 'id', { sensitivity: 'base' }),
};

// Apakah tugas termasuk daftar pintar ini ("Hari ini", "Terlambat", ...)?
export function matchesView(task, view, today) {
  switch (view) {
    case 'today': return Boolean(task.dueDate) && task.dueDate <= today;
    case 'upcoming': return Boolean(task.dueDate) && task.dueDate > today && task.dueDate <= addDays(today, 7);
    case 'overdue': return !task.done && Boolean(task.dueDate) && task.dueDate < today;
    case 'nodate': return !task.dueDate;
    case 'done': return task.done;
    default: return true;
  }
}

// Pencarian mencakup judul, catatan, tag, dan subtugas
function matchesSearch(task, query) {
  if (!query) return true;
  const q = query.toLowerCase();
  return task.title.toLowerCase().includes(q) ||
    task.notes.toLowerCase().includes(q) ||
    task.tags.some((tag) => tag.includes(q.replace(/^#/, ''))) ||
    task.subtasks.some((s) => s.title.toLowerCase().includes(q));
}

export function hasFilters() {
  return Boolean(state.tag || state.priority !== 'any' || state.search);
}

// Hasilnya dua daftar: `active` di bagian utama, `done` di grup "Selesai"
export function visibleLists() {
  const today = todayISO();
  const filtered = liveTasks().filter((t) =>
    matchesView(t, state.view, today) &&
    (!state.tag || t.tags.includes(state.tag)) &&
    (state.priority === 'any' || t.priority === state.priority) &&
    matchesSearch(t, state.search));

  if (state.view === 'done') return { active: filtered.sort(byNewestCompleted), done: [] };
  return {
    active: filtered.filter((t) => !t.done).sort(SORTERS[state.sort] || byOrder),
    done: filtered.filter((t) => t.done).sort(byNewestCompleted),
  };
}

// Menggeser tugas hanya masuk akal kalau urutannya memang diatur sendiri
export const canReorder = () => state.sort === 'manual' && state.view !== 'done';
