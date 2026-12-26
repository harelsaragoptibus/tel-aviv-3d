// Run the application's live animation loop through a cold close-up,
// eviction and return. The deterministic screenshot test is separate.
import { chromium, webkit } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { mobileServer } from './mobile-server.mjs';

const [engine, out, root = '.'] = process.argv.slice(2);
if (!['webkit','chrome'].includes(engine) || !out) throw Error('Supply chrome|webkit, output JSON and optional app root');
const browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({channel:'chrome',args:['--enable-gpu']});
const network = { mbps:10, latencyMs:50 }, transfers = [], errors = [];
const fail = error => errors.push(String(error));
const server = await mobileServer({root:resolve(root), network, transfers, instrument:() => {}, fail});
try {
  const page = await browser.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:3,
    hasTouch:true, isMobile:true, timezoneId:'Asia/Jerusalem', serviceWorkers:'block' });
  page.on('pageerror', fail);
  page.on('crash', () => fail('Page crashed'));
  page.on('console', msg => {
    if (/^(Using original|street life|Graphics warm-up skipped)|GL_INVALID|CONTEXT_LOST/.test(msg.text())) fail(msg.text());
    if (msg.text().startsWith('Stage')) console.log(msg.text());
  });
  await page.route('https://**/*', r => r.abort());
  await page.addInitScript(() => {
    window.losses = 0;
    addEventListener('webglcontextlost', () => window.losses++, true);
  });
  await page.goto(server.origin + '/#t=day&l=en', {waitUntil:'commit'});
  await page.waitForFunction(() => window.__city?.life, null, {timeout:90000});
  const visits = [];
  for (const [name,x,y,far] of [['cold',-1792,-2496],['azrieli',-189,-1442],['jaffa',-3867,-3717],
    ['overview',-1792,-2496,true],['return',-1792,-2496]]) {
    const start = transfers.length;
    const metrics = await page.evaluate(async ({x,y,far}) => {
      const {camera, controls, models, renderer, localDetail, street} = window.__city;
      const raf = () => new Promise(resolve => requestAnimationFrame(() => resolve(performance.now())));
      const started = await raf();
      controls.target.set(x, 0, -y);
      camera.position.set(48,49,65).setLength(far ? 1400 : 95).add(controls.target);
      controls.update();
      let prev = started, maxGap = 0, ready, frames = 0, draws = 0;
      while (true) {
        const t = await raf();
        maxGap = Math.max(maxGap,t-prev);
        prev = t;
        frames++;
        if (renderer.getContext().isContextLost() || window.losses) throw Error('WebGL context lost');
        if (t-started > 30000) throw Error('Simulation failed to settle');
        if (far) {
          if (t-started >= 9000 && !models?.loaded) break;
        } else if ((!models || models.loaded) && (!localDetail || localDetail.loaded)) {
          draws = street.kit.cars.flat().reduce((n,m)=>n+(m.visible ? m.count : 0),0);
          if (!draws && x === -1792) continue;
          ready ??= t;
          if (t-ready > 1000) break;
        }
      }
      return { readyMs:ready && ready-started, maxGap, frames, draws, losses:window.losses,
        ratio:renderer.getPixelRatio(), geometries:renderer.info.memory.geometries, textures:renderer.info.memory.textures };
    }, {x,y,far});
    const modelBytes = transfers.slice(start).filter(t=>/^(mdl\/|districts\/(cars|people|poses))/.test(t.path))
      .reduce((n,t)=>n+t.bytes,0);
    visits.push({ name, modelBytes, ...metrics });
    console.log(visits.at(-1));
  }
  if (errors.length) throw Error(errors.join('\n'));
  await writeFile(out, JSON.stringify({engine,version:browser.version(),network,visits}, null, 2));
} finally {
  server.close();
  await browser.close();
}
