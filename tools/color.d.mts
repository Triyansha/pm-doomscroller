// Types for tools/color.mjs (imported by prototype/src/theme.ts and tests/client).
export type Rgba = [number, number, number, number];
export function oklchToRgb(l: number, c: number, h: number): [number, number, number];
export function parseColor(v: string | undefined): Rgba | null;
export function over(f: Rgba, b: Rgba): Rgba;
export function contrast(fg: Rgba, bg: Rgba): number;
export function readableOn(token: string | undefined, backgrounds: string[], need?: number): string;
export function accentText(t: Record<string, string>): { accentFg: string; accent2Fg: string };
