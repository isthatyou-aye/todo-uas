// Kabar antarbagian halaman. Pengirim cukup mengumumkan apa yang terjadi,
// tanpa perlu tahu bagian mana yang mendengarkan:
//
//   'render'        tampilan harus digambar ulang      (isi: daftar yang terlihat)
//   'task-changed'  isi satu tugas berubah             (isi: tugasnya)
//   'tasks-removed' tugas dihapus dari layar           (isi: id tugas-tugasnya)

const listeners = { 'render': [], 'task-changed': [], 'tasks-removed': [] };

export function on(name, listener) {
  listeners[name].push(listener);
}

// Pendengar dipanggil sesuai urutan mendaftarnya
export function emit(name, data) {
  listeners[name].forEach((listener) => listener(data));
}
