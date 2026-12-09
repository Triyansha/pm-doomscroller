// @vitest-environment jsdom
// Task 25: the "Your PDFs" list in the + sheet. Five-step tracker from the job's state, the
// server's step note, Open the story, Try again, and Delete with a confirm step inside the sheet.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { PdfJobList } from '../../prototype/src/components/Sheets';
import type { PdfJobView } from '../../shared/pdf-job';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const HASH = 'cd'.repeat(32);
const view = (o: Partial<PdfJobView> = {}): PdfJobView => ({
  id: 'j1', hash: HASH, title: 'Acme Q3 letter', state: 'queued', note: 'Sent',
  createdAt: '2026-12-08T10:00:00Z', updatedAt: '2026-12-08T10:00:00Z', costUsd: 0, ...o,
});

async function render(node: React.ReactNode) {
  const el = document.body.appendChild(document.createElement('div'));
  await act(async () => createRoot(el).render(node));
  return el;
}
const noop = () => {};
const list = (jobs: PdfJobView[], o: Partial<Parameters<typeof PdfJobList>[0]> = {}) =>
  render(<PdfJobList jobs={jobs} onOpenStory={noop} onRetry={async () => {}} onDelete={async () => {}} {...o} />);
const button = (el: Element, name: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.trim().startsWith(name));
const click = (b: Element | undefined) => act(async () => { (b as HTMLButtonElement).click(); });
const steps = (el: Element) => [...el.querySelectorAll('ol.steps li')].map((li) => `${li.textContent}:${li.className}`);

describe('PdfJobList', () => {
  it('maps the job state onto Sent / Reading / Writing / Checking / Ready and shows the step note', async () => {
    const el = await list([view({ state: 'writing', note: 'Writing your story (this can take a few minutes)' })]);
    expect(steps(el)).toEqual(['Sent:done', 'Reading:done', 'Writing:now', 'Checking:', 'Ready:']);
    expect(el.querySelector('.job-note')!.textContent).toContain('this can take a few minutes');
  });

  it('without a step note, the Writing step still says it can take a few minutes', async () => {
    const el = await list([view({ state: 'writing', note: '' })]);
    expect(el.querySelector('.job-note')!.textContent).toMatch(/few minutes/);
  });

  it('ready: every step done, slide count, and Open the story opens the job story id', async () => {
    const onOpenStory = vi.fn();
    const el = await list([view({ state: 'ready', note: 'Ready in your feed', storyId: 'pdf-cdcdcdcdcd', slides: 25 })], { onOpenStory });
    expect(steps(el).every((s) => s.endsWith(':done'))).toBe(true);
    expect(el.querySelector('.job-note')!.textContent).toContain('25 slides');
    await click(button(el, 'Open the story'));
    expect(onOpenStory).toHaveBeenCalledWith('pdf-cdcdcdcdcd');
  });

  it('failed: shows a plain reason next to Try again, never the raw error', async () => {
    const el = await list([view({ state: 'failed', note: 'Could not make a story', error: 'failed the editorial checks: banned-phrase, no-numbers' })]);
    const actions = el.querySelector('.job-actions')!;
    expect(actions.textContent).toContain("It didn't pass the editorial checks");
    expect(actions.textContent).toContain('Try again');
    expect(el.textContent).not.toMatch(/banned-phrase|failed the editorial checks/);
  });

  it('every action pill is at least 44 px tall and wide (styles.css)', async () => {
    const css = (await import('node:fs')).readFileSync(`${process.cwd()}/prototype/src/styles.css`, 'utf8');
    const rule = css.match(/\.jobs \.pill \{([^}]*)\}/)![1]!;
    expect(rule).toMatch(/min-height:\s*44px/);
    expect(rule).toMatch(/min-width:\s*44px/);
    expect(rule).not.toMatch(/(^|[^-])height:\s*36px/);
  });

  it('failed: Try again retries by hash', async () => {
    const onRetry = vi.fn(async () => {});
    const el = await list([view({ state: 'failed', note: 'Could not make a story', error: 'step error: x' })], { onRetry });
    await click(button(el, 'Try again'));
    expect(onRetry).toHaveBeenCalledWith(HASH);
  });

  it('Delete asks inside the sheet first (no window.confirm); Cancel keeps the PDF', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    const onDelete = vi.fn(async () => {});
    const el = await list([view({ state: 'ready', storyId: 'pdf-x' })], { onDelete });
    await click(button(el, 'Delete'));
    expect(confirm).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();
    expect(el.textContent).toMatch(/Delete this PDF\?/);
    await click(button(el, 'Cancel'));
    expect(el.textContent).not.toMatch(/Delete this PDF\?/);
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('confirming Delete deletes by hash', async () => {
    const onDelete = vi.fn(async () => {});
    const el = await list([view({ state: 'ready', storyId: 'pdf-x' }), view({ id: 'j2', hash: 'ef'.repeat(32), title: 'Other' })], { onDelete });
    await click(button(el.querySelector('.jobs > li')!, 'Delete'));
    await click(button(el.querySelector('.pdf-confirm')!, 'Delete'));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledWith(HASH);
  });

  it('a failed delete says so and keeps the row', async () => {
    const el = await list([view()], { onDelete: async () => { throw new Error('500'); } });
    await click(button(el, 'Delete'));
    await click(button(el.querySelector('.pdf-confirm')!, 'Delete'));
    expect(el.textContent).toMatch(/Couldn't delete/);
    expect(el.querySelectorAll('.jobs > li')).toHaveLength(1);
  });

  it('empty list', async () => {
    const el = await list([]);
    expect(el.textContent).toContain('Nothing sent yet.');
  });
});
