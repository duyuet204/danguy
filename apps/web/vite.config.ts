import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    // Cloudflare quick-tunnel có URL trycloudflare.com ngẫu nhiên mỗi lần chạy,
    // nên cho phép mọi host (dev server nội bộ; mọi /api vẫn cần JWT).
    allowedHosts: true,
    // Proxy API -> backend: mọi request /api/* được chuyển về localhost:4000.
    // Cho phép chia sẻ qua Cloudflare tunnel / IP LAN với MỘT link duy nhất
    // (same-origin, không cần CORS), và camera nhận diện hoạt động trên HTTPS.
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
})
