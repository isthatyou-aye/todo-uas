// Tes semua endpoint terhadap MySQL sungguhan.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startInstance, ADMIN_TOKEN } = require('../helpers');

let api;
before(async () => { api = await startInstance(); });
after(() => api.close());
beforeEach(() => api.db.query('DELETE FROM tasks'));

const add = async (body) => (await api.request('POST', '/api/tasks', typeof body === 'string' ? { title: body } : body)).body;
const titles = async () => (await api.request('GET', '/api/tasks')).body.map((t) => t.title);

test('membuat, membaca, mengubah, menandai selesai, dan menghapus tugas', async () => {
  const created = await api.request('POST', '/api/tasks', {
    title: 'Laporan UAS 📘', notes: 'baris 1\nbaris 2', priority: 'high', dueDate: '2027-01-15',
    tags: ['uas'], subtasks: [{ title: 'Bab 1' }],
  });
  assert.equal(created.status, 201);
  const { id } = created.body;

  const read = await api.request('GET', `/api/tasks/${id}`);
  assert.deepEqual(read.body, created.body, 'data yang dibaca harus sama persis dengan yang disimpan');
  assert.equal(read.body.dueDate, '2027-01-15');

  const done = await api.request('PATCH', `/api/tasks/${id}`, { done: true });
  assert.equal(done.body.done, true);
  assert.ok(done.body.completedAt);
  assert.equal(done.body.title, 'Laporan UAS 📘', 'field lain tidak boleh berubah');

  const reopened = await api.request('PATCH', `/api/tasks/${id}`, { done: false, dueDate: null });
  assert.equal(reopened.body.completedAt, null);
  assert.equal(reopened.body.dueDate, null);

  assert.equal((await api.request('DELETE', `/api/tasks/${id}`)).status, 204);
  assert.equal((await api.request('GET', `/api/tasks/${id}`)).status, 404);
  assert.equal((await api.request('DELETE', `/api/tasks/${id}`)).status, 404);
  assert.equal((await api.request('PATCH', `/api/tasks/${id}`, { done: true })).status, 404);
});

test('tugas baru muncul paling atas, urutan manual tersimpan', async () => {
  const a = await add('A'); const b = await add('B'); const c = await add('C');
  assert.deepEqual(await titles(), ['C', 'B', 'A']);
  await api.request('PUT', '/api/tasks/order', { ids: [a.id, c.id, 'id-tidak-ada', b.id] });
  assert.deepEqual(await titles(), ['A', 'C', 'B']);
  await api.request('PUT', '/api/tasks/order', { ids: [b.id] });
  assert.deepEqual(await titles(), ['B', 'A', 'C'], 'yang tidak disebut tetap memakai urutan lama');
  await add('D');
  assert.deepEqual(await titles(), ['D', 'B', 'A', 'C']);
});

test('aksi massal menghitung hanya tugas yang benar-benar berubah', async () => {
  const a = await add('A'); const b = await add('B'); const ids = [a.id, b.id];
  await api.request('PATCH', `/api/tasks/${a.id}`, { done: true });
  const bulk = (action) => api.request('POST', '/api/tasks/bulk', { action, ids });
  assert.equal((await bulk('complete')).body.affected, 1);
  assert.equal((await bulk('reopen')).body.affected, 2);
  assert.equal((await bulk('delete')).body.affected, 2);
  assert.equal((await bulk('ngawur')).status, 400);
});

test('cadangan: ekspor lalu impor menghasilkan isi yang sama', async () => {
  const sample = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../docs/contoh-cadangan.json'), 'utf8'));
  const first = await api.request('POST', '/api/tasks/import', sample);
  assert.equal(first.status, 201);
  const exported = await api.request('GET', '/api/tasks/export');
  assert.match(exported.headers.get('content-disposition'), /todo-backup-\d{4}-\d\d-\d\d\.json/);
  assert.equal(exported.body.length, first.body.imported);

  await api.db.query('DELETE FROM tasks');
  await api.request('POST', '/api/tasks/import', exported.body);
  const again = (await api.request('GET', '/api/tasks')).body;
  const content = (list) => list.map(({ id, order, updatedAt, ...rest }) => rest);
  assert.deepEqual(content(again), content(exported.body));
});

