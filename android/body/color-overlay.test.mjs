import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('./reference-layout.js',import.meta.url),'utf8');
const start=source.indexOf(' function syncColorMode(){');
const end=source.indexOf(' palette.hidden=true;',start);
const state={palette:{hidden:true},classes:new Set(),events:[]};
const button=()=>({attrs:{},setAttribute(k,v){this.attrs[k]=v;}});
const colorToggle=button();
const stage={classList:{toggle(k,v){if(v)state.classes.add(k);else state.classes.delete(k);}},getBoundingClientRect:()=>({top:0,bottom:300})};
vm.runInNewContext(source.slice(start,end),{palette:state.palette,colorToggle,stage,window:{innerHeight:700,dispatchEvent:e=>state.events.push(e.type)},Event:class{constructor(type){this.type=type;}}});
test('open and close restore measurement mode without resetting palette',()=>{
 colorToggle.onclick();assert.equal(state.palette.hidden,false);assert.ok(state.classes.has('bm-color-mode'));assert.equal(colorToggle.attrs['aria-expanded'],'true');
 colorToggle.onclick();assert.equal(state.palette.hidden,true);assert.ok(!state.classes.has('bm-color-mode'));assert.equal(colorToggle.attrs['aria-expanded'],'false');
 assert.deepEqual(state.events,['mon-evolution-color-mode-changed','mon-evolution-color-mode-changed']);
});

test('measurement cards replace redundant shortcut row and restored labels are visible by default',()=>{
 assert.ok(!source.includes("jump('Historique'"));
 assert.ok(!source.includes("jump('Évolution'"));
 assert.ok(source.includes("const labelPreference='bm-mannequin-labels-hidden-v2'"));
 assert.ok(source.includes("let labelsHidden=false"));
});

test('mannequin eye stays a compact touch target despite global SVG sizing',()=>{
 const button=source.match(/#bm-model > \.bm-labels-toggle\{([^}]+)\}/)?.[1];
 const glyph=source.match(/#bm-model > \.bm-labels-toggle > svg\{([^}]+)\}/)?.[1];
 assert.ok(button&&glyph);
 for(const side of ['width','height']){
  for(const prefix of ['', 'min-', 'max-'])assert.ok(button.includes(prefix+side+':44px!important'));
  assert.ok(glyph.includes(side+':21px!important'));
  assert.ok(glyph.includes('max-'+side+':21px!important'));
 }
 assert.ok(button.includes('overflow:hidden!important'));
 assert.ok(glyph.includes('position:static!important'));
 assert.ok(source.includes('bm-color-mode .bm-labels-toggle{display:none!important}'));
});
