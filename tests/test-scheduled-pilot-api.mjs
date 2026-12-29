import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const uid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',farm='cccccccc-cccc-4ccc-8ccc-cccccccccccc',id='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const token='a'.repeat(64),jwt='x.'+Buffer.from(JSON.stringify({sub:uid,session_id:sid})).toString('base64url')+'.x';
const subscription={endpoint:'https://wns2-db5p.notify.windows.com/w/?token=synthetic',keys:{p256dh:'A'.repeat(87),auth:'B'.repeat(22)}};
let count=0,consumed=false,offered=false,member=true,sent=[],updates=[];
function client(){
 return {auth:{getUser:async t=>({data:{user:t===jwt?{id:uid}:null}})},rpc:async(name,args)=>{
  if(name==='fv_pilot_queue'){assert.equal(args.p_user,uid);assert.equal(args.p_session,sid);assert.equal(args.p_farm,farm);assert.equal(args.p_id,id);count++;return {data:{id,state:'pending'}};}
  assert.equal(name,'fv_pilot_take_offered');if(args.p_id!==id||!offered||consumed)return {data:[]};consumed=true;return {data:[{user_id:uid,farm_id:farm,device_id:id,endpoint:subscription.endpoint,p256dh:subscription.keys.p256dh,auth_key:subscription.keys.auth}]};
 },from(table){let filters={},patch;
  const q={select(){return q},eq(k,v){filters[k]=v;return q},in(){return q},order(){return q},limit(){return q},update(p){patch=p;return q},delete(){return q},
   async single(){assert.equal(table,'fv_push_test_key');return {data:{public_key:'pub',private_key:'priv'}};},
   async maybeSingle(){if(table==='farm_members'){assert.equal(filters.user_id,uid);assert.equal(filters.farm_id,farm);return {data:member?{farm_id:farm}:null};}if(table==='fv_notification_devices')return {data:{id}};assert.equal(table,'fv_pilot_jobs');if(filters.state==='sending')return {data:{id,state:'sending',expires_at:new Date(Date.now()+120000).toISOString(),chore_test:null}};assert.equal(filters.user_id,uid);assert.equal(filters.session_id,sid);return {data:{id,state:'pending'}};},
   then(resolve){updates.push({table,patch,filters});return Promise.resolve({data:[]}).then(resolve);}};
   return q;
 }};
}
const route=folder=>{
 const dir=new URL('../supabase/functions/'+folder+'/',import.meta.url);
 let sub=readFileSync(new URL('subscription.ts',dir),'utf8').replace(/export /g,'');
 let main=readFileSync(new URL('index.ts',dir),'utf8').replace(/^import .*;$/gm,'');
 const js=stripTypeScriptTypes(sub+'\n'+main,{mode:'strip'});let handler;
 new Function('createClient','webpush','Deno',js)(client,{sendNotification:async(sub,payload,opts)=>{sent.push({sub,payload:JSON.parse(payload),opts});}},{env:{get:k=>k==='SUPABASE_URL'?'https://tyvyujedkecxdqdbuoii.supabase.co':'synthetic'},serve:f=>handler=f});return handler;
};
const api=route('fv-scheduled-pilot'),dispatch=route('fv-scheduled-pilot-dispatch');
const req=(body,auth=jwt)=>new Request('https://example.test',{method:'POST',headers:{authorization:'Bearer '+auth},body:JSON.stringify(body)});
const queue={action:'queue',accountId:uid,farmId:farm,id,consent:true,subscription};
assert.equal((await api(req(queue,'bad'))).status,401);
assert.equal((await api(req({...queue,accountId:'other'}))).status,403);
assert.equal((await api(req({...queue,consent:false}))).status,400);
assert.equal((await api(req({...queue,subscription:{...subscription,endpoint:'https://evil.example/'}}))).status,400);
assert.equal(count,0);
assert.equal((await api(req(queue))).status,202);assert.equal(count,1);
assert.equal((await api(req({action:'cancel-session',accountId:uid}))).status,200);
assert.equal(updates[0].filters.session_id,sid);
assert.equal((await dispatch(req({id:'bad'}))).status,403);
assert.equal((await dispatch(req({id}))).status,403);assert.equal(sent.length,0);offered=true;
assert.equal((await dispatch(req({id,token,endpoint:'https://evil.example/',body:'private'}))).status,200);
assert.deepEqual(sent[0].payload,{type:'fv5633b-scheduled-test',id});assert.equal(sent[0].opts.headers['X-WNS-Type'],'wns/raw');
assert.equal((await dispatch(req({id,token}))).status,403);assert.equal(sent.length,1);
console.log('PASS: authenticated consent, scope, one-use offered job, generic payload, WNS and no repeat dispatch.');