test('impor bersifat semua atau tidak sama sekali', async () => {
  const res = await api.request('POST', '/api/tasks/import', [{ title: 'valid' }, { title: '' }]);
  assert.equal(res.status, 400);
  assert.match(res.body.error, /Tugas ke-2/);
  assert.deepEqual(await titles(), []);
});

test('statistik Ringkasan sesuai isi database', async () => {
  const a = await add({ title: 'A', tags: ['uas'], priority: 'high' });
  await add('B');
  await api.request('PATCH', `/api/tasks/${a.id}`, { done: true });
  const { body } = await api.request('GET', '/api/stats?tzOffset=-420');
  assert.equal(body.total, 2);
  assert.equal(body.completionRate, 50);
  assert.equal(body.completedToday, 1);
  assert.deepEqual(body.byTag, [{ tag: 'uas', total: 1, done: 1 }]);
});

test('hapus semua hanya bisa dengan token admin yang benar', async () => {
  await add('A');
  const del = (headers) => api.request('DELETE', '/api/admin/tasks', undefined, headers);
  assert.equal((await del()).status, 401);
  assert.equal((await del({ 'x-admin-token': 'salah' })).status, 401);
  assert.deepEqual(await titles(), ['A']);
  assert.deepEqual((await del({ 'x-admin-token': ADMIN_TOKEN })).body, { removed: 1 });
});

test('input berbahaya atau rusak dijawab 4xx, bukan 500', async () => {
  const cases = [
    ['POST', '/api/tasks', '{rusak', 400],
    ['POST', '/api/tasks', { title: '' }, 400],
    ['POST', '/api/tasks', { title: 'x'.repeat(200_000) }, 413],
    ['GET', "/api/tasks/x'%20OR%20'1'='1", undefined, 404],
    ['GET', '/api/tasks/%C3%A9', undefined, 404],
    ['GET', '/api/tasks/%E0%A4%A', undefined, 400],
    ['PUT', '/api/tasks/order', { ids: ['é'] }, 400],
    ['GET', '/api/tidak-ada', undefined, 404],
  ];
  for (const [method, url, body, expected] of cases) {
    const res = await api.request(method, url, body);
    assert.equal(res.status, expected, `${method} ${url}`);
    assert.ok(res.body.error);
  }
  const text = `'; DROP TABLE tasks; -- "\\`;
  assert.equal((await add({ title: text, notes: text })).title, text);
  assert.deepEqual(await titles(), [text]);
});

test('info menampilkan instance, tetapi tidak membocorkan secret', async () => {
  const { body } = await api.request('GET', '/api/info');
  assert.equal(body.storage, 'mysql');
  assert.ok(body.hostname);
  assert.equal(body.adminTokenConfigured, true);
  assert.ok(!JSON.stringify(body).includes(ADMIN_TOKEN));
});

test('/metrics berisi request, status database, dan jumlah tugas', async () => {
  await add('A');
  await api.request('GET', '/api/tasks/tidak-ada');
  await api.request('GET', '/api/health/ready');
  const { status, body } = await api.request('GET', '/metrics');
  assert.equal(status, 200);
  assert.match(body, /http_request_duration_seconds_count\{method="POST",route="\/api\/tasks",status="201"\} \d+/);
  assert.match(body, /route="\/api\/tasks\/:id",status="404"/);
  assert.match(body, /^todo_db_up 1$/m);
  assert.match(body, /^todo_tasks\{status="aktif"\} 1$/m);
  assert.match(body, /^process_cpu_seconds_total /m);
  assert.doesNotMatch(body, /route="\/api\/health/, 'health check tidak boleh menggembungkan request rate');
});
