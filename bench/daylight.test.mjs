import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cityHour,daylight,weatherState,easeWeather,visibility} from '../daylight.mjs';
test('the traffic and lighting clocks use local civil time in both seasons',()=>{
  assert.equal(cityHour(Date.UTC(2026,0,10,21,30)),23.5);
  assert.equal(cityHour(Date.UTC(2026,6,10,21,30)),.5);
});
test('sun, windows and lamps stay continuous through the longest and shortest days',()=>{
  for(const month of [5,11]){
    const t=Date.UTC(2026,month,21);
    let p=daylight(t),maximum=0;
    for(let i=1;i<=8640;i++){
      const q=daylight(t+i*10000);
      assert.ok(Math.abs(Math.hypot(...q.dir)-1)<1e-8);
      assert.ok(Math.hypot(...q.dir.map((x,j)=>x-p.dir[j]))<.065);
      for(const k of ['lamps','night','day','moon','direct']){
        assert.ok(q[k]>=0&&q[k]<=1);
        assert.ok(Math.abs(q[k]-p[k])<.016,k);
      }
      maximum=Math.max(maximum,q.deg);p=q;
    }
    assert.ok(month===5?maximum>80:maximum>33&&maximum<36);
    assert.ok(daylight(t+6*3600000).dir[0]>0);
    assert.ok(daylight(t+13*3600000).dir[0]<0);
    assert.equal(daylight(t).lamps,1);
  }
});
test('cloud cover, drizzle and standing water damp independently',()=>{
 const dry=weatherState(),cur={...dry},rain=weatherState({weather_code:61,precipitation:2,cloud_cover:100});
 assert.ok(rain.rain>0&&rain.cloud===1);assert.equal(dry.rain,0);
 easeWeather(cur,rain,.1);assert.ok(cur.rain<rain.rain&&cur.wet>0);
 for(let i=0;i<80;i++)easeWeather(cur,rain,.1);
 assert.ok(cur.rain>.7);
 for(let i=0;i<25;i++)easeWeather(cur,dry,.1);
 assert.ok(cur.wet>.5&&cur.rain<.06);
 assert.equal(weatherState({precipitation:30,cloud_cover:120}).rain,1);
});

test('visibility retains rain, clouds and a clear focus through a zoom',()=>{
  const clear=visibility({},weatherState(),30);
  const cloud=visibility({},weatherState({cloud_cover:100}),30);
  const storm=weatherState({cloud_cover:100,precipitation:9});
  const rain=visibility({},storm,30);
  assert.ok(clear.near>cloud.near && cloud.near>rain.near);
  assert.ok(clear.far>cloud.far && cloud.far>rain.far);
  for(const d of [0,80,700,1300,8000]){
    const f=visibility({},storm,d);
    assert.ok(f.near>d && f.far>f.near);
  }
});
