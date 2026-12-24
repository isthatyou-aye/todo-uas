// Persiapan yang sama di setiap halaman: ikon, tombol tema, dan info aplikasi.
import { loadAppInfo } from './app-info.js';
import { byId } from './dom.js';
import { hydrateIcons } from './icons.js';
import { setupThemeToggle } from './theme.js';

export function setupPage() {
  hydrateIcons();
  setupThemeToggle(byId('theme-toggle'));
  loadAppInfo();
}
