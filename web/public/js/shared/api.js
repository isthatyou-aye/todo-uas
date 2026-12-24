// Request ke API. Semua alamat /api/... diterima Nginx (container web),
// lalu diteruskan ke container api.

// Mengembalikan isi jawaban, atau melempar Error dengan pesan yang siap
// ditampilkan ke pengguna.
export async function api(path, options) {
  const opts = { method: 'GET', ...options };
  const init = { method: opts.method, headers: {}, keepalive: opts.keepalive };
  if (opts.body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
  }

  let res;
  try {
    res = await fetch('/api' + path, init);
  } catch (err) {
    throw new Error('Tidak bisa terhubung ke server. Periksa koneksi, lalu coba lagi.');
  }

  if (res.status === 204) return null;
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const body = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    if (body && body.error) throw new Error(body.error);
    if (res.status >= 502) {
      throw new Error('Service api sedang tidak bisa dihubungi (' + res.status + '). Tunggu sebentar, lalu coba lagi.');
    }
    throw new Error('Request gagal (' + res.status + ').');
  }
  return body;
}
