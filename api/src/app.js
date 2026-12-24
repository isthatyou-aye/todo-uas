// =============================================================
// app.js
// Merakit aplikasi Express: middleware, endpoint, penanganan error.
// Dipisah dari server.js supaya bisa dijalankan langsung oleh tes.
//
// Service "api" bersifat STATELESS: semua data ada di MySQL, jadi
// Pod/container API boleh dihapus, diganti, atau ditambah kapan saja.
// =============================================================
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');

const { logger, requestLogger } = require('./logger');
const { DatabaseUnavailableError } = require('./db');
const { createMetrics } = require('./metrics');
const { computeStats, parseTzOffset } = require('./stats');
const {
  ID_RE, ValidationError, parseNewTask, parseTaskChanges, parseIdList,
} = require('./validation');

const startedAt = new Date();

function createApp({ config, db, store, isStopping = () => false }) {
  const app = express();
  const metrics = createMetrics({ db, store, version: config.appVersion });

  // Jangan bocorkan informasi "X-Powered-By: Express" ke klien
  app.disable('x-powered-by');
  // Percayai header X-Forwarded-For dari Nginx (reverse proxy) di depan kita
  app.set('trust proxy', 'loopback, uniquelocal');

  // Setiap request diberi ID. Nginx mengirim X-Request-ID, dan ID yang
  // sama dicatat di log API serta dikembalikan di header respons.
  app.use((req, res, next) => {
    req.id = req.get('x-request-id') || crypto.randomUUID();
    res.set('X-Request-ID', req.id);
    next();
  });
  app.use(requestLogger);
  app.use(metrics.middleware);

  // ---------- Endpoint sistem ----------

  // LIVENESS: apakah PROSES ini masih hidup? Sengaja tidak mengecek MySQL.
  // Kalau MySQL mati, me-restart API tidak akan menyelesaikan masalah.
  app.get(['/api/health', '/api/health/live'], (req, res) => {
    res.json({ status: 'ok', uptimeSeconds: Math.round(process.uptime()) });
  });

  // READINESS: apakah instance ini SIAP menerima request pengguna?
  // Bernilai 503 saat MySQL belum bisa dihubungi atau aplikasi sedang
  // dimatikan. Kubernetes lalu berhenti mengirim request ke Pod ini.
  app.get('/api/health/ready', async (req, res) => {
    const stopping = isStopping();
    const database = !stopping && await db.isReady();
    res.status(database ? 200 : 503).json({
      status: database ? 'siap' : 'belum siap',
      database: stopping ? 'aplikasi sedang dimatikan' : database ? 'terhubung' : 'tidak terhubung',
    });
  });

  // Diambil Prometheus secara berkala
  app.get('/metrics', metrics.handler);

  // Informasi runtime. hostname = nama Pod (Kubernetes) atau ID container,
  // sehingga terlihat instance mana yang menjawab request.
  app.get('/api/info', (req, res) => {
    const user = os.userInfo();
    res.json({
      appName: config.appName,
      appEnv: config.appEnv,
      appVersion: config.appVersion,
      hostname: os.hostname(),
      user: { name: user.username, uid: user.uid }, // membuktikan non-root
      nodeVersion: process.version,
      port: config.port,
      storage: 'mysql',
      logFormat: config.logFormat,
      // Hanya memberi tahu ADA/TIDAK, nilai secret tidak pernah ditampilkan
      adminTokenConfigured: config.adminToken !== '',
      startedAt: startedAt.toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
    });
  });

  // ---------- Endpoint tugas ----------

  // Import file cadangan boleh lebih besar (1 MB); request lain cukup 128 KB.
  // Route ini harus didaftarkan SEBELUM parser JSON umum di bawahnya.
  app.post('/api/tasks/import', express.json({ limit: '1mb' }), async (req, res) => {
    const items = Array.isArray(req.body) ? req.body : req.body?.tasks;
    const imported = await store.importTasks(items);
    logger.info('Import tugas', { imported, request_id: req.id });
    res.status(201).json({ imported });
  });

  app.use(express.json({ limit: '128kb' }));

  // Statistik untuk halaman Ringkasan
  app.get('/api/stats', async (req, res) => {
    res.json(computeStats(await store.list(), parseTzOffset(req.query.tzOffset)));
  });

  app.get('/api/tasks', async (req, res) => {
    res.json(await store.list());
  });

  app.post('/api/tasks', async (req, res) => {
    res.status(201).json(await store.add(parseNewTask(req.body)));
  });

  // Unduh semua tugas sebagai file JSON (cadangan untuk pengguna)
  app.get('/api/tasks/export', async (req, res) => {
    const tasks = await store.list();
    const date = new Date().toISOString().slice(0, 10);
    res.set('Content-Disposition', `attachment; filename="todo-backup-${date}.json"`);
    res.type('application/json').send(JSON.stringify(tasks, null, 2));
  });

  // Simpan urutan manual hasil drag & drop
  app.put('/api/tasks/order', async (req, res) => {
    res.json(await store.reorder(parseIdList(req.body?.ids)));
  });

  // Aksi massal: tandai selesai, buka lagi, atau hapus banyak tugas sekaligus
  app.post('/api/tasks/bulk', async (req, res) => {
    const action = req.body?.action;
    if (!['complete', 'reopen', 'delete'].includes(action)) {
      throw new ValidationError('Aksi harus salah satu dari: complete, reopen, delete.');
    }
    res.json({ action, affected: await store.bulk(action, parseIdList(req.body?.ids)) });
  });

  const notFound = (res) => res.status(404).json({ error: 'Tugas tidak ditemukan.' });

  // Id dengan format aneh pasti tidak ada, jadi tidak perlu ditanyakan ke MySQL
  app.param('id', (req, res, next, id) => (ID_RE.test(id) ? next() : notFound(res)));

  app.get('/api/tasks/:id', async (req, res) => {
    const task = await store.get(req.params.id);
    return task ? res.json(task) : notFound(res);
  });

  app.patch('/api/tasks/:id', async (req, res) => {
    const task = await store.update(req.params.id, parseTaskChanges(req.body));
    return task ? res.json(task) : notFound(res);
  });

  app.delete('/api/tasks/:id', async (req, res) => (
    await store.remove(req.params.id) ? res.status(204).end() : notFound(res)
  ));

  // ---------- Endpoint admin (dilindungi SECRET) ----------

  // Membandingkan token dengan waktu konstan (mencegah timing attack)
  function tokenMatches(given) {
    const hash = (value) => crypto.createHash('sha256').update(String(value)).digest();
    return crypto.timingSafeEqual(hash(given), hash(config.adminToken));
  }

  // Menghapus SEMUA tugas. Hanya bisa jika header X-Admin-Token benar.
  app.delete('/api/admin/tasks', async (req, res) => {
    if (!config.adminToken) {
      return res.status(503).json({ error: 'Fitur admin nonaktif: ADMIN_TOKEN belum diberikan.' });
    }
    const given = req.get('x-admin-token');
    if (!given || !tokenMatches(given)) {
      return res.status(401).json({ error: 'Token admin salah atau tidak ada.' });
    }
    const removed = await store.clear();
    logger.warn('Semua tugas dihapus oleh admin', { removed, request_id: req.id });
    return res.json({ removed });
  });

  app.use('/api', (req, res) => {
    res.status(404).json({ error: `Endpoint ${req.method} ${req.originalUrl} tidak ada.` });
  });

  // ---------- Mode development: sajikan frontend tanpa Nginx ----------

  if (config.serveStatic) {
    const staticDir = path.resolve(config.serveStatic);
    // extensions: ['html'] membuat /ringkasan membuka ringkasan.html (sama seperti Nginx)
    app.use(express.static(staticDir, { extensions: ['html'] }));
    app.use((req, res) => res.status(404).sendFile(path.join(staticDir, '404.html')));
  }

  // ---------- Penanganan error ----------

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof ValidationError) {
      return res.status(400).json({ error: err.message });
    }
    if (err instanceof DatabaseUnavailableError) {
      logger.error('Database tidak bisa dihubungi', { reason: err.cause?.code || 'belum siap', request_id: req.id });
      return res.status(503).set('Retry-After', '5').json({ error: err.message });
    }
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Body request bukan JSON yang valid.' });
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Body request terlalu besar.' });
    }
    if (err instanceof URIError) {
      return res.status(400).json({ error: 'Alamat request tidak valid.' });
    }
    logger.error('Terjadi error tak terduga', { error: err.message, request_id: req.id });
    return res.status(500).json({ error: 'Terjadi kesalahan di server.' });
  });

  return app;
}

module.exports = { createApp };
