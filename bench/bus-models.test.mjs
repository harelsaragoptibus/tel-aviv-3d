import test from 'node:test';
import assert from 'node:assert/strict';
import { Object3D } from 'three';
import { fleetStyle, busPose, followHinge, positionRib } from '../bus-models.js?v=142';

test('every operator has a style and unknown vehicles stay rigid', () => {
  assert.equal(new Set([3,5,15,16,18,25,34,35,14,23,40].map(op => fleetStyle(op)[1])).size,11);
  assert.equal(fleetStyle(4),fleetStyle(25));
  assert.equal(fleetStyle(39),fleetStyle(5));
  assert.equal(fleetStyle(97),fleetStyle(undefined));
  const ride = Object.freeze({veh:'DEMO'});
  assert.equal(busPose(ride,0,0,0,1),null);
});

test('the cab nose stays fixed and both bodies meet the connector on either turn', () => {
  for (const sign of [-1,1]) {
    const state={}, rib=new Object3D();
    for (let i=0;i<=100;i++) {
      const yaw=sign*i*.02, x=sign*12*Math.sin(yaw), y=sign*12*(1-Math.cos(yaw));
      followHinge(state,x,y,yaw,i);
      assert.ok(Math.abs(state.bend)<=.96);
      assert.ok(Math.hypot(state.frontX+5.2*Math.cos(yaw)-x-6*Math.cos(yaw),
        state.frontY+5.2*Math.sin(yaw)-y-6*Math.sin(yaw))<1e-8);
      for (const t of [0,1]) {
        positionRib(rib,state,yaw,t);
        const [cx,cy,half] = t ? [state.ax,state.ay,3] : [state.frontX,state.frontY,5.2];
        assert.ok(Math.abs(Math.hypot(rib.position.x-cx,-rib.position.z-cy)-half)<1e-8);
      }
    }
    assert.ok(state.bend*sign<-.2);
    followHinge(state,100,0,0,101);
    assert.equal(state.bend,0);
    assert.equal(state.endX,88);
    followHinge(state,100,0,1,110);
    assert.equal(state.bend,0);
  }
});
