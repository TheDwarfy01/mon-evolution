import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {EXERCISES} from './exercise-poses.mjs';
const folder=process.env.ANNY_EXERCISE_ASSETS;
test('Reject missing or invalid native rig, never use a substitute robot',{skip:!folder},async()=>{
 const {readAnnyRig}=await import('./anny-exercise-rig.mjs');
 assert.throws(()=>readAnnyRig(null));assert.throws(()=>readAnnyRig({version:1,vertices:13718,labels:['root'],parents:[-1]}));
});
for(const sex of ['male','female'])test('Native Anny '+sex+' mesh follows exercises and returns unchanged',{skip:!folder},async()=>{
 const THREE=await import('three');
 const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
 const {createAnnyExerciseRig,readAnnyRig}=await import('./anny-exercise-rig.mjs');
 const buf=await readFile(folder+'/anny-'+sex+'-long-morph.glb');
 const gltf=await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),'');
 const data=gltf.parser.json.meshes[0].extras.exerciseRig;
 const rigData=readAnnyRig(data);assert.equal(rigData.ids.length,13718*4);
 const body=gltf.scene,figure=new THREE.Group(),scene=new THREE.Scene();scene.add(figure);figure.add(body);
 body.updateMatrixWorld(true);
 const originals=[];body.traverse(o=>{if(o.isMesh)originals.push(o);});assert.equal(originals.length,8);
 const pos=originals[0].geometry.attributes.position;
 const bounds=new THREE.Box3().setFromBufferAttribute(pos),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()),scale=1.75/size.y;
 body.scale.setScalar(scale);body.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
 figure.updateWorldMatrix(true,true);
 const rig=createAnnyExerciseRig(body,figure,data),v=new THREE.Vector3();
 for(const weight of [0,.5,1]){
  for(const old of originals){old.morphTargetInfluences.fill(0);old.morphTargetInfluences[18]=weight;}
  const before=Array.from(originals[0].geometry.attributes.position.array);
  for(const ex of EXERCISES){
   const f=rig.apply(ex.id,.25,.55);
   assert.ok(f.points.length>=12&&f.points.every(p=>Number.isFinite(p.x+p.y+p.z)));
   const animated=[];body.traverse(o=>{if(o.isSkinnedMesh)animated.push(o);});
   assert.equal(animated.length,originals.length);assert.ok(originals.every(o=>!o.visible));
   let moved=false;
   for(const mesh of animated){
    assert.equal(mesh.material,originals[animated.indexOf(mesh)].material);
    assert.equal(mesh.morphTargetInfluences[18],weight);
    mesh.updateWorldMatrix(true,false);
    for(let i=0;i<13718;i+=131){
     mesh.getVertexPosition(i,v);
     assert.ok(Number.isFinite(v.x+v.y+v.z),'non-finite vertex '+ex.id);
     const staticPoint=originals[0].getVertexPosition(i,new THREE.Vector3());if(v.distanceTo(staticPoint)>.01)moved=true;
    }
   }
   assert.ok(moved,'no articulated surface displacement: '+ex.id);
  }
  rig.restore();
  assert.ok(originals.every(o=>o.visible));assert.deepEqual(Array.from(originals[0].geometry.attributes.position.array),before);
  assert.equal(figure.position.y,0);assert.equal(figure.rotation.x,0);
  let count=0;body.traverse(o=>{if(o.isSkinnedMesh)count++;});assert.equal(count,0);
 }
});
