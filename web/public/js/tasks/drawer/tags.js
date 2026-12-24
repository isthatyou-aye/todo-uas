// Tag di panel detail, beserta saran dari tag yang sudah pernah dipakai.
import { byId, el } from '../../shared/dom.js';
import { icon } from '../../shared/icons.js';
import { toast } from '../../shared/toast.js';
import { on } from '../events.js';
import { MAX_TAGS, isValidTag } from '../rules.js';
import { liveTasks } from '../state.js';
import { openTask, saveChanges } from './save.js';

const ADD_KEYS = ['Enter', ',', ' '];

const editor = byId('drawer-tags');
const input = byId('drawer-tag-input');

export function setupTags() {
  input.addEventListener('keydown', onKeydown);
  // Memilih dari daftar saran tidak menekan Enter, tetapi memicu change
  input.addEventListener('change', () => { if (input.value) addTagFromInput(); });
  editor.addEventListener('click', (event) => { if (event.target === editor) input.focus(); });
  on('render', renderSuggestions);
}

export function fillTags(task) {
  editor.querySelectorAll('.tag-chip').forEach((chip) => chip.remove());
  input.before(...task.tags.map((tag) => el('span', { class: 'tag-chip' }, [
    '#' + tag,
    el('button', {
      type: 'button',
      'aria-label': 'Hapus tag ' + tag,
      onclick: () => saveChanges({ tags: task.tags.filter((t) => t !== tag) }),
    }, icon('x')),
  ])));
}

function onKeydown(event) {
  if (ADD_KEYS.includes(event.key)) {
    event.preventDefault();
    addTagFromInput();
  } else if (event.key === 'Backspace' && !input.value) {
    const task = openTask();
    if (task?.tags.length) saveChanges({ tags: task.tags.slice(0, -1) });
  }
}

function addTagFromInput() {
  const task = openTask();
  const tag = input.value.trim().replace(/^#+/, '').toLowerCase();
  input.value = '';
  if (!task || !tag || task.tags.includes(tag)) return;

  if (!isValidTag(tag)) toast('Tag hanya boleh huruf, angka, - atau _ (tanpa spasi).', { error: true });
  else if (task.tags.length >= MAX_TAGS) toast('Maksimal ' + MAX_TAGS + ' tag per tugas.', { error: true });
  else saveChanges({ tags: [...task.tags, tag] });
}

function renderSuggestions() {
  const tags = new Set(liveTasks().flatMap((t) => t.tags));
  byId('tag-suggestions').replaceChildren(...[...tags].sort().map((tag) => el('option', { value: tag })));
}
