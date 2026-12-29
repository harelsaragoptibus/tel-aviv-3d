// Request the next display callback before doing any simulation or WebGL
// work. Keep only one outstanding request, including across tab switches.
export function followDisplay(draw, host = window) {
  const page = host.document;
  let pending = null;
  function cancel() {
    if (pending !== null) host.cancelAnimationFrame(pending);
    pending = null;
  }
  function schedule() {
    if (page.hidden) cancel();
    else if (pending === null) pending = host.requestAnimationFrame(run);
  }
  function run(stamp) {
    pending = null;
    if (page.hidden) return;
    schedule();
    try {
      draw(stamp);
    } catch (error) {
      stop();
      throw error;
    }
  }
  function stop() {
    page.removeEventListener('visibilitychange', schedule);
    cancel();
  }
  page.addEventListener('visibilitychange', schedule);
  schedule();
  return stop;
}

// Decides how much detail this machine can hold. frame(interval, work) is
// told the milliseconds since the last picture and of its own script, and
// answers with a new level (0 is the best) or nothing. It looks at the
// middle of 40 frames, so one hitch changes nothing. It goes down after two
// slow windows, and tries one level up after a quiet time that doubles
// whenever such a try fails: no swinging between two levels.
export function governor({ levels, target = 1000 / 60, size = 40, level = 0, patience = 5000 }) {
  const gaps = [], works = [], quantile = (list, p) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * p)];
  let goal = target, slow = 0, quiet = 0, wait = patience, tried = Infinity, from = null, skip = 0, middle = 0, busy = 0, sum = 0;
  function change(to) {
    level = Math.max(0, Math.min(levels - 1, to));
    skip = 12; // the first pictures of a level pay for its new targets
    gaps.length = works.length = sum = slow = quiet = 0;
    return level;
  }
  function frame(gap, work = 0) {
    if (!(gap > 0) || gap > 250) return; // a hidden page or a sleeping computer
    tried += gap;
    if (skip) { skip--; return; }
    gaps.push(gap);
    works.push(work);
    sum += gap;
    if (gaps.length < size && !(sum > 700 && gaps.length > 11)) return; // slow pictures are judged sooner
    middle = quantile(gaps, .5);
    busy = quantile(works, .5);
    const late = gaps.filter(g => g > goal * 1.5).length / gaps.length;
    const even = quantile(gaps, .9) - quantile(gaps, .1) < goal * .3;
    const spent = sum;
    gaps.length = works.length = sum = 0;
    if (middle > goal * 1.22 || late > .3) {
      quiet = 0;
      if (++slow < 2 && middle < goal * 2.2) return;
      from ??= { level, middle };
      if (level === levels - 1) {
        // Every level gave nothing, the frames are even and the script is
        // short: the display itself runs at this rate (a phone or laptop
        // that saves its battery). Give the detail back.
        if (level === from.level || middle < from.middle * .93 || !even || busy > middle * .5) return;
        goal = middle;
        const back = from.level;
        from = null;
        return change(back);
      }
      if (tried < 12000) wait = Math.min(120000, wait * 2);
      tried = Infinity;
      return change(level + (middle > goal * 2.1 ? 2 : 1));
    }
    slow = 0;
    if (goal > target && middle < goal * .8) goal = target;
    if (middle > goal * 1.08 || late > .06) { quiet = 0; return; }
    from = null;
    quiet += spent;
    if (tried > 30000 && tried < Infinity) { wait = Math.max(patience, wait / 2); tried = Infinity; }
    if (level && quiet >= wait) { tried = 0; return change(level - 1); }
  }
  return { frame, get level() { return level; }, get wait() { return wait; }, get middle() { return middle; }, get busy() { return busy; }, get goal() { return goal; },
    // Another kind of view costs something else: what failed there may work here.
    moved() { wait = patience; tried = Infinity; } };
}

// On a display faster than the target, draw every second picture evenly
// instead of now one and now two refreshes apart.
export function evenly(draw, least = 10.4) {
  let last = -1e9;
  return stamp => {
    if (stamp - last < least) return false;
    last = stamp;
    draw(stamp);
    return true;
  };
}

// One bad picture must not stop the map for good: a loop that throws is not
// called again. Report it and go on, unless it fails every time.
export function forgiving(draw, most = 30, report = console.error) {
  let failed = 0;
  return stamp => {
    try {
      draw(stamp);
      failed = 0;
    } catch (error) {
      if (++failed > most) throw error;
      report('a picture failed', error);
    }
  };
}
