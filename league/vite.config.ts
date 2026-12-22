import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages가 저장소의 /docs 폴더를 그대로 서비스하므로 빌드 결과를 그곳에 둔다.
// base를 상대 경로로 두어 https://<계정>.github.io/<저장소>/ 아래에서도 동작한다.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: '../docs', emptyOutDir: true },
  server: { port: 5174 },
})
