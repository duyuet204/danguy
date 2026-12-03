# Chạy app Sổ tay Đảng ủy: dọn các tiến trình cũ trên port 4000/5173/4010,
# sau đó mở cả Face service (4010) + API (4000) + web (5173).
# Ctrl+C để dừng tất cả.
# Cách dùng:  .\start-app.ps1   (từ thư mục gốc d:\danguy)

$ErrorActionPreference = 'SilentlyContinue'

# 1. Dọn các tiến trình cũ đang chiếm port
foreach ($port in 4000, 5173, 4010) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen
    if ($conns) {
        $conns | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
        Write-Host "Đã giải phóng port $port" -ForegroundColor Yellow
    }
}

# 2. Kiểm tra mặt bằng face service (Flask + InsightFace). Thiếu thì hướng dẫn.
$py = Get-Command python -ErrorAction SilentlyContinue
if (-not $py) {
    Write-Warning "Không thấy 'python'. Face service cần Python 3 + insightface."
    Write-Warning "Cài:  python -m pip install flask   (insightface + onnxruntime nên có sẵn)"
}
try {
    python -c "import insightface" 2>$null
    if ($LASTEXITCODE -ne 0) { throw "missing" }
} catch {
    Write-Warning "InsightFace chưa cài. Chạy:  python -m pip install insightface"
}

Write-Host "Khởi động Face service (4010)..." -ForegroundColor Cyan
# Chạy nền, cửa sổ ẩn. Lần đầu có thể tải model buffalo_l (~30MB, vài phút).
$face = Start-Process -WindowStyle Hidden python -ArgumentList "apps/face-service/face_service.py" -PassThru

# Chờ face service sẵn sàng (max ~90s, lần đầu download model)
$faceReady = $false
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 3
    try {
        $h = Invoke-WebRequest -Uri "http://127.0.0.1:4010/health" -TimeoutSec 2 -UseBasicParsing
        if ($h.Content -match '"ready":true') { $faceReady = $true; break }
    } catch { }
}
if ($faceReady) {
    Write-Host "Face service SẴN SÀNG (4010)" -ForegroundColor Green
} else {
    Write-Warning "Face service chưa sẵn sàng (đang nạp model, hoặc chưa tải được buffalo_l). Điểm danh khuôn mặt sẽ chờ; thử lại sau."
}

Write-Host "Khởi động API (4000) + Web (5173)..." -ForegroundColor Cyan
Write-Host "Truy cập: http://localhost:5173" -ForegroundColor Cyan
# Ctrl+C tại đây dừng cả API + web
try {
    npm run dev
} finally {
    # Dọn face service khi thoát
    if ($face -and -not $face.HasExited) {
        Stop-Process -Id $face.Id -Force -ErrorAction SilentlyContinue
        Write-Host "Đã dừng face service" -ForegroundColor Yellow
    }
}
