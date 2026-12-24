# Todo App: Aplikasi Multi-Container dengan MySQL

Proyek UAS mata kuliah Pengembangan dan Operasi, pengembangan dari proyek UTS. Aplikasi web To-Do List yang terdiri dari tiga service: **web** (Nginx), **api** (Node.js), dan **db** (MySQL).

| | |
|---|---|
| **Kelompok** | KDA: Kelvin Kurniawan (241112232), Devin Owen Sanusi (241111093), Anggara Adelee (241112271) |
| **Image** | `ghcr.io/isthatyou-aye/todo-uas-web:2.2.0` dan `ghcr.io/isthatyou-aye/todo-uas-api:2.2.0` |
| **Teknologi** | Node.js 24, Express 5, MySQL 8.4 LTS, Nginx 1.30, Docker Compose, Kubernetes (Minikube), GitHub Actions, Prometheus 3.17, Grafana 12.4, ELK Stack 9.5 |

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

## 2. Menjalankan dengan Docker Compose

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
| `GRAFANA_PASSWORD` | Grafana | *(wajib di Kubernetes)* | **SECRET** untuk login Grafana |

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

## 5. Menjalankan di Kubernetes (Minikube)

Prasyarat: Docker Desktop menyala, Minikube 1.39, `kubectl`, dan file `.env` yang sudah diisi (bagian 2).

**1. Membuat cluster** (cukup sekali). `--ports` membuka port cluster ke laptop: 30080 untuk aplikasi, 30090 untuk Prometheus, 30300 untuk Grafana. Port hanya bisa ditentukan saat cluster dibuat.

```powershell
minikube start --driver=docker --kubernetes-version=v1.37.0 --cpus=4 --memory=6g --addons=metrics-server "--ports=127.0.0.1:30080:30080,127.0.0.1:30090:30090,127.0.0.1:30300:30300"
```

**2. Memasukkan image** hasil build lokal ke cluster:

```powershell
docker compose build
minikube image load ghcr.io/isthatyou-aye/todo-uas-api:2.2.0
minikube image load ghcr.io/isthatyou-aye/todo-uas-web:2.2.0
```

**3. Membuat Secret dari `.env`, lalu menjalankan semua manifest:**

```powershell
powershell -ExecutionPolicy Bypass -File scripts\k8s-secret.ps1
kubectl apply -k k8s
kubectl get pods -n todo          # tunggu sampai semuanya 1/1 Running
```

Buka **http://localhost:30080**.

| File | Objek | Keterangan |
|---|---|---|
| `namespace.yaml` | Namespace `todo` | Tempat semua objek aplikasi |
| `configmap.yaml` | 2 ConfigMap | Konfigurasi biasa untuk api, db, dan web |
| `secret.example.yaml` | Contoh Secret | Tidak ikut di-apply; Secret asli dibuat dari `.env` |
| `storage.yaml` | PersistentVolume, PersistentVolumeClaim | Penyimpanan MySQL 2 GiB, kebijakan `Retain` |
| `db.yaml` | StatefulSet, Service | MySQL, 1 Pod |
| `api.yaml` | Deployment, Service | API, 2 sampai 6 Pod |
| `web.yaml` | Deployment, Service NodePort | Nginx, 2 Pod |
| `hpa.yaml` | HorizontalPodAutoscaler | Target CPU 60% dari request |

| Pod | Liveness | Readiness |
|---|---|---|
| `todo-api` | `/api/health/live`: proses menjawab | `/api/health/ready`: MySQL bisa dibaca |
| `todo-web` | `/healthz` | `/healthz` |
| `todo-db` | `mysqladmin ping` | Query dengan user aplikasi |

**Bukti data tetap ada setelah Pod database dihapus.** UID berubah (Pod baru), checksum tetap sama.

```powershell
kubectl get pod todo-db-0 -n todo -o jsonpath="{.metadata.uid}"
kubectl exec -n todo todo-db-0 -- sh /skrip/ringkas.sh
kubectl delete pod todo-db-0 -n todo
kubectl wait --for=condition=ready pod/todo-db-0 -n todo --timeout=180s
kubectl get pod todo-db-0 -n todo -o jsonpath="{.metadata.uid}"
kubectl exec -n todo todo-db-0 -- sh /skrip/ringkas.sh
```

`minikube stop` aman untuk data. `minikube delete` menghapus cluster **beserta datanya**.

### Self-healing

Pod yang dihapus diganti otomatis, tanpa perintah untuk membuat Pod baru.

