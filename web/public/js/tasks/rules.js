// Aturan isi tugas. Container api memeriksa ulang aturan yang sama di
// api/src/validation.js. Di sini gunanya supaya pengguna langsung diberi tahu.

export const MAX_TAGS = 8;
export const MAX_SUBTASKS = 30;
export const MAX_NOTES = 2000;

// Huruf, angka, garis bawah, dan strip
export const isValidTag = (tag) => /^[\p{L}\p{N}_-]{1,24}$/u.test(tag);

// Menghapus spasi berlebih di judul
export const cleanTitle = (text) => text.replace(/\s+/g, ' ').trim();
