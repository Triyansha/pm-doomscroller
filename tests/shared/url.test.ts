import { describe, expect, it } from 'vitest';
import { normalizeUrl, registrableDomain } from '../../shared/url';

describe('normalizeUrl', () => {
  it('normalizeUrl strips utm_, fbclid, gclid, mc_, ref, www, fragment and trailing slash', () => {
    expect(
      normalizeUrl('http://WWW.Example.com/post/?utm_source=x&utm_medium=y&fbclid=1&gclid=2&mc_cid=3&mc_eid=4&ref=hn&id=7#top'),
    ).toBe('https://example.com/post/?id=7');
    expect(normalizeUrl('https://www.example.com/a/b/#section')).toBe('https://example.com/a/b');
    expect(normalizeUrl('  https://example.com/?ref=twitter  ')).toBe('https://example.com');
  });

  it('normalizeUrl rejects ftp: and javascript:', () => {
    expect(normalizeUrl('ftp://example.com/file.txt')).toBeNull();
    expect(normalizeUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeUrl('not a url')).toBeNull();
  });
});

describe('registrableDomain', () => {
  it('maps a host to its registrable domain via the public suffix list', () => {
    expect(registrableDomain('https://blog.example.co.uk/post')).toBe('example.co.uk');
    expect(registrableDomain('https://www.lennysnewsletter.com/p/x')).toBe('lennysnewsletter.com');
    expect(registrableDomain('https://engineering.atspotify.com/')).toBe('atspotify.com');
  });

  it('falls back to the host for hosts with no public suffix, and "" for junk', () => {
    expect(registrableDomain('http://localhost:3000/x')).toBe('localhost');
    expect(registrableDomain('nope')).toBe('');
  });
});
