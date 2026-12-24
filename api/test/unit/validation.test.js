// Tes aturan validasi input. Tidak membutuhkan database.
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  LIMITS, ValidationError, parseNewTask, parseTaskChanges, parseIdList,
} = require('../../src/validation');

test('tugas baru: spasi dirapikan dan nilai default diisi', () => {
  assert.deepEqual(parseNewTask({ title: '  Kerjakan   laporan ' }), {
    title: 'Kerjakan laporan', notes: '', priority: 'none', dueDate: null, tags: [], subtasks: [],
  });
});

test('tugas baru: judul kosong atau terlalu panjang ditolak', () => {
  assert.throws(() => parseNewTask({ title: '   ' }), ValidationError);
  assert.throws(() => parseNewTask({}), ValidationError);
  assert.throws(() => parseNewTask({ title: 'x'.repeat(LIMITS.title + 1) }), ValidationError);
});

test('tenggat: hanya menerima tanggal YYYY-MM-DD yang benar-benar ada', () => {
  assert.equal(parseNewTask({ title: 'a', dueDate: '2028-02-29' }).dueDate, '2028-02-29');
  for (const dueDate of ['2027-02-29', '31-12-2026', '2026-13-01', '0999-01-01', 20261231]) {
    assert.throws(() => parseNewTask({ title: 'a', dueDate }), ValidationError, String(dueDate));
  }
});

test('tag: tanda # dibuang, huruf kecil, dan duplikat digabung', () => {
  assert.deepEqual(parseNewTask({ title: 'a', tags: ['#UAS', 'uas', 'dev-ops'] }).tags, ['uas', 'dev-ops']);
  assert.throws(() => parseNewTask({ title: 'a', tags: ['ada spasi'] }), ValidationError);
});

test('perubahan: field tak dikenal diabaikan, perubahan kosong ditolak', () => {
  assert.deepEqual(parseTaskChanges({ done: true, id: 'palsu', order: 9 }), { done: true });
  assert.throws(() => parseTaskChanges({ order: 9 }), ValidationError);
  assert.throws(() => parseTaskChanges({ done: 'ya' }), ValidationError);
});

test('daftar id: duplikat dibuang, isi yang bukan id ditolak', () => {
  assert.deepEqual(parseIdList(['a', 'b', 'a']), ['a', 'b']);
  for (const ids of [[], 'a', [1], [{ id: 'a' }], ['é'], ["x' OR 1=1"]]) {
    assert.throws(() => parseIdList(ids), ValidationError, JSON.stringify(ids));
  }
});
