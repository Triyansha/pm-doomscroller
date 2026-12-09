// Colour maths shared by tools/contrast.mjs (the CI gate) and prototype/src/theme.ts (the app), so the
// gate judges exactly what the app computes. oklch / #hex -> sRGB, WCAG 2.2 relative luminance and contrast.
const lin2srgb = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const clamp = (v) => Math.min(1, Math.max(0, v));

/** oklch -> [r,g,b] in 0..1 (clipped to sRGB). */
export function oklchToRgb(l, c, h) {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_, -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_, -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_].map((x) => clamp(lin2srgb(Math.max(0, x))));
}

/** A plain `oklch(L% C H [/ a])` or `#rgb[rrggbb]` -> [r,g,b,alpha] (0..1), else null (var(), color-mix(), ...). */
export function parseColor(v) {
  v = String(v ?? '').trim();
  let m = v.match(/^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+)(%?))?\s*\)$/);
  if (m) return [...oklchToRgb(m[2] ? +m[1] / 100 : +m[1], +m[3], +m[4]), m[5] === undefined ? 1 : m[6] ? +m[5] / 100 : +m[5]];
  m = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (m) {
    const h = m[1].length === 3 ? [...m[1]].map((x) => x + x).join('') : m[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).concat(1);
  }
  return null;
}

/** Composite a translucent colour over an opaque one. */
export const over = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3])).concat(1);
const chan = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (c) => 0.2126 * chan(c[0]) + 0.7152 * chan(c[1]) + 0.0722 * chan(c[2]);

/** WCAG contrast ratio of two colours ([r,g,b,a]); a translucent foreground or background is composited over white. */
export function contrast(fg, bg) {
  const back = bg[3] < 1 ? over(bg, [1, 1, 1, 1]) : bg;
  const front = fg[3] < 1 ? over(fg, back) : fg;
  const x = lum(front), y = lum(back);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/**
 * A text/mark colour for a theme accent: the token itself when it already reaches `need` on every
 * background, otherwise the same hue and chroma with the lightness stepped away from the backgrounds
 * until it does (a vivid fill colour such as lime or amber stays itself as a fill; only its use as
 * text or a mark darkens on a light page, or lightens on a dark one). Unparseable tokens come back as is.
 */
export function readableOn(token, backgrounds, need = 4.5) {
  const m = String(token ?? '').trim().match(/^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)\s*\)$/);
  const bgs = backgrounds.map(parseColor);
  if (!m || bgs.some((b) => !b)) return token;
  const ok = (l) => bgs.every((b) => contrast(oklchToRgb(l, +m[3], +m[4]).concat(1), b) >= need);
  let l = m[2] ? +m[1] / 100 : +m[1];
  if (ok(l)) return token;
  const worst = (rgb) => Math.min(...bgs.map((b) => contrast(rgb.concat(1), b)));
  const step = worst([0, 0, 0]) >= worst([1, 1, 1]) ? -0.005 : 0.005; // darken on a light page, lighten on a dark one
  for (let i = 0; i < 200 && l > 0 && l < 1; i++) {
    l += step;
    if (ok(l)) return `oklch(${Math.round(l * 1000) / 10}% ${m[3]} ${m[4]})`;
  }
  return token;
}

/**
 * The accents as text and marks for one Hallmark theme (raw `--color-*` tokens): `accentFg` and
 * `accent2Fg` reach 4.5:1 on both paper surfaces. The fills (`--accent`, `--accent-2`) are untouched.
 */
export function accentText(t) {
  const pick = (...k) => k.map((x) => t[x]).find(Boolean) || '';
  const papers = [pick('--color-paper'), pick('--color-paper-2', '--color-paper')];
  const accent = pick('--color-accent');
  return { accentFg: readableOn(accent, papers), accent2Fg: readableOn(pick('--color-accent-2', '--color-accent'), papers) };
}
