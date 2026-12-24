// Nama, versi, dan container yang melayani, diambil dari /api/info.
// Namanya berasal dari environment variable APP_NAME di container api.
import { api } from './api.js';

export async function loadAppInfo() {
  try {
    const info = await api('/info');
    document.querySelectorAll('[data-app-name]').forEach((node) => { node.textContent = info.appName; });
    const footer = document.querySelector('[data-app-footer]');
    if (footer) {
      footer.textContent = info.appName + ', versi ' + info.appVersion + ' (' + info.appEnv + '). Dilayani oleh ' + info.hostname + '.';
    }
    const page = document.body.dataset.pageTitle;
    if (page) document.title = page + ' | ' + info.appName;
  } catch (err) {
    // Tidak fatal: nama bawaan di HTML tetap tampil
  }
}
