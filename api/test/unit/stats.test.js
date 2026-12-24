// Tes perhitungan halaman Ringkasan. Tidak membutuhkan database.
const test = require('node:test');
const assert = require('node:assert/strict');
const { computeStats, parseTzOffset } = require('../../src/stats');

const NOW = Date.parse('2026-12-24T18:00:00Z'); // di Jakarta (UTC+7) sudah tanggal 25
const task = (extra) => ({
  id: '1', title: 't', priority: 'none', dueDate: null, tags: [], subtasks: [], done: false,
  createdAt: '2026-12-20T00:00:00Z', completedAt: null, ...extra,
});

test('daftar kosong tidak menyebabkan pembagian dengan nol', () => {
  const stats = computeStats([], 0, NOW);
  assert.equal(stats.total, 0);
  assert.equal(stats.completionRate, 0);
  assert.equal(stats.last7Days.length, 7);
});

test('"hari ini" mengikuti zona waktu pengguna', () => {
  const tasks = [task({ dueDate: '2026-12-25' })];
  assert.equal(computeStats(tasks, 0, NOW).dueToday, 0);
  assert.equal(computeStats(tasks, -420, NOW).dueToday, 1);
});

test('persentase, terlambat, dan streak dihitung benar', () => {
  const stats = computeStats([
    task({ done: true, completedAt: '2026-12-24T10:00:00Z' }),
    task({ done: true, completedAt: '2026-12-23T10:00:00Z' }),
    task({ dueDate: '2026-12-01' }),
    task({}),
  ], 0, NOW);
  assert.equal(stats.completionRate, 50);
  assert.equal(stats.overdue, 1);
  assert.equal(stats.streak, 2);
});

test('zona waktu yang tidak masuk akal dianggap UTC', () => {
  assert.equal(parseTzOffset('-420'), -420);
  assert.equal(parseTzOffset('99999'), 0);
  assert.equal(parseTzOffset(undefined), 0);
});
