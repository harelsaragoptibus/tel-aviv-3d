import test from 'node:test';
import assert from 'node:assert/strict';
import { PLACES, bare, otherSpelling, withBare, weigh, arrange, reach } from '../find.js';

test('all eight named survey searches have bilingual, directed arrivals', () => {
  for (const [he,en] of [['פלורנטין','Florentin'],['הבימה','Habima'],['איכילוב','Ichilov'],
    ['עזריאלי','Azrieli'],['רמת אביב','Ramat Aviv'],['דיזנגוף','Dizengoff'],
    ['נמל יפו','Jaffa Port'],['חוף גורדון','Gordon Beach']]) {
    const match=PLACES.filter(p=>[p.he,...p.also].includes(he));
    assert.equal(match.length,1,he);
    const [pl]=match;
    assert.ok([pl.en,...pl.also].some(s=>s.toLowerCase()===en.toLowerCase()),en);
    assert.ok(pl.v.every(Number.isFinite) && pl.v[0]>0 && pl.v[2]<1.38);
  }
});

test('Ichilov lands by the lobby sign and outranks the ward, stops and numbered addresses', () => {
  const pl=PLACES.find(p=>p.en==='Ichilov Hospital');
  for (const name of ['בית חולים איכילוב','איכילוב','סוראסקי','Ichilov','Sourasky','Tel Aviv Sourasky Medical Center']) {
    assert.ok([pl.he,...pl.also].includes(name),name);
  }
  // The campus contains many numbered address points. The southwest
  // face near the loop carries the sign placed by centre.js.
  assert.ok(Math.hypot(pl.p[0]+423.475,pl.p[1]+837.4)<1.5);
  const [distance,az,pol]=pl.v;
  assert.ok(Math.abs(az+.88)<.2 && distance*Math.cos(pol)>28);
  assert.ok(distance*reach(.46)<200);
  const place={k:'place',star:pl,he:pl.he}, building={k:'place',he:pl.he,b:{}};
  const addr={k:'addr',he:'איכילוב 1'}, stop={k:'stop',he:"ביה''ח איכילוב/ויצמן"};
  const results=arrange([[100,stop],[79,addr],[100,building],[100,place]].map(([s,e])=>[weigh(e,s,{}),e]));
  assert.deepEqual(results,[place,stop,addr]);
});

test('English stop and address names work without changing the original records or codes', () => {
  for (const [he,norm,en,code] of [
    ["ביה''ח איכילוב/ויצמן",'ביה ח איכילוב ויצמנ','Ichilov Hospital / Weizmann','21206'],
    ["ביה''ח איכילוב/שד' דוד המלך",'ביה ח איכילוב שדרות דוד המלכ','Ichilov Hospital / David HaMelech Blvd','21000'],
    ['איכילוב 1','איכילוב 1','Ichilov 1',''],
  ]) {
    const keys=withBare(code?[norm,'',code]:[norm,norm]);
    assert.ok(keys.includes(en.toLowerCase().replace(' / ',' ')));
    if (code) assert.ok(keys.includes(code));
    const e={k:code?'stop':'addr',he,en:he,keys};
    assert.equal(arrange([[100,e]])[0].en,en);
    assert.equal(e.en,he);
  }
  assert.deepEqual(withBare(['איכילוב 1','ichilov campus 1']),['איכילוב 1','ichilov campus 1']);
});

test('number-first addresses reach the exact registered house, leaving plain route searches intact', () => {
  assert.equal(bare('שדרות רוטשילד 10'),'רוטשילד 10');
  assert.equal(otherSpelling('10 שדרות רוטשילד'),'רוטשילד 10');
  assert.equal(otherSpelling('10 rothschild blvd'),'rothshild 10');
  assert.equal(otherSpelling('rothschild boulevard 10'),'rothshild 10');
  assert.equal(otherSpelling('62 pinsker st'),'pinsker 62');
  assert.equal(otherSpelling('6 weizmann street'),'weizman 6');
  assert.equal(otherSpelling('21206'),'21206');
  assert.equal(otherSpelling('line 10'),'line 10');
});
