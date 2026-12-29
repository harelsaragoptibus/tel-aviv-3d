import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {orderedCalls, passengerCalls, nextCall, currentCall, remainingToStop, signOffset, SIGN_PERIOD} from '../route-calls.mjs';
import {destination, stopEnglish} from '../transit-english.mjs';
import {stopGroups, linkShelters} from '../passenger-stops.mjs';

const sourceTransit=JSON.parse(readFileSync('transit.json','utf8'));

const shape = {pts:[[0,0],[80,0],[100,0],[100,20],[0,20],[0,0]],cum:[0,80,100,120,220,240]};
const stops = [[0,0],[80,0],[100,20],[0,20]];
const route = {t:3,sh:0,st:[0,1,2,3,0],sd:[0,80,120,220,0]};
test('a loop visits a platform twice and preserves feed location and driver data', () => {
  const forRoute=passengerCalls([shape],stops);
  const calls=forRoute(route);
  assert.equal(forRoute(route),calls);
  assert.deepEqual(calls.sd,[0,80,120,220,240]);
  assert.deepEqual(route.sd,[0,80,120,220,0]);
  assert.equal(remainingToStop(calls,0,1),239);
  assert.equal(remainingToStop(calls,0,145),95);
  assert.equal(remainingToStop(calls,1,95),null);
  assert.equal(remainingToStop(calls,0,241),null);
  assert.equal(orderedCalls(route,null,stops),null);
  assert.equal(orderedCalls(route,shape,[[30,65],...stops.slice(1)]),null);
});

test('first, approach within 15 m, dwell, departure and final stop stay in sequence', () => {
  const calls = {st:route.st,sd:[0,80,120,220,240]};
  assert.equal(nextCall(calls,null),-1);
  assert.equal(nextCall(calls,0),0);
  assert.equal(nextCall(calls,79),1);
  assert.deepEqual(currentCall(calls,77,false),{i:1,at:false});
  assert.deepEqual(currentCall(calls,81,true),{i:1,at:true});
  assert.deepEqual(currentCall(calls,82,false),{i:2,at:false});
  assert.deepEqual(currentCall(calls,82,true),{i:1,at:true});
  assert.deepEqual(currentCall(calls,110,true),{i:2,at:false});
  assert.equal(remainingToStop(calls,1,81,true),0);
  assert.deepEqual(currentCall(calls,239,true),{i:4,at:true});
  assert.equal(nextCall(calls,244,true),-1);
  assert.equal(currentCall(null,0,true),null);
  const rail={...route,t:2,sd:[0,150,180,200,310]};
  assert.equal(orderedCalls(rail,null,stops),rail.sd);
});

test('Atlas window starts and ends on a readable word edge in each language', () => {
  const w=390, visible=142;
  for (const ltr of [true,false]) {
    const start=ltr?0:w-visible, end=ltr?w-visible:0;
    assert.equal(signOffset(w,visible,ltr,0),start);
    assert.equal(signOffset(w,visible,ltr,490),start);
    assert.equal(signOffset(w,visible,ltr,SIGN_PERIOD/2),(start+end)/2);
    assert.equal(signOffset(w,visible,ltr,SIGN_PERIOD-100),end);
    assert.equal(signOffset(w,visible,ltr,SIGN_PERIOD),start);
  }
  assert.equal(signOffset(75,visible,true,1234),0);
  assert.equal(signOffset(75,visible,false,1234),75-visible);
});

test('the physical LED board reserves three dark dots for both near and far sampling', () => {
  const code=readFileSync(new URL('../app.js',import.meta.url),'utf8');
  const led=code.slice(code.indexOf('const NUM_PX_FN'),code.indexOf('gfxMoves(signMat)'));
  assert.match(led,/NUM_DOTS = 36, DEST_DOT = NUM_DOTS \+ 3/);
  assert.ok(led.includes('if (x < NUM) return x * PX;'));
  assert.ok(led.includes('if (x < ${DEST_DOT}.0) return -1.;'));
  assert.ok(led.includes('float offset = (x - ${DEST_DOT}.0) * PX + vSign.w;'));
  assert.ok(led.includes('signOffset(sl.w, (SIGN_DOTS_X - DEST_DOT) * PX_PER_DOT, en, now)'));
  assert.ok(led.includes('atlasX(dot.x + .5)') && led.includes('atlasX(vUv.x * DX)'));
});

