'use strict';
(async()=>{
const $=id=>document.getElementById(id),delay=ms=>new Promise(r=>setTimeout(r,ms)),check=(v,m)=>{if(!v)throw Error(m);},wait=async(fn,m)=>{for(let i=0;i<120;i++){if(fn())return;await delay(50);}throw Error(m+' | '+$('fv6142BirdEditor')?.textContent+' | '+$('fvRenameStatus').textContent);};
const button=(r,t)=>[...r.querySelectorAll('button')].find(b=>b.textContent.trim()===t),bridge=window.__qaBridge;
const rows=[{id:'b1',farm_id:'farm',record_type:'bird',payload:{name:'First bird',id:'B-1',breed:'Silkie',sex:'Unknown',pen:'p1',father_id:'dad'}},{id:'b2',farm_id:'farm',record_type:'bird',payload:{name:'Second bird',id:'B-2',breed:'Marans',sex:'Unknown'}},{id:'p1',farm_id:'farm',record_type:'pen',payload:{name:'Pen One'}},{id:'p2',farm_id:'farm',record_type:'pen',payload:{name:'Pen Two'}},{id:'foreign',farm_id:'other',record_type:'bird',payload:{name:'Foreign'}}];
let uid='user',writes=0,refreshes=0;
bridge.api={auth:{getUser:async()=>({data:{user:{id:uid}}})},from(table){check(table==='farm_records','Wrong table');let patch,filters=[];const match=()=>rows.filter(r=>filters.every(([k,v])=>k==='payload'?JSON.stringify(r.payload)===v:r[k]===v));const q={select(){return q},eq(k,v){filters.push([k,v]);return q},order(){return q},async range(a,b){return {data:structuredClone(match().slice(a,b+1))}},async limit(n){return {data:structuredClone(match().slice(0,n))}},update(v){patch=v;return q},async single(){const found=match();if(found.length!==1)return {error:'conflict'};if(patch){check(filters.some(([k,v])=>k==='farm_id'&&v==='farm')&&filters.some(([k,v])=>k==='record_type'&&v==='bird')&&filters.some(([k])=>k==='id')&&filters.some(([k])=>k==='payload'),'Unscoped update');found[0].payload=structuredClone(patch.payload);writes++;}return {data:structuredClone(found[0])};}};return q;}};
window.__fvRefreshBirdViews=async opts=>{check(opts.preservePage===true,'Should preserve page');refreshes++;};
const modal=()=>$('fv6142BirdEditor'),field=k=>modal()?.querySelector('[name="'+k+'"]');
try{
 await wait(()=>button($('fv46groups'),'Flock'),'Flock navigation missing');button($('fv46groups'),'Flock').click();button($('fv46sub'),'Flock & pens').click();
 const card1=window.qaMakeFlockCard(rows[0]),card2=window.qaMakeFlockCard(rows[1]);
 button(card2,'✏️ Edit bird profile').click();check(modal()?.open,'Flock button did not immediately open dialog');await wait(()=>field('hatch_date'),'Flock editor did not load');
 check(modal().textContent.includes('Second bird')&&field('name').value==='Second bird','Wrong bird loaded');
 check(modal().getBoundingClientRect().right<=innerWidth&&document.documentElement.scrollWidth<=innerWidth,'Mobile overflow');
 field('bloodline').value='Copper';field('hatch_date').value='2026-10-01';field('sex').value='Hen/Female';button(modal(),'Save changes').click();await wait(()=>!modal()&&refreshes===1,'Flock edit save');
 check(rows[1].payload.bloodline==='Copper'&&rows[1].payload.sex==='Hen/Female'&&rows[1].payload.hatch_date==='2026-10-01'&&writes===1,'Flock edit not saved');
 check(rows[0].payload.sex==='Unknown'&&!$('viewer').classList.contains('fv46off'),'Wrong row or page changed');
 button($('fv46sub'),'Edit bird profiles').click();$('fvRenameLoad').click();await wait(()=>[...$('fvRenameList').querySelectorAll('button')].length===2,'Profile list did not load');
 const entry=[...$('fvRenameList').children].find(x=>x.textContent.includes('First bird'));button(entry,'✏️ Edit profile').click();await wait(()=>field('notes'),'Dedicated editor did not load');check(field('name').value==='First bird','Dedicated selected wrong row');
 field('name').value='Corrected bird';field('pen').value='p2';button(modal(),'Save changes').click();await wait(()=>!modal()&&refreshes===2,'Dedicated save');
 check(rows[0].payload.name==='Corrected bird'&&rows[0].payload.pen==='p2'&&rows[0].payload.father_id==='dad'&&rows[0].payload._fv_451_history[0].previous.name==='First bird'&&writes===2,'Dedicated save lost history or identity');
 button($('fv46sub'),'Flock & pens').click();button(card1,'✏️ Edit bird profile').click();await wait(()=>field('name'),'Reopen Flock editor');check(field('name').value==='Corrected bird','Editor loaded stale profile');field('name').value='Cancel me';button(modal(),'Cancel').click();await wait(()=>!modal(),'Cancel failed');check(writes===2,'Cancel wrote');
 button(card1,'✏️ Edit bird profile').click();await wait(()=>field('name'),'Conflict editor');rows[0].payload.notes='Concurrent change';field('name').value='Stale';button(modal(),'Save changes').click();await wait(()=>modal()?.textContent.includes('could not be verified'),'Conflict guard');check(writes===2,'Stale write happened');
 bridge.manager=false;bridge.me={id:'other'};uid='other';window.fv6142EditorSync();await wait(()=>!modal(),'Stale modal remained');check(writes===2,'Unexpected write');
 document.body.dataset.qaResult='pass';$('qa-result').textContent='PASS: actual Flock card handler + dedicated tab use same immediate modal, exact records, full fields, save history, refresh without navigation, cancel, stale conflict, session isolation and mobile fit';
}catch(e){document.body.dataset.qaResult='fail';$('qa-result').textContent=String(e);}
})();
