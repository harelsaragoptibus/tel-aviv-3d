import test from 'node:test';
import assert from 'node:assert/strict';
import { Color } from 'three';
import { beginPreview, previewGeometry } from '../preview-work.mjs';

function gate() {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return {promise, resolve};
}

test('S39 downloads can overlap after the primary tile is queued, before presentation', async () => {
  const metadata = gate(), frame = gate(), events = [];
  const preview = beginPreview(async requested => {
    await metadata.promise; events.push('tile'); requested();
    await frame.promise; events.push('paint');
  }, assert.fail);
  preview.requested.then(() => events.push('plans'));
  preview.ready.then(() => events.push('survey'));
  await Promise.resolve();
  assert.deepEqual(events, []);
  metadata.resolve(); await preview.requested;
  assert.deepEqual(events, ['tile', 'plans']);
  frame.resolve(); await preview.ready;
  assert.deepEqual(events, ['tile', 'plans', 'paint', 'survey']);
});

test('late metadata, missing survey and restart do not leave either gate blocked', async () => {
  const delayed = gate(), events = [];
  const old = beginPreview(async requested => { await delayed.promise; requested(); }, assert.fail, 0);
  old.requested.then(() => events.push('request'));
  old.ready.then(() => events.push('ready'));
  await Promise.all([old.requested,old.ready]);
  const next = beginPreview(async () => { throw Error('offline'); }, e => events.push(e.message));
  await Promise.all([next.requested,next.ready]);
  delayed.resolve(); await Promise.resolve();
  assert.deepEqual(events, ['request','ready','offline']);
});

test('S39 compact buffers preserve survey coordinates, facing, glazing, road widths and label anchors', () => {
  const entry = {buildings:[
    [100,0xffffff,[0,0,40,0,40,40,0,40],[0,1,2,0,2,3]],
    [500,0xf4eee8,[0,0,40,0,40,40,40,40,0,40],[0,1,2,0,2,4]]
  ], roads:[[32, [0,0,0,0,80,0], ['Alley','סמטה']]]};
  const {pos,uv,color,ids,streets}=previewGeometry(entry,4,new Color());
  assert.equal(pos.length/3,20+21+8);
  assert.equal(uv.length/2,pos.length/3);
  assert.equal(color.length/4,pos.length/3);
  assert.equal(ids.length,30+30+12);
  assert.ok(ids.every(i => i < pos.length / 3));
  assert.deepEqual([...pos.subarray(6,9)],[10,10,-10]);
  assert.deepEqual([...uv.subarray(12,14)],[3,3]);
  assert.ok(color[4*4] > color[12*4]); // south vs north
  assert.ok(color[4*4+3]<color[25*4+3]);
  assert.ok(ids instanceof Uint16Array && uv instanceof Int16Array);
  assert.equal(pos[41*3+2],-6); assert.equal(pos[45*3+2],-4);
  assert.deepEqual(streets,[{x:10,y:0,name:['Alley','סמטה'],weight:640}]);
});

test('dense neighbourhoods address past vertex 65535 without wrapping', () => {
  const building=[140,0xcac4b8,[0,0,40,0,40,40,0,40],[0,1,2,0,2,3]];
  const g=previewGeometry({buildings:Array(3277).fill(building),roads:[]},4,new Color());
  assert.ok(g.ids instanceof Uint32Array);
  assert.equal(g.ids.at(-1),g.pos.length/3-1);
  assert.ok(g.ids.at(-1)>65535);
  assert.equal(g.pos.byteLength + g.color.byteLength + g.uv.byteLength,20*g.pos.length/3);
});

test('a stalled manifest cannot hold survey requests until the render timeout', async () => {
  const metadata = gate(), events = [];
  const preview = beginPreview(async requested => {
    await metadata.promise; requested(); events.push('tile');
  }, assert.fail, 1500, 0);
  preview.ready.then(() => events.push('ready'));
  await preview.requested;
  assert.deepEqual(events, []);
  metadata.resolve();
  await preview.ready;
  assert.deepEqual(events, ['tile','ready']);
});
