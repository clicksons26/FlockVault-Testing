'use strict';
(async()=>{
const $=id=>document.getElementById(id),delay=ms=>new Promise(r=>setTimeout(r,ms)),check=(v,m)=>{if(!v)throw Error(m);},wait=async(fn,m)=>{for(let i=0;i<150;i++){if(fn())return;await delay(60);}throw Error(m+' | '+$('fv615Status')?.textContent+' | '+$('fv615Results')?.textContent);};
const button=(r,t)=>[...r.querySelectorAll('button')].find(b=>b.textContent.trim()===t),bridge=window.__qaBridge;
const rows=[{id:'b1',farm_id:'farm',record_type:'bird',payload:{id:'B-1',name:'Copper one',breed:'Marans',sex:'Unknown',pen:'p1',father_id:'dad',photo_id:'photo'}},{id:'b2',farm_id:'farm',record_type:'bird',payload:{id:'B-2',name:'Copper two',breed:'Marans',sex:'Hen/Female',pen:'p1'}},{id:'p1',farm_id:'farm',record_type:'pen',payload:{name:'Old pen'}},{id:'p2',farm_id:'farm',record_type:'pen',payload:{name:'New pen'}},{id:'sold',farm_id:'farm',record_type:'bird',payload:{name:'Sold bird',status:'sold'}},{id:'foreign',farm_id:'other',record_type:'bird',payload:{name:'Foreign bird'}}];
let uid='user',reads=0,writes=[],refreshes=0,authReads=0;
bridge.api={auth:{getUser:async()=>{authReads++;return {data:{user:{id:uid}}}}},from(table){check(table==='farm_records','Wrong table');let patch,filters=[],types=null;const match=()=>rows.filter(r=>filters.every(([k,v])=>k==='payload'?JSON.stringify(r.payload)===v:r[k]===v)&&(!types||types.includes(r.record_type)));const q={select(){return q},eq(k,v){filters.push([k,v]);return q},in(k,v){types=v;return q},order(){return q},async range(a,b){check(filters.some(([k,v])=>k==='farm_id'&&v==='farm'),'No farm filter');reads++;return {data:structuredClone(match().slice(a,b+1))}},update(v){patch=v;return q},async single(){const m=match();if(m.length!==1)return {error:'conflict'};if(patch){check(filters.some(([k,v])=>k==='farm_id'&&v==='farm')&&filters.some(([k,v])=>k==='record_type'&&v==='bird')&&filters.some(([k])=>k==='id')&&filters.some(([k])=>k==='payload'),'Unscoped update');m[0].payload=structuredClone(patch.payload);writes.push(m[0].id);}return {data:structuredClone(m[0])};}};return q;}};
window.__fvRefreshBirdViews=async opts=>{check(opts.preservePage===true,'Refresh should preserve page');refreshes++;};
const filter=(k,v)=>{const e=$('fv615Filter-'+k);e.value=v;e.dispatchEvent(new Event('change'));};
const update=(k,v)=>{const c=$('fv615Change-'+k);c.checked=true;c.dispatchEvent(new Event('change'));const e=$('fv615Value-'+k);e.value=v;e.dispatchEvent(new Event('input'));};
const ready=()=>!$('fv615Load').disabled&&$('fv615Status').textContent.includes('Saved farm snapshot');
try{
 await wait(()=>button($('fv46groups'),'Flock'),'Flock nav');button($('fv46groups'),'Flock').click();button($('fv46sub'),'Flock & pens').click();await wait(()=>!$('fv615FlockOpen').hidden,'Flock shortcut');
 $('fv615FlockOpen').click();await wait(()=>!$('fv615Panel').classList.contains('fv46off')&&!$('fv615Load').disabled,'Open bulk editor');
 $('fv615Sample').click();await wait(()=>$('fv615Status').textContent.includes('SAMPLE ONLY')&&$('fv615Rows').querySelectorAll('input').length===6,'Sample load');
 check(!reads&&!writes.length&&!authReads,'Sample contacted cloud');
 filter('breed','black copper marans');filter('age','under6');check($('fv615Rows').querySelectorAll('input').length===2,'Age/breed filter');$('fv615Select').click();check($('fv615Selection').textContent.includes('2 selected'),'Selection count');
 update('breed','French Copper Marans');update('pen','p1');$('fv615Preview').click();check(!$('fv615PreviewBox').hidden&&$('fv615PreviewBox').textContent.includes('2 will change')&&$('fv615PreviewBox').textContent.includes('Copper Yard'),'Sample preview');
 check(document.documentElement.scrollWidth<=innerWidth,'Mobile overflow');$('fv615Confirm').click();await wait(()=>$('fv615Results').textContent.includes('2 saved')&&$('fv615Status').textContent.includes('fictional changes saved locally'),'Apply sample');
 check(!reads&&!writes.length&&!authReads,'Sample wrote to cloud');check($('fv615Rows').textContent.includes('French Copper Marans'),'Sample rows not updated');
 button($('fv46sub'),'Edit bird profiles').click();await wait(()=>!$('fv615ProfileOpen').hidden,'Profile shortcut');$('fv615ProfileOpen').click();await wait(()=>!$('fv615Panel').classList.contains('fv46off'),'Open from profile tab');$('fv615Load').click();await wait(ready,'Saved records load');
 check($('fv615Rows').querySelectorAll('input').length===2&&!$('fv615Rows').textContent.includes('Sold bird')&&!$('fv615Rows').textContent.includes('Foreign bird'),'Active and farm scope');
 $('fv615Select').click();update('bloodline','Heritage');update('pen','p2');$('fv615Preview').click();check(!$('fv615PreviewBox').hidden&&!writes.length,'Preview wrote');$('fv615Cancel').click();check($('fv615PreviewBox').hidden&&!writes.length,'Cancel wrote');
 $('fv615Preview').click();rows[1].payload.notes='Changed elsewhere';$('fv615Confirm').click();await wait(()=>$('fv615Results').textContent.includes('2 not attempted')&&ready(),'Stale preflight');
 check(!writes.length,'Stale preview wrote');
 $('fv615Select').click();update('bloodline','Heritage');update('pen','p2');$('fv615Preview').click();$('fv615Confirm').click();await wait(()=>$('fv615Results').textContent.includes('2 saved')&&ready(),'Real bulk save');
 check(writes.length===2&&writes.includes('b1')&&writes.includes('b2')&&refreshes===1,'Wrong writes or missing refresh');
 check(rows[0].payload.pen==='p2'&&rows[0].payload.bloodline==='Heritage'&&rows[0].payload.father_id==='dad'&&rows[0].payload.photo_id==='photo'&&rows[0].payload._fv_451_history[0].previous.pen==='p1','Protected profile or history lost');check(rows[1].payload.notes==='Changed elsewhere','Concurrent field lost');
 bridge.manager=false;bridge.me={id:'other'};uid='other';window.fv615Sync();await wait(()=>$('fv615Rows').children.length===0&&$('fv615Results').hidden&&$('fv615FlockOpen').hidden,'Account isolation');check(writes.length===2,'Unexpected write');
 document.body.dataset.qaResult='pass';$('qa-result').textContent='PASS: both shortcuts, filtered selection, local sample/no cloud, preview and cancel, fresh preflight, scoped real saves/history/refresh, account isolation and desktop/mobile fit';
}catch(e){document.body.dataset.qaResult='fail';$('qa-result').textContent=String(e);}
})();
