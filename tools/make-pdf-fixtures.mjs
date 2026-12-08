// Generates the PDF intake fixtures in tests/fixtures/pdf/ (Task 23). Deterministic: running it
// twice produces byte-identical files, so the committed binaries can always be re-made and checked.
//   node tools/make-pdf-fixtures.mjs          write the fixtures
//   node tools/make-pdf-fixtures.mjs --check  exit 1 if the committed files differ from a fresh build
//
//  - text.pdf       two pages of real text (pdf-lib, Helvetica) carrying SENTINEL, metadata title set.
//  - scanned.pdf    one image-only page (a generated grey PNG), no text layer: what a scan looks like.
//  - encrypted.pdf  hand-built: pdf-lib cannot encrypt and qpdf is not assumed, so this writes a
//                   minimal PDF with the Standard Security Handler (V1/R2, 40-bit RC4) and a user
//                   password of "secret". Its content stream is genuinely RC4-encrypted; pdf.js
//                   cannot open it without the password (PasswordException).
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { PDFDocument, StandardFonts } from 'pdf-lib';

export const SENTINEL = 'ZEBRA-QUOKKA-7731';
const OUT = new URL('../tests/fixtures/pdf/', import.meta.url);
const FIXED_DATE = new Date('2026-01-15T00:00:00Z');

const PARAGRAPH =
  'Pricing research notes. Usage based pricing lets a customer start small and grow, while seat based pricing ' +
  'is easier to forecast. Teams that moved to hybrid plans kept a platform fee and metered the expensive part. ' +
  `The marker ${SENTINEL} must never appear in a log line.`;

async function textPdf() {
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.setTitle('Pricing Research Fixture');
  doc.setCreationDate(FIXED_DATE);
  doc.setModificationDate(FIXED_DATE);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let p = 0; p < 2; p++) {
    const page = doc.addPage([612, 792]);
    const words = PARAGRAPH.split(' ');
    let line = '';
    let y = 720;
    for (const w of words) {
      if ((line + ' ' + w).length > 80) {
        page.drawText(line, { x: 54, y, size: 11, font });
        y -= 16;
        line = w;
      } else line = line ? `${line} ${w}` : w;
    }
    page.drawText(line, { x: 54, y, size: 11, font });
  }
  return doc.save({ useObjectStreams: false });
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function png(width, height) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // greyscale
  const rows = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(width + 1); // filter byte 0, then pixels
    for (let x = 0; x < width; x++) row[x + 1] = (x * 7 + y * 13) % 256;
    rows.push(row);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function scannedPdf() {
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.setTitle('Scanned Fixture');
  doc.setCreationDate(FIXED_DATE);
  doc.setModificationDate(FIXED_DATE);
  const img = await doc.embedPng(png(32, 32));
  const page = doc.addPage([612, 792]);
  page.drawImage(img, { x: 54, y: 200, width: 504, height: 504 });
  return doc.save({ useObjectStreams: false });
}

// ---- encrypted.pdf: Standard Security Handler, Algorithms 3.2-3.4 of PDF 1.7 (ISO 32000-1 §7.6.3) ----
const PAD = Buffer.from(
  '28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a', 'hex',
);
const md5 = (...parts) => createHash('md5').update(Buffer.concat(parts)).digest();
function rc4(key, data) {
  const s = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 0, j = 0; i < 256; i++) {
    j = (j + s[i] + key[i % key.length]) & 0xff;
    [s[i], s[j]] = [s[j], s[i]];
  }
  const out = Buffer.alloc(data.length);
  for (let n = 0, i = 0, j = 0; n < data.length; n++) {
    i = (i + 1) & 0xff;
    j = (j + s[i]) & 0xff;
    [s[i], s[j]] = [s[j], s[i]];
    out[n] = data[n] ^ s[(s[i] + s[j]) & 0xff];
  }
  return out;
}
const padPw = (pw) => Buffer.concat([Buffer.from(pw, 'latin1'), PAD]).subarray(0, 32);

function encryptedPdf() {
  const userPw = 'secret';
  const ownerPw = 'owner';
  const P = -44; // print + copy allowed; the value does not matter for opening
  const id = md5(Buffer.from('pm-doomscroller encrypted fixture'));
  const O = rc4(md5(padPw(ownerPw)).subarray(0, 5), padPw(userPw));
  const pBytes = Buffer.alloc(4);
  pBytes.writeInt32LE(P);
  const key = md5(padPw(userPw), O, pBytes, id).subarray(0, 5);
  const U = rc4(key, PAD);
  const objKey = (num, gen) =>
    md5(key, Buffer.from([num & 0xff, (num >> 8) & 0xff, (num >> 16) & 0xff, gen & 0xff, (gen >> 8) & 0xff])).subarray(0, 10);

  const content = Buffer.from(`BT /F1 12 Tf 54 720 Td (${PARAGRAPH.slice(0, 120)}) Tj ET`, 'latin1');
  const stream = rc4(objKey(4, 0), content);
  const hex = (b) => `<${b.toString('hex')}>`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    null, // the content stream, written as binary below
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Filter /Standard /V 1 /R 2 /O ${hex(O)} /U ${hex(U)} /P ${P} >>`,
  ];
  const parts = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
  const offsets = [];
  let pos = parts[0].length;
  objs.forEach((body, i) => {
    const num = i + 1;
    const chunk =
      body === null
        ? Buffer.concat([Buffer.from(`${num} 0 obj\n<< /Length ${stream.length} >>\nstream\n`, 'latin1'), stream, Buffer.from('\nendstream\nendobj\n', 'latin1')])
        : Buffer.from(`${num} 0 obj\n${body}\nendobj\n`, 'latin1');
    offsets.push(pos);
    parts.push(chunk);
    pos += chunk.length;
  });
  const xref =
    `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` +
    offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('') +
    `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Encrypt 6 0 R /ID [${hex(id)} ${hex(id)}] >>\nstartxref\n${pos}\n%%EOF\n`;
  parts.push(Buffer.from(xref, 'latin1'));
  return Buffer.concat(parts);
}

const files = {
  'text.pdf': await textPdf(),
  'scanned.pdf': await scannedPdf(),
  'encrypted.pdf': encryptedPdf(),
};
if (process.argv.includes('--check')) {
  let bad = 0;
  for (const [name, bytes] of Object.entries(files)) {
    const cur = readFileSync(new URL(name, OUT));
    if (!cur.equals(Buffer.from(bytes))) {
      console.error(`${name} differs from a fresh build`);
      bad++;
    }
  }
  process.exit(bad ? 1 : 0);
}
mkdirSync(OUT, { recursive: true });
for (const [name, bytes] of Object.entries(files)) {
  writeFileSync(new URL(name, OUT), bytes);
  console.log(`${name}: ${bytes.length} bytes`);
}
