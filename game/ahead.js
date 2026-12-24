// Things that take a moment to make (creatures, the maps they find their way with, whole places) are made ahead of time: behind
// the loading screen and on the title screen, a little per frame, so the game never stops to make them during play.
// Give ahead() a job. A big one can be a generator function that yields every so often. Whatever isn't ready by the time it
// is needed must still be made on the spot by its owner, so a job should do nothing if that has already happened.
const jobs = [];
// `later`: long jobs that only save a little, done after all the others.
let first = 0;
export const ahead = (job, later = false) => { if (later) jobs.push(job); else jobs.splice(first++, 0, job); };
export const aheadLeft = () => jobs.length;
const drop = () => { jobs.shift(); first = Math.max(0, first - 1); };
// Does jobs for about `ms` milliseconds. Returns whether there are more.
export function workAhead(ms) {
  const end = performance.now() + ms;
  while (jobs.length && performance.now() < end) {
    const job = jobs[0];
    try {
      if (typeof job === 'function') {
        const r = job();
        if (r && typeof r.next === 'function') jobs[0] = r; else drop();
      } else if (job.next().done) drop();
    } catch (e) { drop(); console.warn('ahead:', e); } // its owner makes it when it's needed
  }
  return jobs.length > 0;
}
