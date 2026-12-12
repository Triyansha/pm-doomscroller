// Types for tools/business-logos.mjs (imported by tests/shared/business-logos.test.ts).
export type InlineLogo = { title: string; path: string };
export function collectLogoSlugs(models: unknown): string[];
export function resolveLogos(slugs: string[], icons: object): { logos: Record<string, InlineLogo>; missing: string[] };
