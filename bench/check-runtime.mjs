// Compare the real worker protocol against cooperative fallback on every
// registered recipe. Keep this separate from timing and memory runs.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mobileServer } from './mobile-server.mjs';

function instrument(file, data) {
  if (file !== 'spatial-stream.mjs') return;
  const source = data.toString();
  const anchor = 'lanes = workers;';
  assert.equal(source.split(anchor).length, 2);
  // Reserve the first warmed worker exclusively for the comparison.
  return source.replace(anchor, 'window.auditPages = { pages, lane:workers[0] };');
}

async function verify() {
  const { pages, lane } = window.auditPages;
  const counts = {};
  let bytes = 0;
  function drain(value) {
    if (!value?.next) return value;
    let step;
    do { step = value.next(); } while (!step.done);
    return step.value;
  }
  for (const [id, page] of pages.entries()) {
    if (!page.remote) continue;
    const { task, input, finish } = page.remote;
    const actual = drain(finish(await lane.run(task, input(), true)));
    const expected = drain(page.build());
    const check = (ok, field) => {
      if (!ok) throw Error(task+' page '+id+' differs in '+field);
    };
    function compare(a, b, name) {
      if (a === b) return;
      check(a?.constructor === b?.constructor && a.byteLength === b.byteLength, name);
      const x = new Uint8Array(a.buffer,a.byteOffset,a.byteLength);
      const y = new Uint8Array(b.buffer,b.byteOffset,b.byteLength);
      for (let i=0; i<x.length; i++) if (x[i] !== y[i]) check(false,name+' byte '+i);
      bytes += x.length;
    }
    if (expected?.isBufferGeometry) {
      check(actual.boundingSphere.equals(expected.boundingSphere),'sphere');
      check(Object.keys(actual.attributes).length === Object.keys(expected.attributes).length,'attributes');
      for (const [key,b] of Object.entries(expected.attributes)) {
        const a = actual.attributes[key];
        check(a.normalized === b.normalized && a.itemSize === b.itemSize, key);
        compare(a.array,b.array,key);
      }
      compare(actual.index?.array,expected.index?.array,'indices');
      compare(actual.userData.starts,expected.userData.starts,'picking');
      actual.dispose();
      expected.dispose();
    } else if (expected) {
      for (const key of ['pos','idx','low']) compare(actual[key],expected[key],key);
      const runs = p => JSON.stringify(p.runs.map(({part, ...range}) => range));
      check(runs(actual) === runs(expected), 'survey order');
      for (const key of ['box','lowBox']) check(actual[key].equals(expected[key]), key);
    } else check(actual === expected,'empty page');
    counts[task] = (counts[task] || 0)+1;
  }
  return { counts, bytes };
}

const errors = [];
const fail = e => errors.push(String(e));
const server = await mobileServer({ root:process.cwd(), instrument, transfers:[], fail });
let browser;
try {
  browser = await chromium.launch({ channel:'chrome', args:['--enable-gpu'] });
  const page = await browser.newPage({ viewport:{ width:390, height:844 }, deviceScaleFactor:3,
    isMobile:true, hasTouch:true, serviceWorkers:'block' });
  page.on('pageerror', fail);
  await page.route('https://**/*', r => r.abort());
  await page.goto(server.origin+'/#t=day&l=en',{waitUntil:'commit'});
  await page.waitForFunction(() => window.auditPages && window.__city?.life,null,{timeout:120000});
  const result = await page.evaluate(verify);
  assert.deepEqual(errors,[]);
  for (const task of ['walls','landmark','street','bridge','land']) assert.ok(result.counts[task],task);
  console.log(result);
} finally {
  server.close();
  await browser?.close();
}
