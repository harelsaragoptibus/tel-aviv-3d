import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parties,locate,tangents,Manners} from '../passers.js?v=143';

function leg(w){
  const p=[[0,0],[17,0],[34,0],[51,0],[68,0]];
  p.lo=p.hi=p.map(()=>w/2);p.dist=p.map(([a])=>a);
  tangents(p);
  const r={p,L:68,n:18,id:3.2,market:true,aisle:true};
  const group=parties(r,8);
  return group.find(q=>!q.mate&&q.slot===0);
}

test('A queue on the inside turn keeps body clearance when a companion in front stops',()=>{
  let min=Infinity;
  for(const width of [2.1,2.45,3.13,3.4,4.27])for(const hz of [24,60]){
    const a=leg(width), motion=new Manners();
    const radius=a.run.turnRadius||a.run.big;
    const first=a.S1-a.S0+radius*2.57;
    const b={...a,u0:first-3.2,id:9.8,num:2};
    a.u0=first;a.num=1;a.v=0;
    for(let i=0;i<7*hz;i++){
      const t=i/hz;
      if(t<3)a.pause=t;
      for(const w of [a,b]){
        w.u=w.u0+t*w.sp-w.lag;
        locate(w,w.u,w);
      }
      motion.step([a,b],t,[]);
      min=Math.min(min,Math.hypot(a.x-b.x,a.y-b.y));
    }
    assert.ok(a.v>.95&&b.v>.95);
  }
  assert.ok(min>.4,`closest pair ${min} m`);
});
