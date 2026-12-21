// Names of the reel templates, for the title card. Kept apart from the engine so the card never loads three.js.
import type { Cast, World } from '../../../shared/reel';

export const WORLD_LABEL: Record<World, string> = {
  toytown: 'Toy town', neon: 'Neon city', desert: 'Desert town', moon: 'Moon base',
  snow: 'Snow village', paper: 'Paper desk', harbor: 'Harbour', stadium: 'Stadium',
};
export const CAST_LABEL: Record<Cast, string> = { robot: 'Robot and shopper', blob: 'Blob and fox', penguin: 'Penguin and owl', cat: 'Cat and mouse' };
/** The world's sky, so the title card matches the reel it stands for. */
export const WORLD_SKY: Record<World, string> = {
  toytown: '#bfe0ea', neon: '#140c2a', desert: '#f6d6a0', moon: '#05060c', snow: '#d6e6f4', paper: '#f4efe4', harbor: '#a9d4e8', stadium: '#101a30',
};
export const DARK_SKY = new Set<World>(['neon', 'moon', 'stadium']);
