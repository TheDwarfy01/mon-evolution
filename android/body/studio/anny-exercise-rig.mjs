import * as THREE from 'three';
import {exercisePose} from './exercise-poses.mjs';

// The original Anny geometry, materials and current morph weights are reused.
// Native Anny skeletal weights are exported at build time with the GLB.
// A hidden static mesh is kept only for the exact resting/measurement view.
function decode64(s,Type){
 const bytes=Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 return new Type(bytes.buffer);
}
export function readAnnyRig(data){
 if(data?.version!==1||data.vertices!==13718||!Array.isArray(data.labels)||!Array.isArray(data.parents))throw Error('Articulations Anny absentes');
 const n=data.labels.length,parents=data.parents;
 if(n<15||n>256||parents.length!==n||new Set(data.labels).size!==n||parents.some((p,i)=>!Number.isInteger(p)||p< -1||p>=i)||parents.filter(p=>p===-1).length!==1)throw Error('Hiérarchie Anny invalide');
 const ids=decode64(data.indices,Uint16Array),weights=decode64(data.weights,Float32Array),morphs=decode64(data.jointMorphs,Float32Array);
 if(ids.length!==data.vertices*4||weights.length!==ids.length||morphs.length!==21*n*3)throw Error('Taille du squelette invalide');
 if(ids.some(i=>i>=n)||weights.some(w=>!Number.isFinite(w)||w<0)||morphs.some(x=>!Number.isFinite(x)))throw Error('Données du squelette invalides');
 for(let i=0;i<weights.length;i+=4)if(Math.abs(weights[i]+weights[i+1]+weights[i+2]+weights[i+3]-1)>1e-4)throw Error('Poids articulaires invalides');
 return {n,parents,labels:data.labels,ids,weights,morphs};
}
export function createAnnyExerciseRig(body,figure,data){
 const d=readAnnyRig(data);
 const originals=[];body.traverse(o=>{if(o.isMesh&&!o.isSkinnedMesh)originals.push(o);});
 if(!originals.length||originals.some(o=>o.geometry.attributes.position.count!==13718||o.morphTargetInfluences?.length!==20))throw Error('Topologie du mannequin incompatible');
 const bones=d.labels.map(name=>{const b=new THREE.Bone();b.name=name;return b;});
 const byName=new Map(bones.map(b=>[b.name,b]));
 const get=(...names)=>names.map(n=>byName.get(n)).find(Boolean);
 const limbs=['L','R'].map(side=>({
  upper:get('upperarm01.'+side),lower:get('lowerarm01.'+side),hand:get('wrist.'+side,'hand.'+side,'hand01.'+side),
  thigh:get('upperleg01.'+side),calf:get('lowerleg01.'+side),foot:get('foot.'+side),toe:get('toe1-1.'+side,'toe2-1.'+side,'toe.'+side)
 }));
 if(limbs.some(r=>['upper','lower','hand','thigh','calf','foot'].some(k=>!r[k])))throw Error('Articulation native incomplète');
 const roots=[],pairs=[],positions=bones.map(()=>new THREE.Vector3());
 let skeleton=null,signature='',enabled=false,restFloor=0;
 const point=new THREE.Vector3(),end=new THREE.Vector3(),direction=new THREE.Vector3(),target=new THREE.Vector3(),delta=new THREE.Quaternion(),world=new THREE.Quaternion(),parent=new THREE.Quaternion(),orientation=new THREE.Quaternion();
 function restore(){
  if(!enabled)return;
  for(const [old,skin,wasVisible] of pairs){old.visible=wasVisible;skin.removeFromParent();skin.geometry.dispose();}
  for(const root of roots)root.removeFromParent();
  skeleton?.dispose();skeleton=null;roots.length=0;pairs.length=0;enabled=false;signature='';
  figure.position.y=0;figure.rotation.x=0;figure.updateWorldMatrix(true,true);
 }
 function updateRest(influences){
  const key=influences.join(',');
  if(signature===key)return;
  const n=d.n*3;
  for(let i=0;i<d.n;i++){
   const k=i*3;positions[i].set(d.morphs[k],d.morphs[k+1],d.morphs[k+2]);
   for(let j=0;j<20;j++){
    const w=Number(influences[j])||0,idx=(j+1)*n+k;
    if(w){positions[i].x+=w*d.morphs[idx];positions[i].y+=w*d.morphs[idx+1];positions[i].z+=w*d.morphs[idx+2];}
   }
  }
  figure.rotation.set(0,0,0,'YXZ');figure.position.y=0;
  for(let i=0;i<d.n;i++){
   bones[i].position.copy(positions[i]);if(d.parents[i]>=0)bones[i].position.sub(positions[d.parents[i]]);
   bones[i].quaternion.identity();
  }
  body.updateWorldMatrix(true,true);
  skeleton.calculateInverses();
  for(const [old,skin] of pairs){
   skin.updateWorldMatrix(true,false);skin.bind(skeleton,skin.matrixWorld);
   for(let j=0;j<20;j++)skin.morphTargetInfluences[j]=old.morphTargetInfluences[j];
  }
  restFloor=Math.min(...limbs.map(r=>(r.toe||r.foot).getWorldPosition(new THREE.Vector3()).y));
  signature=key;
 }
 function enable(){
  if(enabled)return;
  try{
   for(let i=0;i<d.n;i++){const p=d.parents[i];if(p<0){body.add(bones[i]);roots.push(bones[i]);}else bones[p].add(bones[i]);}
   skeleton=new THREE.Skeleton(bones);
   for(const old of originals){
    const geometry=old.geometry.clone();
    geometry.setAttribute('skinIndex',new THREE.BufferAttribute(d.ids,4));geometry.setAttribute('skinWeight',new THREE.BufferAttribute(d.weights,4));
    const skin=new THREE.SkinnedMesh(geometry,old.material);
    skin.name=old.name+'-animated';skin.position.copy(old.position);skin.quaternion.copy(old.quaternion);skin.scale.copy(old.scale);
    skin.morphTargetDictionary={...old.morphTargetDictionary};skin.morphTargetInfluences=[...old.morphTargetInfluences];
    skin.frustumCulled=false;skin.renderOrder=old.renderOrder;
    old.parent.add(skin);pairs.push([old,skin,old.visible]);old.visible=false;
   }
   enabled=true;updateRest(originals[0].morphTargetInfluences);
  }catch(e){enabled=true;restore();throw e;}
 }
 function aim(b,next,v){
  if(!b||!next)return;
  b.getWorldPosition(point);next.getWorldPosition(end);direction.subVectors(end,point);
  if(direction.lengthSq()<1e-10)return;
  target.set(...v).normalize().applyQuaternion(orientation);
  delta.setFromUnitVectors(direction.normalize(),target);
  b.getWorldQuaternion(world);b.parent.getWorldQuaternion(parent);
  b.quaternion.copy(parent.invert().multiply(delta).multiply(world)).normalize();
  b.updateWorldMatrix(false,true);
 }
 function apply(id,phase,yaw){
  enable();updateRest(originals[0].morphTargetInfluences);
  for(const b of bones)b.quaternion.identity();
  for(const [old,skin] of pairs)for(let i=0;i<20;i++)skin.morphTargetInfluences[i]=old.morphTargetInfluences[i];
  figure.position.y=0;const pose=exercisePose(id,phase);
  figure.rotation.set(pose.body.pitch,yaw,0,'YXZ');figure.updateWorldMatrix(true,true);
  figure.getWorldQuaternion(orientation);
  const lower=get('spine01','spine02'),upper=get('spine04','spine03','neck01');
  if(pose.body.bend)aim(lower,upper,[0,Math.cos(pose.body.bend),Math.sin(pose.body.bend)]);
  for(const r of limbs){
   r.upper.getWorldPosition(point);figure.worldToLocal(point);
   const p=pose[point.x>=0?'l':'r'];
   aim(r.upper,r.lower,p.upper);aim(r.lower,r.hand,p.lower);aim(r.thigh,r.calf,p.thigh);aim(r.calf,r.foot,p.calf);
   if(r.toe&&!pose.body.floor)aim(r.foot,r.toe,p.foot);
  }
  const contacts=limbs.flatMap(r=>[r.foot,r.toe].filter(Boolean));
  if(pose.body.floor&&!pose.body.supine)contacts.push(...limbs.flatMap(r=>[r.hand,r.calf]));
  if(pose.body.supine)contacts.push(...[get('head'),get('root')].filter(Boolean));
  const min=Math.min(...contacts.map(b=>b.getWorldPosition(new THREE.Vector3()).y));
  figure.position.y=restFloor-min+pose.body.raise+(pose.body.supine?.08:0);
  figure.updateWorldMatrix(true,true);
  const frameBones=limbs.flatMap(r=>[r.upper,r.lower,r.hand,r.thigh,r.calf,r.foot,r.toe]).concat([get('head'),get('root')]).filter(Boolean);
  return {points:frameBones.map(b=>b.getWorldPosition(new THREE.Vector3())),floor:pose.body.floor};
 }
 return {apply,restore};
}
