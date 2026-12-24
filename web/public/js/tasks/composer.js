// Kolom "Tambah tugas baru" beserta pratinjau tag, prioritas, dan tenggat.
import { api } from '../shared/api.js';
import { addDays, describeDue, todayISO } from '../shared/date.js';
import { byId, el } from '../shared/dom.js';
import { icon } from '../shared/icons.js';
import { PRIORITY_LABEL } from '../shared/labels.js';
import { toast } from '../shared/toast.js';
import { dom, findRow } from './elements.js';
import { visibleLists } from './filter.js';
import { playEnter, resetToolbarFilters } from './navigation.js';
import { parseQuickAdd } from './quick-add.js';
import { render } from './render.js';
import { state, syncUrl } from './state.js';

export function setupComposer() {
  dom.composerInput.addEventListener('input', renderPreview);
  byId('composer').addEventListener('submit', (event) => {
    event.preventDefault();
    addTask();
  });
}

function renderPreview() {
  const { dueDate, priority, tags } = parseQuickAdd(dom.composerInput.value);
  const chip = (...content) => el('span', { class: 'badge badge-preview' }, content);

  const chips = tags.map((tag) => chip('#' + tag));
  if (priority) chips.unshift(chip(icon('flag'), 'Prioritas ' + PRIORITY_LABEL[priority].toLowerCase()));
  if (dueDate) chips.unshift(chip(icon('calendar'), describeDue(dueDate).label));

  byId('composer-preview').replaceChildren(...chips);
  byId('composer-hint').hidden = chips.length > 0;
}

async function addTask() {
  const input = parseQuickAdd(dom.composerInput.value);
  if (!input.title) {
    toast('Tulis judul tugasnya dulu, tidak hanya tag atau tanggal.', { error: true });
    return;
  }

  const submit = byId('composer-submit');
  submit.disabled = true;
  try {
    const task = await api('/tasks', { method: 'POST', body: fillFromCurrentList(input) });
    state.tasks.push(task);
    state.justAddedId = task.id;
    state.selectedId = task.id;
    dom.composerInput.value = '';
    renderPreview();
    revealTask(task);
  } catch (err) {
    toast(err.message, { error: true });
  } finally {
    submit.disabled = false;
    dom.composerInput.focus();
  }
}

// Yang tidak ditulis pengguna diisi sesuai daftar yang sedang dibuka.
// Contoh: menambah tugas dari "Hari ini" otomatis bertenggat hari ini.
function fillFromCurrentList({ title, tags, priority, dueDate }) {
  const defaultDue = { today: todayISO(), upcoming: addDays(todayISO(), 1) }[state.view] || null;
  const defaultPriority = state.priority === 'any' ? 'none' : state.priority;
  return {
    title,
    tags: state.tag && !tags.includes(state.tag) ? [...tags, state.tag] : tags,
    priority: priority || defaultPriority,
    dueDate: dueDate || defaultDue,
  };
}

// Tugas baru tidak boleh "hilang": kalau tidak cocok dengan filter atau
// daftar yang sedang dibuka, filter dilepas atau pindah ke Semua tugas.
function revealTask(task) {
  const isVisible = () => visibleLists().active.some((t) => t.id === task.id);
  const changes = [];

  if (!isVisible() && (state.search || state.priority !== 'any')) {
    resetToolbarFilters();
    changes.push('filter dilepas');
  }
  if (!isVisible() && state.view !== 'all') {
    state.view = 'all';
    changes.push('pindah ke Semua tugas');
  }
  syncUrl();
  render();

  if (changes.length) {
    playEnter();
    toast('Tugas ditambahkan (' + changes.join(', ') + ' supaya terlihat).');
  }
  const row = findRow(task.id);
  row?.classList.add('is-new');
  row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
