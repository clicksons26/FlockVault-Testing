'use strict';
(async()=>{
const $=id=>document.getElementById(id),delay=ms=>new Promise(r=>setTimeout(r,ms)),check=(v,m)=>{if(!v)throw Error(m);};
const wait=async(fn,m)=>{for(let i=0;i<120;i++){if(fn())return;await delay(75);}throw Error(m||'Timed out');};
const button=(root,label)=>[...root.querySelectorAll('button')].find(x=>x.textContent.trim()===label);
const panel=$('fv613Panel'),list=$('fv613Issues'),status=$('fv613Status'),bridge=window.__qaBridge;let reads=0,uid='user',farmRows=[{id:'demo-pen',farm_id:'farm',record_type:'pen',payload:{name:'Healthy Yard'}},{id:'demo-bird',farm_id:'farm',record_type:'bird',payload:{name:'Sample farm bird',id:'FR-01',breed:'Marans',sex:'Unknown'}},{id:'other-bird',farm_id:'foreign',record_type:'bird',payload:{name:'Foreign private bird'}}];
const api={auth:{getUser:async()=>({data:{user:{id:uid}}})},from(table){check(table==='farm_records','Unexpected table');let f,types;return {select(){return this},eq(k,v){check(k==='farm_id','Farm filter');f=v;return this},in(k,v){check(k==='record_type','Record types');types=v;return this},order(){return this},async range(a,b){reads++;await delay(window.qaDelay||0);return {data:farmRows.filter(r=>r.farm_id===f&&types.includes(r.record_type)).slice(a,b+1)}}}}};
bridge.api=api;
try{
 await wait(()=>button($('fv46groups'),'Admin'),'No Admin menu');
 button($('fv46groups'),'Admin').click();
 await wait(()=>button($('fv46sub'),'Data health check'),'Feature missing from Admin');
 button($('fv46sub'),'Data health check').click();
 await wait(()=>!panel.classList.contains('fv46off')&&!$('fv613Run').disabled,'Panel did not open');
 $('fv613Sample').click();await wait(()=>status.textContent.includes('SAMPLE ONLY'),'Sample missing');
 check(reads===0,'Sample read cloud');check(list.textContent.includes('Repeated bird ID')&&list.textContent.includes('Expected hatch date passed'),'Sample findings');
 check(!list.querySelector('button'),'Sample offers real edit links');check(document.documentElement.scrollWidth<=innerWidth,'Horizontal overflow');
 $('fv613Filter').value='duplicate';$('fv613Filter').dispatchEvent(new Event('change'));check(list.textContent.includes('Repeated bird ID')&&!list.textContent.includes('Expected hatch date passed'),'Filter');
 $('fv613Run').click();await wait(()=>status.textContent.includes('Saved snapshot'),'Actual scan failed');
 check(reads===1&&list.textContent.includes('Sample farm bird')&&!list.textContent.includes('Foreign private bird')&&!list.textContent.includes('Copper hen'),'Actual read scope and demo reset');
 const bird=document.createElement('div');bird.className='card';bird.dataset.fv612Record='demo-bird';bird.textContent='Exact farm bird card';$('viewer').append(bird);
 list.querySelector('button').click();await wait(()=>bird.classList.contains('fv613-focus'),'Exact review link failed');check(panel.classList.contains('fv46off'),'Review did not leave panel');await wait(()=>list.children.length===0,'Report not cleared on leaving');
 window.fv46Navigate('fv613Panel');await wait(()=>!$('fv613Run').disabled,'Reopen');window.qaDelay=500;$('fv613Run').click();await delay(100);bridge.me={id:'other-user'};bridge.manager=false;bridge.ctx={farm_id:'farm',role:'viewer'};uid='other-user';window.fv613Sync();await delay(750);
 check(!list.children.length&&$('fv613Run').disabled,'Stale data or access after account switch');
 button($('fv46groups'),'Admin').click();check(!button($('fv46sub'),'Data health check'),'Viewer menu exposes check');
 document.body.dataset.qaResult='pass';$('qa-result').textContent='PASS: actual BETA Admin navigation, sample without reads, filters, desktop/mobile fit, scoped saved records, exact review, account switch and viewer gate';
}catch(e){document.body.dataset.qaResult='fail';$('qa-result').textContent=String(e);}
})();
