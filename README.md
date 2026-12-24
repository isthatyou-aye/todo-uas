# Todo App: Aplikasi Multi-Container dengan MySQL

Proyek UAS mata kuliah Pengembangan dan Operasi, pengembangan dari proyek UTS. Aplikasi web To-Do List yang terdiri dari tiga service: **web** (Nginx), **api** (Node.js), dan **db** (MySQL).

| | |
|---|---|
| **Kelompok** | KDA: Kelvin Kurniawan (241112232), Devin Owen Sanusi (241111093), Anggara Adelee (241112271) |
| **Image** | `ghcr.io/isthatyou-aye/todo-web:2.0.0` dan `ghcr.io/isthatyou-aye/todo-api:2.0.0` |
| **Teknologi** | Node.js 24, Express 5, MySQL 8.4 LTS, Nginx 1.30, Docker Compose |

Perbedaan utama dengan versi UTS: tugas yang tadinya disimpan di file `tasks.json` sekarang disimpan di MySQL. API tidak lagi menyimpan apa pun di memori atau disk, sehingga bisa dijalankan lebih dari satu sekaligus.

---

## 1. Arsitektur

```
              port 8080                 :3000                  :3306
 Browser ───────────────► todo-web ───────────► todo-api ───────────► todo-db
                          Nginx                 Node.js               MySQL 8.4
                          file statis +         REST API              │
                          reverse proxy         /metrics              ▼
                          STATELESS             STATELESS             volume todo-db-data
                                                                      STATEFUL

 network todo-frontend:   todo-web + todo-api
 network todo-backend :              todo-api + todo-db
```

| Service | Port | Dibuka ke luar | Sifat | Tugas |
|---|---|---|---|---|
| `todo-web` | 8080 | Ya | Stateless | Menyajikan halaman, meneruskan `/api/*` ke api |
| `todo-api` | 3000 | Tidak | Stateless | Logika aplikasi, validasi, statistik, metrik |
| `todo-db` | 3306 | Tidak | **Stateful** | Menyimpan semua tugas |

Web dan database berada di network yang berbeda, jadi database hanya bisa dihubungi oleh api.

---

## 2. Menjalankan dengan Compose

Prasyarat: Docker Desktop (atau Podman) dengan Compose. Semua perintah dijalankan di PowerShell dari folder proyek. Kalau memakai Podman, ganti `docker` dengan `podman`.

```powershell
Copy-Item .env.example .env       # lalu GANTI tiga nilai SECRET di file .env
docker compose up -d --build
docker compose ps                 # tunggu sampai ketiganya "healthy"
```

Buka **http://localhost:8080**. Untuk mengisi contoh data: menu titik tiga, *Pulihkan dari cadangan*, pilih `docs/contoh-cadangan.json`.

```powershell
docker compose logs -f api        # log request
docker compose down               # hapus container, data TETAP ada
docker compose down -v            # HATI-HATI: volume dan semua data ikut terhapus
```

### Environment variable

| Variabel | Service | Default | Fungsi |
|---|---|---|---|
| `APP_NAME` | api | `Todo App` | Nama aplikasi di header dan judul tab |
| `APP_ENV` | api | `production` | Nama environment di footer |
| `LOG_FORMAT` | api | `text` | `text` atau `json` (terstruktur) |
| `DB_HOST`, `DB_PORT`, `DB_NAME` | api | `todo-db`, `3306`, `todo` | Alamat dan nama database |
| `DB_USER` | api, db | `todo` | User database milik aplikasi (bukan root) |
| `DB_POOL_SIZE` | api | `10` | Jumlah koneksi maksimal per instance |
| `API_URL` | web | `http://todo-api:3000` | Alamat api untuk reverse proxy |
| `DB_PASSWORD` | api, db | *(wajib)* | **SECRET** |
| `DB_ROOT_PASSWORD` | db | *(wajib)* | **SECRET** |
| `ADMIN_TOKEN` | api | *(kosong)* | **SECRET** untuk endpoint hapus semua |

Secret hanya ada di file `.env`, yang tidak ikut ke Git maupun ke image. Compose menolak berjalan kalau password belum diisi.

---

## 3. Bukti data persisten

Container database dihapus lalu dibuat ulang, dan data harus tetap sama. `ringkas.sh` menampilkan jumlah tugas dan checksum dari seluruh isi tabel.

```powershell
docker inspect todo-db --format "{{.Id}}"
docker exec todo-db sh /skrip/ringkas.sh

docker compose rm -sf db          # container database DIHAPUS
docker compose up -d db           # container baru, volume yang sama

docker inspect todo-db --format "{{.Id}}"      # ID berbeda
docker exec todo-db sh /skrip/ringkas.sh       # isi sama persis
```

Selama database tidak ada, api tetap hidup dan menjawab 503 dengan pesan yang jelas. Begitu database kembali, api tersambung lagi sendiri tanpa di-restart.

---

## 4. Backup dan restore

