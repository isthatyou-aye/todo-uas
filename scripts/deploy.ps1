# =============================================================
# deploy.ps1 - memasang versi image tertentu ke cluster lalu memverifikasinya
#
#   powershell -ExecutionPolicy Bypass -File scripts\deploy.ps1 -Tag 2.1.0
#
# Dipanggil oleh pipeline CI/CD, dan bisa juga dijalankan manual.
# Kalau versi baru gagal siap, Deployment dikembalikan ke versi sebelumnya.
# Secret "todo-secret" harus sudah ada (scripts\k8s-secret.ps1).
# =============================================================
param(
    [Parameter(Mandatory)][string]$Tag,
    [string]$Context = 'minikube',
    [string]$Alamat = 'http://127.0.0.1:30080'
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Set-Location (Split-Path $PSScriptRoot -Parent)

function Invoke-Kubectl {
    kubectl --context $Context -n todo @args
    if ($LASTEXITCODE -ne 0) { throw "Perintah gagal: kubectl $args" }
}
$deployment = 'deployment/todo-api', 'deployment/todo-web'

Write-Host "=== 1. Memeriksa cluster ==="
Invoke-Kubectl get secret todo-secret -o name

Write-Host "=== 2. Deploy versi $Tag ==="
# Hanya mengubah salinan file di tempat pipeline bekerja, tidak di-commit
$file = 'k8s/kustomization.yaml'
(Get-Content $file) -replace 'newTag: .*', "newTag: $Tag" | Set-Content $file
Invoke-Kubectl apply -k k8s
Invoke-Kubectl annotate @deployment "kubernetes.io/change-cause=versi $Tag" --overwrite

Write-Host "=== 3. Menunggu rolling update ==="
try {
    foreach ($d in $deployment) { Invoke-Kubectl rollout status $d --timeout=180s }
} catch {
    Write-Host 'Versi baru gagal siap. Mengembalikan versi sebelumnya...'
    Invoke-Kubectl get pods
    foreach ($d in $deployment) { Invoke-Kubectl rollout undo $d }
    foreach ($d in $deployment) { Invoke-Kubectl rollout status $d --timeout=180s }
    throw "Deploy $Tag dibatalkan."
}

Write-Host "=== 4. Verifikasi ==="
Invoke-Kubectl get pods
Invoke-Kubectl get deployment -o 'custom-columns=NAMA:.metadata.name,IMAGE:.spec.template.spec.containers[0].image,SIAP:.status.readyReplicas'

# Lewat jalur yang sama dengan pengguna: halaman web, api, lalu database
$batas = (Get-Date).AddSeconds(60)
while ($true) {
    try {
        $null = Invoke-WebRequest "$Alamat/" -UseBasicParsing -DisableKeepAlive -TimeoutSec 5
        $versi = (Invoke-RestMethod "$Alamat/api/info" -DisableKeepAlive -TimeoutSec 5).appVersion
        $siap = Invoke-RestMethod "$Alamat/api/health/ready" -DisableKeepAlive -TimeoutSec 5
        if ($versi -eq $Tag) { break }
        $masalah = "api masih menjawab dengan versi $versi"
    } catch { $masalah = $_.Exception.Message }
    if ((Get-Date) -gt $batas) { throw "Verifikasi gagal: $masalah" }
    Start-Sleep 2
}
Write-Host "Aplikasi : $Alamat menjawab"
Write-Host "Versi    : $versi"
Write-Host "Database : $($siap.database)"
Write-Host "Deploy $Tag berhasil."