```powershell
$pod = kubectl get pods -n todo -l app.kubernetes.io/name=todo-api -o "jsonpath={.items[0].metadata.name}"
kubectl delete pod $pod -n todo --wait=false
kubectl get pods -n todo -l app.kubernetes.io/name=todo-api
```

### Horizontal Pod Autoscaler

CPU request 200m dan limit 500m per Pod, target 60% dari request, minimal 2 dan maksimal 6 Pod. `uji-beban.yaml` mengirim beban dari 40 pengguna selama 150 detik lewat jalur yang sama dengan pengguna asli.

```powershell
kubectl delete job uji-beban -n todo --ignore-not-found
kubectl apply -f k8s/uji-beban.yaml
1..40 | ForEach-Object { "$(Get-Date -Format HH:mm:ss)  $(kubectl get hpa todo-api -n todo --no-headers)"; Start-Sleep 10 }
kubectl logs -n todo job/uji-beban        # jumlah request, kegagalan, waktu respons
```

Jumlah Pod dikurangi setelah beban rendah selama 60 detik (bawaan Kubernetes 300 detik). Data CPU dari metrics-server Minikube diperbarui tiap 60 detik, jadi perubahan jumlah Pod baru terlihat sekitar satu menit setelah beban berubah.

### Rolling update dan rollback

Jalankan pemeriksa akses di jendela PowerShell terpisah, lalu ganti versi image di jendela utama:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\cek-akses.ps1 -Detik 120
```

```powershell
kubectl set image deployment/todo-api api=ghcr.io/isthatyou-aye/todo-uas-api:2.2.0 -n todo
kubectl set image deployment/todo-web web=ghcr.io/isthatyou-aye/todo-uas-web:2.2.0 -n todo
kubectl rollout status deployment/todo-api -n todo
kubectl rollout history deployment/todo-api -n todo
kubectl rollout undo deployment/todo-api deployment/todo-web -n todo      # kembali ke versi sebelumnya
```

Aplikasi tetap bisa diakses karena Pod lama baru dimatikan setelah Pod baru lulus readiness probe (`maxUnavailable: 0`), dan Pod yang akan dimatikan menunggu 5 detik (`preStop`) sampai tidak lagi menerima request.

### Masalah yang pernah ditemui: 502 setelah pindah dari Compose

| | |
|---|---|
| **Gejala** | Halaman terbuka, tetapi daftar tugas gagal dimuat: "Service api sedang tidak bisa dihubungi (502)" |
| **Penyebab** | `API_URL` memakai nama pendek `http://todo-api:3000` seperti di Compose. Nginx bertanya langsung ke DNS cluster tanpa melengkapi nama itu dengan daftar `search` di `/etc/resolv.conf`, dan nama pendek tidak punya alamat di DNS cluster |
| **Diagnosis** | Semua Pod `1/1`, Service punya endpoint, dan `wget` dari Pod web berhasil, tetapi log Nginx berisi `todo-api could not be resolved`. `nslookup` untuk nama lengkap menghasilkan IP, untuk `todo-api.` tidak |
| **Perbaikan** | `API_URL` di ConfigMap memakai nama lengkap: `http://todo-api.todo.svc.cluster.local:3000` |
| **Verifikasi** | `/api/health/ready` lewat Nginx menjawab `siap`, dan daftar tugas tampil lagi |

Masalah ini bisa dimunculkan lagi lalu dikembalikan dengan:

```powershell
kubectl set env deployment/todo-web API_URL=http://todo-api:3000 -n todo     # muncul 502
kubectl set env deployment/todo-web API_URL- -n todo                         # kembali memakai ConfigMap
```

---

## 6. CI/CD dengan GitHub Actions

Setiap push ke `main` yang mengubah aplikasi menjalankan `.github/workflows/ci-cd.yaml`:

| Tahap | Dijalankan di | Isi |
|---|---|---|
| **Test** | Server GitHub | 27 tes otomatis dengan MySQL sungguhan, dan pemeriksaan manifest |
| **Build, tag, push** | Server GitHub | Image api dan web di-push ke GHCR dengan tag versi + commit, misalnya `2.2.0-1a2b3c4` |
| **Deploy, verify** | Self-hosted runner di laptop | `scripts/deploy.ps1`: `kubectl apply`, menunggu rolling update, lalu memastikan versi baru menjawab dan database terhubung |

Tahap berikutnya hanya berjalan kalau tahap sebelumnya berhasil. Kalau versi baru gagal siap, `deploy.ps1` mengembalikan versi sebelumnya dan pipeline ditandai gagal.

**Kenapa memakai self-hosted runner?** Minikube berada di laptop dan tidak bisa dihubungi dari internet. Runner di laptop yang menghubungi GitHub untuk mengambil pekerjaan, sehingga tidak ada port yang perlu dibuka dan kubeconfig tidak perlu dikirim ke mana pun.

