/* Device-local appearance. Blue remains the unmodified default.
   Translate UI chrome only; preserve illustrations, measurements, and semantic colors. */
(function(){
'use strict';
const choices=['blue','black','white','system'];
const key='mon-evolution-appearance-v1';
const media=matchMedia('(prefers-color-scheme: dark)');
let selected='blue';
try{const stored=window.AndroidBackup?.getAppearanceTheme?.()||localStorage.getItem(key);if(choices.includes(stored))selected=stored;}catch{}
const root=document.documentElement;
const tones=new Map(),seen=new WeakSet();
const output=document.createElement('style');output.id='me-appearance-palette';document.head.append(output);
const rgbPattern=/#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})(?![0-9a-f])|rgba?\(\s*\d+(?:\.\d+)?\s*,\s*\d+(?:\.\d+)?\s*,\s*\d+(?:\.\d+)?(?:\s*,\s*[\d.]+)?\s*\)/gi;
function parse(token){
 if(token[0]==='#'){
  let h=token.slice(1);if(h.length===3||h.length===4)h=[...h].map(v=>v+v).join('');
  return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16),h.length===8?parseInt(h.slice(6,8),16)/255:1];
 }
 const vals=token.match(/[\d.]+/g).map(Number);return [vals[0],vals[1],vals[2],vals[3]??1];
}
function palette(token,role){
 const [r,g,b,a]=parse(token),l=.2126*r+.7152*g+.0722*b;
 const blue=b>=g*.94&&b>=r*1.07&&g>=r*.95;
 const neutral=Math.max(r,g,b)-Math.min(r,g,b)<19;
 const mutedBlue=blue&&g-b<8&&r<190;
 let black,white;
 if(role==='text'){
  if(l>125&&(blue||neutral)){black=l>205?242:185;white=l>205?29:75;}
  else return null;
 }else if(role==='line'){
  if((blue||neutral)&&l<155){black=Math.round(Math.max(28,Math.min(96,l*.8)));white=Math.round(Math.max(195,Math.min(235,240-l*.29)));}
  else if(neutral&&l>220&&a<.45){black=255;white=0;}
  else return null;
 }else{
  if((mutedBlue||neutral)&&l<130){
   black=l<31?0:Math.round(Math.max(13,Math.min(67,(l-23)*.64)));
   white=Math.round(Math.max(224,Math.min(255,255-(l-20)*.27)));
  }else if(neutral&&l>220&&a<.4){black=255;white=0;}
  else return null;
 }
 return {black:'rgba('+[black,black,black,a].join(',')+')',white:'rgba('+[white,white,white,a].join(',')+')'};
}
function transform(value,role){
 if(!value||value.includes('var(--me-tone-')||/url\(/i.test(value))return value;
 return value.replace(rgbPattern,token=>{
  const mapped=palette(token,role);if(!mapped)return token;
  const id='--me-tone-'+role+'-'+parse(token).map(n=>Math.round(n*1000)).join('-');
  if(!tones.has(id))tones.set(id,mapped);
  return 'var('+id+', '+token+')';
 });
}
function processStyle(style){
 if(!style)return;
 for(const prop of Array.from(style)){
  let role;
  if(prop==='color'||prop==='fill'&&style.getPropertyValue(prop)!=='none')role='text';
  else if(/^(border|outline|stroke)/.test(prop)&&!/width|radius|style|offset|dash/.test(prop))role='line';
  else if(/^(background|box-shadow)/.test(prop))role='surface';
  else continue;
  const value=style.getPropertyValue(prop),normalized=role==='text'&&/^white$/i.test(value.trim())?'#ffffff':value,mapped=transform(normalized,role);
  if(normalized!==mapped)try{style.setProperty(prop,mapped,style.getPropertyPriority(prop));}catch{}
 }
}
function walkRules(rules){
 if(!rules)return;
 for(const rule of Array.from(rules)){
  if(rule.style&&!/me-appearance|me-tone|\.logo|barcode|qr-code/i.test(rule.selectorText||''))processStyle(rule.style);
  if(rule.cssRules)walkRules(rule.cssRules);
 }
}
function scanSheets(){
 for(const sheet of Array.from(document.styleSheets)){
  if(sheet.ownerNode===output||seen.has(sheet))continue;
  try{walkRules(sheet.cssRules);seen.add(sheet);}catch{}
 }
}
function inline(node){
 if(node.nodeType!==1||node===root||node===output)return;
 if(node.hasAttribute('style')&&!node.closest('svg,canvas'))processStyle(node.style);
}
function visit(node){
 inline(node);
 if(node.nodeType===1)node.querySelectorAll('[style]').forEach(inline);
}
let currentToneCount=-1;
function refreshPalette(){
 if(currentToneCount===tones.size)return;
 currentToneCount=tones.size;
 output.textContent=['black','white'].map(t=>'html[data-me-theme="'+t+'"]{'+Array.from(tones,([id,m])=>id+':'+m[t]).join(';')+'}').join('\n')+
 `html[data-me-theme="black"]{color-scheme:dark;background:#000}
 html[data-me-theme="black"] body{background:#000!important;color:#f2f2f2}
 html[data-me-theme="white"]{color-scheme:light;background:#fff}
 html[data-me-theme="white"] body{background:#fff!important;color:#202124}
 html[data-me-theme="white"] input,html[data-me-theme="white"] select,html[data-me-theme="white"] textarea{color-scheme:light}
 html[data-me-theme="white"] .primary{color:#073942!important}
 html[data-me-theme="white"] #plot text,html[data-me-theme="white"] svg text[fill="#a2bfd1"]{fill:#4a4e56}
 html[data-me-theme="white"] #plot line[stroke="#315067"]{stroke:#d4d7db}
 html[data-me-theme="white"] .bm-makehuman-canvas{background:transparent}
 #me-appearance-card{display:flex;flex-direction:column;gap:8px}
 #me-appearance-card h3{margin:0}
 #me-appearance-card select{margin:0;min-height:44px}
 #me-appearance-card .notice{margin:0}
 html[data-me-theme="black"] #me-appearance-card{background:#151515;border-color:#383838}
 html[data-me-theme="white"] #me-appearance-card{background:#f7f7f8;border-color:#dedee2}
 `;
}
function apply(){
 const theme=selected==='system'?(media.matches?'black':'white'):selected;
 root.dataset.meTheme=theme;
 try{window.AndroidBackup?.setAppearanceTheme?.(selected);}catch{}
}
function mount(){
 const section=document.getElementById('profiles');
 if(!section||document.getElementById('me-appearance-card'))return;
 const card=document.createElement('div');card.className='card';card.id='me-appearance-card';
 const title=document.createElement('h3');title.textContent='🎨 Apparence de l’application';
 const label=document.createElement('label');label.className='field';label.htmlFor='me-theme-select';label.textContent='Thème';
 const select=document.createElement('select');select.id='me-theme-select';
 for(const [id,name] of [['blue','Bleu (classique)'],['black','Noir AMOLED'],['white','Blanc'],['system','Automatique (Android)']])select.append(new Option(name,id));
 select.value=selected;
 select.addEventListener('change',()=>{
  if(!choices.includes(select.value))return;
  selected=select.value;
  try{localStorage.setItem(key,selected);}catch{}
  apply();
 });
 const note=document.createElement('p');note.className='notice';note.textContent='Le thème est mémorisé sur ce téléphone pour tous les profils.';
 label.append(select);card.append(title,label,note);
 const heading=section.querySelector('h2');if(heading)heading.after(card);else section.prepend(card);
}
function init(){
 mount();scanSheets();visit(document.body);refreshPalette();apply();
 let queued=false;
 const pending=new Set();
 const observer=new MutationObserver(records=>{
  for(const record of records){
   if(record.target===output||output.contains(record.target))continue;
   if(record.type==='attributes')pending.add(record.target);
   else for(const n of record.addedNodes)if(n.nodeType===1&&n!==output)pending.add(n);
  }
  if(queued||!pending.size)return;queued=true;
  requestAnimationFrame(()=>{queued=false;const nodes=Array.from(pending);pending.clear();for(const n of nodes)if(n.isConnected)visit(n);scanSheets();mount();refreshPalette();});
 });
 observer.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['style']});
 media.addEventListener?.('change',()=>{if(selected==='system')apply();});
}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
