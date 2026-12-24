// Tes perilaku yang dibutuhkan Kubernetes: beberapa Pod sekaligus,
// database yang belum siap, dan Pod yang sedang dimatikan.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startInstance } = require('../helpers');

let podA; let podB;
before(async () => {
  // Dua instance start bersamaan: pembuatan tabel tidak boleh bentrok
  [podA, podB] = await Promise.all([startInstance(), startInstance()]);
});
after(() => Promise.all([podA.close(), podB.close()]));
beforeEach(() => podA.db.query('DELETE FROM tasks'));

test('dua Pod selalu melihat data yang sama', async () => {
  const { body: task } = await podA.request('POST', '/api/tasks', { title: 'Dibuat di Pod A' });
  assert.equal((await podB.request('GET', `/api/tasks/${task.id}`)).body.title, 'Dibuat di Pod A');
  await podB.request('PATCH', `/api/tasks/${task.id}`, { done: true });
  assert.equal((await podA.request('GET', `/api/tasks/${task.id}`)).body.done, true);
});

test('dua Pod mengubah bagian berbeda dari tugas yang sama: keduanya tersimpan', async () => {
  const { body: task } = await podA.request('POST', '/api/tasks', { title: 'Awal' });
  await Promise.all([
    podA.request('PATCH', `/api/tasks/${task.id}`, { title: 'Judul baru' }),
    podB.request('PATCH', `/api/tasks/${task.id}`, { priority: 'high' }),
  ]);
  const { body } = await podA.request('GET', `/api/tasks/${task.id}`);
  assert.equal(body.title, 'Judul baru');
  assert.equal(body.priority, 'high');
});

test('200 penulisan bersamaan lewat dua Pod: tidak ada yang gagal atau hilang', async () => {
  const jobs = Array.from({ length: 200 }, (_, i) => (
    (i % 2 ? podA : podB).request('POST', '/api/tasks', { title: `Tugas ${i}` })
  ));
  const results = await Promise.all(jobs);
  assert.ok(results.every((r) => r.status === 201));
  assert.equal((await podA.request('GET', '/api/tasks')).body.length, 200);
});

test('pengurutan bersamaan dari dua Pod tidak menghasilkan error', async () => {
  const ids = [];
  for (let i = 0; i < 20; i += 1) {
    ids.push((await podA.request('POST', '/api/tasks', { title: `T${i}` })).body.id);
  }
  const results = await Promise.all(Array.from({ length: 20 }, (_, i) => {
    const order = i % 2 ? ids : [...ids].reverse();
    return (i % 2 ? podA : podB).request('PUT', '/api/tasks/order', { ids: order });
  }));
  assert.deepEqual([...new Set(results.map((r) => r.status))], [200]);
});

test('database mati: tetap hidup (live 200), tetapi tidak siap (ready 503)', async () => {
  const pod = await startInstance({ db: { port: 1 }, migrate: false });
  try {
    assert.equal((await pod.request('GET', '/api/health')).status, 200);
    assert.equal((await pod.request('GET', '/api/health/live')).status, 200);
    assert.equal((await pod.request('GET', '/api/health/ready')).status, 503);
    const res = await pod.request('GET', '/api/tasks');
    assert.equal(res.status, 503);
    assert.match(res.body.error, /Database/);
    assert.match((await pod.request('GET', '/metrics')).body, /^todo_db_up 0$/m);
  } finally {
    await pod.close();
  }
});

test('Pod yang sedang dimatikan langsung melapor tidak siap', async () => {
  const pod = await startInstance();
  try {
    assert.equal((await pod.request('GET', '/api/health/ready')).status, 200);
    pod.state.stopping = true;
    assert.equal((await pod.request('GET', '/api/health/ready')).status, 503);
    assert.equal((await pod.request('GET', '/api/health/live')).status, 200);
  } finally {
    await pod.close();
  }
});

test('volume database diganti yang kosong: tabel dibuat lagi tanpa restart', async () => {
  await podA.db.query('DROP TABLE tasks');
  assert.equal((await podA.request('GET', '/api/health/ready')).status, 200);
  assert.equal((await podB.request('POST', '/api/tasks', { title: 'Lanjut' })).status, 201);
});