test('local English stop and headsign aliases preserve supplied translations and unidentified names', () => {
  const he = "ביה''ח איכילוב/ויצמן";
  assert.equal(stopEnglish([0,0,21206,he,'']), 'Ichilov Hospital / Weizmann');
  assert.equal(stopEnglish([0,0,21206,he,'Clinic']), 'Clinic');
  assert.equal(stopEnglish([0,0,0,'תחנה לא ידועה/ויצמן','']), 'תחנה לא ידועה/ויצמן');
  assert.equal(destination('תל אביב יפו_רכבת מרכז','',true),'Tel Aviv-Yafo · Savidor Central Rail Station');
  assert.equal(destination('תל אביב יפו_רכבת מרכז','',false),'תל אביב יפו · רכבת מרכז');
  assert.equal(destination('תל אביב יפו_רכבת מרכז','Savidor',true),'Savidor');
  assert.equal(destination('עיר ללא תרגום','',true),'עיר ללא תרגום');
});

test('actual route loops match in order within the local stop survey', () => {
  const t=sourceTransit;
  for (const route of Object.values(t.routes)) {
    if (route.t!==3 || !route.sd.some((s,i)=>i && s<=route.sd[i-1])) continue;
    const flat=t.shapes[route.sh], pts=[], cum=[0];
    for(let i=0;i<flat.length;i+=2) {
      pts.push([flat[i],flat[i+1]]);
      if(i) cum.push(cum.at(-1)+Math.hypot(flat[i]-flat[i-2],flat[i+1]-flat[i-1]));
    }
    const d=orderedCalls(route,{pts,cum},t.stops);
    assert.ok(d,route.s);
    assert.equal(d.length,route.st.length);
    assert.ok(d.every((s,i)=>!i || s>d[i-1]));
    let j=1;
    for (const [i,s] of d.entries()) {
      while(j<cum.length-1 && cum[j]<s)++j;
      const [x,y]=t.stops[route.st[i]],[a,b]=pts[j-1],[c,e]=pts[j];
      const u=(s-cum[j-1])/(cum[j]-cum[j-1]||1);
      assert.ok(Math.hypot(x-a-u*(c-a),y-b-u*(e-b))<=20.01);
    }
  }
});

