import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {choreTestCandidate,fingerprint} from '../supabase/functions/fv-scheduled-pilot/chore.mjs';
import * as model from '../supabase/functions/fv-scheduled-pilot/chore.mjs';
const uid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',farm='cccccccc-cccc-4ccc-8ccc-cccccccccccc',id='dddddddd-dddd-4ddd-8ddd-dddddddddddd',choreId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const jwt='x.'+Buffer.from(JSON.stringify({sub:uid,session_id:sid})).toString('base64url')+'.x';
const sub={endpoint:'https://fcm.googleapis.com/fcm/send/synthetic',keys:{p256dh:'A'.repeat(87),auth:'B'.repeat(22)}};
const settings={enabled:true,timezone:'America/Chicago',categories:{chores:true,overdue:true},morning:'07:00',quietStart:'21:00',quietEnd:'05:00'};
const day='2027-01-02',due='2027-01-02T16:05:00.000Z',start=Date.parse('2027-01-02T16:00:00Z');
let clock=start,member=true,currentSettings=settings,completed=false,practice=false,changed=false,job=null,offered=false,sent=[],updates=[],queueCount=0,device=true;
class FakeDate extends Date{constructor(...args){super(...(args.length?args:[clock]));}static now(){return clock;}}
const chore=()=>({id:choreId,record_type:'hatch',created_at:day,payload:{fv_chore_definition:true,title:'PRIVATE',start_date:day,frequency:'daily',fv591_alert_time:changed?'10:08':'10:05',practice}});
const completion=()=>({id:'completion',record_type:'hatch',payload:{fv_chore_completion:true,chore_id:choreId,completed_date:day}});
const candidate=(rows,opts=settings,now=start,dispatch=false)=>choreTestCandidate(rows,opts,choreId,day,due,now,dispatch);
assert(candidate([chore()]));assert(!candidate([chore(),completion()]));assert(!candidate([chore()],{...settings,enabled:false}));assert(!candidate([chore()],{...settings,quietStart:'10:00',quietEnd:'11:00'}));assert(!candidate([chore()],settings,start+180001));assert(candidate([chore()],settings,Date.parse(due)+1000,true));assert(!candidate([chore()],settings,Date.parse(due)+120000,true));
const serverFingerprint=await fingerprint(sub.endpoint,sub.keys.p256dh,sub.keys.auth);
function client(){return {auth:{getUser:async t=>({data:{user:t===jwt?{id:uid}:null}})},rpc:async(name,a)=>{
 if(name==='fv592_queue_chore'){assert.equal(a.p_user,uid);assert.equal(a.p_session,sid);assert.equal(a.p_farm,farm);assert.equal(a.p_chore,choreId);assert.equal(a.p_due,due);assert.equal(a.p_expected.title,'PRIVATE');if(job)return {data:null};queueCount++;job={id,state:'pending',due_at:due,expires_at:new Date(Date.parse(due)+120000).toISOString(),chore_test:{id:choreId,date:day,fingerprint:serverFingerprint}};return {data:{...job,chore_test:true}};}
 if(name==='fv592_read_chore_for_dispatch'){assert.equal(a.p_id,id);assert.equal(job.state,'sending');return {data:member&&device?[chore(),...(completed?[completion()]:[])]:null};}
 assert.equal(name,'fv_pilot_take_offered');if(!offered||a.p_id!==id||job?.state!=='offered')return {data:[]};job.state='sending';return {data:[{user_id:uid,farm_id:farm,device_id:id,endpoint:sub.endpoint,p256dh:sub.keys.p256dh,auth_key:sub.keys.auth}]};
 },from(table){let filters={},patch,contains;const q={select(){return q},eq(k,v){filters[k]=v;return q},contains(k,v){contains=v;return q},in(){return q},order(){return q},limit(){return q},update(p){patch=p;return q},delete(){return q},
 async range(){assert.equal(table,'farm_records');assert.equal(filters.farm_id,farm);assert.equal(filters.record_type,'hatch');return {data:completed&&contains.chore_id===choreId?[completion()]:[]};},
 async single(){assert.equal(table,'fv_push_test_key');return {data:{public_key:'pub',private_key:'priv'}};},
 async maybeSingle(){if(table==='farm_members'){assert.equal(filters.user_id,uid);assert.equal(filters.farm_id,farm);return {data:member?{farm_id:farm}:null};}if(table==='fv_notification_preferences'){assert.equal(filters.user_id,uid);return {data:{settings:currentSettings}};}if(table==='fv_notification_devices')return {data:device?{id}:null};if(table==='farm_records'){assert.equal(filters.farm_id,farm);assert.equal(filters.record_type,'hatch');return {data:filters.id===choreId?chore():null};}assert.equal(table,'fv_pilot_jobs');return {data:job};},
 then(resolve){updates.push({table,patch,filters});if(table==='fv_pilot_jobs'&&patch&&job)Object.assign(job,patch);return Promise.resolve({data:[]}).then(resolve);}};return q;}};}
