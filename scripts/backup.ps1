# =============================================================
# backup.ps1 - mencadangkan database ke folder backup\
#
#   powershell -ExecutionPolicy Bypass -File scripts\backup.ps1
#
# Aplikasi boleh tetap berjalan selama backup.
# Dump dibuat di dalam container lalu disalin dengan "cp", bukan
# dengan tanda ">" PowerShell, karena ">" mengubah encoding dan merusak
# file SQL.
# =============================================================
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

New-Item -ItemType Directory -Force backup | Out-Null
$file = "backup/todo-$(Get-Date -Format 'yyyyMMdd-HHmmss').sql"

Write-Host '1. Mengekspor database dengan mysqldump...'
$sebelum = Invoke-Engine exec todo-db sh /skrip/ringkas.sh
Invoke-Engine exec todo-db sh /skrip/backup.sh
$ringkasan = Invoke-Engine exec todo-db sh /skrip/ringkas.sh

Write-Host '2. Menyalin file dump keluar dari container...'
Invoke-Engine cp todo-db:/tmp/backup.sql $file
Invoke-Engine exec todo-db rm -f /tmp/backup.sql

# Ringkasan disimpan di sebelah dump untuk dicocokkan saat restore. Kalau ada
# tugas yang berubah tepat saat backup berjalan, dump tetap sah, tetapi
# ringkasannya tidak bisa dijadikan pembanding.
if ("$sebelum" -eq "$ringkasan") {
    Set-Content -Path "$file.txt" -Value $ringkasan -Encoding ascii
}
else {
    Write-Host 'Catatan: data berubah selama backup, jadi ringkasan pembanding tidak disimpan.' -ForegroundColor Yellow
}

$ukuran = [math]::Round((Get-Item $file).Length / 1KB, 1)
Write-Host ''
Write-Host "Backup berhasil : $file ($ukuran KB)" -ForegroundColor Green
Write-Host "Isi database    : $ringkasan"
