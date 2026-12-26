import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { followDisplay } from '../frame-pacing.mjs';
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
