const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto').webcrypto;
class E{constructor(tag){this.tag=tag;this.children=[];this.style={};this.value='';this.textContent='';this.listeners={};}append(e){this.children.push(e)}prepend(e){this.children.unshift(e)}replaceChildren(){this.children=[]}addEventListener(k,f){this.listeners[k]=f}setAttribute(k,v){this[k]=v}getClientRects(){return [1]}querySelector(){return null}}
const target=new E('target'),storage=new Map();let farm='a',id='u',manager=true,tick,records=[],writes=0;
const api={auth:{getUser:async()=>({data:{user:{id}}})},from(){let filters=[],inserted,patch;return {select(){return this},eq(k,v){filters.push(r=>(k==='payload'?JSON.stringify(r[k]):r[k])===v);return this},in(k,v){filters.push(r=>v.includes(r[k]));return this},contains(k,v){filters.push(r=>Object.entries(v).every(([a,b])=>r[k]?.[a]===b));return this},order(){return this},async range(){return {data:records.filter(r=>filters.every(f=>f(r))) }},async limit(){return {data:records.filter(r=>filters.every(f=>f(r))) }},async maybeSingle(){const r=records.find(r=>filters.every(f=>f(r)));if(r&&patch){Object.assign(r,patch);writes++;}return {data:r||null}},update(p){patch=p;return this},insert(r){assert.equal(r.farm_id,farm);inserted=r;return this},async single(){writes++;records.push(inserted);return {data:{id:inserted.id}}}}}};
let permission='default',prompts=0,notifications=0;const window={isSecureContext:true,Notification:{get permission(){return permission},requestPermission(){prompts++;permission='granted';return Promise.resolve(permission)}},navigator:{serviceWorker:{getRegistration:async()=>({scope:'https://clicksons26.github.io/FlockVault-Testing/',active:true,showNotification:async()=>{notifications++;}})}},document:{readyState:'complete',getElementById:k=>k==='commandCenter'?target:null,createElement:t=>new E(t)},__fvBreedingResultsBridge:()=>id?{api,ctx:{farm_id:farm},me:{id},manager}:null,location:{pathname:'/FlockVault-Testing/',href:'https://clicksons26.github.io/FlockVault-Testing/?v=530'},crypto,confirm:()=>true,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},setInterval:f=>tick=f};
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../smart-farm-assistant.js'),'utf8'),{window,Date,console,TextEncoder,Uint8Array,URL});
const wait=()=>new Promise(r=>setImmediate(r)),all=(e)=>[e,...e.children.flatMap(all)],find=(e,tag,text)=>all(e).find(x=>x.tag===tag&&x.textContent===text),field=(e,label)=>find(e,'label',label).children[0];

