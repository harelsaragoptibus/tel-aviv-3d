import test from 'node:test';
import assert from 'node:assert/strict';
import { searchQuery, searchInput, addressHits, addressBook, norm, englishStreet, placeDistance, viewDistance, PLACES, goodView } from '../find.js';

// Include number-prefix collisions before the real address in survey order.
const data = {
  addrStreets: ['רוטשילד', 'דיזנגוף', 'איכילוב', 'ויצמן', 'שדרות בן גוריון'],
  streetEnByHe: { 'רוטשילד': 'Rothshild', 'דיזנגוף': 'Meir Dizengoff', 'ויצמן': 'Weizman', 'שדרות בן גוריון': 'Ben Gurion Boulevard' },
  addrPts: [[1,2,0,'100'], [3,4,0,'10א'], [-2198,-2749,0,'10'], [4,5,1,'100'], [5,6,1,'10'], [6,7,2,'1'], [7,8,3,'6'], [8,9,4,'7']]
};
const book = addressBook(data);
function address(q) {
  const out = [];
  addressHits(book, searchQuery(q), out);
  return out[0]?.[1];
}

test('S14 address aliases agree in both languages including house-first order', () => {
  for (const s of ['שדרות רוטשילד 10', "שד' רוטשילד 10", 'רוטשילד 10', '10 שד׳ רוטשילד', '10 Rothschild Blvd', 'Rothshild 10', 'Rothschild Boulevard 10']) {
    const e = address(s);
    assert.deepEqual(e.p, [-2198,-2749], s);
    assert.equal(e.en, 'Rothschild 10');
  }
  assert.equal(data.streetEnByHe['רוטשילד'], 'Rothshild');
  assert.equal(englishStreet('שדרות רוטשילד', 'Rothshild Boulevard'), 'Rothschild Boulevard');
  assert.equal(address('רוטשילד 10א').he, 'רוטשילד 10א');
  assert.equal(address('Dizengoff 10').en, 'Meir Dizengoff 10');
  assert.equal(address('10 dizengoff').en, 'Meir Dizengoff 10');
  assert.equal(address('1 Ichilov').en, 'Ichilov 1');
  assert.equal(address('6 Weizmann Street').en, 'Weizman 6');
  assert.equal(address('בן גוריון 7').en, 'Ben Gurion Boulevard 7');
  assert.equal(address('חיפוש ללא תוצאות'), undefined);
});

test('live trains, stop codes, prefix, whole-name and substring scores stay distinct', () => {
  assert.equal(searchQuery('....'), null);
  assert.equal(searchQuery('21206').score('21206','stop'), 100);
  assert.equal(searchQuery('stop 21206').score('21206','stop'), 100);
  assert.equal(searchQuery('stop 21206').score('21206','line'), 0);
  assert.equal(searchQuery('tra isr').score('train israel','line'), 60);
  assert.equal(searchQuery('הַבִּימָה').score(norm('הבימה'),'place'), 100);
  assert.equal(searchQuery('chid').score('orchid','place'), 35);
  assert.equal(searchQuery('דיזנגוף').score(norm('כיכר דיזנגוף'),'place'), 60);
});

test('Enter or arrow before the next frame flushes just the most recent query and blur cancels it', () => {
  let q = '21206', shown = 'old', id = 0, runs = 0;
  const frames = new Map();
  const input = searchInput(() => { shown = q; ++runs; }, () => { shown = ''; },
    fn => { frames.set(++id, fn); return id; }, n => frames.delete(n));
  input.queue();
  q = 'שדרות רוטשילד 10';
  input.queue();
  assert.equal(frames.size, 1);
  assert.equal(shown, '');
  input.flush();
  input.flush();
  assert.equal(shown, q);
  assert.equal(runs, 1);
  assert.equal(frames.size, 0);
  input.queue(); input.stop();
  assert.equal(frames.size, 0);
  assert.equal(shown, '');
});

test('S13 roof fits below the search bar and the eye avoids adjacent buildings', () => {
  const b = { h:57.2, bb:[-2210,-2760,-2188,-2739] };
  const tower = PLACES.find(p => p.en === 'Azrieli Towers');
  for (const aspect of [.46,2.22]) {
    for (const [d,h,pol] of [[viewDistance(b,aspect),b.h,1.13],[placeDistance(tower,aspect),187,tower.v[2]]]) {
      const projected = h * Math.sin(pol) / ((d - h * Math.cos(pol)) * Math.tan(19 * Math.PI / 180));
      assert.ok(projected < .8);
    }
  }
  const base = {x:0,y:0,dist:90,ground:15,z:4,sun:[0,-1]};
  const clear = goodView({...base, blocks:()=>15});
  assert.equal(clear.az,0);
  const eye = goodView({...base, blocks:(x,y)=>y < -81 ? 80 : 15 });
  assert.notEqual(eye.az,0);
  const flank = goodView({...base, span:14, blocks:(x,y)=>x > 3 && x < 10 && y < -27 && y > -65 ? 80 : 15 });
  assert.notEqual(flank.az,0);
  assert.equal(flank.bad,0);
});
