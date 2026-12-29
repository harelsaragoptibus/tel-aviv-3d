// Build with the same local app, ramps, coastline and graph as the viewer.
// Run from the map directory against a loopback server. No transit feed or
// external connection is needed. Only the route decisions leave the page.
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
    if(url.pathname!=='/app.js')return route.continue();
    const response=await route.fetch();
    const source=await response.text();
    const at=source.indexOf('const TRAIN_ONLY');
    if(at<0||!source.slice(0,at).includes('const nearEdges='))throw Error('Road graph not ready');
    // Pause setup before loading the models. Read the winning candidate
    // during the existing backtrace, including stretches outside the map.
    const build=`
      const api=await import('./route-matches.mjs');
      const graph={gx,gy,ea,eb,ed};
      const rows=[];
      window.routeBuilder={
        count:SHAPES.length,
        append(first,last){
          for(let i=first;i<last;i++){
            const shape={...SHAPES[i],index:i,snap:null,row:null,choices:[]};
            if(shape.pts.length<2){rows.push([]);continue;}
            snapShape(shape);
            const row=api.packRoute(shape,shape.choices);
            rows.push(row);
          }
        },
        finish(){
          const data=api.packMatches(graph,rows);
          window.table=data;
          window.decode=api.matchReader(data,graph,shapePoint);
          return data.length;
        },
        verify(first,last){
          let samples=0;
          for(let i=first;i<last;i++){
            if(!rows[i].length)continue;
            const shape={...SHAPES[i],index:i,snap:null,row:null,choices:[]};
            const expected=snapShape(shape), actual=window.decode(shape);
            if(!actual || actual.pts.length!==expected.pts.length)throw Error('bad length '+i);
            for(let j=0;j<actual.pts.length;j++){
              if(actual.pts[j][0]!==expected.pts[j][0]||actual.pts[j][1]!==expected.pts[j][1]||
                 actual.cum[j]!==expected.cum[j])throw Error('mismatch '+i+' '+j);
              samples++;
            }
          }
          return samples;
        }
      };
      await new Promise(()=>{});
    `;
    const body=(source.slice(0,at)+build+source.slice(at))
      .replace('pts[i] = [Q[i][j].x, Q[i][j].y];','S.choices[i]=Q[i][j].e;pts[i] = [Q[i][j].x, Q[i][j].y];')
      .replace(/loadMatches\(dataRelease,.*?\.then\(.*?;\s*\}\);/,'');
    return route.fulfill({response,body});
  });
  await page.goto(origin+'/#t=day&l=he',{waitUntil:'commit'});
  await page.waitForFunction(()=>window.routeBuilder,null,{timeout:36000});
  const count=await page.evaluate(()=>routeBuilder.count);
  const run=async job=>{
    let n=0;
    for(let i=0;i<count;i+=20){
      n+=await page.evaluate(([op,i,stop])=>routeBuilder[op](i,stop),[job,i,Math.min(count,i+20)])||0;
      if(i%200===0)console.log(job,i,'of',count);
    }
    return n;
  };
  await run('append');
  const size=await page.evaluate(()=>routeBuilder.finish());
  const n=await run('verify');
  const data=new Uint32Array(size);
  for(let k=0;k<size;k+=32768)data.set(await page.evaluate(k=>Array.from(window.table.subarray(k,k+32768)),k),k);
  const bytes=gzipSync(Buffer.from(data.buffer),{level:9});
  await writeFile('route-links.bin',bytes);
  console.log('Exact path and distance checks:',n,'samples over',count,'shapes.',bytes.length,'bytes');
}finally{await browser.close();}
