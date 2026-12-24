// Tombol ganti tema terang/gelap.
// Tema yang tersimpan dipasang lebih awal oleh theme-init.js.
import { icon } from './icons.js';

function currentTheme() {
  const forced = document.documentElement.getAttribute('data-theme');
  if (forced) return forced;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function setupThemeToggle(button) {
  if (!button) return;
  const paint = () => {
    const dark = currentTheme() === 'dark';
    button.replaceChildren(icon(dark ? 'sun' : 'moon'));
    button.setAttribute('aria-label', dark ? 'Ganti ke tema terang' : 'Ganti ke tema gelap');
    button.title = dark ? 'Tema terang' : 'Tema gelap';
  };
  button.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('todo-theme', next); } catch (err) { /* abaikan */ }
    paint();
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paint);
  paint();
}
