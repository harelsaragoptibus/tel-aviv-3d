import test from 'node:test';
import assert from 'node:assert/strict';
import {leafShader,coverShader,leafFall} from '../soil-cover.mjs';
import {SURF_GLSL} from '../surf.js';

test('both soil resolutions and scanned streets share the bounded near pass',()=>{
  for(const shader of [coverShader(1024),coverShader(2048),SURF_GLSL])assert.ok(shader.includes(leafShader));
  assert.match(leafFall,/fallenLeaves\(p,.*cover.*px,false\)/);
  assert.match(SURF_GLSL,/fallenLeaves\(p,2\.25\*dens,px,true\)/);
  assert.match(leafShader,/#ifndef CITY_FALLEN_LEAVES/);
  assert.match(leafShader,/smoothstep\(\.015,\.05,px\)/);
  assert.doesNotMatch(leafShader,/texture\(|mH\(|dFdx|dFdy|fwidth/);
});

// CPU reference for the shader's packed cell attributes, including signed city coordinates.
const [a,b,c,d,e]=[...leafShader.matchAll(/(\d{5,})u/g)].map(m=>Number(m[1]));
const [,scale,reach]=leafShader.match(/scale=([\d.]+), reach=([\d.]+)/).map(Number);
function leaf(x,y){
  let h=Math.imul(a,x)+Math.imul(b,y)+c;
  h=Math.imul(h^(h>>>16),d);
  h=Math.imul(h^(h>>>13),e);
  h^=h>>>16;
  return {u:((h&63)+.5)/64,v:(((h>>>6)&63)+.5)/64,chance:((h>>>24)+.5)/256};
}

test('no visible rows at Kochav, Maoz, Midron and the diverted bike lane',()=>{
  assert.match(leafShader,/vec2\(uvec2\(h,h>>6u\)&63u\)\+\.5\)\/64\./);
  for(const [x,z] of [[-841,-1469],[1952,-2721],[-3650,5967],[467,2958]]){
    const ix=Math.floor((.8*x-.6*z)*scale),iy=Math.floor((.6*x+.8*z)*scale);
    const bins=Array(16).fill(0);
    let street=0;
    for(let i=ix;i<ix+64;i++)for(let j=iy;j<iy+64;j++){
      const {u,v,chance}=leaf(i,j);
      if(chance<.79)bins[Math.floor(4*u)+4*Math.floor(4*v)]++;
      if(chance<.006*2.25)street++;
    }
    // The old centres were confined to the four middle bins under a tree.
    assert.ok(bins.every(n=>n>130&&n<270),JSON.stringify(bins));
    assert.ok(street>20&&street<92,street+' ambient flecks per 4096 cells');
  }
});

test('the four-cell window includes both tips, even when a leaf crosses a corner',()=>{
  assert.ok(scale*.058*Math.hypot(1,.11)<reach&&reach<.5);
  assert.match(leafShader,/floor\(q-reach\)/);
  for(let x=-16;x<16;x++)for(let y=-16;y<16;y++){
    const {u,v}=leaf(x,y);
    for(const [i,d] of [[x,u],[y,v]])for(const edge of [-reach,reach]){
      const at=i+d+edge,first=Math.floor(at-reach);
      assert.ok((i===first||i===first+1)&&at-i>=-reach);
    }
  }
});
