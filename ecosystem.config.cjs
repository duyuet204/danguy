module.exports = {
  apps: [
    {
      name: 'danguy-api',
      script: 'apps/api/dist/index.js',
      cwd: __dirname,
      instances: 1, // SQLite DatabaseSync trong chế độ WAL hoạt động tốt nhất với 1 tiến trình
      autorestart: true,
      watch: false,
      max_memory_restart: '500M',
      env: {
        NODE_ENV: 'production',
        PORT: 4000,
      },
    },
    {
      name: 'danguy-face',
      script: 'apps/face-service/face_service.py',
      interpreter: 'python3',
      cwd: __dirname,
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '800M',
      env: {
        PORT: 4010,
      },
    },
  ],
}
