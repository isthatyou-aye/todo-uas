// Alat bantu tes integrasi: menjalankan API sungguhan di port acak dan
// menghubungkannya ke MySQL sungguhan.
const { Database } = require('../src/db');
const { TaskStore } = require('../src/store');
const { createApp } = require('../src/app');

const ADMIN_TOKEN = 'token-khusus-tes';

const dbConfig = {
  host: process.env.TEST_DB_HOST || '127.0.0.1',
  port: Number(process.env.TEST_DB_PORT || 3307),
  database: process.env.TEST_DB_NAME || 'todo_test',
  user: process.env.TEST_DB_USER || 'todo_dev',
  password: process.env.TEST_DB_PASSWORD || 'khusus-development',
  poolSize: 5,
};

// Tes menghapus seluruh isi tabel, jadi hanya boleh memakai database tes
if (!dbConfig.database.endsWith('_test')) {
  throw new Error(`Tes dibatalkan: nama database harus berakhiran "_test", bukan "${dbConfig.database}".`);
}

// Satu pemanggilan = satu instance API (seperti satu Pod)
async function startInstance({ db: dbOverride = {}, migrate = true } = {}) {
  const db = new Database({ ...dbConfig, ...dbOverride });
  if (migrate) await db.migrate();
  const state = { stopping: false };
  const config = {
    appName: 'Todo Tes', appEnv: 'test', appVersion: '0.0.0-test', port: 0,
    logFormat: 'text', serveStatic: '', adminToken: ADMIN_TOKEN,
  };
  const app = createApp({ config, db, store: new TaskStore(db), isStopping: () => state.stopping });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  async function request(method, path, body, headers = {}) {
    const res = await fetch(base + path, {
      method,
      headers: body === undefined ? headers : { 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
    });
    const text = await res.text();
    const isJson = (res.headers.get('content-type') || '').includes('json');
    return { status: res.status, headers: res.headers, body: isJson && text ? JSON.parse(text) : text };
  }

  async function close() {
    await new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });
    await db.close();
  }

  return { db, state, request, close };
}

module.exports = { startInstance, dbConfig, ADMIN_TOKEN };
