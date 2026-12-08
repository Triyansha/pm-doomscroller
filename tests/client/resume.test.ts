import { describe, expect, it } from 'vitest';
import { shouldApplyRemotePosition } from '../../prototype/src/resume';

const A = { story: 'a', slide: 2 };

describe('shouldApplyRemotePosition', () => {
  it('jumps to the server position when the user has not moved and it differs from the resumed one', () => {
    expect(shouldApplyRemotePosition({ userMoved: false, resumed: A, remote: { story: 'b', slide: 0 } })).toBe(true);
    expect(shouldApplyRemotePosition({ userMoved: false, resumed: A, remote: { story: 'a', slide: 5 } })).toBe(true);
    expect(shouldApplyRemotePosition({ userMoved: false, resumed: null, remote: A })).toBe(true);
  });

  it('never moves the feed under a user who has started reading', () => {
    expect(shouldApplyRemotePosition({ userMoved: true, resumed: A, remote: { story: 'b', slide: 0 } })).toBe(false);
  });

  it('does nothing when the server has no position or the same one', () => {
    expect(shouldApplyRemotePosition({ userMoved: false, resumed: A, remote: null })).toBe(false);
    expect(shouldApplyRemotePosition({ userMoved: false, resumed: A, remote: { ...A } })).toBe(false);
  });
});
