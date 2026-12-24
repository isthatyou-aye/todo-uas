# =============================================================
# cek-akses.ps1 - membuka aplikasi terus-menerus dan mencatat hasilnya
#
#   powershell -ExecutionPolicy Bypass -File scripts\cek-akses.ps1 -Detik 90
#
# Dijalankan di jendela terpisah selama rolling update atau rollback,
# untuk membuktikan aplikasi tidak pernah berhenti melayani pengguna.
# Setiap putaran membuka halaman web dan memanggil api.
# =============================================================
param(
    [int]$Detik = 90,
    [string]$Alamat = 'http://127.0.0.1:30080'
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

function Get-Halaman($path) {
    # Koneksi baru setiap kali, supaya selalu diarahkan ulang oleh Service
    Invoke-WebRequest -Uri "$Alamat$path" -UseBasicParsing -DisableKeepAlive -TimeoutSec 5
}

$berhasil = 0
$gagal = 0
$selesai = (Get-Date).AddSeconds($Detik)
Write-Host "Memeriksa $Alamat selama $Detik detik..."

while ((Get-Date) -lt $selesai) {
    $versi = @{}
    $gagalSekarang = 0
    $jeda = (Get-Date).AddSeconds(3)
    while ((Get-Date) -lt $jeda) {
        try {
            $null = Get-Halaman '/'
            $info = (Get-Halaman '/api/info').Content | ConvertFrom-Json
            $versi[$info.appVersion] += 1
            $berhasil += 2
        } catch {
            $gagalSekarang += 1
            Write-Host "  GAGAL: $($_.Exception.Message)"
        }
        Start-Sleep -Milliseconds 100
    }
    $gagal += $gagalSekarang
    $rincian = ($versi.Keys | Sort-Object | ForEach-Object { "$_ ($($versi[$_])x)" }) -join ', '
    Write-Host "$(Get-Date -Format HH:mm:ss)  gagal: $gagalSekarang  versi api yang menjawab: $rincian"
}

Write-Host "Selesai. Berhasil: $berhasil request, gagal: $gagal."
