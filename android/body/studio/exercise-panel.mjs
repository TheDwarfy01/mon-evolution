import {EXERCISES,exerciseById,exercisePose,formatSeconds,makeRoutine} from './exercise-poses.mjs';

// Pure pose diagnostic retained for numerical tests only. Never rendered in the app.
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const norm=(v,len)=>{const n=Math.hypot(...v)||1;return v.map(x=>x*len/n);};
const pitch=(v,a)=>[v[0],v[1]*Math.cos(a)-v[2]*Math.sin(a),v[1]*Math.sin(a)+v[2]*Math.cos(a)];
export function robotFrame(id,phase){
 const p=exercisePose(id,phase),j={hip:[0,0,0]},segments=[];
 const limb=(from,to,v,len,kind)=>{j[to]=add(j[from],norm(v,len));segments.push([from,to,kind]);};
 const bend=p.body.bend;
 j.chest=[0,.47*Math.cos(bend),.47*Math.sin(bend)];
 j.head=add(j.chest,[0,.27,.03]);segments.push(['hip','chest','torso'],['chest','head','neck']);
 for(const [side,s] of [['l',1],['r',-1]]){
  const q=p[side];j[side+'shoulder']=add(j.chest,[s*.22,-.045,0]);j[side+'hip']=[s*.13,0,0];
  segments.push(['chest',side+'shoulder','joint'],['hip',side+'hip','joint']);
  limb(side+'shoulder',side+'elbow',q.upper,.31,'arm');
  limb(side+'elbow',side+'hand',q.lower,.28,'arm');
  limb(side+'hip',side+'knee',q.thigh,.43,'leg');
  limb(side+'knee',side+'ankle',q.calf,.42,'leg');
  limb(side+'ankle',side+'toe',q.foot,.15,'foot');
 }
 for(const k of Object.keys(j))j[k]=pitch(j[k],p.body.pitch);
 const support=p.body.floor?(p.body.supine?['hip','chest','head','ltoe','rtoe']:['lhand','rhand','lankle','rankle','lknee','rknee','ltoe','rtoe']):['ltoe','rtoe','lankle','rankle'];
 const floor=Math.min(...support.map(k=>j[k][1]),...Object.values(j).map(v=>v[1]));
 for(const v of Object.values(j))v[1]+=-floor+.10+p.body.raise;
 return {j,segments};
}
export function activityPlan(minutes,level){
 // Beginner uses gentle, low-impact movements and an explicit rest between steps.
 return makeRoutine(minutes,level==='intermediate'?'intermediate':'beginner',false);
}
export function mountExercisePanel({section,anchor,getProfile,animationReady,onPose,onStop,showModel}){
 const doc=anchor.ownerDocument;
 const el=(tag,txt)=>{const n=doc.createElement(tag);if(txt!==undefined)n.textContent=txt;return n;};
 const panel=el('details');panel.id='me-exercise-panel';panel.hidden=true;
 const css=el('style');css.textContent=
 '#me-exercise-panel{margin:12px 0;padding:14px;border:1px solid #47788b;border-radius:16px;background:#12354c;color:#e8fbff;min-width:0}'+
 '#me-exercise-panel[hidden]{display:none!important}#me-exercise-panel summary{cursor:pointer;font-size:16px;font-weight:750;min-height:36px}'+
 '#me-exercise-panel .me-sport-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:9px 0}'+
 '#me-exercise-panel label{display:grid;gap:4px;font-size:12px;min-width:0}#me-exercise-panel select,#me-exercise-panel button{box-sizing:border-box;width:100%;min-height:44px;background:#153b52;color:#e8fbff;border:1px solid #47788b;border-radius:10px;padding:8px;font-size:13px}'+
 '#me-exercise-panel button:disabled{opacity:.5}#me-exercise-panel canvas{display:block;width:100%;height:auto;max-height:300px;border:1px solid #47788b;border-radius:12px;background:#102e41}'+
 '#me-exercise-panel .me-sport-clock{font-size:20px;font-variant-numeric:tabular-nums;font-weight:750;margin:8px 0}#me-exercise-panel small{display:block;line-height:1.45;margin:8px 0}'+
 'html[data-me-theme="white"] #me-exercise-panel{background:#fff;color:#202124}html[data-me-theme="white"] #me-exercise-panel button,html[data-me-theme="white"] #me-exercise-panel select{background:#f2f4f6;color:#202124}'+
 'html[data-me-theme="black"] #me-exercise-panel{background:#000;color:#f2f2f2}html[data-me-theme="black"] #me-exercise-panel button,html[data-me-theme="black"] #me-exercise-panel select{background:#171717;color:#fff}';
 doc.head.append(css);anchor.before(panel);
 panel.append(el('summary','Activité physique · exercices et séances'));
 panel.append(el('small','50 démonstrations hors ligne. Bouge à ton rythme : commence doucement, arrête si tu ressens une douleur, un malaise ou un essoufflement inhabituel. Les animations sont indicatives.'));
 const grid=()=>{const n=el('div');n.className='me-sport-grid';panel.append(n);return n;};
 const choose=(parent,label,options)=>{const l=el('label',label),s=el('select');for(const [v,t] of options){const o=el('option',t);o.value=v;s.append(o);}l.append(s);parent.append(l);return s;};
 const button=(parent,label,fn)=>{const b=el('button',label);b.type='button';b.addEventListener('click',fn);parent.append(b);return b;};
 const opts=grid(),movement=choose(opts,'Exercice',[]),view=choose(opts,'Vue',[['front','Trois-quarts'],['side','Profil']]);
 const groupNames={cardio:'Cardio',strength:'Renforcement',mobility:'Mobilité'};
 for(const [g,label] of Object.entries(groupNames)){const opt=el('optgroup');opt.label=label;for(const e of EXERCISES.filter(e=>e.group===g)){const o=el('option',e.label);o.value=e.id;opt.append(o);}movement.append(opt);}
 const modelStatus=el('small');modelStatus.setAttribute('role','status');panel.append(modelStatus);
 const clock=el('div');clock.className='me-sport-clock';panel.append(clock);
 const tip=el('small');panel.append(tip);
 const controls=grid();
 const state={id:'walk',phase:0,elapsed:0,reps:0,playing:false,rest:0,plan:[],step:0,total:0,profileId:null,finished:false,resting:false};
 let raf=0,last=null,lastUi=0;
 const eligible=()=>{const p=getProfile();return p&&!p.child&&p.id?String(p.id):null;};
 const visible=()=>!doc.hidden&&!section.hidden&&panel.open&&!panel.hidden&&panel.getClientRects().length>0;
 const play=button(controls,'Démarrer',()=>{if(!visible()||!eligible()||!animationReady())return;if(state.finished)reset();state.playing=!state.playing;last=null;update();if(state.playing){draw();showModel?.();schedule();}});
 button(controls,'Voir le mannequin',()=>showModel?.());
 button(controls,'Arrêter',()=>{reset();onStop?.();update();});
 button(controls,'+1 répétition',()=>{if(!state.resting){state.reps++;update();}});
 button(controls,'−1 répétition',()=>{state.reps=Math.max(0,state.reps-1);update();});
 button(controls,'Repos 30 s',()=>{if(!visible()||!eligible()||!animationReady())return;state.rest=30;state.resting=true;state.playing=true;last=null;update();schedule();});
 const config=grid(),duration=choose(config,'Séance progressive',[['5','5 minutes'],['10','10 minutes'],['15','15 minutes']]),level=choose(config,'Niveau',[['beginner','Doux · sans saut'],['intermediate','Intermédiaire']]);
 const planActions=grid();
 button(planActions,'Préparer ma séance',()=>{reset();state.plan=activityPlan(+duration.value,level.value);setMove(state.plan[0].id);update();});
 const next=button(planActions,'Exercice suivant',()=>{if(state.plan.length){advance(false);update();}});
 button(planActions,'Réinitialiser',()=>{reset();update();draw();});
 const history=el('small');panel.append(history);
 panel.append(el('small','Activité pour adultes uniquement. Les séances ne garantissent pas une perte de poids ; aucune estimation de calories ni objectif de poids supplémentaire.'));
 function setMove(id){state.id=id;movement.value=id;state.phase=0;state.elapsed=0;state.reps=0;state.rest=0;state.resting=false;}
 function pause(){state.playing=false;last=null;if(raf)cancelAnimationFrame(raf);raf=0;update();}
 function reset(){pause();state.plan=[];state.step=0;state.total=0;state.finished=false;setMove(movement.value||'walk');}
 const historyKey=()=>state.profileId?'me-activity-history-v1:'+state.profileId:null;
 function records(){try{const key=historyKey();const list=key?JSON.parse(localStorage.getItem(key)||'[]'):[];return Array.isArray(list)?list:[];}catch{return [];}}
 function saveSession(){try{const key=historyKey();if(!key||state.total<1)return;const list=records();list.unshift({date:new Date().toISOString(),seconds:Math.round(state.total)});localStorage.setItem(key,JSON.stringify(list.slice(0,60)));}catch{}}
 function advance(automatic){
  const previous=state.plan[state.step];if(!previous)return;
  const upcoming=state.plan[state.step+1];
  if(!upcoming){if(!state.finished){state.finished=true;if(automatic)saveSession();}pause();state.resting=false;return;}
  state.step++;setMove(upcoming.id);state.rest=automatic?previous.rest:0;state.resting=state.rest>0;if(!automatic)pause();
 }
 function update(){
  const item=exerciseById(state.id),step=state.plan[state.step];
  clock.textContent=state.finished?'Séance terminée':(state.resting?'Repos '+formatSeconds(Math.ceil(state.rest)):formatSeconds(state.elapsed))+' · '+state.reps+' rép.';
  tip.textContent=(step?'Exercice '+(state.step+1)+'/'+state.plan.length+' · '+formatSeconds(step.seconds)+' · ':'')+(item?.tip||'');
  play.textContent=state.playing?'Ⅱ Pause':state.elapsed>0||state.resting?'▶ Reprendre':'▶ Démarrer';
  play.disabled=!animationReady();modelStatus.textContent=animationReady()?'Le mannequin de tes mensurations réalise l’exercice ci-dessous.':'Affiche le mannequin 3D pour lancer les exercices. Aucun robot de remplacement.';
  next.disabled=!state.plan.length||state.finished;
  const list=records();
  history.textContent=list.length?'Séances terminées sur cet appareil : '+list.length+' · dernière '+formatSeconds(list[0].seconds):'Historique local : aucune séance terminée.';
 }
 function draw(){
  if(!visible()||!animationReady())return;
  try{onPose(state.resting?'idle':state.id,state.phase,view.value);}
  catch(e){pause();onStop?.();modelStatus.textContent='Animation indisponible : '+String(e.message||e);}
 }
 function tick(t){
  raf=0;
  if(!visible()||eligible()!==state.profileId||!state.playing||!animationReady()){pause();onStop?.();return;}
  const dt=last===null?0:Math.min(.25,Math.max(0,(t-last)/1000));last=t;
  if(state.resting){state.rest=Math.max(0,state.rest-dt);if(state.rest===0)state.resting=false;}
  else{const item=exerciseById(state.id);state.elapsed+=dt;state.total+=dt;state.phase=(state.phase+dt/(item?.seconds||3))%1;const step=state.plan[state.step];if(step&&state.elapsed>=step.seconds)advance(true);}
  draw();if(t-lastUi>=200){lastUi=t;update();}if(state.playing)schedule();else update();
 }
 function schedule(){if(!raf&&state.playing)raf=requestAnimationFrame(tick);}
 function refreshProfile(){const id=eligible();if(id!==state.profileId){reset();onStop?.();state.profileId=id;panel.open=false;update();}panel.hidden=!id;if(!visible()){if(state.playing)pause();onStop?.();}else if(!animationReady()){if(state.playing)pause();onStop?.();}update();}
 movement.addEventListener('change',()=>{reset();setMove(movement.value);update();draw();});
 view.addEventListener('change',draw);
 panel.addEventListener('toggle',()=>{if(!panel.open){pause();onStop?.();}else{refreshProfile();draw();update();}});
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden){pause();onStop?.();}});
 window.addEventListener('pagehide',()=>{pause();onStop?.();});
 setInterval(refreshProfile,750);refreshProfile();draw();update();
 return panel;
}
