'use strict';
(async()=>{
const $=id=>document.getElementById(id),delay=ms=>new Promise(r=>setTimeout(r,ms)),check=(v,m)=>{if(!v)throw Error(m);},wait=async(fn,m)=>{for(let i=0;i<120;i++){if(fn())return;await delay(50);}throw Error(m||'Timed out');};
const button=(root,label)=>[...root.querySelectorAll('button')].find(x=>x.textContent.trim()===label),panel=$('fv613Panel'),list=$('fv613Issues'),bridge=window.__qaBridge;
let uid='user',reviewReads=0,reviewWrites=0,farmReads=0,farmWrites=0,marks=new Map();
const farmRows=[{id:'group-pen',farm_id:'farm',record_type:'pen',payload:{name:'Healthy Yard'}},{id:'saved-bird',farm_id:'farm',record_type:'bird',payload:{id:'B-01',name:'Saved bird',breed:'Silkie',sex:'Unknown',pen:'group-pen'}},{id:'foreign-bird',farm_id:'other',record_type:'bird',payload:{name:'Foreign bird'}}],original=JSON.stringify(farmRows);
bridge.api={auth:{getUser:async()=>({data:{user:{id:uid}}})},from(table){check(['farm_records','fv_cleanup_reviews'].includes(table),'wrong table');let filters=[],types,kind,patch;const q={select(){return q},eq(k,v){filters.push([k,v]);return q},in(k,v){types=v;return q},order(){return q},async range(a,b){check(filters.some(([k,v])=>k==='farm_id'&&v==='farm'),'Missing farm scope');if(table==='farm_records'){farmReads++;return {data:farmRows.filter(r=>filters.every(([k,v])=>r[k]===v)&&types.includes(r.record_type)).slice(a,b+1)}}reviewReads++;await delay(window.qaDelay||0);return {data:[...marks.values()].filter(r=>filters.every(([k,v])=>r[k]===v)).slice(a,b+1)}},insert(v){check(table==='fv_cleanup_reviews','Farm records write forbidden');kind='insert';patch=v;return q},update(v){kind='update';patch=v;return q},async single(){check(table==='farm_records','Wrong update table');check(filters.some(([k,v])=>k==='farm_id'&&v==='farm')&&filters.some(([k,v])=>k==='record_type'&&v==='bird')&&filters.some(([k,v])=>k==='id'&&v==='saved-bird')&&filters.some(([k])=>k==='payload'),'Incorrect correction filters');const r=farmRows.find(r=>filters.every(([k,v])=>k==='payload'?JSON.stringify(r.payload)===v:r[k]===v));if(!r)return {error:'conflict'};r.payload=structuredClone(patch.payload);farmWrites++;return {data:structuredClone(r)};},async maybeSingle(){if(kind==='insert'){check(patch.farm_id==='farm'&&patch.updated_by===uid,'Bad insert scope');if(marks.has(patch.finding_key))return {error:'conflict'};marks.set(patch.finding_key,structuredClone(patch));reviewWrites++;return {data:marks.get(patch.finding_key)};}if(kind==='update'){const r=[...marks.values()].find(r=>filters.every(([k,v])=>r[k]===v));if(!r)return {data:null};Object.assign(r,patch);reviewWrites++;return {data:structuredClone(r)};}throw Error('wrong action');}};return q;}};
const state=v=>{$('fv614State').value=v;$('fv614State').dispatchEvent(new Event('change'));};
const task=text=>[...list.querySelectorAll('article')].find(a=>a.querySelector('h3')?.textContent.includes(text));
try{
 await wait(()=>button($('fv46groups'),'Admin'),'Admin absent');button($('fv46groups'),'Admin').click();button($('fv46sub'),'Data health check').click();await wait(()=>!panel.classList.contains('fv46off')&&!$('fv613Run').disabled);
 $('fv613Sample').click();await wait(()=>($('fv613Status').textContent.includes('SAMPLE ONLY')));button($('fv614Bar'),'Open cleanup checklist').click();await wait(()=>task('Young pullet · sex'),'Sample cleanup missing');
 check(!farmReads&&!reviewReads&&!reviewWrites,'Sample touched database');check(document.documentElement.scrollWidth<=innerWidth,'Mobile overflow');

 const open=(name)=>button(task(name),'✏️ Edit bird details').click();
 const dialog=()=>$('fv6141Edit'),field=k=>dialog().querySelector('[name="'+k+'"]');
 open('Young pullet · sex');check(dialog()?.open,'No sample editor');check(document.documentElement.scrollWidth<=innerWidth,'Editor overflow');
 field('sex').value='Hen/Female';button(dialog(),'Cancel').click();await wait(()=>!dialog());check(task('Young pullet · sex'),'Cancel mutated sample');
 open('Young pullet · sex');field('sex').value='Hen/Female';field('hatch_date').value='2026-10-01';field('pen').value='pen2';button(dialog(),'Save corrections').click();
 await wait(()=>!dialog()&&$('fv614Notice').textContent.includes('Sample corrected'));check(!task('Young pullet · sex')&&!task('Young pullet · known/valid hatch date'),'Resolved tasks not cleared');check(!farmReads&&!reviewReads&&!reviewWrites&&!farmWrites,'Sample touched cloud');
 $('fv613Run').click();await wait(()=>$('fv613Status').textContent.includes('Saved snapshot'));button($('fv614Bar'),'Open cleanup checklist').click();await wait(()=>task('Saved bird · sex'));
 open('Saved bird · sex');field('sex').value='Hen/Female';field('hatch_date').value='2099-01-01';button(dialog(),'Save corrections').click();await wait(()=>dialog()?.textContent.includes('not in the future'));check(!farmWrites,'Invalid date wrote');
 field('hatch_date').value='2026-10-01';button(dialog(),'Save corrections').click();
 await wait(()=>!dialog()&&$('fv614Notice').textContent.includes('Correction saved and verified'));
 check(farmWrites===1&&!reviewWrites,'Wrong write count');check(!task('Saved bird · sex')&&!task('Saved bird · known/valid hatch date'),'Saved findings remain');
 check(farmRows[1].payload.sex==='Hen/Female'&&farmRows[1].payload.hatch_date==='2026-10-01'&&farmRows[1].payload._fv_451_history[0].previous.sex==='Unknown','Record or history wrong');
 check(farmRows[2].payload.name==='Foreign bird','Foreign farm mutated');
 farmRows[1].payload.sex='Unknown';$('fv613Run').click();await wait(()=>$('fv613Status').textContent.includes('Saved snapshot'));button($('fv614Bar'),'Open cleanup checklist').click();await wait(()=>task('Saved bird · sex'));
 open('Saved bird · sex');field('sex').value='Roo/Male';farmRows[1].payload.notes='Concurrent change';button(dialog(),'Save corrections').click();await wait(()=>dialog()?.textContent.includes('changed since'));check(farmWrites===1,'Stale update wrote');
 bridge.me={id:'other'};bridge.manager=false;bridge.ctx={farm_id:'farm',role:'member'};uid='other';window.fv613Sync();await wait(()=>!dialog()&&$('fv614Bar').hidden);check(!list.children.length,'Scope leaked');check(farmWrites===1,'Unexpected write');
 document.body.dataset.qaResult='pass';$('qa-result').textContent='PASS: direct correction dialog, sample isolation, cancel, date validation, real verified save and history, auto-refreshed findings, stale-write rejection, session isolation, desktop/mobile fit';
}catch(e){document.body.dataset.qaResult='fail';$('qa-result').textContent=String(e);}
})();
