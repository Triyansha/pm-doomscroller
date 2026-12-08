import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { pdfPipeline } from './server/pdf-pipeline';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), pdfPipeline()],
  // shared/ (the zod Story contract) lives at the repo root, outside this Vite root.
  server: { watch: { ignored: ['**/.private/**'] }, fs: { allow: ['..'] } },
  resolve: { dedupe: ['zod'] },
});
