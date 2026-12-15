// Company slugs stories may use as subjects and mentions: the database's source slugs plus every company
// the app has a page for (library/companies/*.md and library/companies/entities.json, written to
// server/generated/company-slugs.json by `npm run build:companies`). Without the second half, a story
// about a company that publishes no feed we read (Rivian, Railway) could only be written with no subject,
// and so with no logo (owner, 2026-12-15).
import KNOWN from '../generated/company-slugs.json' with { type: 'json' };

export const KNOWN_COMPANY_SLUGS: readonly string[] = KNOWN;

/** Source slugs plus the known companies, de-duplicated and sorted. */
export function withKnownCompanies(sourceSlugs: Iterable<string>, known: readonly string[] = KNOWN_COMPANY_SLUGS): string[] {
  return [...new Set([...sourceSlugs, ...known])].sort();
}
