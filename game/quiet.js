// Work that can wait (taking inventory pictures, say) asks here first, so it never costs a frame while the player is playing.
// main.js says when it's a quiet moment: a menu is open, or the game has only just started.
let test = () => true;
export const setQuiet = (fn) => { test = fn; };
export const isQuiet = () => test();
// Runs fn in the next quiet moment, but not before `ms` from now.
export function whenQuiet(fn, ms = 0) {
  setTimeout(() => (isQuiet() ? fn() : whenQuiet(fn, 400)), ms);
}
