# =============================================================
# restore.ps1 - memulihkan database dari file backup
#
# Cara aman (bawaan): dipulihkan ke container dan volume BARU, lalu
# hasilnya diperiksa. Database asli tidak disentuh.
#
#   powershell -ExecutionPolicy Bypass -File scripts\restore.ps1
#
# Pemulihan sungguhan ke database utama, misalnya setelah data hilang:
#
#   powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 -Utama
#
# Tanpa -File, yang dipakai adalah backup terbaru.
# =============================================================
param(
    [string]$File,
    [switch]$Utama
)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
# Memakai Docker atau Podman, mana yang sedang menyala
function Get-Engine {
    $ErrorActionPreference = 'Continue'
    foreach ($nama in 'docker', 'podman') {
        if (Get-Command $nama -ErrorAction SilentlyContinue) {
            & $nama ps *> $null
            if ($LASTEXITCODE -eq 0) { return $nama }
        }
    }
    throw 'Docker atau Podman belum menyala. Buka aplikasinya dulu, lalu ulangi.'
}
$engine = Get-Engine

function Invoke-Engine {
    & $engine @args
    if ($LASTEXITCODE -ne 0) { throw "Perintah gagal: $engine $args" }
}

if (-not $File) {
    $terbaru = Get-ChildItem backup -Filter *.sql -ErrorAction SilentlyContinue | Sort-Object Name | Select-Object -Last 1
    if (-not $terbaru) { throw 'Belum ada file di folder backup. Jalankan scripts\backup.ps1 dulu.' }
    $File = "backup/$($terbaru.Name)"
}
if (-not (Test-Path $File)) { throw "File tidak ditemukan: $File" }
Write-Host "File backup : $File"

if ($Utama) {
    $target = 'todo-db'
    Write-Host 'PERINGATAN: isi database UTAMA akan diganti dengan isi file backup.' -ForegroundColor Yellow
    if ((Read-Host 'Ketik YA untuk melanjutkan') -cne 'YA') { Write-Host 'Dibatalkan.'; exit 1 }
}
else {
    $target = 'todo-db-restore'
    Write-Host '1. Menyiapkan container dan volume baru yang kosong...'
    # Sisa percobaan sebelumnya dibuang. Volume utama (todo-db-data) tidak disentuh.
    if ((& $engine ps -a --format '{{.Names}}') -contains $target) { Invoke-Engine rm -f $target | Out-Null }
    if ((& $engine volume ls --format '{{.Name}}') -contains 'todo-db-restore-data') {
        Invoke-Engine volume rm todo-db-restore-data | Out-Null
    }
    Invoke-Engine compose --profile restore up -d --no-deps db-restore

    Write-Host '2. Menunggu MySQL siap (bisa sampai 1 menit)...'
    $batas = (Get-Date).AddMinutes(3)
    while ($true) {
        & $engine exec $target sh /skrip/siap.sh diam
        if ($LASTEXITCODE -eq 0) { break }
        if ((Get-Date) -gt $batas) { throw "MySQL tidak siap dalam 3 menit. Cek: $engine logs $target" }
        Start-Sleep -Seconds 2
    }
}

Write-Host '3. Memasukkan isi backup...'
Invoke-Engine cp $File "${target}:/tmp/restore.sql"
Invoke-Engine exec $target sh /skrip/restore.sh

Write-Host '4. Memeriksa hasil...'
$hasil = Invoke-Engine exec $target sh /skrip/ringkas.sh
Write-Host "   Hasil restore : $hasil"
if (Test-Path "$File.txt") {
    $asli = (Get-Content "$File.txt" -Raw).Trim()
    Write-Host "   Saat backup   : $asli"
    if ("$hasil".Trim() -ne $asli) { throw 'Isi hasil restore BERBEDA dengan saat backup.' }
    Write-Host '   Jumlah data dan checksum SAMA.' -ForegroundColor Green
}

Write-Host '5. Menguji INSERT dan SELECT...'
Invoke-Engine exec $target sh /skrip/uji-tulis.sh

Write-Host ''
Write-Host "Restore berhasil ke $target." -ForegroundColor Green
if (-not $Utama) {
    Write-Host "Setelah selesai diperiksa, hapus container penguji dengan:"
    Write-Host "   $engine rm -f todo-db-restore"
    Write-Host "   $engine volume rm todo-db-restore-data"
}
