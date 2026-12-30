const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),crypto=require('node:crypto').webcrypto;
class El{
 constructor(tag){this.tag=tag;this.children=[];this._text='';this.style={};this.listeners={};this.dataset={};this.value='';this.checked=false;this.hidden=false;this.disabled=false;this.classList={contains:()=>false};}
 set textContent(t){this._text=String(t);this.children=[];}get textContent(){return this._text+this.children.map(x=>x.textContent).join(' ');}
 append(...xs){for(const x of xs){x.parentElement=this;this.children.push(x)}}replaceChildren(...xs){this.children=[];this._text='';this.append(...xs);}
 addEventListener(k,f){this.listeners[k]=f}setAttribute(k,v){this[k]=v}getClientRects(){return shown&&!this.hidden?[1]:[]}
 querySelectorAll(sel){const tags=sel.split(',').map(x=>x.trim());return this.children.flatMap(x=>[...(tags.includes(x.tag)?[x]:[]),...x.querySelectorAll(sel)])}
}
let uid='owner',farm='a',manager=true,shown=false,tick,writes=0,delay=null;
const panel=new El('section'),viewer=new El('div'),RealDate=Date;
class TestDate extends RealDate{constructor(...args){super(...(args.length?args:['2026-12-30T16:00:00Z']));}static now(){return RealDate.parse('2026-12-30T16:00:00Z');}}
const record=(id,farm_id,title)=>({id,farm_id,created_by:'owner',title,category:'pens',status:'planned',due_date:'2027-01-02',assigned_to:'',budget_estimate:null,notes:'',steps:[{label:'Hang gate',done:false}],materials:[{label:'Posts',done:false}],archived_at:null,version:1});
const records=[record('a','a','Farm A project'),record('b','b','Farm B project')];
const api={auth:{getUser:async()=>({data:{user:{id:uid}}})},from(table){assert.equal(table,'fv_farm_projects');let filters=[],action='read',patch;const q={select(){return q},eq(k,v){filters.push([k,v]);return q},order(){return q},range(){return q},insert(v){action='insert';patch=v;return q},update(v){action='update';patch=v;return q},single(){return q},then(resolve,reject){return Promise.resolve().then(async()=>{
 let matches=records.filter(r=>filters.every(([k,v])=>r[k]===v));if(action==='read'){assert(filters.some(([k,v])=>k==='farm_id'&&v===farm));const data=structuredClone(matches);if(delay){let d=delay;delay=null;await d;}return {data};}
 assert(manager);if(action==='insert'){assert.equal(patch.farm_id,farm);assert.equal(patch.created_by,uid);const r={...structuredClone(patch),archived_at:null,version:1};records.push(r);writes++;return {data:structuredClone(r)};}
 assert(filters.some(([k,v])=>k==='farm_id'&&v===farm));assert(filters.some(([k])=>k==='version'));if(matches.length!==1)return {error:{message:'conflict'}};Object.assign(matches[0],structuredClone(patch));writes++;return {data:structuredClone(matches[0])};
 }).then(resolve,reject)}};return q}};
const doc={readyState:'complete',getElementById:id=>id==='fvFarmProjectsPanel'?panel:id==='viewer'?viewer:null,createElement:tag=>new El(tag)};
const window={document:doc,__fvBreedingResultsBridge:()=>uid?{api,ctx:{farm_id:farm},me:{id:uid},manager}:null,crypto,confirm:()=>true,setInterval:f=>tick=f};
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../farm-projects.js'),'utf8'),{window,Date:TestDate,Intl,console});
const wait=()=>new Promise(r=>setImmediate(r)),all=e=>[e,...e.children.flatMap(all)],find=(tag,label)=>all(panel).find(x=>x.tag===tag&&x._text===label),field=label=>find('label',label).children[0];
const click=async label=>{const x=find('button',label);assert(x,label+' missing');assert(!x.disabled,label+' disabled');await x.listeners.click();await wait();await wait();};
const submit=async()=>{await find('form','').listeners.submit({preventDefault(){}});await wait();await wait();};
const checked=async label=>{const x=all(panel).find(e=>e.tag==='input'&&e['aria-label']===label);assert(x&&!x.disabled);x.checked=!x.checked;x.listeners.change();await wait();await wait();};
(async()=>{
 assert(!panel.textContent.includes('Farm A project'));shown=true;tick();await wait();await wait();assert(panel.textContent.includes('Farm A project'));assert(!panel.textContent.includes('Farm B project'));assert.equal(writes,0);
 await checked('Hang gate');assert.equal(records[0].steps[0].done,true);assert.equal(records[0].materials[0].done,false);await checked('Posts');assert(records[0].materials[0].done);
 await click('Edit project');field('Project steps (one per line)').value='Hang gate\nPaint';await submit();assert(records[0].steps[0].done&&!records[0].steps[1].done);
 await click('Mark completed');assert.equal(records[0].status,'completed');assert.equal(records[0].completed_on,'2026-12-30');await click('Archive project');assert(records[0].archived_at);
 field('Show projects').value='archive';field('Show projects').listeners.change();assert(panel.textContent.includes('Farm A project'));assert(all(panel).find(e=>e.tag==='input'&&e['aria-label']==='Posts').disabled);await click('Restore project');assert.equal(records[0].archived_at,null);
 await click('+ New project');field('Project name').value='QA fence';field('Category').value='fencing';field('Materials / supplies (one per line)').value='2 gates';field('Estimated budget ($, optional)').value='100.00';await submit();assert.equal(records[2].budget_estimate,100);assert.equal(records[2].farm_id,'a');
 manager=false;uid='member';tick();await wait();await wait();assert(panel.textContent.includes('Farm A project'));assert(find('button','+ New project').disabled);assert(!find('button','Edit project'));assert(all(panel).find(e=>e.tag==='input'&&e['aria-label']==='Posts').disabled);
 let resolve;delay=new Promise(r=>resolve=r);const pending=find('button','Refresh projects').listeners.click();await wait();farm='b';tick();await wait();await wait();assert(panel.textContent.includes('Farm B project'));assert(!panel.textContent.includes('Farm A project'));resolve();await pending;await wait();assert(!panel.textContent.includes('QA fence'));
 uid='';tick();assert(panel.hidden);assert(!panel.textContent.includes('Farm B project'));assert.equal(writes,7);
 console.log('PASS: checklist, edit, status, create, archive/restore, manager scope, member read only, stale farm isolation, no ledger/inventory writes.');
})().catch(e=>{console.error(e);process.exitCode=1});
