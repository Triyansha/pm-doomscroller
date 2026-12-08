// The PDF upload client contract (Task 23 server, Task 25 client).
//
// Flow: hash the file (SHA-256) → upload(`pdf/<hash>.pdf`, file, { access: 'private',
// handleUploadUrl: '/api/pdf' }) → POST /api/pdf { hash, name, pdfDate? }.
//
// The token request (the first leg of upload()) answers 409 { error: 'already stored', code }
// when the file must not be uploaded again. On EITHER code the client skips the upload and goes
// straight to the metadata POST, which either returns { duplicate } (code 'known') or ingests the
// blob that is already there after re-hashing it (code 'blob_exists': a previous upload whose
// metadata POST never happened, e.g. the tab closed). A blob whose bytes don't match the hash
// is rejected and cleared by that POST, so the next attempt uploads afresh.

export const PDF_UPLOAD_CONFLICT = {
  /** An item for this hash is stored, or a job for it is in flight. */
  known: 'known',
  /** A blob is stored at pdf/<hash>.pdf but nothing was registered for it yet. */
  blobExists: 'blob_exists',
} as const;
export type PdfUploadConflictCode = (typeof PDF_UPLOAD_CONFLICT)[keyof typeof PDF_UPLOAD_CONFLICT];

/** Body of the 409 the token request returns. */
export interface PdfUploadConflict {
  error: 'already stored';
  code: PdfUploadConflictCode;
}
