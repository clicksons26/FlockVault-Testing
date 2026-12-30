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

const record=(id,user_id,title)=>({id,user_id,kind:'bill',title,amount_cents:5000,start_date:'2026-12-30',repeat_rule:'monthly',end_date:null,paid_dates:[],quantity:'',purchased:false,notes:'',archived_at:null,version:1});
const records=[record('a','owner','Private owner bill'),record('b','other','Other private bill')];
const api={auth:{getUser:async()=>({data:{user:{id:uid}}})},from(table){assert.equal(table,'fv_household_planner');let filters=[],action='read',patch;const q={select(){return q},eq(k,v){filters.push([k,v]);return q},order(){return q},range(){return q},insert(v){action='insert';patch=v;return q},update(v){action='update';patch=v;return q},single(){return q},then(resolve,reject){return Promise.resolve().then(async()=>{
 let matches=records.filter(r=>filters.every(([k,v])=>r[k]===v));if(action==='read'){assert(filters.some(([k,v])=>k==='user_id'&&v===uid));const data=structuredClone(matches);if(delay){let d=delay;delay=null;await d;}return {data};}
 if(action==='insert'){assert.equal(patch.user_id,uid);const r={...structuredClone(patch),archived_at:null,version:1,paid_dates:[],purchased:false};records.push(r);writes++;return {data:structuredClone(r)};}
 assert(filters.some(([k,v])=>k==='user_id'&&v===uid));assert(filters.some(([k])=>k==='version'));assert(!Object.hasOwn(patch,'user_id'));assert(!Object.hasOwn(patch,'kind'));if(matches.length!==1)return {error:{message:'conflict'}};Object.assign(matches[0],structuredClone(patch));writes++;return {data:structuredClone(matches[0])};
 }).then(resolve,reject)}};return q}};
const doc={readyState:'complete',getElementById:id=>id==='fvHouseholdPlannerPanel'?panel:id==='viewer'?viewer:null,createElement:tag=>new El(tag)};
const window={document:doc,__fvBreedingResultsBridge:()=>uid?{api,ctx:{farm_id:farm},me:{id:uid},manager}:null,crypto,confirm:()=>true,setInterval:f=>tick=f};
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../household-planner.js'),'utf8'),{window,Date:TestDate,Intl,console});
const wait=()=>new Promise(r=>setImmediate(r)),all=e=>[e,...e.children.flatMap(all)],find=(tag,label)=>all(panel).find(x=>x.tag===tag&&x._text===label),field=label=>find('label',label).children[0];
const click=async label=>{const x=find('button',label);assert(x,label+' missing');assert(!x.disabled,label+' disabled');await x.listeners.click();await wait();await wait();};
const submit=async()=>{await find('form','').listeners.submit({preventDefault(){}});await wait();await wait();};
const view=v=>{field('View').value=v;field('View').listeners.change();};
(async()=>{
 assert(!panel.textContent.includes('Private owner bill'));shown=true;tick();await wait();await wait();assert(panel.textContent.includes('Private owner bill'));assert(!panel.textContent.includes('Other private bill'));assert.equal(writes,0);
 await click('Mark paid');assert.deepEqual(records[0].paid_dates,['2026-12-30']);assert(panel.textContent.includes('No money moved'));const done=all(panel).find(e=>e.tag==='input'&&e.type==='checkbox');done.checked=true;done.listeners.change();await click('Undo paid');assert.deepEqual(records[0].paid_dates,[]);
 await click('+ Add bill');field('Name').value='QA insurance';field('Planned amount ($, optional)').value='12.34';await submit();assert.equal(records[2].amount_cents,1234);assert.equal(records[2].user_id,'owner');
 await click('+ Add shopping item');field('Name').value='QA groceries';field('Quantity / size (optional)').value='2 bags';await submit();assert.equal(records[3].kind,'shopping');assert.equal(records[3].quantity,'2 bags');await click('Mark purchased');assert(records[3].purchased);done.checked=true;done.listeners.change();await click('Undo purchased');assert(!records[3].purchased);await click('Archive');assert(records[3].archived_at);view('archive');await click('Restore');assert(!records[3].archived_at);
 let resolve;delay=new Promise(r=>resolve=r);const pending=find('button','Refresh').listeners.click();await wait();uid='other';tick();await wait();await wait();assert(panel.textContent.includes('Other private bill'));assert(!panel.textContent.includes('Private owner bill'));resolve();await pending;await wait();assert(!panel.textContent.includes('QA groceries'));
 uid='';tick();assert(panel.hidden);assert(!panel.textContent.includes('Other private bill'));assert.equal(writes,8);
 console.log('PASS: bill paid/undo, estimate save, shopping purchased/undo, archive and restore, account isolation, no farm/ledger writes.');
})().catch(e=>{console.error(e);process.exitCode=1});