test('mobile cab keeps room for label wrapping in both directions', () => {
  const css=readFileSync('style.css','utf8');
  const panel=css.slice(css.lastIndexOf('body.driver #ck-hud'));
  assert.match(panel,/#ck-trip > div\s*\{[^}]*min-width:\s*0/);
  assert.match(panel,/#ck-next\s*\{[^}]*white-space:\s*normal/);
  assert.match(panel,/#ck-next\s*\{[^}]*overflow-wrap:\s*anywhere/);
  assert.match(panel,/#ck-next\s*\{[^}]*line-clamp:\s*3/);
});

test('cab resolves public terminal, hospital and rail names in both languages', () => {
  const st=[0,0,0,'ת.רק\'\'ל שאול המלך/דרך מנחם בגין',''];
  assert.equal(stopEnglish(st), 'Shaul HaMelech LRT Station / Menachem Begin Road');
  assert.equal(st[4], '');
  assert.equal(destination('תל אביב יפו_תחנה מרכזית', '', true), 'Tel Aviv-Yafo · Central Bus Station');
  assert.equal(destination('רמת גן_שער מזרחי שיבא', '', true), 'Ramat Gan · Sheba East Gate');
  assert.equal(destination('רמת גן_שער מזרחי שיבא', '', false), 'רמת גן · שער מזרחי שיבא');
  assert.equal(destination('רמת גן_מקום לא ידוע', '', true), 'רמת גן · מקום לא ידוע');
});

const demoFeed={
  stops:[
    [20,-5,103,"דרך ז'בוטינסקי",'',['east']],
    [20,5,104,"דרך ז'בוטינסקי",'',['west']],
    [20,-5,103,"דרך ז'בוטינסקי",'',['express']],
    [20,-5,107,"תחנה אחרת",'',['other']],
    [57,-4,103,"דרך ז'בוטינסקי",'',['shifted']],
    [20,-5,103,"בית חולים",'',['named']]
  ],
  routes:{
    east:{t:3,sh:0,st:[0],sd:[20]},
    west:{t:3,sh:1,st:[1],sd:[80]},
    express:{t:3,sh:0,st:[2],sd:[20]},
    other:{t:3,sh:0,st:[3],sd:[20]},
    shifted:{t:3,sh:0,st:[4],sd:[57]},
    named:{t:3,sh:0,st:[5],sd:[20]}
  }
};
const roads=[{pts:[[0,0],[100,0]],cum:[0,100]}, {pts:[[100,0],[0,0]],cum:[0,100]}];
test('only identical code, position and original name share a platform view', () => {
  const groups=stopGroups(demoFeed.stops);
  assert.deepEqual(groups[0],[0,2]);
  assert.equal(groups[0],groups[2]);
  for(const i of [1,3,4,5]) assert.deepEqual(groups[i],[i]);
  const t=sourceTransit;
  const savidor=t.stops.findIndex(st=>st[2]===24068);
  const ids=stopGroups(t.stops)[savidor];
  assert.ok(ids.length>1);
  assert.ok(new Set(ids.flatMap(i=>t.stops[i][5])).size>t.stops[savidor][5].length);
  assert.ok(t.routes[t.stops[savidor][5][0]].st.includes(savidor));
});

test('a model resolves the matching platform and rejects swapped or ambiguous directions', () => {
  const groups=stopGroups(demoFeed.stops);
  const west=[20,5,'דרך ז׳בוטינסקי',0], east=[20,-5,'דרך ז׳בוטינסקי',0];
  const model=(row,x=row[0],y=row[1])=>({x,y,surveyStop:row});
  const w=model(west),e=model(east,24,-7),swapped=model(west,20,-6);
  const original=structuredClone(demoFeed);
  const {byModel,target}=linkShelters(demoFeed,roads,[west,east],[w,e,swapped],groups);
  assert.equal(byModel.get(w),1);
  assert.equal(byModel.get(e),0);
  assert.equal(target.get(0),e);
  assert.ok(!byModel.has(swapped));
  const bad=[model([20,0,west[2],0]),model([90,-4,west[2],0]),model([20,-5,'תחנה',0])];
  for (const b of bad) assert.equal(linkShelters(demoFeed,roads,[b.surveyStop],[b],groups).byModel.size,0);
  const conflict=[22,-4,west[2],0];
  assert.equal(linkShelters(demoFeed,roads,[east,conflict],[e],groups).byModel.size,0);
  // The name is unique, but a relocated shelter across the road must
  // not receive the original platform's services.
  const single=[20,-5,'תחנה אחרת',0],other=model(single,20,6);
  assert.equal(linkShelters(demoFeed,roads,[single],[other],groups).byModel.size,0);
  assert.deepEqual(demoFeed,original);
});

test('21161 has a reciprocal same-side match using the available shape and direction', () => {
  const feed=sourceTransit;
  const i=feed.stops.findIndex(s=>s[2]===21161), row=[4385,554.4,'ת.רק״ל אהרונוביץ׳/דרך ז׳בוטינסקי',0];
  const point={x:4385,y:554.4,surveyStop:row},groups=stopGroups(feed.stops),shapes=[];
  const sh=feed.routes['41593'].sh, flat=feed.shapes[sh],pts=[],cum=[0];
  for(let n=0;n<flat.length;n+=2) {
    pts.push([flat[n],flat[n+1]]);
    if(n)cum.push(cum.at(-1)+Math.hypot(flat[n]-flat[n-2],flat[n+1]-flat[n-1]));
  }
  shapes[sh]={pts,cum};
  assert.equal(linkShelters(feed,shapes,[row],[point],groups).byModel.get(point),i);
  assert.equal(linkShelters(feed,[],[row],[point],groups).byModel.size,0);
});
