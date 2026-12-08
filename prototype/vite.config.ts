import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { pdfPipeline } from './server/pdf-pipeline';

// Audit worker (tools/audit-worker.mjs, .github/workflows/audit-worker.yml): `vite preview` with
// AUDIT_API_ORIGIN=<deployed app> proxies /api there, so the ?audit= page fetches its pending story
// same-origin. Unset (CI, local), preview serves only the static build.
const auditApi = process.env.AUDIT_API_ORIGIN;

// https://vite.dev/config/
export default defineConfig({
  preview: auditApi ? { proxy: { '/api': { target: auditApi, changeOrigin: true, secure: true } } } : {},
  plugins: [react(), pdfPipeline()],
  // shared/ (the zod Story contract) lives at the repo root, outside this Vite root.
  server: { watch: { ignored: ['**/.private/**'] }, fs: { allow: ['..'] } },
  resolve: { dedupe: ['zod'] },
});
