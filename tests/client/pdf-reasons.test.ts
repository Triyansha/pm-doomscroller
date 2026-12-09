// Task 25 fix round 1: plain words for why a PDF job failed, why a PDF was refused, and why a
// send failed. The raw server text never reaches the owner.
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../prototype/src/api';
import { failureReason, rejectionMessage, sendErrorMessage } from '../../prototype/src/pdf-reasons';

describe('failureReason (a failed job, from PdfJobView.error)', () => {
  it.each([
    ['failed the editorial checks: no-numbers-on-reported, banned-phrase', "It didn't pass the editorial checks"],
    ['batch submit failed: 529 overloaded', 'The story writer had a problem'],
    ['batch msgbatch_01 did not finish within 24 h', 'The story writer had a problem'],
    ['possible orphan batch since 2026-12-08T10:00:00Z: a submit started but no batch id was stored; not resubmitting', 'The story writer had a problem'],
    ['writing without a batch', 'The story writer had a problem'],
    ['step error: connection terminated', "Couldn't save the result"],
    ['pdf job 1: database error (timeout)', "Couldn't save the result"],
    ['source deleted', 'The PDF was deleted'],
    ['the PDF has no text', 'Something went wrong'],
    ['', 'Something went wrong'],
    [undefined, 'Something went wrong'],
  ])('%s → %s', (error, want) => {
    expect(failureReason(error)).toBe(want);
  });

  it('never echoes the raw error', () => {
    expect(failureReason('step error: SELECT * FROM items WHERE text = $1')).not.toMatch(/SELECT|step error/);
  });
});

describe('rejectionMessage (a refused PDF, from { rejected })', () => {
  it.each([
    ['over 25 MB', "Couldn't use this PDF: it's over 25 MB."],
    ['password-protected', "Couldn't use this PDF: it's password-protected."],
    ['over 200 pages', "Couldn't use this PDF: it's over 200 pages."],
    ['no text layer', 'This PDF has no readable text (scanned pages need OCR first).'],
    ['not a readable PDF', "Couldn't use this PDF: it isn't a readable PDF."],
    ['file does not match its hash', 'The upload got corrupted. Please send it again.'],
    ['something new', "Couldn't use this PDF: something new."],
  ])('%s → %s', (reason, want) => {
    expect(rejectionMessage(reason)).toBe(want);
  });
});

describe('sendErrorMessage (Send threw)', () => {
  it('401: the browser is locked', () => {
    expect(sendErrorMessage(new ApiError(401, 'This is a private app'))).toMatch(/locked/);
  });
  it('any other server answer: the server could not take it', () => {
    expect(sendErrorMessage(new ApiError(500, 'could not take in the PDF; try again'))).toBe("The server couldn't take it. Try again in a moment.");
    expect(sendErrorMessage(new ApiError(400, 'pathname must be pdf/<sha256>.pdf'))).toBe("The server couldn't take it. Try again in a moment.");
  });
  it('a network or upload failure: check the connection', () => {
    expect(sendErrorMessage(new TypeError('Failed to fetch'))).toMatch(/connection/);
    expect(sendErrorMessage(new Error('BlobError'))).toMatch(/connection/);
  });
});
