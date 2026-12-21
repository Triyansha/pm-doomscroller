// A reel script that passes checkReel against tests/fixtures/stories/valid.json (Acme checkout): every
// number it states (10, 20, 50, 70, 90, 2026) appears in that story.
import type { ReelScript } from '../../shared/reel';

export const goodScript = (): ReelScript => ({
  title: 'Acme rebuilt checkout from scratch',
  sides: { left: 'Old checkout', right: 'New checkout' },
  brand: { right: '#2f5fd0' },
  sticker: 'Would you rebuild or patch?',
  poll: { a: 'Rebuild it', b: 'Patch it' },
  lines: [
    { text: 'Acme threw away its checkout and started again from a blank page.', show: { beat: 'hero', pose: 'shock' } },
    { text: 'The old flow had grown slowly, one small fix after another, for years.', show: { beat: 'left', block: true } },
    { text: 'Shoppers gave up halfway, and the team could see it happening every single day.', show: { beat: 'chart', shape: 'down', label: 'finished orders' } },
    { text: 'So the team listed what a buyer really needs at the very end.', show: { beat: 'list', items: ['a price', 'a button', 'a receipt'] } },
    { text: 'They cut the steps from 10 down to 4.', show: { beat: 'bars', items: [['before', '10 steps', 1], ['after', '4 steps', 0.4]] } },
    { text: 'The new checkout opened its doors to everyone in 2026.', show: { beat: 'right', open: true } },
    { text: 'Here is the number the team watched most closely after launch.', show: { beat: 'big', value: '90%', label: 'finish the order' } },
    { text: 'Lots of buyers finished their order on the very first try.', show: { beat: 'swarm' } },
    { text: 'Old habits and new habits now sit side by side in the data.', show: { beat: 'twin', a: 'old: 50% finish', b: 'new: 70% finish' } },
    { text: 'The team was happy, but they kept a close eye on the slower buyers.', show: { beat: 'hero', pose: 'happy' } },
    { text: 'A rebuild costs more up front than one more patch, and it takes longer.', show: { beat: 'hero', pose: 'think' } },
    { text: 'Our read: when every fix adds friction, a clean start can be the cheaper path.', show: { beat: 'wide' } },
    { text: 'Would you rebuild your checkout, or keep patching it?', show: { beat: 'end' } },
  ],
});
