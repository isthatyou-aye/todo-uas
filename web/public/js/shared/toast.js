// Toast: notifikasi kecil di bawah layar.
import { el } from './dom.js';

// options:
//   error     true = tampil merah
//   duration  lama tampil dalam milidetik
//   action    { label, onClick } = tombol di dalam toast, misalnya "Batalkan"
//   onTimeout dipanggil kalau toast hilang sendiri tanpa tombolnya ditekan
export function toast(message, options) {
  const opts = { duration: 4000, ...options };
  let container = document.querySelector('.toasts');
  if (!container) {
    container = el('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
    document.body.append(container);
  }

  const node = el('div', { class: 'toast' + (opts.error ? ' is-error' : '') }, el('span', { text: message }));
  let timer;
  const close = () => {
    clearTimeout(timer);
    if (!node.isConnected) return;
    node.classList.add('is-leaving');
    setTimeout(() => node.remove(), 200);
  };

  if (opts.action) {
    node.append(el('button', {
      class: 'toast-action',
      type: 'button',
      text: opts.action.label,
      onclick: () => { opts.action.onClick(); close(); },
    }));
  }

  container.append(node);
  timer = setTimeout(() => { close(); if (opts.onTimeout) opts.onTimeout(); }, opts.duration);
}
