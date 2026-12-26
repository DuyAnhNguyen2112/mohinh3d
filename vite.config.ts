import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // Đường dẫn tương đối: chạy được ở /mohinh3d/ trên GitHub Pages và ở mọi nơi khác.
  base: './',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 950 },
})
