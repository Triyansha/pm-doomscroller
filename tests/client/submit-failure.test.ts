import { describe, expect, it } from 'vitest';
import { ApiError, submitFailure } from '../../prototype/src/api';

describe('submitFailure (when to queue a link offline)', () => {
  it('queues only on a network failure', () => {
    expect(submitFailure(new TypeError('Failed to fetch'))).toEqual({ offline: true });
    expect(submitFailure(new DOMException('t', 'TimeoutError'))).toEqual({ offline: true });
  });
  it('shows the server answer for 401 and 5xx and does not queue', () => {
    expect(submitFailure(new ApiError(401, 'This is a private app'))).toMatchObject({ offline: false, message: expect.stringMatching(/locked/) });
    expect(submitFailure(new ApiError(502, 'Bad gateway'))).toEqual({ offline: false, message: 'Bad gateway' });
    expect(submitFailure(new ApiError(500, ''))).toMatchObject({ offline: false, message: expect.stringMatching(/500/) });
  });
  it('does not queue an unknown error', () => {
    expect(submitFailure(new Error('boom'))).toMatchObject({ offline: false });
  });
});
