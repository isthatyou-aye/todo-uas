// Halaman Tugas: merangkai semua modul di folder tasks/, lalu memuat datanya.
import { byId } from './shared/dom.js';
import { setupPage } from './shared/page.js';
import { setupComposer } from './tasks/composer.js';
import { setupDragDrop } from './tasks/drag-drop.js';
import { openDrawer, setupDrawer } from './tasks/drawer/panel.js';
import { INLINE_EDIT_CLASS } from './tasks/inline-edit.js';
import { setupListEvents } from './tasks/list-events.js';
import { setupListHead } from './tasks/list-head.js';
import { setupMenu } from './tasks/menu.js';
import { render } from './tasks/render.js';
import { setupShortcuts } from './tasks/shortcuts.js';
import { setupSidebar } from './tasks/sidebar.js';
import { findTask, state } from './tasks/state.js';
import { commitPendingDeletes, loadTasks } from './tasks/task-actions.js';
import { setupTaskList } from './tasks/task-list.js';
import { setupToolbar } from './tasks/toolbar.js';

setupPage();
setupSidebar();
setupListHead();
setupTaskList();
setupListEvents();
setupDragDrop();
setupComposer();
setupToolbar();
setupMenu();
setupDrawer();
setupShortcuts();

byId('banner-retry').addEventListener('click', () => loadTasks());

// Sinkron ulang saat tab dibuka kembali (misalnya data diubah dari tab lain),
// kecuali pengguna sedang mengubah sesuatu.
document.addEventListener('visibilitychange', () => {
  const editing = document.activeElement?.classList.contains(INLINE_EDIT_CLASS);
  const busy = editing || state.drawerId || state.pendingDeletes.size;
  if (document.visibilityState === 'visible' && !busy) loadTasks({ quiet: true });
});

// Tugas yang dihapus tetap terhapus walaupun halamannya ditutup sebelum
// waktu untuk membatalkan habis.
window.addEventListener('pagehide', commitPendingDeletes);

render(); // kerangka abu-abu selama data dimuat

// Alamat seperti /?task=abc langsung membuka panel tugas tersebut
const linkedTaskId = new URLSearchParams(location.search).get('task');
if (await loadTasks() && findTask(linkedTaskId)) openDrawer(linkedTaskId);