const defaults={"enabled":false,"categories":{"lockdown":true,"hatch":true,"vet":true,"medications":true,"puppy":true,"chores":true,"feed":true,"overdue":true,"personal":true,"bills":true},"lockdownDays":3,"vetHoursFirst":24,"vetHoursSecond":2,"billsDays":3,"morning":"07:00","quietStart":"21:00","quietEnd":"05:00","timezone":"America/Chicago"};
const calls=[],pilotCalls=[],vetCalls=[];let vetJob=null;let saved=null,devices=[],subscription=null,pilotJob=null;
const raw=Buffer.concat([Buffer.from([4]),Buffer.alloc(64,23)]);window.atob=atob;
let workerReady=false;
window.MessageChannel=class {constructor(){this.port1={close(){}};this.port2={postMessage:data=>this.port1.onmessage?.({data})};}};
window.setTimeout=setTimeout;window.clearTimeout=clearTimeout;
window.navigator.serviceWorker.getRegistration=async()=>({scope:'https://clicksons26.github.io/FlockVault-Testing/',active:{postMessage(data,ports){assert.equal(data.type,'fv5633b-check-ready');ports[0].postMessage({type:workerReady?'fv5633b-ready':'old-worker'});}},showNotification:async()=>{},pushManager:{getSubscription:async()=>subscription,subscribe:async opts=>(subscription={options:{applicationServerKey:opts.applicationServerKey},toJSON:()=>({endpoint:'https://fcm.googleapis.com/fcm/send/synthetic',keys:{p256dh:'A'.repeat(87),auth:'B'.repeat(22)}})})}});
api.functions={invoke:async(name,{body})=>{
 if(name==='fv-vet-rehearsal'){vetCalls.push(body);assert.equal(body.accountId,id);assert.equal(body.farmId,farm);if(body.action==='queue'){assert.equal(body.consent,true);vetJob={id:'vet-job',state:'pending',appointment_at:'2027-01-05T22:30:00Z',planned_send_at:'2027-01-04T22:30:00Z'};}if(body.action==='cancel'){assert.equal(body.id,vetJob.id);vetJob={...vetJob,state:'canceled'};}return {data:{job:vetJob}};}
 if(name==='fv-scheduled-pilot'){pilotCalls.push(body);assert.equal(body.accountId,id);if(body.action==='queue'){assert.equal(body.farmId,farm);assert.equal(body.consent,true);assert(body.subscription.endpoint.includes('synthetic'));pilotJob={id:body.id,state:'pending',due_at:'2027-01-01T00:00:00Z'};}if(body.action==='cancel'){assert.equal(body.id,pilotJob.id);pilotJob={...pilotJob,state:'canceled'};}return {data:{job:pilotJob}};}
 assert.equal(name,'fv-background-test');calls.push(body);
 if(body.action==='key')return {data:{publicKey:raw.toString('base64url')}};
 assert.equal(body.accountId,id);
 if(body.action==='save-settings')saved=body.settings;
 if(body.action==='enroll-device'){assert.equal(body.subscription.endpoint,'https://fcm.googleapis.com/fcm/send/synthetic');devices=[{id:'device1',label:body.label}];}
 if(body.action==='remove-device')devices=[];
 return {data:{settings:saved||defaults,devices,saved:!!saved,schedulerActive:false,...(body.action==='enroll-device'?{enrolledId:'device1'}:{})}};
}};
(async()=>{
 await wait();const app=target.children[0];const click=async label=>{const el=find(app,'button',label);assert(el,label);assert(!el.disabled,label+' disabled');await el.listeners.click();await wait();};
 assert.equal(calls.length,0,'no automatic settings or device writes');
 assert(find(app,'button','Connect this device').disabled);
 await click('Load notification settings');assert.equal(field(app,'Lockdown lead (days)').value,'3');assert.equal(field(app,'Vet first alert (hours before)').value,'24');assert.equal(field(app,'Vet second alert (hours before)').value,'2');assert.equal(field(app,'Quiet hours start').value,'21:00');
 field(app,'Vet second alert (hours before)').value='1';await click('Save notification preferences');assert.equal(saved.vetHoursSecond,1);assert.equal(saved.enabled,false);
 assert.equal(vetCalls.length,0);await click('Start vet alert rehearsal');assert(find(app,'button','Start vet alert rehearsal').disabled);assert.equal(vetCalls[0].consent,true);await click('Check vet rehearsal status');await click('Cancel vet rehearsal');assert.equal(vetJob.state,'canceled');
 assert(find(app,'button','Prepare this device').disabled);await click('Enable notifications');await click('Prepare this device');
 field(app,'Device name').value='My phone';await click('Connect this device');assert.equal(devices[0].label,'My phone');assert(find(app,'strong','My phone'));assert.equal(calls.filter(x=>x.action==='enroll-device').length,1);
 assert.equal(pilotCalls.length,0);await click('Queue scheduled test');assert.equal(pilotCalls.length,0,'old worker blocks queue');workerReady=true;await click('Queue scheduled test');
 assert.equal(pilotCalls[0].action,'queue');assert(find(app,'button','Queue scheduled test').disabled);
 await click('Check scheduled test status');await click('Cancel scheduled test');assert.equal(pilotJob.state,'canceled');
 await click('Remove device');assert.equal(devices.length,0);assert(find(app,'button','Queue scheduled test').disabled);
 id='other';tick();await wait();assert(find(app,'button','Save notification preferences').disabled);assert(find(app,'button','Connect this device').disabled);assert(!find(app,'strong','My phone'));assert(find(app,'button','Start vet alert rehearsal').disabled);
 id='';tick();assert(app.hidden);
 console.log('PASS: vet rehearsal explicit consent, no device permission needed, check/cancel, account isolation and earlier notification flows.');
})().catch(e=>{console.error(e);process.exitCode=1;});