| Rahasia | Tempatnya |
|---|---|
| Token untuk push image | `GITHUB_TOKEN`, dibuat otomatis untuk setiap pipeline dan hangus setelahnya |
| kubeconfig | Hanya di laptop |
| Password database dan token admin | Secret Kubernetes, dibuat dari `.env` yang tidak masuk Git |

Repository ini publik, jadi runner hanya dinyalakan saat dibutuhkan, pipeline tidak berjalan untuk pull request, dan workflow dari kontributor luar harus disetujui dulu.

Menyalakan runner (setelah didaftarkan lewat *Settings, Actions, Runners* dengan label `minikube`):

```powershell
cd D:\actions-runner
.\run.cmd
```

---

## 7. Health check dan metrik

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

## 8. Monitoring dengan Prometheus dan Grafana

```powershell
powershell -ExecutionPolicy Bypass -File scripts\k8s-secret.ps1      # sekalian membuat Secret Grafana
kubectl apply -k monitoring
kubectl get pods -n monitoring                                       # tunggu sampai semuanya 1/1
```

| Alamat | Isi |
|---|---|
| http://localhost:30090 | Prometheus. Menu *Status, Target health* menampilkan sumber metrik |
| http://localhost:30300/d/todo-app | Grafana, dashboard "Todo App". Username `admin`, password dari `GRAFANA_PASSWORD` di `.env` |

```
 Pod todo-api /metrics ──────┐
 kube-state-metrics ─────────┼──► Prometheus ──► Grafana ──► dashboard "Todo App"
 kubelet (cAdvisor) ─────────┘    tiap 15 detik   PromQL
```

| Sumber | Yang didapat |
|---|---|
| `/metrics` di setiap Pod api | Request, status, waktu respons, koneksi database |
| kube-state-metrics | Pod siap atau belum, jumlah Pod dari HPA, CPU request |
| cAdvisor di kubelet | CPU dan memori setiap container |

Pod api ditemukan otomatis lewat Kubernetes, jadi Pod baru dari HPA langsung ikut dipantau.

### Query PromQL yang dipakai

| Pertanyaan | Query |
|---|---|
| Berapa Pod api yang siap? | `count(kube_pod_status_ready{namespace="todo",condition="true",pod=~"todo-api-.*"} == 1)` |
| Berapa request per detik? | `sum(rate(http_request_duration_seconds_count{job="todo-api"}[1m]))` |
| Berapa persen yang error? | `100 * (sum(rate(http_request_duration_seconds_count{job="todo-api",status=~"5.."}[1m])) or vector(0)) / clamp_min(sum(rate(http_request_duration_seconds_count{job="todo-api"}[1m])) or vector(0), 0.001)` |
| Seberapa cepat jawabannya (p95)? | `histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket{job="todo-api"}[1m])))` |
| Berapa CPU tiap Pod (inti)? | `sum by (pod) (rate(container_cpu_usage_seconds_total{namespace="todo",container!="",pod=~"todo-.*"}[1m]))` |

### Membaca dashboard

| Yang terlihat | Artinya |
|---|---|
| CPU api melewati garis 60%, jumlah Pod naik | Beban tinggi dan HPA bekerja |
| Waktu respons naik, padahal jumlah Pod sudah 6 | Kapasitas maksimal tercapai |
| Status Pod merah sebentar lalu hijau | Pod baru dibuat dan menunggu readiness probe |
| Database "Terputus", semua Pod api merah | MySQL mati. Request berhenti di Nginx sebagai 502, sehingga tidak tercatat di panel Error rate |
| Dua versi di panel Versi aplikasi | Rolling update sedang berjalan |

Konfigurasinya seluruhnya ada di folder `monitoring/`: data source dan dashboard dibaca dari file, bukan diatur manual lewat tampilan.

### Log terpusat dengan ELK

Metrik menjawab *seberapa banyak* dan *seberapa cepat*, sedangkan log menjawab *apa yang sebenarnya terjadi*. ELK dijalankan bersama aplikasi versi Compose. Butuh sekitar 3 GB memori, jadi matikan Minikube dulu.

```powershell
minikube stop
docker compose -f compose.yaml -f elk/compose.yaml up -d
```

Buka **http://localhost:5601/app/discover** dan pilih data view *Log Todo App*.

```
 web, api, db ──► log Docker ──► Logstash ──► Elasticsearch ──► Kibana
                                 dipecah       disimpan          dicari dan
                                 jadi kolom                      ditampilkan
```

