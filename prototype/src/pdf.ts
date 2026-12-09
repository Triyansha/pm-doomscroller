// The PDF tab's preview: the chosen file is read on this device with pdf.js (title, pages, words,
// a text preview) and hashed with SHA-256, the key the upload and the server use (api.ts sendPdf).
// The server re-extracts the text from the stored file; nothing here is trusted by it.
import * as pdfjs from 'pdfjs-dist';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;

export interface PdfDoc {
  hash: string;
  name: string;
  title: string;
  pages: number;
  bytes: number;
  preview: string; // first ~600 characters of extracted text
  pdfDate?: string; // YYYY-MM-DD from the PDF's metadata, if present
  words: number;
}

async function sha256(buf: ArrayBuffer) {
  const h = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function parsePdf(file: File): Promise<PdfDoc & { blob: Blob }> {
  const buf = await file.arrayBuffer();
  const hash = await sha256(buf);
  const doc = await pdfjs.getDocument({ data: buf.slice(0) }).promise;
  const meta = await doc.getMetadata().catch(() => null);
  let text = '';
  for (let i = 1; i <= Math.min(doc.numPages, 200); i++) {
    const page = await doc.getPage(i);
    const c = await page.getTextContent();
    text += c.items.map((it) => ('str' in it ? it.str : '')).join(' ') + '\n';
  }
  const clean = text.replace(/\s+/g, ' ').trim();
  const info = meta?.info as { Title?: string; CreationDate?: string } | undefined;
  const infoTitle = info?.Title;
  const cd = info?.CreationDate?.match(/D:(\d{4})(\d{2})(\d{2})/);
  return {
    hash,
    name: file.name,
    title:
      infoTitle && !/^(document|untitled|microsoft word|presentation|slide|print|title)\b/i.test(infoTitle.trim()) && infoTitle.trim().length > 3
        ? infoTitle.trim()
        : file.name.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    pages: doc.numPages,
    bytes: file.size,
    preview: clean.slice(0, 600),
    pdfDate: cd ? `${cd[1]}-${cd[2]}-${cd[3]}` : undefined,
    words: clean ? clean.split(' ').length : 0,
    blob: new Blob([buf], { type: 'application/pdf' }),
  };
}
