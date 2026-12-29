// Things made on demand, in turns. A layer that follows the viewer meets a
// whole ring of new houses at once; made in one go they hold up a picture.
// limited(make) makes what a call has time for and answers the rest with
// the stand-in; left() tells that something is still missing.
export function turns() {
  let until = Infinity, short = false, depth = 0;
  return {
    // cached: what is there already costs nothing; inside one thing its parts are made whole
    limited(cached, make, standIn) {
      return key => {
        const had = cached.get(key);
        if (had) return had;
        if (!depth && performance.now() > until) { short = true; return standIn(); }
        depth++;
        try { return make(key); } finally { depth--; }
      };
    },
    // One visit of the layer: work() with ms to spend. True when all is there.
    visit(ms, work) {
      until = performance.now() + ms;
      short = false;
      try { work(); } finally { until = Infinity; }
      return !short;
    },
  };
}
