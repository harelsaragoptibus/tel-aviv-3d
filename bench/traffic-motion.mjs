// Match actual drivers across frames. A car despawning in another
// neighbourhood can change every array index in the simulation.
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
const [port,out]=process.argv.slice(2);
if(!/^[0-9]{1,5}$/.test(port)||!out)throw Error('Supply LOCAL_PORT OUTPUT_DIRECTORY');
await mkdir(out,{recursive:true});
const S={ayalon:[-250,-1480,20,14,-10],begin_low:[-262,-1440,20,3,-3]};
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--ignore-gpu-blocklist','--enable-gpu-rasterization']});
try{
  const p=await browser.newPage({viewport:{width:800,height:450}});
  p.on('pageerror',e=>{console.error(e);process.exitCode=1;});
  await p.goto('http://127.0.0.1:'+port+'/#c=-1868,-1105,60,-0.35,1.0&t=day&l=he');
  await p.waitForFunction(()=>window.__city?.life&&window.__city?.street,null,{timeout:90000});
  await p.evaluate(()=>{
    window.__city.setHour?.(13);
    document.querySelectorAll('body > *:not(canvas)').forEach(e=>{
      if(!e.querySelector('canvas')&&e.tagName!=='SCRIPT')e.style.visibility='hidden';
    });
  });
  for(const [n,[x,y,head,h,pitch]] of Object.entries(S)){
    await p.evaluate(([x, y, head, h, pitch]) => { const c = window.__city, a = (90 - head) * Math.PI / 180, t = pitch * Math.PI / 180; c.camera.fov = 55; c.camera.updateProjectionMatrix(); c.controls.minDistance = .5; c.controls.maxPolarAngle = 3; c.camera.position.set(x, h, -y); c.controls.target.set(x + Math.cos(a) * 10, h + Math.tan(t) * 10, -(y + Math.sin(a) * 10)); c.controls.update(); }, [x, y, head, h, pitch]);
    await p.evaluate(()=>{
      const c=window.__city,t=c.life.traffic,cam=c.camera,v=cam.position.clone();
      const start=performance.now(),x=cam.position.x,y=-cam.position.z,rows=[];
      let last=[],s0=0,short=null,prior=t.now(),sample=0;
      const rec=window.idCheck={rows,first:null,back:0,leap:0,frames:0,steps:0,matched:0,wrongIndex:0,worst:0,done:false,firstVisible:null};
      function read(){
        const s=(performance.now()-start)/1000,dt=t.now()-prior;
        const A=t.cars.flatMap((a,i)=>{
          if((a.x-x)**2+(a.y-y)**2>160**2)return [];
          const u=c.lifeCtx.lev(a.x,a.y,a.yaw)+c.terrainAt(a.x,a.y);
          v.set(a.x,u+.92,-a.y).project(cam);
          const visible=v.z>=-1&&v.z<=1&&Math.abs(v.x)<1&&Math.abs(v.y)<1;
          return [{x:a.x,y:a.y,w:a.yaw,id:a.id,i,visible}];
        });
        const now=new Map(A.map(a=>[a.id,a]));
        const visible=A.filter(a=>a.visible).length;
        rec.frames++;
        if(visible&&s>.02&&rec.first==null){
          rec.first=s;rec.firstVisible=visible;
        }
        if(short)for(const a of short){
          const b=now.get(a.id);if(!b)continue;
          const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
          rec.worst=Math.max(rec.worst,d);rec.steps++;
          if(d>.045&&dx*Math.cos(a.w)+dy*Math.sin(a.w)<-.03)rec.back++;
          if(d>Math.max(1.25,dt*38+.27))rec.leap++;
        }
        short=A;prior=t.now();
        if(s>=sample){
          let moves=0;
          for(const a of last){
            const b=now.get(a.id);if(!b)continue;
            rec.matched++;
            if(a.i!==b.i)rec.wrongIndex++;
            if(Math.hypot(b.x-a.x,b.y-a.y)>.05)moves++;
          }
          rows.push([+s.toFixed(3),t.cars.length,A.length,visible,moves]);
          last=A;s0=s;sample++;
        }
        if(s0<39)requestAnimationFrame(read);
        else rec.done=true;
      }
      requestAnimationFrame(read);
    });
    for(const at of [1,3,9,18,32,38]){
      await p.waitForFunction(s=>window.idCheck.rows.length>s,at,{timeout:30000});
      await p.screenshot({path:`${out}/${n}_${at}.jpg`,type:'jpeg',quality:89});
    }
    await p.waitForFunction(()=>window.idCheck.done);
    const report=await p.evaluate(()=>window.idCheck);
    console.log(n,JSON.stringify(report));
    if(report.back||report.leap||!report.steps||report.first==null||report.first>8)process.exitCode=1;
  }
}finally{
  await browser.close();
}
