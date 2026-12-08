import type { Story } from '../../types';

// Every stories/*.ts file exporting `story` joins the feed.
const mods = import.meta.glob<{ story: Story }>(['./*.ts', '!./index.eager.ts', '!./index.ts'], { eager: true });
const ORDER = ['agent-commerce', 'netflix-discover', 'openai-ads', 'anthropic-no-ads', 'exa-pricing', 'uber-av', 'netflix-wbd', 'exa-a16z'];
export const STORIES: Story[] = Object.values(mods)
  .map((m) => m.story)
  .filter(Boolean)
  .sort((a, b) => rank(a.id) - rank(b.id));
function rank(id: string) {
  const i = ORDER.indexOf(id);
  return i < 0 ? 99 : i;
}
