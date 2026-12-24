import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  // İşlem anında yüklenen kütüphaneler ilk kullanımda sayfayı yeniletmesin.
  optimizeDeps: { include: ['@cantoo/pdf-lib', '@embedpdf/core', '@embedpdf/core-geometry', '@embedpdf/engine', '@embedpdf/engine-core', '@embedpdf/engine-core/runtime', '@embedpdf/react/anchored', '@embedpdf/react/annotation', '@embedpdf/react/form', '@embedpdf/react/history', '@embedpdf/react/interaction', '@embedpdf/react/link', '@embedpdf/react/measurement', '@embedpdf/react/outline', '@embedpdf/react/page-edit', '@embedpdf/react/page-view', '@embedpdf/react/redaction', '@embedpdf/react/render', '@embedpdf/react/runtime', '@embedpdf/react/search', '@embedpdf/react/selection', '@embedpdf/react/stage', '@embedpdf/react/stamp', '@pdf-lib/fontkit', 'docx', 'fflate'] },
  server: { port: +(process.env.PAFTA_PORT ?? 1427), strictPort: true, watch: { ignored: ['**/src-tauri/**', '**/test/**'] } },
  build: { target: 'es2023', chunkSizeWarningLimit: 4000 },
});
