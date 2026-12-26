// Offline. Force the full-city fallback and inspect indexed geometry after
// bridge splitting. The district equivalence check exercises the paged path.
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { mobileServer } from '../bench/mobile-server.mjs';

async function measure(strips, laneEnd, plan, saved) {
  const {grid,area,half,planes} = await import('./street-paint.mjs');
  const masks = grid(), stones = grid(), conflicts = [], sites = [];
  const boundaries = saved ?? [...plan.masks.all()].map(({p,kind}) => [p,kind]);
  for (const [p,kind] of boundaries) masks.add(p,{kind,edges:planes(p)});
  const report = {kerb:0,lane:0,bus:0,overlaps:0,different:0};
  // Distances below 1 mm are below the resolution of city-scale Float32 positions.
  function intersects(p,edges) {
    for (const f of edges) {
      if (p.every(q => f(q) <= 0)) return false;
      p = half(p,f);
      if (!p.length) return false;
    }
    return Math.abs(area(p)) > 1e-8;
  }
  function visit(layer,limit,fn) {
    if (!layer) return;
    const {pos,idx} = layer;
    for (let i = 0; i < idx.length; i += 3) {
      if (idx[i] >= limit) continue;
      const p = [idx[i],idx[i+1],idx[i+2]].map(j => [Math.fround(pos[3*j]),-Math.fround(pos[3*j+2])]);
      if (Math.abs(area(p)) > 1e-8) fn(p,idx[i]);
    }
  }
  visit(strips.kerbK,Infinity,(p,i) => {
    report.kerb += Math.abs(area(p))/.27;
    const ty = strips.kerbK.ka[2*i+1];
    for (const a of stones.near(p)) {
      if (!intersects(p,a.edges)) continue;
      report.overlaps++;
      if (a.ty !== ty) {
        report.different++;
        if (conflicts.length < 3) conflicts.push([p,a.p]);
        if (masks.near(p).size && Math.abs((p[1][0]-p[0][0])*(a.p[1][1]-a.p[0][1])-(p[1][1]-p[0][1])*(a.p[1][0]-a.p[0][0])) < .012 && sites.every(([x,y]) => Math.hypot(x-p[0][0],y-p[0][1])>300)) sites.push(p[0]);
      }
    }
    stones.add(p,{p,ty,edges:planes(p,-.001)});
  });
  for (const [kind,layer,end] of [['lane',strips.mark,laneEnd],['bus',strips.yell,Infinity]]) {
    const hits = report[kind+'Hits'] = {stop:0,zebra:0,junction:0,any:0};
    visit(layer,end,(p,i) => {
      const width = kind === 'bus' ? .12 : (window.widths[i] ?? .14);
      if (kind !== 'bus' || !window.diamonds[i]) report[kind] += Math.abs(area(p))/width;
      const kinds = new Set();
      for (const m of masks.near(p)) if (intersects(p,m.edges)) kinds.add(m.kind);
      for (const k of kinds) hits[k]++;
      if (kinds.size) hits.any++;
    });
  }
  return {report,conflicts,sites,boundaries:saved ? null : boundaries};
}

async function run(browser,rev,saved) {
  function instrument(path,bytes) {
    if (!['app.js','streets.js','road-surfaces.mjs'].includes(path)) return;
    let src = rev ? execFileSync('git',['show',rev+':'+path],{encoding:'utf8',maxBuffer:4e6}) : bytes.toString();
    if (path === 'streets.js') {
      // Diamonds are checked for contact but have no linear length.
      const start = rev ? 'poly(S.yell,' : 'paint.mark(S.yell,[[-1,0]';
      return src.replace('function busLanes(list) {','function busLanes(list) { window.diamonds=[];')
        .replace(start,'const base=S.yell.n; '+start)
        .replace('; } } return km;', '; for(let j=base;j<S.yell.n;j++) window.diamonds[j]=true; } } return km;');
    }
    if (path !== 'app.js') return src;
    src = src.replace('loadDistricts(dataRelease)','null').replace('await loadPacked(k, dataRelease)','null')
      .replace('function dashes(S, pts, dash, gap, wid) {','function dashes(S, pts, dash, gap, wid) { const base = S.n; try {')
      .replace('}\nstrips.kerb =','} finally { for (let i=base;i<S.n;i++) window.widths[i]=wid; } }\nstrips.kerb =')
      .replace('const roadEnds =','window.widths=[];const roadEnds =');
    if (rev) src = src.replace('// crossings (zebra)', 'const laneEnd = strips.mark.n; // crossings (zebra)');
    else src = src.replace('decks?.finish(markOffsets);',`
      const widths = [];
      for(let i=0;i+1<markOffsets.length;i++) for(let j=markOffsets[i]; j<markOffsets[i+1]; j++) widths[j]=window.widths[4*i];
      window.widths=widths;
    `);
    return src.replace('await ST.finish();',`
      window.result=await (${measure})(strips,${rev?'laneEnd':'markOffsets.at(-1)'},ST.paint,window.boundaries);
      await new Promise(()=>{});`);
  }
  const server = await mobileServer({root:process.cwd(),transfers:[],instrument,fail:console.error});
  const page = await browser.newPage({hasTouch:true,viewport:{width:390,height:844}});
  try {
    if (saved) await page.addInitScript(data => {window.boundaries=data;},saved);
    await page.route('https://**/*',r => r.abort());
    page.on('pageerror',e => { console.error(e); page.close().catch(()=>{}); });
    await page.goto(server.origin+'/#t=day&l=en',{waitUntil:'commit'});
    await page.waitForFunction(()=>window.result,null,{timeout:120000});
    const result = await page.evaluate(()=>window.result);
    console.log(rev || 'working tree',JSON.stringify(result.report));
    if (result.conflicts.length) console.log('Examples',JSON.stringify(result.conflicts),JSON.stringify(result.sites.slice(0,20)));
    return result;
  } finally { await page.close(); server.close(); }
}
const browser = await chromium.launch({channel:'chrome',args:['--enable-gpu']});
try {
  const after = await run(browser);
  if (process.argv[2]) await run(browser,process.argv[2],after.boundaries);
  const r = after.report;
  if (r.overlaps || r.busHits.any || r.laneHits.any) process.exitCode=1;
} finally { await browser.close(); }
