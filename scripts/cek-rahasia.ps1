# =============================================================
# cek-rahasia.ps1 - memastikan tidak ada rahasia di dalam repository
#
#   powershell -ExecutionPolicy Bypass -File scripts\cek-rahasia.ps1
#
# Yang diperiksa adalah SELURUH riwayat commit, bukan hanya isi terakhir,
# karena file yang sudah dihapus masih bisa dibaca dari commit lama.
# Nilai rahasianya sendiri tidak pernah ditampilkan.
# =============================================================
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$commit = @(git rev-list --all)
$masalah = 0

function Write-Hasil($nama, $ditemukan) {
    if ($ditemukan) {
        $script:masalah += 1
        Write-Host "[BAHAYA] $nama : ditemukan di $($ditemukan | Select-Object -First 3)"
    } else {
        Write-Host "[AMAN]   $nama : tidak ditemukan"
    }
}

Write-Host "Memeriksa $($commit.Count) commit..."

# 1. Nilai asli dari .env
foreach ($baris in Get-Content .env) {
    if ($baris -match '^(DB_PASSWORD|DB_ROOT_PASSWORD|ADMIN_TOKEN|GRAFANA_PASSWORD)=(.+)$') {
        Write-Hasil "Nilai $($Matches[1])" (git grep -lF -e $Matches[2] $commit)
    }
}

# 2. File yang tidak boleh masuk
$file = git log --all --name-only --pretty=format: | Sort-Object -Unique
Write-Hasil 'File .env' ($file | Where-Object { $_ -match '(^|/)\.env$' })
Write-Hasil 'File kubeconfig' ($file | Where-Object { $_ -match 'kubeconfig|(^|/)\.kube/' })
Write-Hasil 'File backup database' ($file | Where-Object { $_ -match '^backup/|\.sql$' -and $_ -ne 'db/dev-init.sql' })

# 3. Pola token GitHub dan kunci privat
Write-Hasil 'Token GitHub' (git grep -lE -e 'gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{50}' $commit)
Write-Hasil 'Kunci privat atau sertifikat cluster' (git grep -lE -e 'BEGIN [A-Z ]*PRIVATE KEY|client-key-dat[a]:' $commit)

if ($masalah) { throw "$masalah jenis rahasia ditemukan di repository." }
Write-Host 'Hasil: tidak ada rahasia di repository.'
