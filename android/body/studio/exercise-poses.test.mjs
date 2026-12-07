import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES,exerciseById,exercisePose,formatSeconds,makeRoutine} from './exercise-poses.mjs';
test('every exercise has finite nonzero and periodic direction vectors',()=>{
 assert.equal(EXERCISES.length,50);
 assert.equal(new Set(EXERCISES.map(e=>e.id)).size,50);
 for(const e of EXERCISES){
  assert.ok(e.seconds>0&&e.tip&&e.label);
  for(const phase of [0,.125,.25,.5,.75,.875,1]){
   const pose=exercisePose(e.id,phase);
   assert.ok([pose.body.pitch,pose.body.bend,pose.body.raise].every(Number.isFinite));
   for(const side of ['l','r'])for(const limb of ['upper','lower','thigh','calf','foot']){
    const v=pose[side][limb];
    assert.equal(v.length,3);assert.ok(v.every(Number.isFinite));
    assert.ok(Math.hypot(...v)>.01);
   }
  }
  assert.deepEqual(exercisePose(e.id,0),exercisePose(e.id,1));
  assert.notDeepEqual(exercisePose(e.id,0),exercisePose(e.id,.25));
 }
});
test('sessions are finite and only reference implemented exercises',()=>{
 for(const minutes of [5,10,15])for(const level of ['beginner','intermediate'])for(const child of [false,true]){
  const plan=makeRoutine(minutes,level,child);
  assert.ok(plan.every(e=>exerciseById(e.id)&&e.seconds>0&&e.rest>=0));
  const sum=plan.reduce((n,e)=>n+e.seconds+e.rest,0);
  assert.ok(sum<=minutes*60&&sum>minutes*60-plan.length);
  assert.equal(plan.at(-1).rest,0);
  if(child)assert.ok(plan.every(e=>exerciseById(e.id).group!=='strength'));
 }
});
test('clock formatting',()=>{assert.equal(formatSeconds(0),'00:00');assert.equal(formatSeconds(65.9),'01:05');assert.equal(formatSeconds(-2),'00:00');});

test('floor exercises use horizontal body poses and standing exercises do not',()=>{
 for(const id of ['pushup','plank','mountainClimber','birdDog','gluteBridge','deadBug','crunch']){
  const p=exercisePose(id,.25);assert.equal(p.body.floor,true);assert.ok(Math.abs(p.body.pitch)>1.5);
 }
 assert.equal(exercisePose('walk',.25).body.floor,false);
 assert.ok(exercisePose('hipHinge',.5).body.bend>0);
 assert.ok(exercisePose('jack',.25).body.raise>0);
});
