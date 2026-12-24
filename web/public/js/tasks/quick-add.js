// Membaca kalimat tambah cepat. Contoh:
//   "Kerjakan laporan #uas !tinggi @besok"
//   -> judul "Kerjakan laporan", tag uas, prioritas tinggi, tenggat besok
import { addDays, parseISODate, toISODate, todayISO } from '../shared/date.js';
import { isValidTag } from './rules.js';

const PRIORITY_WORDS = {
  tinggi: 'high', t: 'high', 1: 'high', high: 'high', penting: 'high',
  sedang: 'medium', s: 'medium', 2: 'medium', medium: 'medium',
  rendah: 'low', r: 'low', 3: 'low', low: 'low',
};

// Kata tenggat dan jaraknya dari hari ini
const DAY_OFFSETS = {
  hariini: 0, 'hari-ini': 0, today: 0, hi: 0,
  besok: 1, tomorrow: 1, bsk: 1,
  lusa: 2,
  minggudepan: 7, 'minggu-depan': 7, nextweek: 7,
};

const WEEKDAY_NUMBERS = { minggu: 0, senin: 1, selasa: 2, rabu: 3, kamis: 4, jumat: 5, "jum'at": 5, sabtu: 6 };

// null kalau tanggalnya tidak ada di kalender, misalnya 31 Februari
function validDate(year, month, day) {
  const date = new Date(year, month - 1, day);
  const exists = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return exists ? toISODate(date) : null;
}

function nextWeekday(number) {
  const today = todayISO();
  // Kalau harinya sama dengan hari ini, yang dimaksud minggu depan
  const diff = (number - parseISODate(today).getDay() + 7) % 7 || 7;
  return addDays(today, diff);
}

// "25/11", "25-11-26", atau "25.11.2026"
function parseDayMonth(word) {
  const match = word.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/);
  if (!match) return null;
  const [day, month] = [Number(match[1]), Number(match[2])];

  if (match[3]) {
    const year = Number(match[3]);
    return validDate(year < 100 ? year + 2000 : year, month, day);
  }
  // Tahun tidak ditulis: pakai tahun ini, atau tahun depan kalau sudah lewat
  const thisYear = new Date().getFullYear();
  const date = validDate(thisYear, month, day);
  return date && date < todayISO() ? validDate(thisYear + 1, month, day) : date;
}

// Hasilnya tanggal "YYYY-MM-DD", atau null kalau katanya tidak dikenali
function parseDueWord(text) {
  const word = text.toLowerCase();
  if (Object.hasOwn(DAY_OFFSETS, word)) return addDays(todayISO(), DAY_OFFSETS[word]);
  if (Object.hasOwn(WEEKDAY_NUMBERS, word)) return nextWeekday(WEEKDAY_NUMBERS[word]);

  const iso = word.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return validDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  return parseDayMonth(word);
}

export function parseQuickAdd(text) {
  const result = { title: '', tags: [], priority: null, dueDate: null };
  const titleWords = [];

  for (const word of text.trim().split(/\s+/)) {
    const mark = word[0];
    const value = word.slice(1).toLowerCase();
    const dueDate = mark === '@' ? parseDueWord(value) : null;

    if (mark === '#' && isValidTag(value)) {
      if (!result.tags.includes(value)) result.tags.push(value);
    } else if (mark === '!' && Object.hasOwn(PRIORITY_WORDS, value)) {
      result.priority = PRIORITY_WORDS[value];
    } else if (dueDate) {
      result.dueDate = dueDate;
    } else {
      titleWords.push(word); // bukan tanda yang dikenali: bagian dari judul
    }
  }

  result.title = titleWords.join(' ');
  return result;
}
