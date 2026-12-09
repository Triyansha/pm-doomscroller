/** Scroll behaviour for programmatic scrolls: smooth, unless the reader asked for reduced motion (WCAG 2.3.3, PRD A2 AC4). */
export const scrollBehavior = (smooth = true): ScrollBehavior =>
  smooth && !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'smooth' : 'auto';
