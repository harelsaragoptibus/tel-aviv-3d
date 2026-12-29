// Derive through traffic paths from the current lane-plan.bin.
import {chromium} from 'playwright';
import {writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
const port=Number(process.argv[2]);
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Supply the local server port');
const origin='http://127.0.0.1:'+port;
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal']});
try{
  const page=await browser.newPage({viewport:{width:640,height:480}});
  page.on('requestfailed',r=>{if(r.url().startsWith(origin))console.error('failed',r.url());});
  page.on('pageerror',e=>console.error(String(e).slice(0,400)));
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    if(url.pathname==='/'){
      const response=await route.fetch();
      const body=(await response.text()).replaceAll('https://cdn.jsdelivr.net/npm/three@0.160.0/','/node_modules/three/');
      return route.fulfill({response,body});
    }
    if(url.pathname==='/arteries.bin')return route.fulfill({status:204});
    return route.continue();
  });
  await page.goto(origin+'/?gfx=0#t=day&l=he',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__city?.life?.traffic?.net,null,{timeout:150000});
  const summary=await page.evaluate(async()=>{
    const city=window.__city,net=city.life.traffic.net;
    city.renderer.setAnimationLoop(null);
    if(!net.plan||net.laneSource==null)throw Error('Build lane-plan.bin first');
    const {surveyArteries,checkPath}=await import('./scripts/arterial-survey.mjs');
    const {packArteries,readArteries}=await import('./arterial-plan.mjs');
    const {routes,through,broken,lanes}=surveyArteries(net,city.lifeCtx.lev);
    const source=net.laneSource,decoded=readArteries(packArteries(routes,source),source);
    const omitted={},metres=[0,0,0,0,0],kept=[];
    if(!decoded||decoded.length!==routes.length)throw Error('Decode failed');
    let samples=0;
    for(let j=0;j<decoded.length;j++){
      const d=decoded[j],reason=checkPath(d,net,city.lifeCtx);
      if(reason){omitted[reason]=(omitted[reason]||0)+1;continue;}
      kept.push(routes[j]);samples+=d.P.length/3;metres[d.kind]+=Math.round(d.length);
    }
    if(metres[0]<75000||!net.plan)throw Error('Survey failed '+JSON.stringify({omitted,metres}));
    window.words=packArteries(kept,source);
    return {words:window.words.length,source,lanes,through,broken,omitted,metres,paths:kept.length,samples};
  });
  const words=new Uint32Array(summary.words);
  for(let i=0;i<words.length;i+=32768)
    words.set(await page.evaluate(i=>Array.from(window.words.subarray(i,i+32768)),i),i);
  const packed=gzipSync(new Uint8Array(words.buffer),{level:9});
  await writeFile('arteries.bin',packed);
  console.log({...summary,bytes:packed.length});
}finally{
  await browser.close();
}
