import themes from './data/hallmark-themes.json';

// Each story wears a Hallmark theme. We map the theme's tokens onto the app's own variable names
// so every component styles itself from `--paper`, `--ink`, `--accent`, etc.
type Tok = Record<string, string>;
const T = themes as Record<string, Tok>;

export function themeStyle(slug: string): Record<string, string> {
  const t = T[slug] || T.lumen;
  const disp = t['--font-display'] || 'system-ui, sans-serif';
  const body = !t['--font-body'] || t['--font-body'].startsWith('var(') ? disp : t['--font-body'];
  const pick = (...k: string[]) => k.map((x) => t[x]).find(Boolean) || '';
  return {
    '--paper': pick('--color-paper'),
    '--paper-2': pick('--color-paper-2', '--color-paper'),
    '--paper-3': pick('--color-paper-3', '--color-paper-2', '--color-paper'),
    '--ink': pick('--color-ink'),
    '--ink-2': pick('--color-ink-2', '--color-ink'),
    '--muted': pick('--color-muted', '--color-ink-2'),
    '--rule': pick('--color-rule'),
    '--rule-2': pick('--color-rule-2', '--color-rule'),
    '--accent': pick('--color-accent'),
    '--accent-2': pick('--color-accent-2', '--color-accent'),
    '--accent-ink': pick('--color-accent-ink', '--color-paper'),
    '--font-display': disp,
    '--font-body': body,
    '--font-mono': t['--font-outlier'] && !t['--font-outlier'].startsWith('var(') ? t['--font-outlier'] : 'ui-monospace, monospace',
    '--radius': pick('--radius-card') || '10px',
    '--display-weight': pick('--display-weight') || '600',
    '--tracking-display': pick('--tracking-display') || '-0.01em',
  };
}
