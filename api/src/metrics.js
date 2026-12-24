// =============================================================
// metrics.js
// Metrik untuk Prometheus, dibuka di endpoint /metrics.
// Endpoint ini berada di luar /api/, jadi TIDAK diteruskan Nginx dan
// tidak bisa dibuka dari browser. Hanya Prometheus di dalam network
// container/cluster yang bisa mengambilnya.
// =============================================================
const client = require('prom-client');

function createMetrics({ db, store, version }) {
  const register = new client.Registry();

  // Metrik bawaan proses Node.js: CPU, memori, event loop, garbage collector
  client.collectDefaultMetrics({ register });

  // Dari histogram ini didapat tiga hal sekaligus: request rate (_count),
  // error rate (_count dengan status 5xx), dan response time (_bucket).
  const httpDuration = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'Lama pemrosesan request HTTP dalam detik',
    labelNames: ['method', 'route', 'status'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [register],
  });

  new client.Gauge({
    name: 'todo_app_info',
    help: 'Versi aplikasi yang sedang berjalan (nilai selalu 1)',
    labelNames: ['version'],
    registers: [register],
  }).set({ version }, 1);

  // Dua metrik ini diperbarui setiap kali Prometheus mengambil data
  const dbUp = new client.Gauge({
    name: 'todo_db_up',
    help: '1 jika MySQL bisa dihubungi dari API, 0 jika tidak',
    registers: [register],
  });
  const tasks = new client.Gauge({
    name: 'todo_tasks',
    help: 'Jumlah tugas di database menurut status',
    labelNames: ['status'],
    registers: [register],
  });

  function middleware(req, res, next) {
    const stop = httpDuration.startTimer();
    res.on('finish', () => {
      // Label memakai POLA route (/api/tasks/:id), bukan URL asli. Kalau
      // memakai URL asli, setiap id tugas menjadi deret metrik baru.
      const route = req.route?.path || 'tidak_dikenal';
      if (route === '/metrics' || String(route).startsWith('/api/health')) return;
      stop({ method: req.method, route: String(route), status: res.statusCode });
    });
    next();
  }

  async function handler(req, res) {
    const up = await db.isReady();
    dbUp.set(up ? 1 : 0);
    tasks.reset();
    if (up) {
      try {
        const { total, done } = await store.counts();
        tasks.set({ status: 'selesai' }, done);
        tasks.set({ status: 'aktif' }, total - done);
      } catch { /* metrik lain tetap dikirim walaupun query ini gagal */ }
    }
    res.set('Content-Type', register.contentType);
    res.end(await register.metrics());
  }

  return { middleware, handler };
}

module.exports = { createMetrics };
