// The fetch user agent: honest, names the app and a contact URL (EP §2.4). Its own module so
// pure helpers can use it without importing the fetch step.
export const FEED_UA = 'PMDoomscroller/1.0 (+https://github.com/Triyansha/pm-doomscroller)';
/** Our product token in robots.txt groups. `*` groups apply when no group names it. */
export const ROBOTS_UA_TOKEN = 'PMDoomscroller';
