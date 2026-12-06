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
 const mutedBlue=blue&&r<190;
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
  if(rule.style&&!/me-appearance|me-tone|\.logo|barcode|qr-code|\.bm-color|\.bm-swatch|\.bm-metric-dot|\.bm-graph-value/i.test(rule.selectorText||''))processStyle(rule.style);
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

 html[data-me-theme="black"] :is(header,.nav){background:#000!important;color:#fff}
 html[data-me-theme="white"] :is(header,.nav){background:#fff!important;color:#111}
 html[data-me-theme="black"] .nav button.on{background:#292929!important;color:#fff!important}
 html[data-me-theme="white"] .nav button.on{background:#e5e5e5!important;color:#111!important}
 html[data-me-theme="black"] :is(.primary,.secondary){background:#252525;border-color:#666;color:#fff!important}
 html[data-me-theme="white"] :is(.primary,.secondary){background:#ededed;border-color:#bbb;color:#111!important}
 html[data-me-theme="black"] #body-measurements .bm-card{background:#111!important;border-color:#555!important}
 html[data-me-theme="white"] #body-measurements .bm-card{background:#fff!important;border-color:#ccc!important}
 html[data-me-theme="black"] #body-measurements :is(.bm-button,.bm-shape-controls button,.bm-key label){background:#202020;color:#fff;border-color:#555}
 html[data-me-theme="white"] #body-measurements :is(.bm-button,.bm-shape-controls button,.bm-key label){background:#f4f4f4;color:#111;border-color:#ccc}
 html[data-me-theme="black"] #body-measurements :is(.bm-button,.bm-shape-controls button)[aria-pressed="true"]{background:#414141;color:white;border-color:white}
 html[data-me-theme="white"] #body-measurements :is(.bm-button,.bm-shape-controls button)[aria-pressed="true"]{background:#dedede;color:#111;border-color:#555}
 html[data-me-theme="black"] #body-measurements #bm-graph{background:#101010;border-color:#555}
 html[data-me-theme="white"] #body-measurements #bm-graph{background:#fff;border-color:#ccc}
 html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg text:is([fill="#b7cddb"],[fill="#b8d4e0"],[fill="#c4dde6"],[fill="#c2dce8"],[fill="#a2bfd1"],[fill="#e2fff2"],[fill="#d8e6f1"]){fill:#383838}
 html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg line:is([stroke="#36576c"],[stroke="#45647b"],[stroke="#315067"]){stroke:#c6c6c6}
 html[data-me-theme="white"] #bm-graph .bm-graph-value{stroke:#fff}
 html[data-me-theme="black"] #bm-graph .bm-graph-value{stroke:#101010}
 html[data-me-theme="white"] #body-measurements :is(.bm-studio-callout,.bm-studio-entry){background:#fff!important;color:#111!important;border-color:#777}
 html[data-me-theme="white"] #body-measurements .bm-studio-callout :is(strong,small){color:#111!important}
 html[data-me-theme="black"] #body-measurements :is(.bm-studio-callout,.bm-studio-entry){background:#181818!important;color:#fff!important;border-color:#aaa}
 html[data-me-theme="black"] #body-measurements .bm-studio-callout small{color:#ddd!important}
 html[data-me-theme="white"] #body-measurements .bm-studio-leaders polyline{stroke:#555}
 html[data-me-theme="black"] #body-measurements .bm-studio-leaders polyline{stroke:#ddd}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [stroke="#78e4cf"]{stroke:#087d69}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [fill="#78e4cf"]{fill:#087d69}
html[data-me-theme="white"] #bm-legend label[style*="#78e4cf"]{--metric-color:#087d69!important}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [stroke="#f7d77c"]{stroke:#9b6800}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [fill="#f7d77c"]{fill:#9b6800}
html[data-me-theme="white"] #bm-legend label[style*="#f7d77c"]{--metric-color:#9b6800!important}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [stroke="#8caeff"]{stroke:#2459bd}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [fill="#8caeff"]{fill:#2459bd}
html[data-me-theme="white"] #bm-legend label[style*="#8caeff"]{--metric-color:#2459bd!important}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [stroke="#f5a5c4"]{stroke:#a82c64}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [fill="#f5a5c4"]{fill:#a82c64}
html[data-me-theme="white"] #bm-legend label[style*="#f5a5c4"]{--metric-color:#a82c64!important}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [stroke="#ffb47d"]{stroke:#a84b0e}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [fill="#ffb47d"]{fill:#a84b0e}
html[data-me-theme="white"] #bm-legend label[style*="#ffb47d"]{--metric-color:#a84b0e!important}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [stroke="#b5e68b"]{stroke:#487b25}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [fill="#b5e68b"]{fill:#487b25}
html[data-me-theme="white"] #bm-legend label[style*="#b5e68b"]{--metric-color:#487b25!important}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [stroke="#c9a8ff"]{stroke:#6840aa}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [fill="#c9a8ff"]{fill:#6840aa}
html[data-me-theme="white"] #bm-legend label[style*="#c9a8ff"]{--metric-color:#6840aa!important}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [stroke="#6de9da"]{stroke:#087d69}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [fill="#6de9da"]{fill:#087d69}
html[data-me-theme="white"] #bm-legend label[style*="#6de9da"]{--metric-color:#087d69!important}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [stroke="#92c7fa"]{stroke:#2467b0}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [fill="#92c7fa"]{fill:#2467b0}
html[data-me-theme="white"] #bm-legend label[style*="#92c7fa"]{--metric-color:#2467b0!important}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [stroke="#2ee1ff"]{stroke:#007c98}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [fill="#2ee1ff"]{fill:#007c98}
html[data-me-theme="white"] #bm-legend label[style*="#2ee1ff"]{--metric-color:#007c98!important}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [stroke="#f1a4f9"]{stroke:#a02aa8}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [fill="#f1a4f9"]{fill:#a02aa8}
html[data-me-theme="white"] #bm-legend label[style*="#f1a4f9"]{--metric-color:#a02aa8!important}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [stroke="#f6ca63"]{stroke:#936200}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [fill="#f6ca63"]{fill:#936200}
html[data-me-theme="white"] #bm-legend label[style*="#f6ca63"]{--metric-color:#936200!important}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [stroke="#97e9c1"]{stroke:#247948}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [fill="#97e9c1"]{fill:#247948}
html[data-me-theme="white"] #bm-legend label[style*="#97e9c1"]{--metric-color:#247948!important}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [stroke="#e3b6fd"]{stroke:#7942a4}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [fill="#e3b6fd"]{fill:#7942a4}
html[data-me-theme="white"] #bm-legend label[style*="#e3b6fd"]{--metric-color:#7942a4!important}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [stroke="#a0d6e8"]{stroke:#37758d}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [fill="#a0d6e8"]{fill:#37758d}
html[data-me-theme="white"] #bm-legend label[style*="#a0d6e8"]{--metric-color:#37758d!important}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [stroke="#b1eabe"]{stroke:#4d782e}
html[data-me-theme="white"] :is(#chart,#body-measurements,#home) svg [fill="#b1eabe"]{fill:#4d782e}
html[data-me-theme="white"] #bm-legend label[style*="#b1eabe"]{--metric-color:#4d782e!important}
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
 const note=document.createElement('p');note.className='notice';note.textContent='Le thème est mémorisé sur ce téléphone. Les graphiques, les zones IMC et les couleurs du mannequin restent en couleur.';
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
