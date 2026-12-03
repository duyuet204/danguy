# Bật Cloudflare quick-tunnel cho app Sổ tay Đảng ủy.
# Cần: (1) web + API đang chạy (npm run dev), (2) cloudflared đã cài.
# URL tunnel (hàng trycloudflare.com) sẽ in ra console — gửi link đó cho người khác.
# Dừng: nhấn Ctrl+C (tunnel) và tắt web/API (Ctrl+C ở cửa sổ npm run dev).

$ErrorActionPreference = 'Stop'
$exe = "C:\Program Files (x86)\cloudflared\cloudflared.exe"
if (-not (Test-Path $exe)) {
    $exe = "cloudflared"
    Write-Warning "Không tìm thấy cloudflared ở đường cố định — thử lệnh 'cloudflared' trong PATH."
}

# Kiểm tra web đang chạy
try {
    $resp = Invoke-WebRequest -Uri "http://localhost:5173" -TimeoutSec 3 -UseBasicParsing
    Write-Host "Web (5173) đang chạy" -ForegroundColor Green
} catch {
    Write-Error "Web (5173) chưa chạy. Mở cửa sổ khác và chạy: npm run dev (hoặc .\start-app.ps1)"
}

Write-Host "Khởi động Cloudflare quick-tunnel (URL sẽ hiện phía dưới)..." -ForegroundColor Cyan
# - --no-autoupdate: ổn định phiên chạy
# - URL cố định trỏ vào web; /api được proxy bởi Vite về API (4000)
& $exe tunnel --url http://localhost:5173 --no-autoupdate
