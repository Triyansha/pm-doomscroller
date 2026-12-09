// Plain words for the PDF tab (Task 25). The server's job errors and rejection reasons are written
// for logs (shared/pdf-job.ts `error`, server/pdf/intake.ts REJECT); the owner sees these instead.
import { ApiError } from './api';

/** Why a PDF job failed, from PdfJobView.error. Never returns the raw error. */
export function failureReason(error?: string | null): string {
  const e = (error ?? '').toLowerCase();
  if (!e) return 'Something went wrong';
  if (e.includes('source deleted')) return 'The PDF was deleted';
  if (e.includes('editorial checks')) return "It didn't pass the editorial checks";
  if (/\bbatch\b/.test(e)) return 'The story writer had a problem';
  if (e.startsWith('step error') || e.includes('database error')) return "Couldn't save the result";
  return 'Something went wrong';
}

const REFUSED: Record<string, string> = {
  'no text layer': 'This PDF has no readable text (scanned pages need OCR first).',
  'file does not match its hash': 'The upload got corrupted. Please send it again.',
  'not a readable PDF': "Couldn't use this PDF: it isn't a readable PDF.",
};

/** Why the server refused a PDF ({ rejected: reason }), as a sentence. */
export function rejectionMessage(reason: string): string {
  const r = reason.trim();
  if (REFUSED[r]) return REFUSED[r];
  if (/^(over |password-protected)/.test(r)) return `Couldn't use this PDF: it's ${r}.`;
  return `Couldn't use this PDF: ${r.replace(/\.$/, '')}.`;
}

/** What to say when Send threw: a server answer (ApiError) or a network/upload failure. */
export function sendErrorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    return e.status === 401 ? 'This browser is locked. Open your unlock link again, then retry.' : "The server couldn't take it. Try again in a moment.";
  }
  return "Couldn't send that PDF. Check your connection and try again.";
}
