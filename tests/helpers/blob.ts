import type { BlobStore } from '../../server/pdf/intake';

/** In-memory BlobStore for tests: never touches Vercel Blob. `files` is inspectable. */
export function memoryBlobStore(): BlobStore & { files: Map<string, Uint8Array>; deleted: string[] } {
  const files = new Map<string, Uint8Array>();
  const deleted: string[] = [];
  return {
    files,
    deleted,
    /** Models Vercel Blob with allowOverwrite: false: an existing pathname keeps its bytes. */
    async put(pathname, body) {
      if (files.has(pathname)) return { existed: true };
      files.set(pathname, new Uint8Array(body));
      return { existed: false };
    },
    async head(pathname) {
      const f = files.get(pathname);
      return f ? { size: f.byteLength, contentType: 'application/pdf' } : null;
    },
    async get(pathname) {
      const f = files.get(pathname);
      if (!f) return null;
      return {
        size: f.byteLength,
        contentType: 'application/pdf',
        stream: new ReadableStream<Uint8Array>({
          start(c) {
            c.enqueue(f);
            c.close();
          },
        }),
      };
    },
    async del(pathname) {
      deleted.push(pathname);
      files.delete(pathname);
    },
  };
}
