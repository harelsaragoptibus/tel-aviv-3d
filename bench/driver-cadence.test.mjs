import test from 'node:test';
import assert from 'node:assert/strict';
import {waitForPlan} from '../driver-cadence.mjs';

test('following and priority changes immediately clear a scheduled delay',()=>{
  for(const [r,urgent] of [[250,false],[20,false],[1500,true],[3000,true]]){
    const d={planPeriod:.198,planLeft:.17};
    assert.equal(waitForPlan(d,15,r*r,urgent,1/60),false);
    assert.equal(d.planPeriod,0);
    assert.equal(d.planLeft,0);
  }
});
test('distant drivers keep independent clocks, evenly staggered through a full period',()=>{
  for(const hz of [15,24,30,60,90,120]){
    const dt=1/hz;
    const bins=new Set();
    for(let id=1;id<=80;id++){
      let held=0,age=0,n=0;
      const d={};
      for(let tick=1;tick<=hz*4;tick++){
        if(waitForPlan(d,id,4e6,false,dt))held+=dt;
        else{
          if(!n)bins.add(tick);
          assert.ok(held+dt<.216);
          age+=held+dt;held=0;n++;
        }
        d.saved=held;
      }
      assert.ok(Math.abs(age+held-4)<1e-9);
      assert.ok(n>=19 && n<=Math.min(22,hz*2+1));
    }
    assert.ok(bins.size>=Math.floor(.198*hz));
  }
  assert.equal(waitForPlan({planPeriod:.198,planLeft:.048,saved:.15},2,4e6,false,.05),false);
});
test('cadence follows road distance, keeps phase across a ring and never skips an overdue plan',()=>{
  const d={planPeriod:.146,planLeft:.073,saved:.073};
  assert.ok(waitForPlan(d,13,640*640,false,.025));
  assert.ok(Math.abs(d.planLeft-.014)<1e-8);
  assert.equal(d.planPeriod,.078);
  assert.equal(waitForPlan(d,13,1500*1500,false,.035),false);
  assert.equal(d.planPeriod,.146);
  assert.equal(waitForPlan({planPeriod:.198,planLeft:.19,saved:.18},23,2500**2,false,.06),false);
  assert.equal(waitForPlan({planPeriod:.198,planLeft:.19},88,2500**2,false,.35),false);
});
test('alternating slow and fast frames never synchronize an entire far fleet',()=>{
  const a=Array.from({length:320},()=>({saved:0}));
  for(let i=0;i<200;i++){
    const dt=[.083,.017,.033,.025,.021][i%5];let active=0;
    for(let k=0;k<a.length;k++){
      const d=a[k];
      if(waitForPlan(d,k,2400**2,false,dt))d.saved+=dt;
      else{d.saved=Math.max(0,d.saved+dt-.25);active++;}
      assert.ok(d.saved<.234);
    }
    assert.ok(active<a.length*.86,active);
  }
});
