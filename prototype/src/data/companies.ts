import type { Company } from '../types';
import { GENERATED } from './companies.generated';

// Built from library/companies/*.md by tools/build-companies.mjs. Logos live in public/logos.
export const COMPANIES: Company[] = GENERATED;
const bySlug = new Map<string, Company>(COMPANIES.map((c) => [c.slug, c]));
export const companyBySlug = (slug: string) => bySlug.get(slug);
