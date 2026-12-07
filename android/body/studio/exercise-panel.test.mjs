import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from './exercise-poses.mjs';
import {robotFrame,activityPlan} from './exercise-panel.mjs';
test('all 50 robot movements have finite coordinates and complete limbs',()=>{
 for(const e of EXERCISES)for(const phase of [0,.25,.5,.75,1]){
  const frame=robotFrame(e.id,phase);assert.equal(Object.keys(frame.j).length,17);
  for(const v of Object.values(frame.j)){assert.equal(v.length,3);assert.ok(v.every(Number.isFinite));assert.ok(v[1]>=0);}
  for(const [a,b] of frame.segments){assert.ok(frame.j[a]&&frame.j[b]);assert.ok(Math.hypot(...frame.j[a].map((v,i)=>v-frame.j[b][i]))>.01);}
 }
});
test('gentle routines exclude jumping and respect requested duration',()=>{
 for(const m of [5,10,15]){const p=activityPlan(m,'beginner');assert.ok(p.every(e=>!['jack','run','pushup'].includes(e.id)));assert.ok(p.reduce((n,e)=>n+e.seconds+e.rest,0)<=m*60);}
});
