// Banner merah di atas daftar saat server tidak bisa dihubungi.
import { byId } from '../shared/dom.js';

export function showBanner(message) {
  byId('banner-text').textContent = message;
  byId('banner').hidden = false;
}

export function hideBanner() {
  byId('banner').hidden = true;
}
