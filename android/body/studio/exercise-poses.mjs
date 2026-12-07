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
 ['openArms','Ouverture des bras',3.4,'mobility','Ouvrir les bras sans dépasser une amplitude confortable.'],
 ["stepTouch","Pas latéraux",2.4,"cardio","Alterner les pas de côté, sans saut."],
 ["jack","Jumping jacks",1.8,"cardio","Ouvrir les bras et les jambes ensemble, réception souple."],
 ["lowJack","Jumping jacks sans saut",2.8,"cardio","Ouvrir une jambe à la fois, sans impact."],
 ["heelTap","Talons devant",2.2,"cardio","Poser un talon devant soi en alternance."],
 ["toeTap","Pointes arrière",2.4,"cardio","Toucher légèrement le sol derrière soi."],
 ["heelRaise","Montées sur pointes",3,"strength","Utiliser un appui stable si nécessaire."],
 ["toeRaise","Relevés de pointes",3,"strength","Garder les talons au sol."],
 ["miniSquat","Demi-squats",3.4,"strength","Descendre légèrement, selon son confort."],
 ["sumoSquat","Squats sumo",3.8,"strength","Pieds écartés, genoux orientés vers les orteils."],
 ["reverseLunge","Fentes arrière alternées",4,"strength","Faire un petit pas arrière, sans forcer."],
 ["forwardLunge","Fentes avant alternées",4,"strength","Faire un pas avant contrôlé."],
 ["sideLunge","Fentes latérales",4.4,"strength","Déplacer le poids vers une jambe, sans douleur."],
 ["goodMorning","Inclinaisons du buste",4,"mobility","Incliner le buste depuis les hanches, dos neutre."],
 ["hipHinge","Charnière de hanches",4,"strength","Reculer les hanches, genoux souples."],
 ["kneeLift","Genou vers coude opposé",3,"cardio","Alterner les côtés, sans tirer sur le cou."],
 ["straightLeg","Élévations de jambe avant",3.8,"strength","Lever une jambe tendue à amplitude confortable."],
 ["kneeExtension","Extensions du genou",4,"strength","Garder un appui stable et tendre doucement la jambe."],
 ["kickBack","Extensions de hanche et genou",3.8,"strength","Ne pas cambrer le dos."],
 ["armCircle","Cercles des bras avant",2.8,"mobility","Faire des cercles contrôlés."],
 ["reverseCircle","Cercles des bras arrière",2.8,"mobility","Faire des cercles arrière sans douleur."],
 ["shoulderPress","Développé épaules sans charge",3.2,"strength","Monter les mains progressivement."],
 ["triceps","Extensions des triceps",3.5,"strength","Garder les coudes stables, sans charge."],
 ["row","Tirage horizontal sans charge",3.2,"strength","Ramener les coudes vers les côtes."],
 ["chestPress","Poussée poitrine debout",3.2,"strength","Pousser les mains devant soi, sans charge."],
 ["fly","Écartés de poitrine debout",3.6,"strength","Rapprocher les bras devant soi sans forcer."],
 ["hammerCurl","Flexions marteau",3.2,"strength","Garder les coudes près des côtes."],
 ["alternatingCurl","Flexions alternées des bras",3,"strength","Alterner les bras sans balancer le buste."],
 ["punch","Boxe directe",1.6,"cardio","Alterner les bras sans verrouiller les coudes."],
 ["uppercut","Uppercuts sans charge",2,"cardio","Garder une amplitude confortable."],
 ["crossPunch","Coups de poing croisés",2.2,"cardio","Pivoter doucement, sans verrouiller les coudes."],
 ["wallPush","Pompes au mur",3.5,"strength","Utiliser un mur stable et contrôler la descente."],
 ["pushup","Pompes au sol",4,"strength","Garder le tronc aligné ; choisir une variante accessible."],
 ["plank","Gainage sur avant-bras",4,"strength","Respirer régulièrement, sans creuser le dos."],
 ["mountainClimber","Mountain climbers lents",2.6,"strength","Ramener les genoux en alternance, sans saut."],
 ["birdDog","Bird-dog",4.8,"strength","Tendre bras et jambe opposés, avec équilibre."],
 ["gluteBridge","Pont fessier",4.5,"strength","Monter doucement le bassin sans cambrer."],
 ["deadBug","Dead bug",4.5,"strength","Alterner bras et jambe opposés, dos stable."],
 ["crunch","Enroulement abdominal",4,"strength","Soulever légèrement les épaules, sans tirer sur le cou."]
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
  let foot=dir(1.55);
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
   case 'stepTouch':thigh=[s*.27*alt,-1,.03];calf=[s*.12*alt,-1,0];lower=dir(.35+.5*alt,s*.1);break;
   case 'jack': case 'lowJack': {
    const a=id==='jack'?lift:alt;
    thigh=[s*.48*a,-1,0];calf=[s*.3*a,-1,0];
    upper=[s*Math.sin(2.7*lift),-Math.cos(2.7*lift),.03];
    lower=[s*Math.sin(2.65*lift),-Math.cos(2.65*lift),.07];break;
   }
   case 'heelTap':thigh=dir(.34*alt,s*.05);calf=dir(.28*alt);lower=dir(.2+.3*alt,s*.1);break;
   case 'toeTap':thigh=dir(-.3*alt,s*.035);calf=dir(-.42*alt);break;
   case 'heelRaise':foot=dir(1.55-.65*lift);break;
   case 'toeRaise':foot=dir(1.55+.45*lift);break;
   case 'miniSquat':case 'sumoSquat': {
    const wide=id==='sumoSquat', a=wide?.85:.48;
    thigh=dir(a*lift,s*(wide?.44:.09));calf=dir(-.32*lift,s*(wide?.16:.025));
    upper=dir(.85*lift,s*.18);lower=dir(1.1*lift,s*.09);break;
   }
   case 'reverseLunge':case 'forwardLunge': {
    const a=id==='reverseLunge'?-1:1, other=Math.max(0,-swing);
    thigh=dir(a*.82*alt-a*.25*other,s*.075);
    calf=dir(-.85*alt-.55*other,s*.025);lower=dir(.7*lift,s*.1);break;
   }
   case 'sideLunge':thigh=[s*(.22+.55*alt),-1,.55*alt];calf=[s*.15,-1,-.28*alt];upper=dir(.85*lift,s*.18);lower=dir(1.2*lift,s*.12);break;
   case 'goodMorning':upper=[s*.7,-.35,.05];lower=[-s*.5,.45,.2];break;
   case 'hipHinge':thigh=dir(.24*lift,s*.07);calf=dir(-.15*lift);upper=dir(.45*lift,s*.15);lower=dir(.55*lift,s*.1);break;
   case 'kneeLift':thigh=dir(1.05*alt,s*.02);calf=dir(-.6*alt);upper=[s*.25*(1-alt),-.25,.8];lower=[-s*.65*Math.max(0,-swing),.35,.6];break;
   case 'straightLeg':thigh=dir(.85*alt,s*.04);calf=dir(.85*alt);break;
   case 'kneeExtension':thigh=dir(.72*alt,s*.06);calf=dir((.72-1.6*lift)*alt);break;
   case 'kickBack':thigh=dir(-.48*alt,s*.03);calf=dir(-1.3*alt);break;
   case 'armCircle':case 'reverseCircle': {
    const w=id==='armCircle'?wave:-wave, h=Math.cos(t*tau);
    upper=[s*.88,-.15+.43*h,.42*w];lower=[s*.87,-.1+.4*h,.4*w];break;
   }
   case 'shoulderPress':upper=[s*(.7-.58*lift),-.15+.95*lift,.08];lower=[-s*.12,.9,.13];break;
   case 'triceps':upper=[s*.16,.92,.19];lower=[s*.05,.95-1.6*lift,-.5*lift];break;
   case 'row':upper=dir(.85-1.32*lift,s*.25);lower=dir(1.15+.62*lift,s*.08);break;
   case 'chestPress':upper=[s*(.52-.38*lift),-.15,.6+.4*lift];lower=[-s*.35*(1-lift),.55*(1-lift),.65+.35*lift];break;
   case 'fly':upper=[s*(.95-.85*lift),-.12,.15+.85*lift];lower=[s*(.72-.88*lift),.06,.28+.72*lift];break;
   case 'hammerCurl':upper=[s*.12,-1,.08];lower=dir(2*lift,s*.04);break;
   case 'alternatingCurl':lower=dir(2.1*alt,s*.075);break;
   case 'punch':upper=[s*.12,-.2,.65+.35*alt];lower=[s*.02,.85*(1-alt),.35+.65*alt];break;
   case 'uppercut':upper=dir(.45+1.1*alt,s*.19);lower=dir(1.95+.85*alt,-s*.13);break;
   case 'crossPunch':upper=[s*.22-.5*s*alt,-.1,.65+.35*alt];lower=[-s*.36*alt,.6*(1-alt),.65+.35*alt];break;
   case 'wallPush':upper=[s*(.13+.55*lift),-.12,.9-.4*lift];lower=[-s*.24*lift,.2*lift,.95];break;
   case 'pushup':upper=[s*(.15+.72*lift),-.03-.3*lift,.95-.6*lift];lower=[-s*.35*lift,-.1,.95];break;
   case 'plank':upper=[s*.14,-.07,.95];lower=[s*.06,.95,.08+.025*wave];break;
   case 'mountainClimber':upper=[s*.15,-.04,.95];lower=[s*.02,-.04,.95];thigh=dir(1.25*alt,s*.12);calf=dir(-.7*alt);break;
   case 'birdDog': {
    const a=alt,b=Math.max(0,-swing);
    upper=[s*.12,.9*a,.95*(1-a)+.03];lower=[s*.05,.9*a,.95*(1-a)+.03];
    thigh=dir(1.5*(1-b),s*.1);calf=dir(-.12-1.1*(1-b));break;
   }
   case 'gluteBridge':thigh=dir(1.12-.45*lift,s*.13);calf=dir(-.88+.15*lift);upper=[s*.18,-1,0];lower=[s*.12,-1,0];break;
   case 'deadBug':upper=dir(1.55+1.15*alt,s*.12);lower=dir(1.55+1.15*alt,s*.075);thigh=dir(1.55-1.3*Math.max(0,-swing),s*.1);calf=dir(-.2+.45*Math.max(0,-swing));break;
   case 'crunch':thigh=dir(1.1,s*.12);calf=dir(-.8);upper=[s*.35,.7,.3];lower=[-s*.28,.75,.3];break;
  }
  result[side]={upper,lower,thigh,calf,foot};
 }
 const floor=['pushup','plank','mountainClimber','birdDog','gluteBridge','deadBug','crunch'].includes(id);
 const supine=['gluteBridge','deadBug','crunch'].includes(id);
 result.body={pitch:floor?(supine?-Math.PI/2:Math.PI/2):id==='wallPush'?.13+.15*lift:0,
  bend:id==='goodMorning'?.6*lift:id==='hipHinge'?.48*lift:id==='crunch'?.32*lift:0,
  floor,supine,raise:id==='jack'?.045*Math.sin(Math.PI*lift):id==='heelRaise'?.035*lift:0};
 return result;
}
export function formatSeconds(seconds){
 const n=Math.max(0,Math.floor(Number(seconds)||0));
 return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
}
export function makeRoutine(minutes,level='beginner',child=false){
 const duration=[5,10,15].includes(+minutes)?+minutes:5;
 const ids=child?['walk','openArms','stepTouch','reach']:
  level==='intermediate'?['walk','squat','lateral','march','curl','backLeg']:
  ['walk','openArms','curl','front','backLeg','reach'];
 const rest=20, count=duration===5?4:6;
 const moves=Array.from({length:count},(_,i)=>ids[i%ids.length]);
 const work=Math.floor((duration*60-rest*(count-1))/count);
 return moves.map((id,i)=>({id,seconds:work,rest:i===count-1?0:rest}));
}
