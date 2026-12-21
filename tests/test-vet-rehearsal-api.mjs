import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {defaults,validateSettings,planSchedules,centralInstant,localParts} from '../supabase/functions/fv-vet-rehearsal/schedule.mjs';
const uid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',farm='cccccccc-cccc-4ccc-8ccc-cccccccccccc',petId='dddddddd-dddd-4ddd-8ddd-dddddddddddd',eventId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const token='valid.'+Buffer.from(JSON.stringify({sub:uid,session_id:sid})).toString('base64url')+'.signature';
const sample=(day,time)=>({id:petId,kind:'pet',label:'Synthetic pet',detail:{vet_date:day,vet_time:time}});
let handler,auth=true,member=true,consents=[],snapshots=[],job=null;
const date=localParts(Date.now()+7*86400000).day;
let rows=[sample(date,'16:30')],snapshot=null;
const mockCreateClient=(url,key,opts)=>{
 const server=key==='service';assert.equal(url,'https://tyvyujedkecxdqdbuoii.supabase.co');
 if(!server)assert.equal(opts.global.headers.Authorization,'Bearer '+token);
 return {auth:{getUser:async jwt=>({data:{user:auth&&jwt===token?{id:uid}:null}})},
 from(table){
  const f={};const q={select(){return q},eq(k,v){f[k]=v;return q},in(){return q},order(){return q},limit(){return q},
  async range(){assert(!server);assert.equal(table,'fv_family_records');assert.equal(f.user_id,uid);return {data:rows}},
  async maybeSingle(){assert(server);if(table==='farm_members'){assert.equal(f.user_id,uid);assert.equal(f.farm_id,farm);return {data:member?{farm_id:farm}:null};}
   if(table==='fv_notification_preferences'){assert.equal(f.user_id,uid);return {data:{settings:defaults}};}
   assert.equal(table,'fv_vet_rehearsals');assert.equal(f.session_id,sid);assert.equal(f.user_id,uid);assert.equal(f.farm_id,farm);return {data:job};},
  update(){return q},
  then(resolve){assert(server);assert.equal(table,'fv_vet_rehearsals');assert.equal(f.user_id,uid);assert.equal(f.session_id,sid);assert.equal(f.farm_id,farm);assert.equal(f.id,job.id);job={...job,state:'canceled'};return Promise.resolve({}).then(resolve);}
  };return q;
 },
 async rpc(name,args){
  if(name==='fv_vet_rehearsal_snapshot'){assert(!server);assert.equal(args.p_user,uid);assert.equal(args.p_subject,petId);snapshots.push(args);return {data:{records:snapshot||rows,hash:'a'.repeat(64)}};}
  assert(server);assert.equal(name,'fv_vet_rehearsal_queue');assert.equal(args.p_user,uid);assert.equal(args.p_session,sid);assert.equal(args.p_farm,farm);assert.equal(args.p_subject,petId);assert.equal(args.p_hash,'a'.repeat(64));assert.equal(args.p_lead,24);consents.push(args);
  job={id:eventId,state:'pending',appointment_at:args.p_appointment,planned_send_at:args.p_send,due_at:new Date(Date.now()+90000).toISOString()};return {data:job};
 }};
};
let src=readFileSync(new URL('../supabase/functions/fv-vet-rehearsal/index.ts',import.meta.url),'utf8').replace(/^import .*;$/gm,'').replace('export function nextVet','function nextVet');
const nextVet=new Function('createClient','defaults','validateSettings','planSchedules','centralInstant','Deno',stripTypeScriptTypes(src,{mode:'strip'})+'\nreturn nextVet;')(mockCreateClient,defaults,validateSettings,planSchedules,centralInstant,{env:{get:k=>({SUPABASE_URL:'https://tyvyujedkecxdqdbuoii.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'service',SUPABASE_ANON_KEY:'anon'})[k]},serve:f=>handler=f});
const req=(body,t=token)=>handler(new Request('https://example.test',{method:'POST',headers:{authorization:'Bearer '+t,origin:'https://clicksons26.github.io'},body:JSON.stringify({accountId:uid,farmId:farm,...body})}));
const now=Date.parse('2026-12-21T18:00Z'),p=sample('2027-01-05','16:30');
assert.equal(nextVet([p],defaults,now).sendAt,'2027-01-04T22:30:00.000Z');
const quiet={...defaults,quietStart:'15:00',quietEnd:'17:00'};
assert.equal(nextVet([p],quiet,now).sendAt,'2027-01-04T23:00:00.000Z');
assert.equal(nextVet([{...p,archived_at:'now'}],defaults,now),null);
assert.equal(nextVet([{...p,detail:{vet_date:'2027-01-05'}}],defaults,now),null);
assert.equal(nextVet([p],{...defaults,categories:{...defaults.categories,vet:false}},now),null);
const planned={id:eventId,parent_id:petId,kind:'event',entry_date:'2027-01-05',detail:{event_type:'Vet visit',status:'Planned',event_time:'16:30'}};
assert.equal(nextVet([{...p,detail:{}},planned],defaults,now).sendAt,'2027-01-04T22:30:00.000Z');
assert.equal(nextVet([{...p,detail:{}},{...planned,detail:{...planned.detail,status:'Canceled'}}],defaults,now),null);
assert.equal(nextVet([p,planned],defaults,now).sendAt,'2027-01-04T22:30:00.000Z');
assert.equal((await req({action:'queue',consent:true},'bad')).status,401);
assert.equal((await req({action:'queue',consent:true,accountId:'other'})).status,403);
member=false;assert.equal((await req({action:'queue',consent:true})).status,403);member=true;
assert.equal((await req({action:'queue'})).status,400);
assert.equal(consents.length,0);
snapshot=[{...rows[0],archived_at:'now'}];
assert.equal((await req({action:'queue',consent:true})).status,409);assert.equal(consents.length,0);snapshot=null;
assert.equal((await req({action:'queue',consent:true})).status,202);assert.equal(consents.length,1);assert.equal(snapshots.length,2);
assert.equal((await (await req({action:'status'})).json()).job.state,'pending');
assert.equal((await (await req({action:'cancel',id:eventId})).json()).job.state,'canceled');
console.log('PASS: verified scope and consent, timed profiles/planned visits, archived/canceled/missing time exclusion, quiet hours, fresh snapshot, queue/status/cancel, no push.');
