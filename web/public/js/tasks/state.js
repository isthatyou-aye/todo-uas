// Keadaan halaman Tugas: daftar tugas dan semua pilihan pengguna.
// Modul lain membaca dan mengubah objek `state` ini, lalu memanggil render().

export const VIEWS = [
  { id: 'all', label: 'Semua tugas', icon: 'inbox' },
  { id: 'today', label: 'Hari ini', icon: 'today' },
  { id: 'upcoming', label: '7 hari ke depan', icon: 'clock' },
  { id: 'overdue', label: 'Terlambat', icon: 'alert', danger: true },
  { id: 'nodate', label: 'Tanpa tenggat', icon: 'nodate' },
  { id: 'done', label: 'Selesai', icon: 'done' },
];

const PREFS_KEY = 'todo-prefs';
const prefs = readPrefs();
const params = new URLSearchParams(location.search);

export const state = {
  // Data dari server
  tasks: [],
  loading: true,
  loadError: null,

  // Daftar dan filter yang sedang dipakai
  view: VIEWS.some((v) => v.id === params.get('view')) ? params.get('view') : 'all',
  tag: params.get('tag') || null,
  priority: 'any',
  search: '',

  // Preferensi, diingat di browser
  sort: prefs.sort || 'manual',
  showDone: prefs.showDone !== false,

  selectedId: null,           // baris yang bisa difokus dengan keyboard
  justAddedId: null,          // baris yang diberi animasi "baru"
  drawerId: null,             // tugas yang panel detailnya terbuka
  pendingDeletes: new Set(),  // sudah hilang dari layar, tetapi masih bisa dibatalkan
};

export const findTask = (id) => state.tasks.find((t) => t.id === id);
export const liveTasks = () => state.tasks.filter((t) => !state.pendingDeletes.has(t.id));

function readPrefs() {
  try { return JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch (err) { return {}; }
}

export function savePrefs() {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ sort: state.sort, showDone: state.showDone }));
  } catch (err) { /* penyimpanan browser tidak tersedia: preferensi tidak diingat */ }
}

// Daftar, tag, dan panel yang terbuka ditulis ke alamat halaman, supaya
// tetap sama saat halaman dimuat ulang atau alamatnya dibagikan.
export function syncUrl() {
  const url = new URL(location.href);
  url.search = '';
  if (state.view !== 'all') url.searchParams.set('view', state.view);
  if (state.tag) url.searchParams.set('tag', state.tag);
  if (state.drawerId) url.searchParams.set('task', state.drawerId);
  history.replaceState(null, '', url);
}
