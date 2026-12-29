import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, OrthographicCamera, Box3, Vector3 } from 'three';
import { paintVisibility } from '../road-paint.mjs';
import { registerRoads } from '../road-surfaces.mjs';
import { Group, MeshBasicMaterial } from 'three';

test('non-pickable paint follows the nearest edge with a margin on zoom out',()=>{
  const camera=new PerspectiveCamera(52), dirty=new Set();
  const part=x=>({box:new Box3(new Vector3(x,-3,0),new Vector3(5000,0,300)), offset:3});
  const layers={asphalt:part(3500),kerbFace:part(4000),kerbD:part(398),kerbK:part(398),kerb:part(1450),mark:part(1220)};
  const active=new Map([[0,layers]]);
  const check=()=>{dirty.clear();paintVisibility(camera,active,dirty,720);};
  paintVisibility(new OrthographicCamera(),active,dirty,720);
  assert.equal(dirty.size,0);
  check();
  assert.equal(layers.kerbD.ink,false);
  assert.equal(layers.kerbK.ink,true);
  assert.equal(layers.kerb.ink,false);
  assert.equal(layers.mark.ink,false);
  assert.equal(layers.kerbFace.ink,undefined);
  assert.equal(layers.asphalt.offset,3);
  camera.position.x=55;check();
  assert.equal(layers.kerbD.ink,true);
  layers.kerbD.offset=7;
  camera.position.x=-3;check();
  assert.equal(layers.kerbD.offset,7);
  camera.position.x=-94;check();
  assert.equal(layers.kerbD.ink,false);
  assert.equal(layers.kerbD.offset,null);
  camera.fov=20;check();
  assert.ok(layers.kerb.ink && layers.mark.ink && layers.kerbD.ink);
});

test('off-screen road paint may reuse the same GPU slot without stale vertices',()=>{
  const world=new Group(), camera=new PerspectiveCamera(52);
  const material=new MeshBasicMaterial();
  const cells=[0,1700,3400].map(x=>({box:[x,0,x+4,3],ids:[x],ends:[]}));
  const stream={watch(box,build,install){
    const gen=build();let r;
    do r=gen.next();while(!r.done);
    install(r.value);
  }};
  const pages=registerRoads(cells,{stream,world,camera,roadMeshes:new Set(),
    materials:new Map([['kerbD',material]]),styles:{kerbD:[0,.1]},flatLayer(){},
    drawRoad(x,{kerbD:p}){
      p.idx.push(0,1,2); p.pos.push(x,0,0,x+4,0,0,x,0,3); p.n=3;
    }});
  for(const x of [0,1700,3400,1700,0]){
    camera.position.x=x;
    pages.flush();
    const mesh=world.children[0].children[0], g=mesh.geometry;
    assert.equal(g.drawRange.count,3);
    assert.equal(g.attributes.position.getX(g.index.getX(0)),x);
  }
});
