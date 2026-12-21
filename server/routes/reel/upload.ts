// POST /api/reel/audio: the reel voice worker's upload (see server/routes/reel/audio.ts for the contract).
// Its own module because the router expects each route module to export exactly that route's methods.
import { makeReelAudio } from './audio.js';

export const POST = makeReelAudio().POST;
