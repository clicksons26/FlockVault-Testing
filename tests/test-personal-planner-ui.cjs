const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),crypto=require('node:crypto').webcrypto;
class El{
 constructor(tag){this.tag=tag;this.children=[];this._text='';this.style={};this.listeners={};this.dataset={};this.value='';this.checked=false;this.hidden=false;this.disabled=false;this.classList={contains:()=>false};}
 set textContent(t){this._text=String(t);this.children=[];}get textContent(){return this._text+this.children.map(x=>x.textContent).join(' ');}
 append(...xs){for(const x of xs){x.parentElement=this;this.children.push(x)}}replaceChildren(...xs){this.children=[];this._text='';this.append(...xs);}
 addEventListener(k,f){this.listeners[k]=f}setAttribute(k,v){this[k]=v}getClientRects(){return shown&&!this.hidden?[1]:[]}
 querySelectorAll(tag){return this.children.flatMap(x=>[...(x.tag===tag?[x]:[]),...x.querySelectorAll(tag)])}
}
const panel=new El('section'),viewer=new El('div');let uid='user-a',farm='farm-a',shown=false,tick,writes=0,readDelay=null;
const RealDate=Date;class TestDate extends RealDate{constructor(...args){super(...(args.length?args:['2026-12-30T16:00:00Z']));}static now(){return RealDate.parse('2026-12-30T16:00:00Z');}}
const record=(id,user_id,title)=>({id,user_id,kind:'task',title,start_date:'2026-12-30',start_time:'08:00:00',repeat_rule:'daily',end_date:null,notes:'',completed_dates:[],archived_at:null,version:1});
const records=[record('a',uid,'Private A'),record('b','user-b','Private B')];
const api={auth:{getUser:async()=>({data:{user:{id:uid}}})},from(table){assert.equal(table,'fv_personal_planner');let filter=[],action='read',patch,single=false;const q={
 select(){return q},eq(k,v){filter.push([k,v]);return q},order(){return q},range(){return q},insert(v){action='insert';patch=v;return q},update(v){action='update';patch=v;return q},single(){single=true;return q},
 then(resolve,reject){return Promise.resolve().then(async()=>{
  let match=records.filter(r=>filter.every(([k,v])=>r[k]===v));
  if(action==='read'){assert(filter.some(([k,v])=>k==='user_id'&&v===uid));const data=structuredClone(match);if(readDelay){const pause=readDelay;readDelay=null;await pause;}return {data};}
  if(action==='insert'){assert.equal(patch.user_id,uid);const row={...structuredClone(patch),version:1,completed_dates:[],archived_at:null};records.push(row);writes++;return {data:structuredClone(row)};}
  assert(filter.some(([k,v])=>k==='user_id'&&v===uid));assert(filter.some(([k])=>k==='version'));if(match.length!==1)return {error:{message:'conflict'}};Object.assign(match[0],structuredClone(patch));writes++;return {data:structuredClone(match[0])};
 }).then(resolve,reject);}
 };return q}};
const doc={readyState:'complete',getElementById:id=>id==='fvPersonalPlannerPanel'?panel:id==='viewer'?viewer:null,createElement:tag=>new El(tag)};
const window={document:doc,__fvBreedingResultsBridge:()=>uid?{api,ctx:{farm_id:farm},me:{id:uid}}:null,crypto,confirm:()=>true,setInterval:f=>{tick=f}};
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../personal-planner.js'),'utf8'),{window,Date:TestDate,Intl,console});
const wait=()=>new Promise(r=>setImmediate(r)),all=e=>[e,...e.children.flatMap(all)],find=(tag,label)=>all(panel).find(x=>x.tag===tag&&x._text===label),field=label=>find('label',label).children[0];
const click=async label=>{const e=find('button',label);assert(e,label+' missing');assert(!e.disabled,label+' disabled');await e.listeners.click();await wait();await wait();};
const submit=async()=>{await find('form','').listeners.submit({preventDefault(){}});await wait();await wait();};
(async()=>{
 assert(!panel.textContent.includes('Private A'));shown=true;tick();await wait();await wait();assert(panel.textContent.includes('Private A'));assert(!panel.textContent.includes('Private B'));assert.equal(writes,0);
 await click('Mark done');assert.deepEqual(records[0].completed_dates,['2026-12-30']);assert(!panel.textContent.includes('Private A'));
 const done=all(panel).find(x=>x.tag==='input'&&x.type==='checkbox');done.checked=true;done.listeners.change();assert(panel.textContent.includes('Private A'));await click('Mark not done');assert.deepEqual(records[0].completed_dates,[]);
 await click('+ Add appointment');field('Name').value='QA appointment';field('Date').value='2027-01-02';field('Time (Central, optional)').value='16:30';field('Repeats').value='weekly';field('Repeats').listeners.change();field('Repeat until (optional)').value='2027-01-16';await submit();assert.equal(records.length,3);assert.equal(records[2].kind,'appointment');assert(panel.textContent.includes('QA appointment'));assert.equal(records[2].repeat_rule,'weekly');
 await click('All schedules');await click('Archive schedule');assert(records[0].archived_at);await click('Archived');assert(panel.textContent.includes('Private A'));await click('Restore schedule');assert.equal(records[0].archived_at,null);
 await click('Today');assert(panel.textContent.includes('Private A'));
 let resolve;readDelay=new Promise(r=>resolve=r);const pendingRefresh=find('button','Refresh').listeners.click();await wait();
 uid='user-b';tick();await wait();await wait();assert(panel.textContent.includes('Private B'));assert(!panel.textContent.includes('Private A'));assert(!panel.textContent.includes('QA appointment'));resolve();await pendingRefresh;await wait();assert(!panel.textContent.includes('Private A'));
 uid='';tick();assert(panel.hidden);assert(!panel.textContent.includes('Private B'));assert.equal(writes,5);
 console.log('PASS: private lazy loading, scoped authenticated reads/writes, recurring completion/undo, create appointment, archive/restore, account switch and stale-response suppression, no shared farm writes.');
})().catch(e=>{console.error(e);process.exitCode=1});
