/* MakeHuman Studio v2 for Mon Évolution IMC.
 * Original implementation with Three.js (MIT); source GLBs are CC0 assets.
 * Large rigged character + actual textures, separate hair and clothing meshes.
 * The old v1 procedural painter is deliberately not loaded.
 */
import * as THREE from 'three';
import { EXERCISES, exerciseById, exercisePose, formatSeconds, makeRoutine } from './exercise-poses.mjs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { profileCategory, allowedOutfitsFor } from './profile-rules.mjs';
import { FACE_CHOICES,faceMorphsFor } from './face-presets.mjs';
import { latestMeasurements, visualRatios, deformPosition } from './measurement-morph.mjs';
import { createStudioMarkers } from './measurement-markers.mjs';
import { estimatedThighIntensity,softenInnerThigh } from './thigh-fill.mjs';
import { readVisualOverrides,recordVisualOverrides,resolveVisualMeasurements } from './visual-overrides.mjs';
import { isStudioEnabled, setStudioEnabled } from './visibility-preference.mjs';
import { hideMaskFor, coveredTriangle, behindOpaqueGarment } from './clothing-coverage.mjs';
import { maskIndexedTriangles, touchesExposedArm, touchesSleeveOpening } from './skin-triangle-mask.mjs';
import {applyUniformBodySkin} from './skin-material.mjs';
import { estimateVisualMeasurements, readVisualMode, writeVisualMode } from './visual-defaults.mjs';

