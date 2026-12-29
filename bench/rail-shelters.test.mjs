import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {railShelter,railInterference} from '../rail-shelters.mjs';
const {rails}=JSON.parse(readFileSync(new URL('../meta.json',import.meta.url)));
function gap(x,y){
  let g=Infinity;
  for(const {p,tunnel,bridge} of rails) if(!tunnel&&!bridge)for(let j=2;j<p.length;j+=2){
    const a=p[j-2],b=p[j-1],dx=p[j]-a,dy=p[j+1]-b;
    const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
    g=Math.min(g,Math.hypot(x-a-dx*t,y-b-dy*t));
  }
  return g;
}
for(const b of [
 {i:78274,h:5.5,pts:[[1730.25,2195.5],[1733.25,2197.25],[1729.25,2204.5],[1726.25,2202.75]]},
 {i:77350,h:9.3,pts:[[6192.75,2021.75],[6195.5,2012.75],[6273.25,2037.5],[6270.25,2046.25]]}
])test('rail canopy '+b.i+' clears every track, including its supports',()=>{
 b.railShelter=railShelter(b);
 assert.ok(b.railShelter.posts.length>=6);
 assert.equal(railInterference(b,gap),false);
 b.railShelter.posts.push(b.i===78274?[1729.8,2200]:[6194,2017.7]);
 assert.equal(railInterference(b,gap),true);
});
