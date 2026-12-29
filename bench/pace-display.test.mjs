import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPace, LEVELS } from '../pace.mjs';

test('dynamic rendering leaves the display buffer alone and adjusts the actual post targets', () => {
  for (const most of [1, 1.5, 1.75]) {
    const post = { SW:{}, place:{}, sunMaps:{} };
    let calls = 0;
    const pace = createPace({ post, most, low:false, asked:'0', setPixels(){ calls++; } });
    for (const [kind,steps] of Object.entries(LEVELS)) {
      for (const [i,s] of steps.entries()) {
        pace.hold(i,kind);
        assert.equal(post.scale, s.scale);
        assert.ok(Math.abs(post.outputScale*most - Math.max(.85, most*s.pr)) < 1e-6);
      }
    }
    assert.equal(calls,0);
  }
});

test('phones without a post pipeline still adjust the display, respecting the minimum', () => {
  const pixels = [];
  const pace = createPace({ low:true, most:1.5, asked:'0', setPixels:x=>pixels.push(x) });
  pace.hold(0);
  pace.hold(2);
  pace.hold(5);
  assert.deepEqual(pixels,[1.5,1.2,.8]);
});
