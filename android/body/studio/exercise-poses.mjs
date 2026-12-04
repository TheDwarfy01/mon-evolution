// Offline, deterministic exercise demonstrations. No camera, network or AI.
const entries=[
 ['walk','Marche sur place',1.25,'cardio','Alterner les pas, bras souples.'],
 ['run','Course sur place',.85,'cardio','Petits pas, amplitude confortable.'],
 ['march','Montées de genoux',2.4,'cardio','Lever un genou à la fois, sans forcer.'],
 ['squat','Squats',3.6,'strength','Pieds stables, genoux dans le sens des orteils.'],
 ['curl','Flexions des bras',2.8,'strength','Coudes près du corps, mouvement contrôlé.'],
 ['lateral','Élévations latérales',3.2,'strength','Lever les bras jusqu’à une hauteur confortable.'],
 ['front','Élévations frontales',3.2,'strength','Lever les bras devant soi sans hausser les épaules.'],
 ['reach','Étirement vers le haut',4,'mobility','Monter les bras progressivement, sans douleur.'],
 ['sideLeg','Élévation latérale de jambe',4,'strength','Tenir un appui stable si nécessaire.'],
 ['backLeg','Extension de jambe arrière',4,'mobility','Garder le bassin stable, petite amplitude.'],
 ['kneeBend','Flexion de genou debout',4,'mobility','Ramener doucement le talon vers l’arrière, avec appui si nécessaire.'],
 ['openArms','Ouverture des bras',3.4,'mobility','Ouvrir les bras sans dépasser une amplitude confortable.']
];
export const EXERCISES=Object.freeze(entries.map(([id,label,seconds,group,tip])=>Object.freeze({id,label,seconds,group,tip})));
export const exerciseById=id=>EXERCISES.find(e=>e.id===id);
const tau=Math.PI*2;
const dir=(angle,x=0)=>[x,-Math.cos(angle),Math.sin(angle)];
const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
// Pose vectors are relative to the figure, +Z forward. They are illustrative
// and must be visually checked on the actual rig before use as instruction.
export function exercisePose(id,phase,clearance=.15){
 const t=((phase%1)+1)%1, wave=Math.sin(t*tau), lift=(1-Math.cos(t*tau))*.5;
 const result={};
 for(const [side,s] of [['l',1],['r',-1]]){
  const swing=wave*s, alt=Math.max(0,Math.sin(t*tau+(s===1?0:Math.PI)));
  let upper=[s*clearance,-1,.015],lower=[s*.075,-1,.065],thigh=[s*.025,-1,0],calf=[0,-1,0];
  switch(id){
   case 'walk': case 'run': case 'march': {
    const run=id==='run',march=id==='march';
    const a=run?.55:march?.72:.29;
    thigh=dir(a*swing,s*.025);calf=dir(a*swing-(run?.85:.35)*alt);
    upper=dir(-swing*(run?.65:.38),s*clearance);
    lower=dir(-swing*(run?.65:.38)+(run?1.18:.25),s*.075);
    break;
   }
   case 'squat':
    thigh=dir(1.05*lift,s*.13);calf=dir(-.55*lift,s*.025);
    upper=dir(1.25*lift,s*clearance);lower=dir(1.32*lift,s*.075);
    break;
   case 'curl':lower=dir(2.15*lift,s*.075);break;
   case 'lateral':
    upper=[s*Math.sin(1.45*lift)+s*clearance*(1-lift),-Math.cos(1.45*lift),.02];
    lower=[s*Math.sin(1.35*lift)+s*.075*(1-lift),-Math.cos(1.35*lift),.06];break;
   case 'front':upper=dir(1.48*lift,s*clearance);lower=dir(1.42*lift,s*.075);break;
   case 'reach':upper=dir(2.75*lift,s*clearance);lower=dir(2.8*lift,s*.075);break;
   case 'sideLeg': {
    const a=.48*alt;thigh=[s*Math.sin(a),-Math.cos(a),0];calf=[s*Math.sin(a),-Math.cos(a),0];break;
   }
   case 'backLeg':thigh=dir(-.35*alt,s*.025);calf=dir(-.35*alt);break;
   case 'kneeBend':calf=dir(-1.1*alt);break;
   case 'openArms':
    upper=blend(upper,[s*.85,-.35,.2],lift);lower=blend(lower,[s*.85,-.35,.2],lift);break;
  }
  result[side]={upper,lower,thigh,calf};
 }
 return result;
}
export function formatSeconds(seconds){
 const n=Math.max(0,Math.floor(Number(seconds)||0));
 return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
}
export function makeRoutine(minutes,level='beginner',child=false){
 const duration=[5,10,15].includes(+minutes)?+minutes:5;
 const ids=child?['walk','openArms','march','reach']:
  level==='intermediate'?['walk','squat','lateral','march','curl','backLeg']:
  ['walk','openArms','curl','front','backLeg','reach'];
 const rest=20, count=duration===5?4:6;
 const moves=Array.from({length:count},(_,i)=>ids[i%ids.length]);
 const work=Math.floor((duration*60-rest*(count-1))/count);
 return moves.map((id,i)=>({id,seconds:work,rest:i===count-1?0:rest}));
}