const route=folder=>{const dir=new URL('../supabase/functions/'+folder+'/',import.meta.url);const subCode=readFileSync(new URL('subscription.ts',dir),'utf8').replace(/export /g,'');const main=readFileSync(new URL('index.ts',dir),'utf8').replace(/^import .*;$/gm,'');let handler;
// Compile the real models in the same sandbox clock as the endpoint.
const helper=readFileSync(new URL('chore.mjs',dir),'utf8').replace(/export /g,'');
new Function('createClient','webpush','Deno','Date',stripTypeScriptTypes(subCode+'\n'+helper+'\n'+main,{mode:'strip'}))(client,{sendNotification:async(s,payload,opts)=>sent.push({payload:JSON.parse(payload),opts})},{env:{get:k=>k==='SUPABASE_URL'?'https://tyvyujedkecxdqdbuoii.supabase.co':'synthetic'},serve:f=>handler=f},FakeDate);return handler;};
const api=route('fv-scheduled-pilot'),dispatch=route('fv-scheduled-pilot-dispatch'),req=(body,auth=jwt)=>new Request('https://example.test',{method:'POST',headers:{authorization:'Bearer '+auth},body:JSON.stringify(body)});
const queue={action:'queue-chore',accountId:uid,farmId:farm,id,choreId,eventDate:day,sendAt:due,consent:true,subscription:sub};
assert.equal((await api(req(queue,'bad'))).status,401);assert.equal((await api(req({...queue,accountId:'other'}))).status,403);assert.equal((await api(req({...queue,consent:false}))).status,400);
member=false;assert.equal((await api(req(queue))).status,403);member=true;
completed=true;assert.equal((await api(req(queue))).status,409);completed=false;practice=true;assert.equal((await api(req(queue))).status,409);practice=false;
currentSettings={...settings,enabled:false};assert.equal((await api(req(queue))).status,409);currentSettings=settings;
assert.equal(queueCount,0);const queued=await api(req(queue));assert.equal(queued.status,202);const obj=await queued.json();assert.equal(obj.job.chore_test,true);assert(!JSON.stringify(obj).includes(serverFingerprint));
assert.equal((await api(req(queue))).status,409);assert.equal(queueCount,1);assert.equal((await dispatch(req({id}))).status,403);assert.equal(sent.length,0);
const offer=()=>{job.state='offered';offered=true;clock=Date.parse(due)+1000;};
offer();completed=true;assert.equal((await dispatch(req({id}))).status,200);assert.equal(job.state,'canceled');assert.equal(sent.length,0);completed=false;
offer();changed=true;await dispatch(req({id}));assert.equal(job.state,'canceled');assert.equal(sent.length,0);changed=false;
offer();currentSettings={...settings,enabled:false};await dispatch(req({id}));assert.equal(job.state,'canceled');assert.equal(sent.length,0);currentSettings=settings;
offer();device=false;await dispatch(req({id}));assert.equal(job.state,'canceled');assert.equal(sent.length,0);device=true;
offer();member=false;await dispatch(req({id}));assert.equal(job.state,'canceled');assert.equal(sent.length,0);member=true;
offer();job.chore_test.fingerprint='0'.repeat(64);await dispatch(req({id}));assert.equal(job.state,'canceled');assert.equal(sent.length,0);job.chore_test.fingerprint=serverFingerprint;
offer();assert.equal((await dispatch(req({id,body:'PRIVATE',endpoint:'https://evil.example'}))).status,200);assert.deepEqual(sent[0].payload,{type:'fv592-chore-test',id});assert.equal(job.state,'accepted');assert.equal((await dispatch(req({id}))).status,403);assert.equal(sent.length,1);
console.log('PASS: exact saved time, consent, account/farm, completed/changed/practice/disabled/device checks, queue and dispatch privacy, one delivery.');