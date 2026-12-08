// Private PDF intake (prototype): parsed on this device with pdf.js, stored in IndexedDB, deduped by SHA-256.
// SIMULATED: nothing is uploaded. The full build stores the file privately and ingests its text in the next run.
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
  text: string; // full extracted text (sent to the story writer)
  pdfDate?: string; // YYYY-MM-DD from the PDF's metadata, if present
  words: number;
  at: string;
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
    text: text.slice(0, 400000),
    pdfDate: cd ? `${cd[1]}-${cd[2]}-${cd[3]}` : undefined,
    words: clean ? clean.split(' ').length : 0,
    at: new Date().toISOString(),
    blob: new Blob([buf], { type: 'application/pdf' }),
  };
}

// ---- IndexedDB (localStorage is too small for files) ----
const DB = 'pmds-files';
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pdfs', { keyPath: 'hash' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
export async function savePdf(d: PdfDoc & { blob: Blob }): Promise<'saved' | 'duplicate'> {
  const db = await open();
  const existing = await new Promise((res) => {
    const g = db.transaction('pdfs').objectStore('pdfs').get(d.hash);
    g.onsuccess = () => res(g.result);
    g.onerror = () => res(null);
  });
  if (existing) return 'duplicate';
  await new Promise<void>((res, rej) => {
    const t = db.transaction('pdfs', 'readwrite');
    t.objectStore('pdfs').put(d);
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
  return 'saved';
}
export async function listPdfs(): Promise<(PdfDoc & { blob: Blob })[]> {
  try {
    const db = await open();
    return await new Promise((res) => {
      const g = db.transaction('pdfs').objectStore('pdfs').getAll();
      g.onsuccess = () => res((g.result || []).sort((a, b) => b.at.localeCompare(a.at)));
      g.onerror = () => res([]);
    });
  } catch {
    return [];
  }
}
