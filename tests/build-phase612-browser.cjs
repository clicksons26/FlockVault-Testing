'use strict';
const fs=require('node:fs');
const path=require('node:path');
const html=`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>.fv46off,.hidden,[hidden]{display:none!important}body{margin:8px}*{box-sizing:border-box}input,select{max-width:100%;width:100%}section{padding:8px}</style><nav id="fv46nav"><div id="fv46groups"></div></nav><section id="viewer"><h2>Flock</h2><div data-fv612-record="bird1">Test Marans profile</div></section><section id="fvSearchPanel" class="fv46off"><h2>Search</h2><div id="fv612Smart"><div class="fv612-controls"><label>Search<input id="fv612Query"></label><label>Category<select id="fv612Category"><option value="all">All categories</option></select></label></div><button id="fv612Refresh">Refresh records</button><button id="fv612Clear">Clear</button><p id="fv612Status"></p><div id="fv612Results"></div></div></section>
<script>
let uid='u1';
const rows={farm_records:[{id:'bird1',farm_id:'f1',record_type:'bird',payload:{name:'Test Marans',breed:'Copper Marans'}},{id:'sale1',farm_id:'f1',record_type:'sale',payload:{description:'Private sales'}}],fv_family_records:[{id:'pet1',user_id:'u1',kind:'pet',label:'Private puppy',detail:{species:'Dog'}}],fv_farm_projects:[]};
const api={auth:{getUser:async()=>({data:{user:{id:uid}}})},from(table){let arr=rows[table]||[];return {select(){return this},eq(k,v){arr=arr.filter(x=>x[k]===v);return this},in(k,v){arr=arr.filter(x=>v.includes(x[k]));return this},order(){return this},async range(a,b){return {data:arr.slice(a,b+1)}}}}};
window.__fvBreedingResultsBridge=()=>({api,me:{id:uid},ctx:{farm_id:'f1'},manager:uid==='u1'});
window.fv46Navigate=id=>{for(const el of document.querySelectorAll('section'))el.classList.toggle('fv46off',el.id!==id)};
</script><script src="../smart-search.js"></script><script>
const $=id=>document.getElementById(id),q=$('fv612Query'),cat=$('fv612Category'),list=$('fv612Results');
const input=value=>{q.value=value;q.dispatchEvent(new Event('input'))};
const select=value=>{cat.value=value;cat.dispatchEvent(new Event('change'))};
const check=(value,msg)=>{if(!value)throw Error(msg)};
async function wait(fn){for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,20))}throw Error('Timed out')}
const count=()=>list.querySelectorAll('button').length;
(async()=>{try{
 $('fv612Nav').click();input('Copper Marans');await wait(()=>count()===1);check(list.textContent.includes('Test Marans'),'Breed match');check(document.documentElement.scrollWidth<=innerWidth,'Mobile overflow');select('pet');check(count()===0,'Filter');select('all');list.querySelector('button').click();await wait(()=>document.querySelector('[data-fv612-record="bird1"].fv612-focus'));check(!$('viewer').classList.contains('fv46off'),'Destination');await new Promise(r=>setTimeout(r,300));
 $('fv612Nav').click();input('Private puppy');await wait(()=>count()===1);uid='u2';window.fv612SearchSync();check(count()===0,'Account switch clears results');input('Private');await wait(()=>$('fv612Status').textContent.includes('0 matching'));check(count()===0,'Private pet and manager sale absent');input('Test Marans');await wait(()=>count()===1);
 document.body.dataset.qaResult='pass';document.body.append(Object.assign(document.createElement('pre'),{id:'qa-result',textContent:'PASS: search, category, desktop/mobile width, direct jump, account switch'}));
 }catch(e){document.body.dataset.qaResult='fail';document.body.append(Object.assign(document.createElement('pre'),{id:'qa-result',textContent:String(e)}));}})();
</script>`;
fs.writeFileSync(path.join(__dirname,'phase612-search-fixture.generated.html'),html);
