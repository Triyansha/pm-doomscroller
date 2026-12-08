// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SlideBody } from '../../prototype/src/components/Slides';
import { STORIES } from '../../prototype/src/data/stories/index.eager';

describe('SlideBody fallback', () => {
  it('renders unknown slide kind as text', () => {
    const slide = { id: 'x', kind: 'poll', h: 'Head', p: 'Para' } as any; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(() => render(<SlideBody story={STORIES[0]} slide={slide} index={1} jump={() => {}} />)).not.toThrow();
    expect(screen.getByText('Head')).toBeTruthy();
    expect(screen.getByText('Para')).toBeTruthy();
  });
});
