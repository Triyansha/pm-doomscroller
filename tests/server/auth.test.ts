import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { makeUnlock } from '../../server/routes/unlock';
import { ownerCookieValue, requireAudit, requireCron, requireOwner } from '../../server/auth';

const KEY = 'test-owner-key-0123456789';
const cookieFor = (key: string) => createHmac('sha256', key).update('pmds-owner-v1').digest('hex');

beforeEach(() => {
  vi.stubEnv('OWNER_KEY', KEY);
  vi.stubEnv('CRON_SECRET', 'cron-secret');
  vi.stubEnv('AUDIT_SECRET', 'audit-secret');
});
afterEach(() => vi.unstubAllEnvs());

describe('owner key', () => {
  it('cookie value is hex HMAC-SHA256(OWNER_KEY, "pmds-owner-v1")', () => {
    expect(ownerCookieValue(KEY)).toBe(cookieFor(KEY));
  });

  it('requireOwner accepts the right cookie among others', async () => {
    const req = new Request('https://app.test/api/feed', { headers: { cookie: `a=1; pmds_owner=${cookieFor(KEY)}; b=2` } });
    expect(await requireOwner(req)).toEqual({ userId: 'owner' });
  });

  it('requireOwner rejects a missing, forged or wrong-length cookie with 401', async () => {
    for (const cookie of [undefined, `pmds_owner=${cookieFor('other-key')}`, 'pmds_owner=abc', `pmds_owner=${cookieFor(KEY)}0`]) {
      const req = new Request('https://app.test/api/feed', cookie ? { headers: { cookie } } : {});
      const r = await requireOwner(req);
      expect(r).toBeInstanceOf(Response);
      expect((r as Response).status).toBe(401);
    }
  });

  it('the unlock marker cookie alone does not grant access', async () => {
    const req = new Request('https://app.test/api/feed', { headers: { cookie: 'pmds_unlocked=1' } });
    expect(((await requireOwner(req)) as Response).status).toBe(401);
  });

  it('requireOwner rejects everything when OWNER_KEY is unset', async () => {
    vi.stubEnv('OWNER_KEY', '');
    const req = new Request('https://app.test/api/feed', { headers: { cookie: `pmds_owner=${cookieFor('')}` } });
    const r = await requireOwner(req);
    expect(r).toBeInstanceOf(Response);
    expect((r as Response).status).toBe(500);
  });
});

describe('unlock', () => {
  it('unlock with the right key sets an httpOnly Secure cookie and redirects', async () => {
    const sleep = vi.fn(async () => {});
    const res = await makeUnlock({ sleep })(new Request(`https://app.test/api/unlock?key=${KEY}`));
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/');
    const cookies = res.headers.getSetCookie();
    expect(cookies).toHaveLength(2);
    const owner = cookies.find((c) => c.startsWith('pmds_owner='))!;
    expect(owner).toContain(`pmds_owner=${cookieFor(KEY)};`);
    expect(owner).toMatch(/; HttpOnly/i);
    expect(owner).toMatch(/; Secure/i);
    expect(owner).toMatch(/; SameSite=Lax/i);
    expect(owner).toMatch(/; Path=\//);
    expect(owner).toMatch(/Max-Age=31536000/);
    // client-readable marker: same lifetime and scope, but not httpOnly and not the credential
    const marker = cookies.find((c) => c.startsWith('pmds_unlocked='))!;
    expect(marker).toMatch(/^pmds_unlocked=1;/);
    expect(marker).toMatch(/Max-Age=31536000/);
    expect(marker).toMatch(/; Path=\//);
    expect(marker).toMatch(/; Secure/i);
    expect(marker).toMatch(/; SameSite=Lax/i);
    expect(marker).not.toMatch(/HttpOnly/i);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('unlock with a wrong key sets no cookie', async () => {
    const sleep = vi.fn(async () => {});
    const res = await makeUnlock({ sleep })(new Request('https://app.test/api/unlock?key=nope'));
    expect(res.status).toBe(401);
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(sleep).toHaveBeenCalledWith(1000);
  });

  it('unlock without a key sets no cookie', async () => {
    const res = await makeUnlock({ sleep: async () => {} })(new Request('https://app.test/api/unlock'));
    expect(res.status).toBe(401);
    expect(res.headers.get('set-cookie')).toBeNull();
  });
});

describe('bearer secrets', () => {
  const withAuth = (v?: string) => new Request('https://app.test/api/run', v ? { headers: { authorization: v } } : {});

  it('requireCron rejects a wrong secret', () => {
    for (const h of [undefined, 'Bearer wrong', 'cron-secret', 'Bearer audit-secret']) {
      const r = requireCron(withAuth(h));
      expect(r).toBeInstanceOf(Response);
      expect((r as Response).status).toBe(401);
    }
    expect(requireCron(withAuth('Bearer cron-secret'))).toBe(true);
  });

  it('requireCron rejects everything when CRON_SECRET is unset', () => {
    vi.stubEnv('CRON_SECRET', '');
    expect(requireCron(withAuth('Bearer '))).toBeInstanceOf(Response);
  });

  it('requireAudit accepts only AUDIT_SECRET', () => {
    expect(requireAudit(withAuth('Bearer audit-secret'))).toBe(true);
    expect((requireAudit(withAuth('Bearer cron-secret')) as Response).status).toBe(401);
  });
});
