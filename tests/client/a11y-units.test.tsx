// @vitest-environment jsdom
// Task 33 units: the colour maths behind the contrast gate, the derived accent tokens, the dialog hook
// (focus trap, Esc, focus return) and the reduced-motion scroll behaviour. The browser gates are tools/a11y.mjs.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { spawnSync } from 'node:child_process';
import { contrast, parseColor, readableOn } from '../../tools/color.mjs';
import { themeStyle } from '../../prototype/src/theme';
import { useDialog } from '../../prototype/src/dialog';
import { scrollBehavior } from '../../prototype/src/motion';
import themes from '../../prototype/src/data/hallmark-themes.json';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const c = (v: string) => parseColor(v)!;

describe('colour maths', () => {
  it('black on white is 21:1, same colour is 1:1', () => {
    expect(contrast(c('#000'), c('#fff'))).toBeCloseTo(21, 5);
    expect(contrast(c('#777'), c('#777'))).toBeCloseTo(1, 5);
  });
  it('knows #767676 on white is the 4.54:1 edge', () => {
    expect(contrast(c('#767676'), c('#fff'))).toBeCloseTo(4.54, 2);
  });
  it('reads oklch', () => {
    expect(contrast(c('oklch(0% 0 0)'), c('oklch(100% 0 0)'))).toBeCloseTo(21, 1);
  });
  it('readableOn leaves a passing token alone and darkens a pale one on a light page', () => {
    expect(readableOn('oklch(30% 0.1 30)', ['oklch(97% 0.01 90)'])).toBe('oklch(30% 0.1 30)');
    const out = readableOn('oklch(88% 0.2 120)', ['oklch(98% 0.005 250)', 'oklch(95% 0.006 250)']);
    expect(out).not.toBe('oklch(88% 0.2 120)');
    expect(contrast(c(out), c('oklch(95% 0.006 250)'))).toBeGreaterThanOrEqual(4.5);
  });
  it('readableOn lightens a dark accent on a dark page', () => {
    const out = readableOn('oklch(30% 0.1 250)', ['oklch(14% 0.04 260)']);
    expect(contrast(c(out), c('oklch(14% 0.04 260)'))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('theme accent tokens', () => {
  it('every Hallmark theme gets accent text that reads on both papers', () => {
    for (const slug of Object.keys(themes)) {
      const st = themeStyle(slug);
      const t = (themes as Record<string, Record<string, string>>)[slug]!;
      for (const paper of [t['--color-paper'], t['--color-paper-2'] ?? t['--color-paper']]) {
        for (const k of ['--accent-fg', '--accent-2-fg']) {
          const fg = parseColor(st[k]), bg = parseColor(paper);
          if (fg && bg) expect(contrast(fg, bg), `${slug} ${k}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
});

describe('tools/contrast.mjs', () => {
  it('passes for the shipped themes and the chrome, and for every theme in the pool', () => {
    const a = spawnSync(process.execPath, ['tools/contrast.mjs'], { encoding: 'utf8' });
    expect(a.stdout + a.stderr).toMatch(/0 below threshold/);
    expect(a.status).toBe(0);
    const all = spawnSync(process.execPath, ['tools/contrast.mjs', '--all'], { encoding: 'utf8' });
    expect(all.status).toBe(0);
  });
});

describe('scrollBehavior', () => {
  it('is smooth, and snaps under prefers-reduced-motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    expect(scrollBehavior()).toBe('smooth');
    expect(scrollBehavior(false)).toBe('auto');
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(scrollBehavior()).toBe('auto');
  });
});

describe('useDialog', () => {
  function Dlg({ onEscape }: { onEscape: () => void }) {
    const ref = useRef<HTMLDivElement>(null);
    useDialog(ref, onEscape);
    return (
      <div role="dialog" tabIndex={-1} ref={ref}>
        <button id="first">one</button>
        <button id="last">two</button>
      </div>
    );
  }
  const tab = (shift = false) => act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: shift, bubbles: true, cancelable: true })));
  // jsdom has no layout: say every element is rendered
  const rendered = () => vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
  it('moves focus in, wraps Tab both ways, closes on Esc and puts focus back on the opener', async () => {
    rendered();
    document.body.innerHTML = '<button id="opener">open</button><div id="host"></div>';
    const opener = document.getElementById('opener') as HTMLButtonElement;
    opener.focus();
    const esc = vi.fn();
    const root = createRoot(document.getElementById('host')!);
    await act(async () => root.render(<Dlg onEscape={esc} />));
    expect(document.activeElement?.getAttribute('role')).toBe('dialog');
    await tab(); // from the dialog box itself: first control
    expect(document.activeElement?.id).toBe('first');
    (document.getElementById('last') as HTMLElement).focus();
    await tab(); // past the last: wraps to the first
    expect(document.activeElement?.id).toBe('first');
    await tab(true); // before the first: wraps to the last
    expect(document.activeElement?.id).toBe('last');
    await act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(esc).toHaveBeenCalledTimes(1);
    await act(async () => root.unmount());
    expect(document.activeElement).toBe(opener);
  });
  it('only the top-most of two open dialogs answers Esc', async () => {
    document.body.innerHTML = '<div id="a"></div><div id="b"></div>';
    const lower = vi.fn(), upper = vi.fn();
    await act(async () => createRoot(document.getElementById('a')!).render(<Dlg onEscape={lower} />));
    await act(async () => createRoot(document.getElementById('b')!).render(<Dlg onEscape={upper} />));
    await act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(upper).toHaveBeenCalledTimes(1);
    expect(lower).not.toHaveBeenCalled();
  });
});