(()=>{
'use strict';
const section=document.getElementById('body-measurements');
const stage=document.getElementById('bm-model');
const root=document.getElementById('bm-main');
const bridge=window.AndroidBackup;
if(!section||!stage||!root||!bridge||typeof bridge.makeHumanStudioState!=='function')return;
const HAIRS={
 short02:'Court naturel',short04:'Court soigné',bob02:'Carré',
 long01:'Long',ponytail01:'Queue-de-cheval',braid01:'Tresse',afro01:'Bouclé'
};
const CLOTHES={
 // A single stable outfit avoids abrupt leg-color boundaries and garment swaps.
 classic:{label:'T-shirt et jean',files:['clothing_tshirt.glb','clothing_jeans.glb','clothing_shoes.glb']}
};
// Only licensed fitted garment meshes are exposed in the profile-specific choices.
const css=document.createElement('style');
css.id='makehuman-studio-style';
css.textContent=[
 '#body-measurements #bm-model.bm-makehuman-active{position:relative!important;isolation:isolate!important;background:radial-gradient(ellipse at 55% 35%,#28536b,#0f263b 78%)!important;}',
 '#body-measurements #bm-model canvas.bm-makehuman-canvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;display:block!important;z-index:2!important;touch-action:pan-y;border-radius:12px;}',
 '#body-measurements .bm-mh-panel{display:flex!important;align-items:center;justify-content:center;gap:9px;flex-wrap:wrap;margin:10px 0 14px!important;padding:11px;border:1px solid #2d6279;border-radius:13px;background:#12354c;}',
 '#body-measurements .bm-mh-panel button{cursor:pointer;border:1px solid #6fcfb9;border-radius:11px;padding:10px 14px;background:#185f68;color:#effffb;min-height:43px;font-weight:650;}',
 '#body-measurements .bm-mh-panel span{font-size:11px;color:#b9d7df;text-align:center;line-height:1.35;width:100%;}',
 '#body-measurements .bm-studio-controls{display:flex;gap:9px;flex-wrap:wrap;justify-content:space-between;margin:10px 0 5px;}',
 '#body-measurements .bm-studio-controls label{flex:1 1 120px;font-size:12px;color:#c7e9ef;}',
 '#body-measurements .bm-studio-controls select{background:#103448;color:#e8f9ff;border:1px solid #457e8d;border-radius:8px;min-height:40px;margin-top:4px;padding:7px;width:100%;}',
 '#body-measurements .bm-shape-controls{display:flex;gap:6px;align-items:stretch;flex-wrap:wrap;margin:5px 0 8px}',
 '#body-measurements .bm-shape-controls button{flex:1 1 90px;min-width:0;cursor:pointer;border:1px solid #47788b;border-radius:9px;background:#153b52;color:#e8fbff;padding:8px 6px;min-height:41px;font-size:11px}',
 '#body-measurements .bm-shape-controls button[aria-pressed="true"]{background:#1b706e;border-color:#8feeda;color:#fff;font-weight:800}',
 '#body-measurements .bm-shape-warning{width:100%;font-size:11px;color:#bdd8df;line-height:1.4;margin:2px 0 0}',
 '#body-measurements .bm-exercise-panel summary{cursor:pointer;font-size:15px;font-weight:750;padding:5px 0;}',
 '#body-measurements .bm-sport-transport{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:12px 0;}',
 '#body-measurements .bm-sport-transport button{min-height:54px;border-radius:10px;border:1px solid #639ba3;background:#183c52;color:#fff;font-size:13px;font-weight:750;cursor:pointer;padding:7px 3px;}',
 '#body-measurements .bm-sport-transport button:first-child{background:#17665b;border-color:#79d6c1;}',
 '#body-measurements .bm-sport-transport button:last-child{background:#633940;border-color:#ca9398;}',
 '#body-measurements .bm-exercise-panel button:disabled{opacity:.42;cursor:default;}',
 '#body-measurements .bm-sport-state{font-size:13px;font-weight:750;color:#c5f8ee;margin:8px 0 2px;}',
 '#body-measurements .bm-sport-clock{font-size:25px;font-weight:750;font-variant-numeric:tabular-nums;margin:0 0 7px;}',
 '#body-measurements .bm-sport-progress{width:100%;height:8px;accent-color:#6fcfb9;}',
 '#body-measurements .bm-sport-extra{border-top:1px solid #47788b;padding-top:8px;margin-top:8px;}',
 '#body-measurements #bm-model.bm-exercise-view{height:clamp(285px,48vh,410px)!important;min-height:285px!important;}',
 '#body-measurements #bm-model.bm-exercise-view .bm-point,#body-measurements #bm-model.bm-exercise-view .bm-studio-landmarks,#body-measurements #bm-model.bm-exercise-view .bm-studio-density{display:none!important;}',
 '#body-measurements #bm-main.bm-table-only .bm-studio-controls,#body-measurements #bm-main.bm-table-only .bm-shape-controls{display:none!important;}'
].join('\n');
document.head.append(css);
const panel=document.createElement('div');panel.className='bm-mh-panel';
const btn=document.createElement('button');btn.type='button';btn.textContent='Installer le modèle 3D Studio';
const note=document.createElement('span');note.setAttribute('role','status');
note.textContent='Module distinct de l’APK · textures, vêtements, cheveux et animation';
panel.append(btn,note);stage.before(panel);
const controls=document.createElement('div');controls.className='bm-studio-controls';
function selectOption(label,options){
 const field=document.createElement('label');
 field.textContent=label;
 const select=document.createElement('select');
 for(const [key,text] of options){
  const el=document.createElement('option');el.value=key;el.textContent=text;select.append(el);
 }
 field.append(select);controls.append(field);return select;
}
const hairSel=selectOption('Coiffure',Object.entries(HAIRS));
// Use only facial shape keys confirmed to exist in the actual exported GLB.
const faceSel=selectOption('Visage',FACE_CHOICES.map(o=>[o.id,o.label]));
const clothSel=selectOption('Tenue',Object.entries(CLOTHES).map(([id,o])=>[id,o.label]));
// Only one authorized outfit remains, so hide the unnecessary choice.
clothSel.parentElement.hidden=true;
panel.insertAdjacentElement('afterend',controls);
// Display modes only change the artistic 3D body; not the records or growth data.
const shapeControls=document.createElement('div');shapeControls.className='bm-shape-controls';
const modeButtons=new Map();
for(const [mode,label] of [['measured','Mes mesures'],['neutral','↺ Réinitialiser'],['estimated','≈ Selon mon poids']]){
 const button=document.createElement('button');button.type='button';button.textContent=label;
 button.setAttribute('aria-pressed','false');button.title=label;
 button.addEventListener('click',()=>setVisualMode(mode));
 modeButtons.set(mode,button);shapeControls.append(button);
}
const shapeWarning=document.createElement('p');shapeWarning.className='bm-shape-warning';
shapeWarning.textContent='Le rendu est indicatif. Rien ne sera effacé ni ajouté à ton historique.';
shapeControls.append(shapeWarning);controls.insertAdjacentElement('afterend',shapeControls);
const canvas=document.createElement('canvas');canvas.className='bm-makehuman-canvas';
canvas.setAttribute('aria-label','Mannequin 3D MakeHuman habillé');canvas.setAttribute('role','img');
stage.append(canvas);
const parser=new GLTFLoader();
let renderer=null,scene=null,camera=null,mixer=null,figure=null,body=null,lighting=null;
let active=false,busy=false,disposed=false,autoShowAfterInstall=false,currentKey='',oldStatus='',firstRun=true;
let lastY=0,yaw=0,pointer=null,raf=0,profileId='',lastProfileCheck=0;
let studioBounds=null,studioMarkers=null,markerProfile=null,studioBones=[];
// The session is local and voluntary. Counts are manual, never inferred from motion.
const exerciseState={id:'idle',phase:0,elapsed:0,manual:0,speed:1,playing:false,rest:0,resting:false,plan:[],step:0};
let exerciseRig=null,exerciseRigSource=null,exerciseBase=null,exerciseProfile=null,exerciseSpine=null;
let sportYaw=0,sportCamera=null;
const inSport=()=>exercisePanel.open&&exerciseState.id!=='idle';
const exercisePanel=document.createElement('details');
exercisePanel.className='bm-exercise-panel';exercisePanel.hidden=true;
exercisePanel.style.cssText='margin:10px 0;padding:10px;border:1px solid #47788b;border-radius:12px;background:#12354c;color:#e8fbff';
const exerciseTitle=document.createElement('summary');exerciseTitle.textContent='Animation et exercices';exercisePanel.append(exerciseTitle);
const exerciseControls=document.createElement('div');exerciseControls.className='bm-studio-controls';
exercisePanel.append(exerciseControls);shapeControls.after(exercisePanel);
function sportSelect(label,options){
 const l=document.createElement('label');l.textContent=label;
 const s=document.createElement('select');
 for(const [id,name] of options){const o=document.createElement('option');o.value=id;o.textContent=name;s.append(o);}
 l.append(s);exerciseControls.append(l);return s;
}
const movement=sportSelect('Démonstration',[['idle','Au repos']]);movement.value='idle';
function populateSportOptions(child){
 const current=movement.value;
 movement.replaceChildren(new Option('Au repos','idle'));
 for(const [group,label] of [['cardio','Cardio'],['strength','Renforcement'],['mobility','Mobilité']]){
  const list=EXERCISES.filter(e=>e.group===group&&(!child||['walk','stepTouch','openArms','reach','heelTap','armCircle','reverseCircle'].includes(e.id)));
  if(!list.length)continue;
  const opt=document.createElement('optgroup');opt.label=label;
  for(const e of list)opt.append(new Option(e.label,e.id));
  movement.append(opt);
 }
 movement.value=Array.from(movement.options).some(o=>o.value===current)?current:'idle';
}
populateSportOptions(false);
const speed=sportSelect('Vitesse',[.25,.5,.75,1,1.5,2].map(n=>[n,'×'+n]));speed.value='1';
const view=sportSelect('Angle de vue',[['auto','Automatique'],['front','De face'],['three','Trois quarts'],['side','De profil']]);
const stateLabel=document.createElement('p');stateLabel.className='bm-sport-state';stateLabel.setAttribute('role','status');
const clock=document.createElement('p');clock.className='bm-sport-clock';
const progress=document.createElement('progress');progress.className='bm-sport-progress';progress.max=1;progress.value=0;progress.setAttribute('aria-label','Progression');
const transport=document.createElement('div');transport.className='bm-sport-transport';
exercisePanel.append(stateLabel,clock,progress,transport);
const extra=document.createElement('details');extra.className='bm-sport-extra';
const extraTitle=document.createElement('summary');extraTitle.textContent='Séance, repos et répétitions';extra.append(extraTitle);
const advanced=document.createElement('div');advanced.className='bm-studio-controls';extra.append(advanced);
const duration=sportSelect('Durée de séance',[[5,'5 minutes'],[10,'10 minutes'],[15,'15 minutes']]);advanced.append(duration.parentElement);
const level=sportSelect('Niveau',[['beginner','Débutant'],['intermediate','Intermédiaire']]);advanced.append(level.parentElement);
const buttons=document.createElement('div');buttons.className='bm-shape-controls';extra.append(buttons);
function sportButton(label,action,target=buttons){
 const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',action);target.append(b);return b;
}
function resetView(){
 const id=exerciseState.id, floor=exercisePose(id,0).body.floor;
 const frontal=['lateral','sideLeg','stepTouch','jack','lowJack','sideLunge','openArms','armCircle','reverseCircle'].includes(id);
 sportYaw=view.value==='front'?0:view.value==='three'?Math.PI/4:view.value==='side'?Math.PI/2:floor?Math.PI*.43:frontal?Math.PI*.08:Math.PI*.28;
}
view.addEventListener('change',()=>{resetView();renderOnce();});
const playSport=sportButton('▶ Lire',()=>{if(active&&exerciseById(exerciseState.id)){exerciseState.playing=true;exerciseState.finished=false;updateSportUI();}},transport);
const pauseSport=sportButton('Ⅱ Pause',()=>{exerciseState.playing=false;updateSportUI();},transport);
const stopSport=sportButton('■ Arrêter',()=>{resetSport(false);updateSportUI();},transport);
const more=sportButton('+1 répétition',()=>{exerciseState.manual++;updateSportUI();});
const less=sportButton('−1 répétition',()=>{exerciseState.manual=Math.max(0,exerciseState.manual-1);updateSportUI();});
const restButton=sportButton('Repos 30 s',()=>{if(!exerciseById(exerciseState.id))return;exerciseState.playing=true;exerciseState.rest=30;exerciseState.resting=true;updateSportUI();});
sportButton('Préparer la séance',()=>{
 if(!active)return;resetSport(false);
 exerciseState.plan=makeRoutine(duration.value,level.value,Boolean(markerProfile?.child));
 setSportMovement(exerciseState.plan[0].id);updateSportUI();
});
const nextButton=sportButton('Exercice suivant',()=>{if(exerciseState.plan.length)advanceRoutine();updateSportUI();});
const sportStatus=document.createElement('p');sportStatus.className='bm-shape-warning';
const sportTip=document.createElement('p');sportTip.className='bm-shape-warning';
exercisePanel.append(sportStatus,sportTip,extra);
function setSportMovement(id){
 exerciseState.id=id;movement.value=id;exerciseState.phase=0;exerciseState.elapsed=0;exerciseState.manual=0;
 exerciseState.playing=false;exerciseState.rest=0;exerciseState.resting=false;exerciseState.finished=false;
 resetView();if(id==='idle')restoreSportPose();
}
function resetSport(idle=true){exerciseState.plan=[];exerciseState.step=0;setSportMovement(idle?'idle':movement.value);}
function advanceRoutine(){
 const next=exerciseState.plan[exerciseState.step+1];
 if(!next){resetSport(false);exerciseState.finished=true;return;}
 const rest=exerciseState.plan[exerciseState.step]?.rest||0,wasPlaying=exerciseState.playing;
 exerciseState.step++;setSportMovement(next.id);exerciseState.rest=rest;exerciseState.resting=rest>0;exerciseState.playing=wasPlaying;
}
function setText(el,txt){if(el.textContent!==txt)el.textContent=txt;}
function updateSportUI(){
 const ex=exerciseById(exerciseState.id),step=exerciseState.plan[exerciseState.step];
 const paused=!exerciseState.playing&&(exerciseState.elapsed>0||exerciseState.resting);
 setText(stateLabel,exerciseState.finished?'Séance terminée':!ex?'Choisir un exercice':exerciseState.resting?(paused?'Repos en pause':'Repos en cours'):exerciseState.playing?'Animation en cours':paused?'En pause':'Prêt à démarrer');
 setText(clock,exerciseState.resting?formatSeconds(Math.ceil(exerciseState.rest)):formatSeconds(exerciseState.elapsed));
 progress.value=exerciseState.resting?Math.max(0,1-exerciseState.rest/30):step?Math.min(1,exerciseState.elapsed/step.seconds):exerciseState.phase;
 setText(playSport,paused?'▶ Reprendre':'▶ Lire');
 playSport.disabled=!active||!ex||exerciseState.playing;pauseSport.disabled=!active||!exerciseState.playing;stopSport.disabled=!active||!ex;
 more.disabled=!active||!ex;less.disabled=!active||!ex||!exerciseState.manual;restButton.disabled=!active||!ex||exerciseState.resting;nextButton.disabled=!active||!step;
 setText(sportStatus,(ex?ex.label+' · ':'')+'Répétitions manuelles : '+exerciseState.manual+(step?' · Séance '+(exerciseState.step+1)+'/'+exerciseState.plan.length+' · '+formatSeconds(step.seconds):''));
 setText(sportTip,(ex?ex.tip+' ':'')+'Démonstration indicative non validée. Arrêter en cas de douleur. Compteur manuel, sans caméra.');
}
movement.addEventListener('change',()=>{resetSport(false);updateSportUI();});
speed.addEventListener('change',()=>{exerciseState.speed=+speed.value;});
exercisePanel.addEventListener('toggle',()=>{if(!exercisePanel.open)resetSport(true);else if(exerciseState.id==='idle'){movement.value='walk';resetSport(false);}updateSportUI();renderOnce();});
function tickSport(dt){
 if(!exercisePanel.open||section.hidden||document.hidden){exerciseState.playing=false;updateSportUI();return;}
 if(!exerciseState.playing)return;
 dt=Math.min(.25,Math.max(0,dt));
 if(exerciseState.resting){exerciseState.rest=Math.max(0,exerciseState.rest-dt);if(!exerciseState.rest)exerciseState.resting=false;}
 else{const ex=exerciseById(exerciseState.id);if(ex){exerciseState.elapsed+=dt;exerciseState.phase=(exerciseState.phase+dt*exerciseState.speed/ex.seconds)%1;const step=exerciseState.plan[exerciseState.step];if(step&&exerciseState.elapsed>=step.seconds)advanceRoutine();}}
 updateSportUI();
}
const basePositions=new WeakMap();
const loaded=new Map(),pending=new Map(),clothing=new Map(),hairObjects=new Map();
const autoTriedProfiles=new Set();
function visibilityStore(){try{return window.localStorage;}catch{return null;}}
function visibilityEnabled(id){return isStudioEnabled(String(id||''),visibilityStore());}
function rememberVisibility(id,enabled){return setStudioEnabled(String(id||''),enabled,visibilityStore());}
function visualMode(p){return readVisualMode(p?.id,visibilityStore());}
function displayedMeasurements(p){
 return resolveVisualMeasurements(p,visualMode(p),readVisualOverrides(p.id,visibilityStore()));
}
function syncVisualMode(p){
 const mode=visualMode(p);
 for(const [value,button] of modeButtons)button.setAttribute('aria-pressed',String(value===mode));
 shapeWarning.textContent=mode==='neutral'?
  'Silhouette neutre : historique conservé, aucune mensuration supprimée.':
  mode==='estimated'?
  (p.child?'Enfant : forme illustrative uniquement, sans référence médicale ni norme de croissance.':
    'Silhouette indicative ajustée au poids et à la taille ; une mesure enregistrée remplace l’estimation correspondante.'):
  'Silhouette fondée sur les tours réellement enregistrés dans ton historique.';
}
function setVisualMode(mode){
 const p=profileInfo();if(!p)return;
 if(!writeVisualMode(p.id,mode,visibilityStore())){
  note.textContent='Préférence indisponible : stockage local inaccessible.';return;
 }
 syncVisualMode(p);
 currentKey='';refreshScene(true);
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function ensureMounted(){
 if(!stage.contains(canvas))stage.append(canvas);
 if(!panel.isConnected)stage.before(panel);
 if(!controls.isConnected)panel.after(controls);
 if(!shapeControls.isConnected)controls.after(shapeControls);
}
new MutationObserver(ensureMounted).observe(stage,{childList:true});
function profileInfo(){
 const p=typeof profile==='function'?profile():null;
 if(!p)return null;
 const weights=(p.entries||[]).filter(e=>Number.isFinite(+e.weight)&&+e.weight>0)
  .slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 if(!weights.length||!(+p.height>40))return null;
 // The profile itself is authoritative. The old appearance selector may
 // contain a stale sex and must NEVER override the person it represents.
 const kind=profileCategory(p);
 if(!kind)return null;
 const weight=+weights.at(-1).weight,initial=+weights[0].weight;
 const {age,child}=kind,app=p.bodyAppearance||{};
 const records=(p.bodyMeasurements||[]).filter(r=>r&&r.date).slice()
  .sort((a,b)=>a.date.localeCompare(b.date));
 const last=records.at(-1)||{};
 const measurements=latestMeasurements(p);
 return {id:p.id||'',sex:kind.sex,kind:kind.kind,
   age,child,height:+p.height,weight,initial,
   skin:app.skin||'#D99E78',hair:app.hair||'#4A2D22',eyes:app.eyes||'#593826',
   waist:measurements.waist??null,hips:measurements.hips??null,
   measurements,records,measurementDate:records.at(-1)?.date||'',
   lastDate:weights.at(-1).date};
}
function allowedOutfits(p){
 return allowedOutfitsFor(p.kind);
}
function choices(p){
 let options={};
 try{options=JSON.parse(localStorage.getItem('mh-studio-v2-'+p.id)||'{}')||{}}catch{}
 const allowed=allowedOutfits(p);
 return {hair:HAIRS[options.hair]?options.hair:(p.sex==='female'?'bob02':'short02'),
  face:FACE_CHOICES.some(o=>o.id===options.face)?options.face:'soft',
  clothes:allowed.includes(options.clothes)?options.clothes:(allowed[0]||'classic')};
}
function syncOutfitControl(p){
 const allowed=allowedOutfits(p);
 const previous=clothSel.value;
 const current=[...clothSel.options].map(o=>o.value);
 if(current.join('|')===allowed.join('|'))return;
 clothSel.replaceChildren();
 for(const id of allowed){
  const opt=document.createElement('option');
  opt.value=id;opt.textContent=CLOTHES[id].label;clothSel.append(opt);
 }
 clothSel.value=allowed.includes(previous)?previous:allowed[0];
}
function saveChoice(){
 const p=profileInfo();if(!p)return;
 try{localStorage.setItem('mh-studio-v2-'+p.id,
  JSON.stringify({hair:hairSel.value,face:faceSel.value,clothes:clothSel.value}));}catch{}
 refreshScene(true);
}
async function readGlb(name){
 if(!/^(?:base_body_anim|hair_(?:short02|short04|bob02|long01|ponytail01|braid01|afro01)|clothing_(?:tshirt|jeans|shoes))\.glb$/.test(name)){
  throw Error('Fichier 3D non autorisé');
 }
 const size=bridge.makeHumanStudioBytes(name);
 if(!(size>10000&&size<14000000))throw Error('Ressource absente : '+name);
 const bytes=new Uint8Array(size);
 for(let start=0;start<size;start+=49152){
  const part=bridge.makeHumanStudioReadChunk(name,start);
  if(!part)throw Error('Lecture impossible : '+name);
  const raw=atob(part);
  if(raw.length>size-start)throw Error('Lecture 3D invalide');
  for(let i=0;i<raw.length;i++)bytes[start+i]=raw.charCodeAt(i);
  if((start%(49152*8))===0)await new Promise(done=>setTimeout(done,0));
 }
 if(bytes[0]!==103||bytes[1]!==108||bytes[2]!==84||bytes[3]!==70)
  throw Error('Format 3D incorrect');
 return parser.parseAsync(bytes.buffer,'');
}
function asset(name){
 if(loaded.has(name))return Promise.resolve(loaded.get(name));
 if(pending.has(name))return pending.get(name);
 const task=readGlb(name).then(g=>{loaded.set(name,g);pending.delete(name);return g;})
  .catch(e=>{pending.delete(name);throw e;});
 pending.set(name,task);return task;
}
function init(){
 if(renderer)return;
 renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
 renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;
 renderer.toneMappingExposure=1.22;
 renderer.setClearColor(0x10283b,0);
 scene=new THREE.Scene();
 figure=new THREE.Group();figure.rotation.y=0;scene.add(figure);
 scene.add(new THREE.HemisphereLight(0xeaf6ff,0x435063,2.3));
 const key=new THREE.DirectionalLight(0xfff4e7,3.1);key.position.set(2.5,4.5,5.1);scene.add(key);
 const fill=new THREE.DirectionalLight(0xa0defc,1.25);fill.position.set(-3.5,2,-2);scene.add(fill);
 const ground=new THREE.Mesh(new THREE.CircleGeometry(.55,64),
   new THREE.MeshBasicMaterial({color:0x15384a,transparent:true,opacity:.45,depthWrite:false}));
 ground.rotation.x=-Math.PI/2;ground.position.y=-.018;scene.add(ground);
 camera=new THREE.OrthographicCamera(-.78,.78,1.12,-1.12,.01,40);
 camera.position.set(0,1.05,4.5);camera.lookAt(0,.9,0);
 window.addEventListener('resize',renderOnce);
 studioMarkers=createStudioMarkers({
  stage,figure,camera,getBounds:getBodyBounds,
  getProfile:()=>markerProfile,getBones:()=>studioBones,isActive:()=>active&&!inSport()
 });
}
function registerMaterials(group,type,p){
 group.traverse(o=>{
  if(!o.isMesh)return;
  o.frustumCulled=false;
  if(!o.userData.studioPrepared){
   o.userData.studioPrepared=true;
   const mats=Array.isArray(o.material)?o.material:[o.material];
   o.userData.studioMats=mats.map(m=>m?m.clone():null);
   o.material=Array.isArray(o.material)?o.userData.studioMats:o.userData.studioMats[0];
  }
  const items=o.userData.studioMats||[];
  for(const mat of items){
   if(!mat)continue;
   const label=(o.name+' '+mat.name).toLowerCase();
   if(type==='hair'){
    if(mat.color)mat.color.set(p.hair);
    mat.side=THREE.DoubleSide;
    mat.needsUpdate=true;
   }else if(type==='clothing'){
    // Opaque garments must not vanish when a fold faces away from the camera.
    mat.side=THREE.DoubleSide;
    mat.transparent=false;
    mat.depthWrite=true;
    mat.needsUpdate=true;
   }else if(type==='body'){
    if(/iris/.test(label)){if(mat.color)mat.color.set(p.eyes);}
    else if(applyUniformBodySkin(mat,o.name,p.skin)){
      // The original baked skin albedo map is tinted unevenly across
      // the face, arms and legs. Remove only that diffuse map.
      // Lighting, roughness, normals and all other materials remain.
    }
   }
  }
 });
}
function findMorphInfluences(p){
 // Names are present in the CC0 exported GLBs and are never fabricated.
 // Weight is indicative only, not an anatomical/medical reconstruction.
 const bmi=p.weight/Math.pow(p.height/100,2),m={};
 m.gender_female=p.sex==='female'?1:0;
 m.gender_male=p.sex==='male'?1:0;
 m.age_child=p.child?clamp((18-p.age)/17,0,1):0;
 m.age_old=!p.child?clamp((p.age-58)/40,0,1):0;
 if(p.child){
  const change=Math.log(Math.max(.15,p.weight/Math.max(.1,p.initial)));
  m.weight_max=clamp(change*.13,0,.23);
  m.weight_min=clamp(-change*.13,0,.23);
 }else{
  const waistAdjust=p.waist&&p.hips?clamp((p.waist/p.hips-.82)*.15,-.05,.07):0;
  m.weight_max=clamp((bmi-24)/17+waistAdjust,0,1);
  m.weight_min=clamp((19-bmi)/8-waistAdjust,0,1);
 }
 m.muscle_min=0;m.muscle_max=0;
 m.height_short=clamp((165-p.height)/47,0,.6);
 m.height_tall=clamp((p.height-177)/58,0,.45);
 return m;
}
function applyMorph(group,influences){
 if(!group)return;
 group.traverse(o=>{
  if(!o.isMesh||!o.morphTargetDictionary||!o.morphTargetInfluences)return;
  const dict=o.morphTargetDictionary;
  for(const [name,idx] of Object.entries(dict)){
   const key=name.startsWith('corr_')?name.slice(5).split('__'):null;
   let value=key&&key.length===2? (influences[key[0]]||0)*(influences[key[1]]||0):
      (influences[name]||0);
   o.morphTargetInfluences[idx]=clamp(value,0,1);
  }
 });
}
function bonesOf(group){
 const map=new Map();
 group.traverse(o=>{if(o.isBone)map.set(o.name,o);});
 return map;
}
// All equipped SkinnedMeshes are bound to the body's SAME skeleton.
// No independent garment skeleton is animated or manually guessed.
function masterSkin(){
 let best=null;
 body?.traverse(o=>{
  if(o.isSkinnedMesh&&(!best||(o.geometry?.getAttribute('position')?.count||0)>
    (best.geometry?.getAttribute('position')?.count||0)))best=o;
 });
 return best;
}
// Body zones exported with the CC0 meshes; exclude triangles hidden beneath
// the worn opaque garment instead of relying on fragile skin-colored patches.
const baseSkinIndices=new WeakMap();
function concealCoveredSkin(files){
 if(!body)return;
 const mask=hideMaskFor(files);
 const {minY,height}=getBodyBounds();
 body.traverse(mesh=>{
  if(!mesh.isSkinnedMesh||!mesh.geometry)return;
  if(!baseSkinIndices.has(mesh)){
   mesh.geometry=mesh.geometry.clone();
   const index=mesh.geometry.getIndex();
   if(!index)return;
   baseSkinIndices.set(mesh,new index.array.constructor(index.array));
  }
  const initial=baseSkinIndices.get(mesh);
  if(!initial)return;
  if(!mask){
   mesh.geometry.setIndex(new THREE.BufferAttribute(new initial.constructor(initial),1));
   return;
  }
  const geo=mesh.geometry;
  const attr=geo.getAttribute('_cczone')||geo.getAttribute('_CCZONE');
  const pos=geo.getAttribute('position');
  if(!pos)return;
  const jointIds=geo.getAttribute('skinIndex');
  const jointWeights=geo.getAttribute('skinWeight');
  const jointNames=mesh.skeleton?.bones?.map(b=>b.name)||[];
  // Preserve GLB material draw-group offsets by retaining index length.
  const masked=maskIndexedTriangles(initial,(a,b,c)=>{
   if(touchesExposedArm([a,b,c],jointIds,jointWeights,jointNames))return false;
   if(touchesSleeveOpening([a,b,c],pos,minY,height,files))return false;
   const yn=((pos.getY(a)+pos.getY(b)+pos.getY(c))/3-minY)/height;
   const xn=(Math.abs(pos.getX(a))+Math.abs(pos.getX(b))+Math.abs(pos.getX(c)))/(3*height);
   // If rig labels are missing, keep upper outer limbs rather than cut elbows.
   if(yn>.47&&yn<.79&&xn>.17)return false;
   const hiddenByZone=attr&&coveredTriangle([attr.getX(a),attr.getX(b),attr.getX(c)],mask);
   const hiddenByFabric=behindOpaqueGarment(yn,xn,files);
   return !!(hiddenByZone||hiddenByFabric);
  });
  // Degenerate triangles hide covered skin without shifting material groups.
  geo.setIndex(new THREE.BufferAttribute(masked,1));
 });
}


function getBodyBounds(){
 if(studioBounds)return studioBounds;
 const skin=masterSkin();
 const pos=skin?.geometry?.getAttribute('position');
 if(!pos)throw Error('Maillage 3D principal non trouvé');
 let min=Infinity,max=-Infinity;
 for(let i=0;i<pos.count;i++){
  const y=pos.getY(i);
  if(Number.isFinite(y)){min=Math.min(min,y);max=Math.max(max,y);}
 }
 if(!Number.isFinite(min)||max-min<.1)throw Error('Dimensions 3D incompatibles');
 studioBounds={minY:min,height:max-min};
 return studioBounds;
}
function deformMesh(mesh,ratios,thighIntensity=0,estimated=false){
 if(!mesh.isSkinnedMesh||!mesh.geometry?.getAttribute('position'))return;
 if(!basePositions.has(mesh)){
  mesh.geometry=mesh.geometry.clone();
  const position=mesh.geometry.getAttribute('position');
  basePositions.set(mesh,new Float32Array(position.array));
 }
 const position=mesh.geometry.getAttribute('position');
 const base=basePositions.get(mesh);
 const {minY,height}=getBodyBounds();
 if(!position||position.array.length!==base.length)return;
 const data=position.array;
 const has=Object.keys(ratios).length>0;
 for(let i=0;i<base.length;i+=3){
  const value=has?deformPosition(base[i],base[i+1],base[i+2],minY,height,ratios,estimated):
   [base[i],base[i+1],base[i+2]];
  const shaped=thighIntensity>0?softenInnerThigh(...value,minY,height,thighIntensity):value;
  data[i]=shaped[0];data[i+1]=shaped[1];data[i+2]=shaped[2];
 }
 position.needsUpdate=true;
 mesh.geometry.computeBoundingSphere();
 mesh.geometry.computeBoundingBox();
 // Recompute normals from the ORIGINAL triangle topology. The visible
 // indices contain deliberately collapsed garment-covered triangles; using
 // those for normals creates black wedges and faceted shading around upper
 // arms, sleeve openings and armpits after a measurement update.
 const fullIndices=baseSkinIndices.get(mesh);
 const maskedIndex=mesh.geometry.getIndex();
 if(fullIndices&&maskedIndex&&fullIndices.length===maskedIndex.count){
  mesh.geometry.setIndex(new THREE.BufferAttribute(fullIndices,1));
  try{mesh.geometry.computeVertexNormals();}
  finally{mesh.geometry.setIndex(maskedIndex);}
 }else{
  mesh.geometry.computeVertexNormals();
 }
}
function refreshBodyMeasurements(p){
 if(!body)return;
 const display=displayedMeasurements(p);
 const measures=display.values;
 const weightEstimated=visualMode(p)==='estimated'&&!p.child;
 const ratios=visualRatios(measures,p.height,p.weight,p.child,weightEstimated);
 const intensity=weightEstimated&&display.estimatedKeys.includes('thigh')?
  estimatedThighIntensity(p.height,p.weight,p.child):0;
 const skin=masterSkin();studioBones=skin?.skeleton?.bones||[];
 markerProfile={...p,visualMeasurements:measures,estimatedKeys:display.estimatedKeys,measurementMode:visualMode(p)};
 body.traverse(m=>{if(m.isSkinnedMesh && m===skin)deformMesh(m,ratios,intensity,weightEstimated);});
 for(const [,group] of clothing)group.traverse(m=>{if(m.isSkinnedMesh)deformMesh(m,ratios,intensity,weightEstimated);});
}

// Relaxed standing pose: keep upper arms near the sides, not reaching forward.
// Apply after the idle mixer, in figure-relative coordinates, so yaw does not
// change the pose. Clothes share this skeleton and follow the same correction.
let relaxedRigSource=null, relaxedRig=null;
const poseStart=new THREE.Vector3(),poseEnd=new THREE.Vector3();
const poseDirection=new THREE.Vector3(),poseTarget=new THREE.Vector3();
const poseFigureQ=new THREE.Quaternion(),poseParentQ=new THREE.Quaternion();
const poseWorldQ=new THREE.Quaternion(),poseDelta=new THREE.Quaternion();
function aimRelaxedBone(bone,next,x,z,y=-1){
 if(!bone?.parent||!next)return;
 bone.getWorldPosition(poseStart);next.getWorldPosition(poseEnd);
 poseDirection.subVectors(poseEnd,poseStart);
 if(poseDirection.lengthSq()<1e-10)return;
 poseDirection.normalize();
 poseTarget.set(x,y,z).normalize().applyQuaternion(poseFigureQ);
 poseDelta.setFromUnitVectors(poseDirection,poseTarget);
 bone.getWorldQuaternion(poseWorldQ);
 bone.parent.getWorldQuaternion(poseParentQ);
 bone.quaternion.copy(poseParentQ.invert().multiply(poseDelta).multiply(poseWorldQ)).normalize();
 bone.updateWorldMatrix(false,true);
}
function applyRelaxedArms(){
 if(!figure||!studioBones.length)return;
 if(relaxedRigSource!==studioBones){
  relaxedRigSource=studioBones;
  const byName=new Map(studioBones.map(b=>[b.name.toLowerCase(),b]));
  relaxedRig=['l','r'].map(side=>({
   upper:byName.get('upperarm_'+side),lower:byName.get('lowerarm_'+side),
   hand:byName.get('hand_'+side)
  })).filter(a=>a.upper&&a.lower&&a.hand);
 }
 if(!relaxedRig?.length)return;
 figure.getWorldQuaternion(poseFigureQ);
 const bmi=markerProfile?.weight/Math.pow(markerProfile?.height/100,2);
 // A little extra lateral clearance for broader adult silhouettes.
 const clearance=Number.isFinite(bmi)&&!markerProfile?.child?
  Math.max(.13,Math.min(.29,.13+(bmi-25)*.008)):.13;
 for(const {upper,lower,hand} of relaxedRig){
  upper.getWorldPosition(poseStart);figure.worldToLocal(poseStart);
  const side=poseStart.x<0?-1:1;
  aimRelaxedBone(upper,lower,side*clearance,.015);
  aimRelaxedBone(lower,hand,side*.075,.065);
 }
}

function restoreSportPose(){
 if(exerciseBase&&exerciseRigSource===studioBones)studioBones.forEach((b,i)=>{if(exerciseBase.quats[i])b.quaternion.copy(exerciseBase.quats[i]);});
 if(figure){figure.position.y=0;figure.rotation.set(0,yaw,0,'YXZ');figure.updateWorldMatrix(true,true);}
 exerciseBase=null;
}
function applySportPose(){
 if(!figure||!studioBones.length)return;
 if(exerciseRigSource!==studioBones){
  exerciseRigSource=studioBones;
  const bones=new Map(studioBones.map(b=>[b.name.toLowerCase(),b]));
  exerciseRig=['l','r'].map(side=>({...Object.fromEntries(['upperarm','lowerarm','hand','thigh','calf','foot'].map(n=>[n,bones.get(n+'_'+side)])),side,toe:bones.get('ball_'+side)||bones.get('toe_'+side)}));
  exerciseSpine={lower:bones.get('spine_01'),upper:bones.get('spine_02'),head:bones.get('head'),pelvis:bones.get('pelvis')};
  exerciseBase=null;
 }
 if(exerciseRig.some(r=>['upperarm','lowerarm','hand','thigh','calf','foot'].some(k=>!r[k])))return;
 if(!exerciseBase){
  figure.position.y=0;figure.rotation.set(0,sportYaw,0,'YXZ');figure.updateWorldMatrix(true,true);
  exerciseBase={quats:studioBones.map(b=>b.quaternion.clone()),
   floor:Math.min(...exerciseRig.map(r=>(r.toe||r.foot).getWorldPosition(new THREE.Vector3()).y))};
 }
 studioBones.forEach((b,i)=>b.quaternion.copy(exerciseBase.quats[i]));
 figure.position.y=0;figure.rotation.set(0,sportYaw,0,'YXZ');figure.updateWorldMatrix(true,true);
 figure.getWorldQuaternion(poseFigureQ);
 const bmi=markerProfile?.weight/Math.pow(markerProfile?.height/100,2);
 const clearance=Number.isFinite(bmi)&&!markerProfile?.child?Math.max(.13,Math.min(.29,.13+(bmi-25)*.008)):.13;
 const pose=exercisePose(exerciseState.id,exerciseState.phase,clearance);
 const neutralQ=poseFigureQ.clone();
 // The figure may lie down; YXZ keeps the user-controlled yaw independent of pitch.
 figure.rotation.set(pose.body.pitch,sportYaw,0,'YXZ');figure.updateWorldMatrix(true,true);
 figure.getWorldQuaternion(poseFigureQ);
 if(pose.body.bend&&exerciseSpine?.lower&&exerciseSpine?.upper){
  aimRelaxedBone(exerciseSpine.lower,exerciseSpine.upper,0,Math.sin(pose.body.bend),Math.cos(pose.body.bend));
 }
 for(const r of exerciseRig){
  r.upperarm.getWorldPosition(poseStart);figure.worldToLocal(poseStart);
  const p=pose[poseStart.x<0?'r':'l'];
  const aim=(b,n,v)=>aimRelaxedBone(b,n,v[0],v[2],v[1]);
  aim(r.upperarm,r.lowerarm,p.upper);aim(r.lowerarm,r.hand,p.lower);
  aim(r.thigh,r.calf,p.thigh);aim(r.calf,r.foot,p.calf);
  if(r.toe){
   if(!pose.body.floor){poseFigureQ.copy(neutralQ);aim(r.foot,r.toe,p.foot);figure.getWorldQuaternion(poseFigureQ);}
   else if(pose.body.supine){poseFigureQ.copy(neutralQ);aim(r.foot,r.toe,[0,0,1]);figure.getWorldQuaternion(poseFigureQ);}
  }
 }
 // Ground approximate anatomical contact points; meshes still require device verification.
 const contacts=exerciseRig.flatMap(r=>[r.foot,r.toe].filter(Boolean));
 if(pose.body.floor&&!pose.body.supine)for(const r of exerciseRig)contacts.push(r.hand,r.lowerarm);
 if(pose.body.supine){if(exerciseSpine?.head)contacts.push(exerciseSpine.head);if(exerciseSpine?.pelvis)contacts.push(exerciseSpine.pelvis);}
 const floor=Math.min(...contacts.map(b=>b.getWorldPosition(poseEnd).y));
 figure.position.y=exerciseBase.floor-floor+pose.body.raise+(pose.body.floor&&pose.body.supine?.08:0);
 figure.updateWorldMatrix(true,true);
}
function renderOnce(){
 if(!active||!renderer||!section.isConnected||section.hidden)return;
 const w=Math.max(5,canvas.clientWidth),h=Math.max(5,canvas.clientHeight);
 if(canvas.width!==Math.floor(w*renderer.getPixelRatio())||
    canvas.height!==Math.floor(h*renderer.getPixelRatio()))
     renderer.setSize(w,h,false);
 const ratio=w/h;
 const sporting=inSport();
 stage.classList.toggle('bm-exercise-view',sporting);
 let half=1.2;
 if(sporting){
  if(!sportCamera)sportCamera={position:camera.position.clone(),quaternion:camera.quaternion.clone()};
  applySportPose();
  const floorMode=exercisePose(exerciseState.id,exerciseState.phase).body.floor;
  const h=Math.max(.5,getBodyBounds().height||1.7);
  const joints=(exerciseRig||[]).flatMap(r=>[r.upperarm,r.lowerarm,r.hand,r.thigh,r.calf,r.foot,r.toe]).concat([exerciseSpine?.head,exerciseSpine?.pelvis]).filter(Boolean);
  if(joints.length){
   // Frame the actual rig, with a generous margin for the head, clothing and feet.
   const points=joints.map(b=>b.getWorldPosition(new THREE.Vector3()));
   const center=new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
   camera.position.copy(center).add(new THREE.Vector3(0,floorMode?.45:.14,4.5));camera.lookAt(center);camera.updateMatrixWorld(true);
   const margin=h*.19;
   half=Math.max(h*(floorMode?.62:.76),...points.map(p=>{p.applyMatrix4(camera.matrixWorldInverse);return Math.max(Math.abs(p.y)+margin,(Math.abs(p.x)+margin)/Math.max(.15,ratio));}));
  }
 }else{
  if(sportCamera){camera.position.copy(sportCamera.position);camera.quaternion.copy(sportCamera.quaternion);sportCamera=null;}
  if(exerciseBase)restoreSportPose();figure.position.y=0;figure.rotation.set(0,yaw,0,'YXZ');applyRelaxedArms();
 }
 camera.left=-half*ratio;camera.right=half*ratio;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix();
 renderer.render(scene,camera);
 studioMarkers?.update();
}
function frame(t){
 if(!active)return;
 try{
  const dt=lastY?Math.max(0,(t-lastY)/1000):0;
  if(exercisePanel.open)tickSport(dt);
  if((!exercisePanel.open||exerciseState.id==='idle')&&mixer&&lastY)mixer.update(Math.min(.05,dt));
  lastY=t;
  if(t-lastProfileCheck>800){lastProfileCheck=t;refreshScene(false);}
  renderOnce();
  if(active)raf=requestAnimationFrame(frame);
 }catch(err){
  stopPreview();
  note.textContent='Erreur 3D : le tableau est conservé ('+String(err.message||err)+').';
 }
}
function configure(){
 const p=profileInfo();if(!p||!body)return;
 if(exerciseProfile!==p.id){exerciseProfile=p.id;resetSport(true);populateSportOptions(p.child);exercisePanel.open=false;}
 syncOutfitControl(p);
 syncVisualMode(p);
 const opts=choices(p);
 if(profileId!==p.id){profileId=p.id;hairSel.value=opts.hair;faceSel.value=opts.face;clothSel.value=opts.clothes;}
 if(!allowedOutfits(p).includes(clothSel.value))clothSel.value=opts.clothes;
 const inf={...findMorphInfluences(p),...faceMorphsFor(p.kind,faceSel.value)};
 applyMorph(body,inf);
 registerMaterials(body,'body',p);
 for(const group of clothing.values())applyMorph(group,inf);
 for(const group of hairObjects.values()){applyMorph(group,inf);registerMaterials(group,'hair',p);}
 // Skin and clothing remain separate materials. The same pose controls both.
 const relevant=CLOTHES[clothSel.value]?.files||CLOTHES.classic.files;
 concealCoveredSkin(relevant);
 refreshBodyMeasurements(p);
 for(const [name,group] of clothing)group.visible=relevant.includes(name);
 for(const [name,group] of hairObjects)group.visible=name==='hair_'+hairSel.value+'.glb';
 const bb=new THREE.Box3().setFromObject(body);
 const size=bb.getSize(new THREE.Vector3());
 // The age morph changes body height; camera tracks the current figure.
 if(!inSport()&&Number.isFinite(size.y)&&size.y>.15){
  const target=(bb.min.y+bb.max.y)*.5;
  camera.position.y=target+Math.max(1.0,size.y*.2);
  camera.lookAt(0,target,0);
 }
}
async function addAsset(name,mode,p){
 const g=await asset(name);
 const parent=figure;
 const main=masterSkin();
 if(!main?.skeleton||!main.bindMatrix)throw Error('Rig MakeHuman indisponible');
 const meshes=[];
 // Reuse the GLB body rig for clothes and hair, exactly as for their morphs.
 // This prevents animations shifting garments away from the moving body.
 g.scene.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);});
 if(!meshes.length)throw Error('Vêtement incompatible : '+name);
 const masterByName=new Map(main.skeleton.bones.map((bone,i)=>[bone.name,i]));
 for(const mesh of meshes){
  if(!mesh.skeleton)throw Error('Ossature absente : '+name);
  const translation=mesh.skeleton.bones.map(b=>masterByName.get(b.name));
  if(translation.some(i=>i===undefined))throw Error('Ossature incompatible : '+name);
  if(translation.some((n,i)=>n!==i)){
   // Each garment uses the body rig, but the GLB exporter may reorder bones.
   // Remap all four joint indices per vertex before sharing that skeleton.
   mesh.geometry=mesh.geometry.clone();
   const attribute=mesh.geometry.getAttribute('skinIndex');
   if(!attribute)throw Error('Indices d’ossature manquants : '+name);
   const raw=attribute.array;
   for(let i=0;i<raw.length;i++)raw[i]=translation[raw[i]];
   attribute.needsUpdate=true;
  }
 }
 const group=new THREE.Group();
 parent.add(group);
 for(const mesh of meshes){
  mesh.removeFromParent();
  mesh.position.copy(main.position);
  mesh.quaternion.copy(main.quaternion);
  mesh.scale.copy(main.scale);
  mesh.bind(main.skeleton,main.bindMatrix);
  mesh.frustumCulled=false;
  group.add(mesh);
 }
 registerMaterials(group,mode,p);
 group.visible=false;
 if(mode==='hair')hairObjects.set(name,group);
 else clothing.set(name,group);
 return group;
}
async function ensureAccessories(p){
 const wants=CLOTHES[clothSel.value]?.files||CLOTHES.classic.files;
 const targetHair='hair_'+hairSel.value+'.glb';
 const missing=[...wants,targetHair].filter(name=>!clothing.has(name)&&!hairObjects.has(name));
 // Render the body as soon as it has loaded, but never publish an
 // unfinished undressed 3D figure: we activate only after all garments load.
 for(const name of missing)await addAsset(name,name.startsWith('hair_')?'hair':'clothing',p);
}
async function startPreview(){
 if(busy||active)return;
 busy=true;btn.disabled=true;
 note.textContent='Préparation du modèle, des textures et des vêtements…';
 try{
  const p=profileInfo();
  if(!p)throw Error('Complète le sexe, la naissance, la taille et le poids du profil. Seul le tableau est affiché.');
  init();
  const gltf=await asset('base_body_anim.glb');
  if(!body){
   body=gltf.scene;figure.add(body);
   mixer=new THREE.AnimationMixer(body);
   const idle=gltf.animations.find(a=>/idle/i.test(a.name))||gltf.animations[0];
   if(idle)mixer.clipAction(idle).setLoop(THREE.LoopRepeat).play();
  }
  syncOutfitControl(p);
  const opts=choices(p);hairSel.value=opts.hair;faceSel.value=opts.face;clothSel.value=opts.clothes;
  profileId=p.id;
  autoTriedProfiles.add(String(p.id));
  await ensureAccessories(p);
  configure();
  stage.classList.add('bm-makehuman-active');
  active=true;exercisePanel.hidden=false;updateSportUI();currentKey='';btn.textContent='Masquer le mannequin 3D';
  rememberVisibility(p.id,true);
  note.textContent='3D Studio • rendu indicatif, sans valeur médicale • pivoter avec le doigt';
  refreshScene(true);
  raf=requestAnimationFrame(frame);
 }catch(e){
  console.error('MakeHuman Studio:',e);
  active=false;stage.classList.remove('bm-makehuman-active');
  btn.textContent='Réessayer le modèle 3D';
  note.textContent='Visualisation indisponible : '+String(e.message||e);
 }finally{busy=false;btn.disabled=false;}
}
function stopPreview(manual=false){
 if(manual){
  const current=profileInfo();
  if(current)rememberVisibility(current.id,false);
 }
 active=false;exercisePanel.hidden=true;exercisePanel.open=false;stage.classList.remove('bm-exercise-view');sportCamera=null;resetSport(true);if(raf)cancelAnimationFrame(raf);raf=0;lastY=0;
 studioMarkers?.update();
 stage.classList.remove('bm-makehuman-active');
 btn.textContent='Afficher le mannequin 3D';
 note.textContent='Masqué. Le module reste installé pour les prochaines ouvertures.';
}
function refreshScene(force){
 if(!active)return;
 const p=profileInfo();
 if(!p){stopPreview();note.textContent='Profil incomplet ou sexe non précisé : tableau uniquement.';return;}
 if(profileId!==p.id && !visibilityEnabled(p.id)){
  autoTriedProfiles.delete(String(profileId));
  stopPreview();
  note.textContent='Mannequin désactivé pour ce profil. Active-le pour le conserver aux prochains démarrages.';
  return;
 }
 const k=[p.id,p.sex,p.age.toFixed(2),p.height,p.weight,p.initial,
  JSON.stringify(p.measurements),p.measurementDate,visualMode(p),p.skin,p.hair,p.eyes,p.lastDate,
  hairSel.value,faceSel.value,clothSel.value].join('|');
 if(force||k!==currentKey){
  currentKey=k;
  configure();
  const wantHair='hair_'+hairSel.value+'.glb';
  const clothes=CLOTHES[clothSel.value]?.files||[];
  if([...clothes,wantHair].some(n=>!(clothing.has(n)||hairObjects.has(n)))){
   ensureAccessories(p).then(()=>{if(active){configure();renderOnce();}}).catch(e=>{
    note.textContent='Tenue indisponible : '+String(e.message||e);});
  }
 }
}
function updateStatus(){
 if(busy)return;
 const status=bridge.makeHumanStudioState();
 const changed=status!==oldStatus;
 oldStatus=status;
 if(status==='ready'){
  btn.disabled=false;
  btn.textContent=active?'Masquer le mannequin 3D':'Afficher le mannequin 3D';
  if(changed&&!active)note.textContent='Module Studio installé • activation mémorisée par profil';
  if(autoShowAfterInstall){
   autoShowAfterInstall=false;
   startPreview();
   return;
  }
  const current=profileInfo();
  if(!active&&!section.hidden&&current&&visibilityEnabled(current.id)&&
     !autoTriedProfiles.has(String(current.id))){
   autoTriedProfiles.add(String(current.id));
   startPreview();
  }
 }else if(status==='downloading'){
  btn.disabled=true;note.textContent='Installation du Studio 3D complet en cours…';
 }else if(changed){
  btn.disabled=false;btn.textContent='Installer le modèle 3D Studio';
  note.textContent=status.startsWith('error')?'Erreur de téléchargement. Réessaie.':
   'Module optionnel distinct de l’APK • installation unique';
 }
}
btn.addEventListener('click',()=>{
 const status=bridge.makeHumanStudioState();
 if(active){stopPreview(true);return;}
 if(status==='ready'){startPreview();return;}
 if(status==='downloading')return;
 autoShowAfterInstall=true;btn.disabled=true;
 note.textContent='Téléchargement sécurisé des modèles 3D Studio…';
 bridge.makeHumanStudioInstall();
});
hairSel.addEventListener('change',saveChoice);
faceSel.addEventListener('change',saveChoice);
clothSel.addEventListener('change',saveChoice);
canvas.addEventListener('webglcontextlost',e=>{
 e.preventDefault();
 stopPreview();
 note.textContent='Rendu graphique interrompu. Le tableau des mensurations reste accessible.';
});
canvas.addEventListener('pointerdown',e=>{
 if(!active)return;
 pointer={x:e.clientX,angle:inSport()?sportYaw:yaw};canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{
 if(pointer){const angle=pointer.angle+(e.clientX-pointer.x)*.008;if(inSport())sportYaw=angle;else yaw=angle;renderOnce();}
});
canvas.addEventListener('pointerup',()=>{pointer=null;});
canvas.addEventListener('pointercancel',()=>{pointer=null;});
document.addEventListener('visibilitychange',()=>{lastY=0;if(document.hidden){exerciseState.playing=false;updateSportUI();}});
window.addEventListener('mon-evolution-appearance-changed',()=>refreshScene(true));
window.addEventListener('mon-evolution-measurements-changed',event=>{
 const detail=event?.detail||{};
 const p=profileInfo();
 if(p&&String(p.id)===String(detail.profileId)&&visualMode(p)==='estimated'&&
    Array.isArray(detail.changedKeys)&&detail.changedKeys.length)
  recordVisualOverrides(p.id,detail.date,detail.changedKeys,visibilityStore());
 refreshScene(true);
});
window.addEventListener('mon-evolution-studio-ready',updateStatus);
setInterval(()=>{if(section.hidden)return;updateStatus();},1400);
updateStatus();
// Reopen only when the selected profile explicitly enabled this model before.
})();