| Mencari | Ketik di Kibana |
|---|---|
| Semua error | `level : "ERROR"` |
| Request yang gagal karena server | `layanan : "todo-api" and status >= 500` |
| Request yang lambat | `duration_ms > 100` |
| Semua log dari satu request | `request_id : "..."` |

Log api sudah berbentuk JSON (`LOG_FORMAT=json`), jadi setiap isinya langsung menjadi kolom. Log Nginx dan MySQL berbentuk teks, dan dipecah oleh Logstash di `elk/logstash.conf`.

Elasticsearch dan Kibana di sini berjalan tanpa login, karena hanya bisa dibuka dari laptop itu sendiri. Untuk produksi, fitur keamanannya wajib dinyalakan.

```powershell
docker compose -f compose.yaml -f elk/compose.yaml down     # berhenti, data tetap ada
```

---

## 9. Tes otomatis dan mode development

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

## 10. Endpoint API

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

## 11. Struktur folder

```
├── .github/workflows/    pipeline CI/CD
├── compose.yaml          aplikasi lengkap: web, api, db
├── compose.dev.yaml      MySQL untuk development dan tes
├── .env.example          contoh konfigurasi (salin jadi .env)
├── api/                  service api
│   ├── Containerfile     multi-stage, Alpine, non-root
│   ├── src/              server, app, db, store, metrics, validation, stats, config, logger
│   └── test/             tes unit dan integrasi
├── web/                  service web: Containerfile, konfigurasi Nginx, halaman
├── db/                   skrip yang dijalankan di dalam container MySQL
├── k8s/                  manifest Kubernetes
├── elk/                  Elasticsearch, Logstash, Kibana
├── monitoring/           Prometheus, Grafana (termasuk dashboard), kube-state-metrics
├── scripts/              backup.ps1, restore.ps1, k8s-secret.ps1, cek-akses.ps1, deploy.ps1, cek-rahasia.ps1
└── docs/                 contoh data
```

### Struktur frontend

Frontend memakai modul JavaScript bawaan browser, tanpa framework dan tanpa proses build. Setiap file punya satu tugas, dan baris `import` di atasnya menunjukkan semua yang dipakainya.

```
web/public/
├── js/
│   ├── tasks.js          awal halaman Tugas: merangkai modul di folder tasks/
│   ├── summary.js        halaman Ringkasan
│   ├── theme-init.js     memasang tema sebelum halaman digambar
│   ├── shared/           dipakai semua halaman: request API, tanggal, ikon, toast, tema
│   └── tasks/            satu file per bagian halaman Tugas
│       └── drawer/       panel detail tugas
└── css/                  satu file per bagian halaman
```

| Ingin mengubah | Buka file |
|---|---|
| Arti `#tag`, `!prioritas`, `@tanggal` | `js/tasks/quick-add.js` |
| Tugas mana yang terlihat dan urutannya | `js/tasks/filter.js` |
| Request simpan, hapus, dan urutkan | `js/tasks/task-actions.js` |
| Tampilan satu baris tugas | `js/tasks/task-row.js`, `css/task-list.css` |
| Pintasan keyboard | `js/tasks/shortcuts.js`, `js/tasks/list-events.js` |
| Seret dan lepas | `js/tasks/drag-drop.js` |
| Panel detail | `js/tasks/drawer/`, `css/drawer.css` |
| Warna dan font | `css/base.css` |

Alurnya selalu sama: pengguna melakukan sesuatu, `state` diubah, lalu `render()` menggambar ulang setiap bagian halaman dari `state` yang terbaru.

---

## 12. Keamanan

- Container api (uid 1000) dan web (uid 101) berjalan sebagai non-root; kode aplikasi hanya bisa dibaca.
- Hanya web yang dibuka ke luar. Di Compose, database berada di network terpisah; di Kubernetes, Service api dan database bertipe ClusterIP.
- Aplikasi memakai user MySQL biasa, bukan root, dan koneksinya dienkripsi TLS.
- Semua input divalidasi, dan semua query memakai parameter (mencegah SQL injection).
- Prometheus dan kube-state-metrics hanya punya hak membaca, dan tidak bisa membaca Secret.
- Tidak ada password atau token di kode, image, maupun repository.
  Seluruh riwayat commit bisa diperiksa dengan:

  ```powershell
  powershell -ExecutionPolicy Bypass -File scripts\cek-rahasia.ps1
  ```

---

## 13. Lisensi

Kode aplikasi: MIT. Font Bricolage Grotesque dan Atkinson Hyperlegible Next: SIL Open Font License 1.1 (lihat `web/public/fonts/LICENSE.txt`).