Volume membuat data bertahan saat container diganti, tetapi tidak melindungi dari volume yang terhapus, disk rusak, atau data yang salah hapus. Karena itu backup tetap diperlukan.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\backup.ps1
powershell -ExecutionPolicy Bypass -File scripts\restore.ps1
```

**Backup** menjalankan `mysqldump --single-transaction` di dalam container, sehingga dump konsisten walaupun aplikasi sedang dipakai. Hasilnya disalin ke folder `backup\`, yang tidak ikut ke Git.

**Restore** secara bawaan masuk ke container dan volume **baru** (`todo-db-restore`), bukan ke database asli. Setelah itu skrip memeriksa:

1. jumlah tugas dan checksum sama dengan saat backup, dan
2. database hasil restore bisa ditulis (INSERT) dan dibaca (SELECT).

Untuk pemulihan sungguhan setelah data hilang, tambahkan `-Utama`. Skrip meminta konfirmasi dulu.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 -Utama
```

---

## 5. Health check dan metrik

| Endpoint | Fungsi | Saat MySQL mati |
|---|---|---|
| `/api/health/live` | Apakah proses api masih hidup | 200 |
| `/api/health/ready` | Apakah api siap menerima request | 503 |
| `/metrics` | Metrik format Prometheus | 200, dengan `todo_db_up 0` |

Keduanya dipisah dengan sengaja. Kalau MySQL mati, me-restart api tidak menyelesaikan apa pun; yang benar adalah berhenti mengirim request ke sana sampai MySQL kembali.

`/metrics` tidak diteruskan oleh Nginx, jadi tidak bisa dibuka dari browser. Untuk melihatnya:

```powershell
docker exec todo-api wget -qO- http://127.0.0.1:3000/metrics
```

| Metrik | Isi |
|---|---|
| `http_request_duration_seconds` | Jumlah, status, dan lama setiap request (untuk request rate, error rate, response time) |
| `todo_db_up` | 1 jika MySQL bisa dihubungi |
| `todo_tasks` | Jumlah tugas aktif dan selesai |
| `todo_app_info` | Versi aplikasi yang berjalan |
| `process_*`, `nodejs_*` | CPU, memori, dan event loop proses Node.js |

---

## 6. Tes otomatis dan mode development

Membutuhkan Node.js 22 atau lebih baru. MySQL untuk tes terpisah total dari aplikasi utama dan disimpan di memori (tmpfs).

```powershell
npm install
npm run db:up         # MySQL khusus development di port 3307
npm test              # 27 tes: validasi, statistik, semua endpoint, dua instance bersamaan
npm run dev           # aplikasi tanpa container di http://localhost:3000
npm run db:down
```

Tes menolak berjalan kalau nama databasenya tidak berakhiran `_test`, supaya data asli tidak mungkin terhapus.

---

## 7. Endpoint API

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/api/info` | Nama, versi, dan hostname instance yang menjawab |
| GET | `/api/stats?tzOffset=-420` | Statistik halaman Ringkasan |
| GET, POST | `/api/tasks` | Semua tugas, tambah tugas |
| GET, PATCH, DELETE | `/api/tasks/:id` | Baca, ubah, hapus satu tugas |
| PUT | `/api/tasks/order` | Simpan urutan manual |
| POST | `/api/tasks/bulk` | Aksi massal: `complete`, `reopen`, `delete` |
| GET | `/api/tasks/export` | Unduh cadangan JSON |
| POST | `/api/tasks/import` | Pulihkan dari cadangan JSON |
| DELETE | `/api/admin/tasks` | Hapus semua tugas, wajib header `X-Admin-Token` |

---

## 8. Struktur folder

```
├── compose.yaml          aplikasi lengkap: web, api, db
├── compose.dev.yaml      MySQL untuk development dan tes
├── .env.example          contoh konfigurasi (salin jadi .env)
├── api/                  service api
│   ├── Containerfile     multi-stage, Alpine, non-root
│   ├── src/              server, app, db, store, metrics, validation, stats, config, logger
│   └── test/             tes unit dan integrasi
├── web/                  service web: Containerfile, konfigurasi Nginx, halaman
├── db/                   skrip yang dijalankan di dalam container MySQL
├── scripts/              backup.ps1 dan restore.ps1
└── docs/                 contoh data
```

---

## 9. Keamanan

- Container api (uid 1000) dan web (uid 101) berjalan sebagai non-root; kode aplikasi hanya bisa dibaca.
- Hanya web yang membuka port. Database berada di network terpisah.
- Aplikasi memakai user MySQL biasa, bukan root, dan koneksinya dienkripsi TLS.
- Semua input divalidasi, dan semua query memakai parameter (mencegah SQL injection).
- Tidak ada password atau token di kode, image, maupun repository.

---

## 10. Lisensi

Kode aplikasi: MIT. Font Bricolage Grotesque dan Atkinson Hyperlegible Next: SIL Open Font License 1.1 (lihat `web/public/fonts/LICENSE.txt`).
