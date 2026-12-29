// Run against the local viewer so car clearances include all mapped changes.
// No outside access is required. Build all the lanes with the cache disabled,
// then check every sample and exit before replacing the compressed file.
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
    if(url.pathname==='/lane-plan.bin')return route.fulfill({status:204});
    return route.continue();
  });
  await page.goto(origin+'/?gfx=0#t=day&l=he',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__city?.life?.traffic?.net,null,{timeout:150000});
  const size=await page.evaluate(()=>{
    const city=window.__city,net=city.life.traffic.net;
    city.renderer.setAnimationLoop(null);
    if(net.plan||net.laneSource==null)throw Error('Invalid input');
    return net.links.length;
  });
  for(let a=0;a<size;a+=128){
    await page.evaluate(a=>{
      const net=window.__city.life.traffic.net;
      for(const L of net.links.slice(a,a+128))for(let j=0;j<L.n;j++){
        net.lane(L,j);net.moves(L,j);
      }
    },a);
    if(!(a%2048)) console.log('surveyed',Math.min(a+128,size),'/',size);
  }
  const summary=await page.evaluate(async()=>{
    const net=window.__city.life.traffic.net;
    const {encodeLanes,readLanes}=await import('./lane-plan.mjs');
    const words=encodeLanes(net),read=readLanes(words,net.links,net.laneSource);
    if(!read)throw Error('Could not decode lane plan');
    let lanes=0,samples=0,turns=0;
    for(const L of net.links)for(let j=0;j<L.n;j++){
      const {P,bad,n}=net.lane(L,j),test=new Float32Array(P.length);
      if(read.apply(L,j,test)!==bad)throw Error('Clearance changed');
      for(let i=3;i<P.length;i+=4)if(test[i]!==P[i])throw Error('Stopping area changed');
      const M=net.moves(L,j);
      let count=0;
      if(!read.visit(L,j,(B,k)=>{const m=M[count++];return m?.B===B&&m.k===k;})||
         count!==M.length||read.hasExit(L,j)!==M.some(m=>!m.B.dead))throw Error('Turn changed');
      lanes++;samples+=n;turns+=M.length;
    }
    window.laneWords=words;
    return {links:net.links.length,lanes,samples,turns,words:words.length,source:net.laneSource};
  });
  const words=new Uint32Array(summary.words);
  for(let i=0;i<words.length;i+=32768)
    words.set(await page.evaluate(i=>Array.from(window.laneWords.subarray(i,i+32768)),i),i);
  const packed=gzipSync(new Uint8Array(words.buffer),{level:9});
  await writeFile('lane-plan.bin',packed);
  console.log({...summary,bytes:packed.length});
}finally{
  await browser.close();
}
