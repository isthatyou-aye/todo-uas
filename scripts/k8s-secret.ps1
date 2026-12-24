# =============================================================
# k8s-secret.ps1 - membuat Secret Kubernetes dari file .env
#
#   powershell -ExecutionPolicy Bypass -File scripts\k8s-secret.ps1
#
# Hanya nilai rahasia yang diambil dari .env. Nilainya dikirim langsung
# ke cluster: tidak ditampilkan di layar dan tidak ditulis ke file.
# =============================================================
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
if (-not (Test-Path .env)) { throw 'File .env belum ada. Salin dari .env.example lalu isi nilainya.' }

$isi = @{}
foreach ($baris in Get-Content .env) {
    if ($baris -match '^\s*([A-Z_]+)\s*=\s*(.*?)\s*$') { $isi[$Matches[1]] = $Matches[2] }
}

function New-Secret($namespace, $nama, $kunci, $fileNamespace) {
    $data = [ordered]@{}
    foreach ($k in $kunci) {
        if (-not $isi[$k] -or $isi[$k] -like 'ganti-*') { throw "$k di file .env belum diisi." }
        $data[$k] = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($isi[$k]))
    }
    $manifest = [ordered]@{
        apiVersion = 'v1'
        kind       = 'Secret'
        metadata   = @{ name = $nama; namespace = $namespace; labels = @{ 'app.kubernetes.io/part-of' = 'todo' } }
        type       = 'Opaque'
        data       = $data
    } | ConvertTo-Json -Depth 5

    kubectl apply -f $fileNamespace
    if ($LASTEXITCODE -ne 0) { throw 'Cluster tidak bisa dihubungi. Jalankan "minikube start" dulu.' }

    # --server-side: isi Secret tidak ikut disalin ke annotation
    $manifest | kubectl apply --server-side -f -
    if ($LASTEXITCODE -ne 0) { throw "Secret $nama gagal dibuat." }
}

New-Secret todo todo-secret @('DB_PASSWORD', 'DB_ROOT_PASSWORD', 'ADMIN_TOKEN') k8s/namespace.yaml
New-Secret monitoring grafana-secret @('GRAFANA_PASSWORD') monitoring/namespace.yaml
