import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {KITS} from '../furniture-kits.js';
import {chair,detail} from '../rides.js';
import {seatSurvey} from '../seat-survey.mjs';
import {stopRange} from '../stop-range.mjs';
import {BENCH,CHAIR,STOP,SLAB,TABLE_OFFSET,seatRow,seatContact,
  feetClear,waitingSpot,placeChair,seatHeight,shoeContact,varySeat} from '../seat-contact.mjs';

const read=name=>fs.readFileSync(new URL('../mdl/'+name,import.meta.url));
const poses=JSON.parse(read('poses.json')), people=JSON.parse(read('people.json'));
const bundle=read('poses.bin');

function body(i,pose) {
  const n=people[i].v;
  const raw=new Int16Array(bundle.buffer,bundle.byteOffset+poses[i][pose].o,n*4);
  const data=new Float32Array(8*n);
  for(let k=0;k<4*n;k++)data[k]=k%4===3?raw[k]&65535:raw[k]/12000;
  const source=data.slice(0,4*n),fit=seatRow(data,n,0,1);
  // A bus passenger or person on a raised platform keeps the original row.
  assert.deepEqual(data.subarray(0,4*n),source);
  const posed=(h,floor)=>{
    const {z,blend}=posed.fit=seatContact(fit,h,floor);
    const at=k=>data[k]+(data[k+4*n]-data[k])*blend;
    const result=[];
    for(let k=0;k<4*n;k+=4){
      assert.equal(data[k+3],data[k+4*n+3]);
      result.push([at(k),at(k+1)+z,at(k+2)]);
    }
    return result;
  };
  return posed;
}

test('all installed sit and talk poses put both shoes on grade and the pelvis on the actual slats',()=>{
  for(let i=0;i<people.length;i++)for(const pose of ['sit','talk']){
    const posed=body(i,pose);
    for(const [h,floor,front] of [[BENCH,0,.181],[BENCH,SLAB,.181],[CHAIR,0,.193],[STOP,0,.163]]) {
      if(h===STOP&&pose==='talk')continue;
      const p=posed(h,floor);
      const hips=p.filter(([x,y,z])=>z<front&&Math.abs(x)<.22);
      const sink=h-Math.min(...hips.map(q=>q[1]));
      assert.ok(sink>=0 && sink<.005,'slat contact '+[i,pose,h,floor,sink]);
      for(const side of [-1,1]){
        const sole=Math.min(...p.filter(q=>q[0]*side>0).map(q=>q[1]));
        assert.ok(Math.abs(sole-floor)<.001,'floor '+[i,pose,h,floor,sole]);
      }
      const probes=[];
      assert.ok(feetClear(0,0,0,(x,y,r)=>{probes.push([x,y,r]);return true;}));
      for(const [x,y,z] of p){
        if(y<.25)assert.ok(probes.some(([u,v,r])=>Math.hypot(z-u,x-v)<r));
        if(h===CHAIR&&y<.095) {
          // Worst swivel, including the bevel on the umbrella weight.
          assert.ok(TABLE_OFFSET-z-Math.abs(x)*.075>.205);
          assert.ok(z>.235);
        }
      }
    }
  }
});

test('facing diners and neighbours get distinct bodies and only one raised-hand gesture',()=>{
  const first=[4,'talk',-1336.91674,257.88178,CHAIR,-.148,null,false,{}];
  const second=[4,'talk',-1335.25316,257.63348,CHAIR,2.993,null,false,{}];
  const neighbour=[0,'talk',-1334.44,257.52,CHAIR,.7,null,false,{}];
  const rows=[first,second,neighbour].map(r=>r.slice());
  const accepted=[];
  for(const row of rows){varySeat(row,accepted,people.length);accepted.push(row);}
  assert.equal(rows.length,3);
  assert.deepEqual(rows[0],first);
  assert.notEqual(rows[0][0],rows[1][0]);
  assert.notEqual(rows[1][0],rows[2][0]);
  assert.equal(rows[1][1],'sit');
  assert.equal(rows[2][1],'talk');
  assert.deepEqual(rows[1].slice(2),second.slice(2));
  const replay=second.slice();
  varySeat(replay,[first],people.length);
  assert.deepEqual(replay,rows[1]);
  const far=second.slice();far[2]+=.3;
  const single=second.slice();
  varySeat(single,[[...first.slice(0,8)]],people.length);
  assert.deepEqual(single,second);
  const before=far.slice();
  varySeat(far,[first],people.length);
  assert.deepEqual(far,before);
  for(let i=0;i<people.length;i++){
    const pair=[i,'talk',3.9,2,BENCH,0,null,false,{}];
    varySeat(pair,[[i,'talk',3,2,BENCH,0,null,false,{}]],people.length);
    assert.notEqual(pair[0],i);
    assert.equal(pair[1],'sit');
  }
});

