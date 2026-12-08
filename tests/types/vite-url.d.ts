// Vite `?url` imports (prototype/src/pdf.ts) for the server tsconfig, which type-checks the client
// tests that render prototype components. Vite/vitest resolve them at runtime.
declare module '*?url' {
  const src: string;
  export default src;
}
