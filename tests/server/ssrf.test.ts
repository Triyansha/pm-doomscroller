import { describe, expect, it } from 'vitest';
import { isBlockedAddress, safeFetch, SAFE_FETCH_MAX_REDIRECTS, type LookupFn } from '../../server/http';

type Handler = (req: Request) => Response | Promise<Response>;
/** Fake fetcher: routes by exact URL and records every request. Unknown URLs reject like a DNS failure. */
function fakeFetcher(routes: Record<string, Handler>) {
  const requests: { url: string; redirect?: RequestRedirect }[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    requests.push({ url: req.url, redirect: init?.redirect });
    const h = routes[req.url];
    if (!h) throw new TypeError(`fetch failed: ${req.url}`);
    return h(req);
  }) as typeof fetch;
  return { fetcher, requests };
}

/** Fake DNS: a fixed table; unknown names fail like ENOTFOUND. */
const dns =
  (table: Record<string, string[]>): LookupFn =>
  async (host) => {
    const a = table[host];
    if (!a) throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: 'ENOTFOUND' });
    return a.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));
  };

const PUBLIC = '93.184.216.34';
const lookup = dns({
  'public.example.com': [PUBLIC],
  'hop.example.com': [PUBLIC],
  localhost: ['127.0.0.1', '::1'],
  'mixed.example.com': [PUBLIC, '10.1.2.3'],
  'internal.example.com': ['192.168.1.20'],
});
const redirect = (to: string, status = 302) => () => new Response(null, { status, headers: { location: to } });

describe('isBlockedAddress', () => {
  it.each([
    '127.0.0.1', '127.255.0.9', '10.0.0.1', '172.16.0.1', '172.31.255.255', '192.168.0.1', '169.254.169.254',
    '100.64.0.1', '100.127.255.254', '0.0.0.0', '224.0.0.1', '239.255.255.250', '255.255.255.255', '240.0.0.1',
    '::', '::1', 'fc00::1', 'fd12:3456::1', 'fe80::1', 'febf::1', 'ff02::1', '::ffff:127.0.0.1', '::ffff:8.8.8.8',
    '::ffff:7f00:1', '64:ff9b::a00:1', 'not-an-ip',
  ])('blocks %s', (ip) => expect(isBlockedAddress(ip)).toBe(true));

  it.each(['93.184.216.34', '8.8.8.8', '172.32.0.1', '100.128.0.1', '2606:4700::1111', '2a00:1450:4001::200e'])(
    'allows %s',
    (ip) => expect(isBlockedAddress(ip)).toBe(false),
  );
});

describe('safeFetch', () => {
  it('refuses http://169.254.169.254, http://localhost, http://10.0.0.1, and a redirect to 127.0.0.1', async () => {
    const { fetcher, requests } = fakeFetcher({
      'https://public.example.com/go': redirect('http://127.0.0.1/admin'),
      'http://127.0.0.1/admin': () => new Response('secret'),
    });
    await expect(safeFetch('http://169.254.169.254/latest/meta-data/', { fetcher, lookup })).rejects.toThrow(/blocked address/);
    await expect(safeFetch('http://localhost/', { fetcher, lookup })).rejects.toThrow(/blocked address/);
    await expect(safeFetch('http://10.0.0.1/', { fetcher, lookup })).rejects.toThrow(/blocked address/);
    await expect(safeFetch('https://public.example.com/go', { fetcher, lookup })).rejects.toThrow(/blocked address/);
    // Only the public first hop ever went out.
    expect(requests.map((r) => r.url)).toEqual(['https://public.example.com/go']);
  });

  it('refuses IPv6 loopback, ULA, link-local and IPv4-mapped literals, CGNAT, and names resolving to any private address', async () => {
    const { fetcher, requests } = fakeFetcher({});
    for (const u of [
      'http://[::1]/', 'http://[fc00::1]/', 'http://[fe80::1]/', 'http://[::ffff:127.0.0.1]/', 'http://100.64.0.1/',
      'http://0.0.0.0/', 'http://2130706433/', 'http://0x7f.1/', 'https://mixed.example.com/', 'https://internal.example.com/',
    ]) {
      await expect(safeFetch(u, { fetcher, lookup }), u).rejects.toThrow(/blocked address/);
    }
    expect(requests).toHaveLength(0);
  });

  it('accepts http(s) only', async () => {
    const { fetcher } = fakeFetcher({});
    for (const u of ['ftp://public.example.com/x', 'file:///etc/passwd', 'javascript:alert(1)', 'not a url']) {
      await expect(safeFetch(u, { fetcher, lookup }), u).rejects.toThrow(/http\(s\) only|invalid URL/);
    }
  });

  it('follows redirects manually, re-checking each hop, and returns the final response and URL', async () => {
    const { fetcher, requests } = fakeFetcher({
      'https://public.example.com/a': redirect('https://hop.example.com/b', 301),
      'https://hop.example.com/b': redirect('/c', 307),
      'https://hop.example.com/c': () => new Response('<p>done</p>', { headers: { 'content-type': 'text/html', 'x-frame-options': 'DENY' } }),
    });
    const res = await safeFetch('https://public.example.com/a', { fetcher, lookup });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('<p>done</p>');
    expect(res.url).toBe('https://hop.example.com/c');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(requests.map((r) => r.redirect)).toEqual(['manual', 'manual', 'manual']);
  });

  it(`refuses more than ${SAFE_FETCH_MAX_REDIRECTS} redirects`, async () => {
    const routes: Record<string, Handler> = {};
    for (let i = 0; i < 7; i++) routes[`https://public.example.com/${i}`] = redirect(`https://public.example.com/${i + 1}`);
    routes['https://public.example.com/7'] = () => new Response('end');
    const { fetcher } = fakeFetcher(routes);
    await expect(safeFetch('https://public.example.com/0', { fetcher, lookup })).rejects.toThrow(/too many redirects/);

    // Exactly five is fine.
    const ok = fakeFetcher({ ...routes, 'https://public.example.com/5': () => new Response('end') });
    expect(await (await safeFetch('https://public.example.com/0', { fetcher: ok.fetcher, lookup })).text()).toBe('end');
  });

  it('caps the body at 5 MB and times out after 10 s by default', async () => {
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    const { fetcher } = fakeFetcher({
      'https://public.example.com/big': () => new Response(big),
      'https://public.example.com/declared': () => new Response('x', { headers: { 'content-length': String(6 * 1024 * 1024) } }),
      'https://public.example.com/hang': () => new Promise<Response>(() => {}),
    });
    await expect(safeFetch('https://public.example.com/big', { fetcher, lookup })).rejects.toThrow(/larger than/);
    await expect(safeFetch('https://public.example.com/declared', { fetcher, lookup })).rejects.toThrow(/larger than/);
    await expect(safeFetch('https://public.example.com/hang', { fetcher, lookup, timeoutMs: 50 })).rejects.toThrow(/timed out/);
  });

  it('surfaces DNS failures', async () => {
    const { fetcher } = fakeFetcher({});
    await expect(safeFetch('https://nowhere.example.com/', { fetcher, lookup })).rejects.toThrow(/ENOTFOUND/);
  });
});
