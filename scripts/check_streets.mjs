// Offline only. Compare every flat road triangle in draw order, including
// the picking IDs and painted kerb coordinates. This deliberately expands
// all cells at once and must stay outside the memory benchmark.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mobileServer } from '../bench/mobile-server.mjs';

async function fingerprints(strips, cells, draw, cap) {
  const { buildCell, finish, updateLayer, roadLayers } = await import('./road-surfaces.mjs');
  const { Mesh } = await import('three');
  const parts = cells.map(cell => finish(buildCell(cell, draw, cap)));
  const output = {};
  for (const key of roadLayers) {
    const layer = parts.map(part => part[key]).filter(Boolean);
    const g = layer.length ? updateLayer(null, layer, geometry => new Mesh(geometry)).geometry : null;
    // Reusable buffers include spare indices outside the rendered range.
    const tail = strips[key];
    const n = (g?.drawRange.count ?? 0) + tail.idx.length;
    const painted = key === 'kerbK';
    const pick = !['kerb','mark','kerbK','kerbD'].includes(key);
    const data = new Float32Array(n * (painted ? 5 : pick ? 4 : 3));
    let cursor = 0;
    function append(idx, pos, rid, ka) {
      for (const i of idx) {
        data[cursor++] = pos[i*3];
        data[cursor++] = pos[i*3+1];
        data[cursor++] = pos[i*3+2];
        if (pick) data[cursor++] = rid[i];
        if (painted) {
          data[cursor++] = ka[i*2];
          data[cursor++] = ka[i*2+1];
        }
      }
    }
    if (g) {
      const { start, count } = g.drawRange;
      append(g.index.array.subarray(start, start + count), g.attributes.position.array, g.attributes.rid?.array, g.attributes.ka?.array);
    }
    append(tail.idx, tail.pos, tail.rid, tail.ka);
    if (!n || data.some(x => !Number.isFinite(x))) throw Error('Invalid layer ' + key);
    const hash = await crypto.subtle.digest('SHA-256', data);
    output[key] = { triangles:n/3, hash:Array.from(new Uint8Array(hash)).join('.') };
  }
  return output;
}

async function run(browser, partitioned) {
  function instrument(path, body) {
    if (path === 'road-surfaces.mjs') return body.toString() + '\nexport { buildCell, finish, updateLayer };';
    // What lies on the hill of Old Jaffa is cut finer and drawn apart afterwards (hill.js, bench/hill.test.mjs); the pages are compared before that.
    if (path === 'road-layer.mjs') { const s = body.toString(); if (!s.includes('yield* splitPartSteps(part);')) throw Error('Hill hook changed'); return s.replace('yield* splitPartSteps(part);', ''); }
    if (path !== 'app.js') return;
    let src = body.toString();
    if (!partitioned) src = src.replace('loadDistricts(dataRelease)', 'null').replace('await loadPacked(k, dataRelease)', 'null');
    if (!src.includes('await ST.finish();')) throw Error('Road replay hook changed');
    return src.replace('await ST.finish();', `
      if (!!layout !== ${partitioned}) throw Error('Unexpected district path');
      window.result = await (${fingerprints})(strips, layout?.cells ?? [], roadRecipe.drawRoad, roadRecipe.drawEnd);
      await new Promise(() => {});`);
  }
  const server = await mobileServer({root:process.cwd(), transfers:[], instrument, fail:console.error});
  const page = await browser.newPage({ hasTouch:true, viewport:{width:390,height:844}, serviceWorkers:'block' });
  try {
    await page.route('https://**/*', r => r.abort());
    page.on('pageerror', error => { console.error(error); page.close().catch(() => {}); });
    await page.goto(server.origin + '/#t=day&l=en', {waitUntil:'commit'});
    return await (await page.waitForFunction(() => window.result, null, {timeout:90000})).jsonValue();
  } finally { await page.close(); server.close(); }
}

const browser = await chromium.launch({channel:'chrome', args:['--enable-gpu']});
try {
  const before = await run(browser, false);
  assert.deepEqual(await run(browser, true), before);
  console.log('Identical road triangles:', Object.values(before).reduce((sum, row) => sum + row.triangles, 0));
} finally { await browser.close(); }
