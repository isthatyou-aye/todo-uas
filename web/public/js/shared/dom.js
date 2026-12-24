// Pembantu kecil untuk bekerja dengan elemen HTML.

export const byId = (id) => document.getElementById(id);

// Membuat elemen HTML. Contoh:
//   el('button', { class: 'btn', text: 'Simpan', onclick: simpan })
// Teks dimasukkan lewat textContent, bukan innerHTML, jadi judul tugas yang
// berisi kode HTML tetap tampil sebagai teks biasa (aman dari XSS).
export function el(tag, props, children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of [].concat(children || [])) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child);
  }
  return node;
}

// Apakah pengguna sedang mengetik di elemen ini?
export function isTypingTarget(target) {
  return target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
}
