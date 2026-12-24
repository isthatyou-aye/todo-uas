// Hitungan dan format tanggal. Semua memakai zona waktu lokal pengguna.
// "iso" di file ini berarti tanggal dalam bentuk "YYYY-MM-DD".

const pad = (n) => String(n).padStart(2, '0');

export function toISODate(date) {
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
}

export function parseISODate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayISO() {
  return toISODate(new Date());
}

export function addDays(iso, n) {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + n);
  return toISODate(date);
}

function daysBetween(fromIso, toIso) {
  const a = parseISODate(fromIso);
  const b = parseISODate(toIso);
  return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
    Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);
}

export const WEEKDAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function formatShortDate(iso) {
  const date = parseISODate(iso);
  const opts = { day: 'numeric', month: 'short' };
  if (date.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  return date.toLocaleDateString('id-ID', opts);
}

export function formatLongDate(iso) {
  return parseISODate(iso).toLocaleDateString('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

// Label tenggat yang mudah dibaca: "Terlambat 2 hari", "Hari ini", "Besok", "Kamis", "12 Nov"
export function describeDue(iso) {
  const diff = daysBetween(todayISO(), iso);
  if (diff < 0) return { label: 'Terlambat ' + -diff + ' hari', kind: 'overdue' };
  if (diff === 0) return { label: 'Hari ini', kind: 'today' };
  if (diff === 1) return { label: 'Besok', kind: 'soon' };
  if (diff < 7) return { label: WEEKDAYS[parseISODate(iso).getDay()], kind: 'soon' };
  return { label: formatShortDate(iso), kind: 'later' };
}

export function formatDateTime(isoTimestamp) {
  return new Date(isoTimestamp).toLocaleString('id-ID', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export function formatRelative(isoTimestamp) {
  const seconds = Math.round((Date.now() - Date.parse(isoTimestamp)) / 1000);
  if (seconds < 60) return 'baru saja';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return minutes + ' menit lalu';
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours + ' jam lalu';
  const days = daysBetween(toISODate(new Date(isoTimestamp)), todayISO());
  if (days === 1) return 'kemarin';
  if (days < 7) return days + ' hari lalu';
  return formatShortDate(toISODate(new Date(isoTimestamp)));
}
