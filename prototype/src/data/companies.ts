import type { Company } from '../types';
import { GENERATED } from './companies.generated';

// Built from library/companies/*.md and library/companies/entities.json by tools/build-companies.mjs.
// Logos live in public/logos. A company is also found by its aliases (other slugs stories carry for it,
// e.g. a publisherSlug of sequoia-capital for Sequoia).
export const COMPANIES: Company[] = GENERATED;
const bySlug = new Map<string, Company>(COMPANIES.map((c) => [c.slug, c]));
for (const c of COMPANIES) for (const a of c.aliases ?? []) if (!bySlug.has(a)) bySlug.set(a, c);
export const companyBySlug = (slug: string) => bySlug.get(slug);
