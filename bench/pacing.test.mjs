import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { followDisplay, governor, evenly, forgiving } from '../frame-pacing.mjs';
import { cadence } from './cadence.mjs';

function display() {
  const listeners = new Set(), callbacks = new Map();
  let id = 0;
  return {
    callbacks, listeners,
    document: {
      hidden:false,
      addEventListener(name, fn) { assert.equal(name,'visibilitychange'); listeners.add(fn); },
      removeEventListener(name, fn) { listeners.delete(fn); },
    },
    requestAnimationFrame(fn) { callbacks.set(id,fn); return id++; },
    cancelAnimationFrame(key) { callbacks.delete(key); },
    step(t) {
      const batch = [...callbacks.values()];
      callbacks.clear();
      for (const fn of batch) fn(t);
    },
    hide(hidden) { this.document.hidden = hidden; for (const fn of listeners) fn(); },
  };
}

test('one pending frame before each draw, no hidden work or timer catch-up', () => {
  const host = display(), seen = [];
  const stop = followDisplay(t => {
    assert.equal(host.callbacks.size,1);
    seen.push(t);
  },host);
  host.hide(true);
  assert.equal(host.callbacks.size,0);
  host.hide(false);
  host.hide(false);
  for (const t of [10,18,26,59,76]) host.step(t);
  host.hide(true);
  host.step(97);
  host.hide(false);
  host.step(2100);
  stop();
  host.hide(false);
  host.step(2200);
  assert.deepEqual(seen,[10,18,26,59,76,2100]);
  assert.equal(host.listeners.size,0);
  assert.equal(host.callbacks.size,0);
});

test('a failed draw cancels its successor and preserves the exception', () => {
  const host = display();
  followDisplay(()=>{ throw new Error('failed draw'); },host);
  assert.throws(()=>host.step(10),/failed draw/);
  assert.equal(host.callbacks.size,0);
  assert.equal(host.listeners.size,0);
});

test('browser timestamps, actual entries and short-work gaps stay distinct', () => {
  const p = cadence();
  p.frame(1);
  p.frame(18,34,10);
  p.frame(51,17,15);
  p.frame(68,16,8);
  p.frame(118,50,40);
  const s = p.stats;
  assert.deepEqual([s.rafFast,s.raf30,s.rafOther],[2,1,1]);
  assert.deepEqual([s.entryFast,s.entry30,s.fastStreak],[2,1,2]);
  assert.deepEqual([s.shortWork,s.shortThenLate],[2,1]);
});

test('calibration measures unloaded 30 and 60 Hz and discards background time', async () => {
  for (const hz of [30,60]) {
    const host = display();
    const p = runInNewContext('('+cadence.toString()+')()', {
      document:host.document, requestAnimationFrame:host.requestAnimationFrame,
    });
    const done = p.calibrate();
    for (let i=0;i<40;i++) host.step(i*17);
    host.hide(true);
    host.step(800);
    host.hide(false);
    for (let i=0;i<=2*hz;i++) host.step(8000+i*1000/hz);
    await done;
    assert.equal(host.callbacks.size,0);
    assert.equal(host.listeners.size,0);
    const s = p.stats;
    assert.equal(Math.round(s.idleFrames*1000/s.idleMs),hz);
    assert.equal(hz===30?s.idle30:s.idleFast,s.idleFrames);
  }
});

function machine(g, cost) { // a display of 60 pictures a second and a machine whose cost depends on the level
  let t = 0, seen = [];
  return { get seen() { return seen; }, run(seconds, work = 4) {
    for (const end = t + seconds * 1000; t < end;) {
      const gap = Math.max(1, Math.ceil(cost(g.level, t) / (1000 / 60) - .001)) * 1000 / 60;
      t += gap;
      const to = g.frame(gap, work);
      if (to !== undefined) seen.push(to);
    }
    return g.level;
  } };
}

test('a fast machine keeps everything, one hitch or a hidden page changes nothing', () => {
  const g = governor({ levels:7 }), m = machine(g, () => 9);
  m.run(5);
  g.frame(180, 160);
  g.frame(90000, 4);
  m.run(5);
  assert.deepEqual(m.seen, []);
});

test('a slow machine goes down just far enough and does not swing', () => {
  const g = governor({ levels:7 }), m = machine(g, level => 24 - level * 3);
  assert.equal(m.run(20), 3);
  const first = m.seen.length;
  m.run(300);
  assert.equal(g.level, 3);
  assert.ok(m.seen.length - first <= 14, 'tries up: ' + (m.seen.length - first)); // each failed try doubles the wait
});

test('detail returns when the load goes away, and another view is tried afresh', () => {
  let load = 30;
  const g = governor({ levels:7 }), m = machine(g, level => load - level * 3);
  m.run(20);
  assert.ok(g.level >= 4);
  load = 10;
  g.moved();
  m.run(70);
  assert.equal(g.level, 0);
});

test('a display that itself runs at 30 keeps its detail', () => {
  const g = governor({ levels:7 }), m = machine(g, () => 33);
  m.run(60);
  assert.equal(g.level, 0);
  assert.ok(g.goal > 30);
});

test('a display of 120 draws every second picture, one of 60 every picture', () => {
  for (const [hz, want] of [[120, 60], [60, 60], [90, 90], [144, 72]]) {
    let n = 0;
    const draw = evenly(() => n++);
    for (let i = 0; i < hz; i++) draw(i * 1000 / hz);
    assert.ok(Math.abs(n - want) <= 1, hz + ' ' + n);
  }
});

test('one bad picture does not stop the map, a broken map does stop', () => {
  let n = 0, said = 0;
  const once = forgiving(() => { if (++n === 3) throw Error('late model'); }, 5, () => said++);
  for (let i = 0; i < 10; i++) once(i);
  assert.equal(n, 10);
  assert.equal(said, 1);
  const never = forgiving(() => { throw Error('lost card'); }, 5, () => {});
  for (let i = 0; i < 5; i++) never(i);
  assert.throws(() => never(6), /lost card/);
});