test('visible shoe patches follow the actual deformed soles and share a fixed instance limit',()=>{
  const matrix=new T.Matrix4(),size=new T.Vector3();
  const batch={count:0,instanceMatrix:{count:4},items:[],
    setMatrixAt(i,m){this.items[i]=m.clone();}};
  const near=(a,b)=>assert.ok(Math.abs(a-b)<.001,a+' vs '+b);
  for(let i=0;i<people.length;i++)for(const pose of ['sit','talk']){
    const posed=body(i,pose);
    for(const [h,floor] of [[BENCH,0],[BENCH,SLAB],[CHAIR,0],[STOP,0]]){
      const p=posed(h,floor),fit=posed.fit;
      const a=1.13, x=3, y=-4, c=Math.cos(a),s=Math.sin(a), lift=.017;
      const row=[i,pose,x,y,0,a,0,0,{lift,fit}];
      batch.count=0;
      shoeContact([row],x-16,y,batch,matrix,size);
      assert.equal(batch.count,0);
      shoeContact([row],x,y,batch,matrix,size);
      assert.equal(batch.count,2);
      for(const [k,side] of [[0,-1],[1,1]]){
        const feet=p.filter(([u,v])=>u*side>0 && v<floor+.04);
        const mid=d=>{
          const values=feet.map(q=>q[d]);
          return (Math.min(...values)+Math.max(...values))*.5;
        };
        const e=batch.items[k].elements;
        near(e[12],x+mid(2)*c-mid(0)*s);
        near(e[14],-y-mid(2)*s-mid(0)*c);
        near(e[13],floor+lift+.003);
        const length=Math.hypot(e[0],e[2]);
        assert.ok(length>.264&&length<.416);
        near(e[0],c*length);
        near(e[2],-s*length);
      }
      batch.count=3;
      shoeContact([row],x,y,batch,matrix,size);
      assert.equal(batch.count,3);
    }
  }
});

test('slat heights agree with near and distant geometry',()=>{
  const slats=(g,x)=>{
    let h=0;
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++)if(Math.abs(p.getX(i))>=x && Math.abs(p.getZ(i))<.145&&p.getY(i)<.5)
      h=Math.max(h,p.getY(i));
    return h;
  };
  assert.ok(Math.abs(slats(KITS.bench[0](),.89)-BENCH)<.001);
  try {
    for(const d of [1,.4]){detail(d);assert.ok(Math.abs(slats(chair(),.17)-CHAIR)<.001);}
  } finally {detail(1);}
});

test('bench visibility and optional slab use the same placement objects as the draw batch',()=>{
  const pad=['benchPad',1,1],row=['bench',1,1],empty=['bench',5,1];
  const s={cell:64,yaw:()=>0,build:(i,j)=>({placements:!i&&!j?[pad,row,empty]:[]})};
  const [a,b]=seatSurvey(s,3,1,10)(Infinity);
  assert.equal(a.row,row);assert.equal(a.pad,pad);assert.equal(b.pad,null);
  const shown=new Set(), height=()=>seatHeight({bench:a},q=>shown.has(q));
  assert.equal(height(),0);
  shown.add(row);assert.equal(height(),BENCH);
  shown.add(pad);assert.equal(height(),BENCH-SLAB);
  shown.delete(row);assert.equal(height(),0);
});

test('a shelter must still include its slats when a passenger is drawn',()=>{
  for(const low of [true,false]){
    const p={x:0,y:0};
    const m=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),1);
    m.userData.list=[p];
    const update=stopRange([m],low);
    const d=low?78:127;
    for(const x of [0,d-1,d+.3,d+4,d-4]){
      update({x,y:1.7,z:0});
      assert.equal(seatHeight({stop:p},null,update.hasSeat),m.count?STOP:0);
      assert.equal(update.hasSeat({...p,poleOnly:true}),false);
    }
  }
});

test('a full chair batch cannot strand customers, and standing queues avoid the seat and post',()=>{
  const copy=n=>({add:()=>n-->0});
  const stk={chair:copy(1),chairF:copy(1)};
  assert.ok(placeChair(stk,3,0,0,0,[]));
  assert.ok(placeChair(stk,3,0,0,0,[]));
  assert.ok(!placeChair(stk,3,0,0,0,[]));
  for(const poleOnly of [true,false])for(let k=2;k<5;k++){
    const p={x:0,y:0,rot:0,poleOnly};
    const [x,y]=waitingSpot(p,k,.6,()=>true);
    assert.ok(poleOnly?Math.hypot(x,y+.55)>.48:-y>.5);
    assert.equal(waitingSpot(p,k,.6,()=>false),undefined);
    if(k<4&&!poleOnly)assert.equal(waitingSpot(p,k,.6,(x,y)=>y>-.43),undefined);
  }
  assert.ok(feetClear(0,0,Math.PI/2,(x,y,r)=>y+r<.94));
  assert.ok(!feetClear(0,0,Math.PI/2,(x,y,r)=>y+r<.78));
});
