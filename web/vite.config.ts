/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { host: true }, // 同一個 Wi-Fi 的手機、iOS 模擬器都能開
  test: { environment: 'node' },
})
