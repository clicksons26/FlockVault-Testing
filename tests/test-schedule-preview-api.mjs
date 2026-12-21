import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {defaults,validateSettings,planSchedules} from '../supabase/functions/fv-schedule-preview/schedule.mjs';
const uid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',farm='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
let handler,member=true,auth=true,queries=[];
const mockCreateClient=(url,key,opts)=>{
 const server=key==='service';
 assert.equal(url,'https://tyvyujedkecxdqdbuoii.supabase.co');
 if(!server)assert.equal(opts.global.headers.Authorization,'Bearer valid');
 return {auth:{getUser:async jwt=>({data:{user:auth&&jwt==='valid'?{id:uid}:null}})},from(table){
  let filters={}; const q={select(){return q},eq(k,v){filters[k]=v;return q},order(){return q},
  async maybeSingle(){queries.push({server,table,filters});if(table==='farm_members'){assert(!server);assert.equal(filters.user_id,uid);assert.equal(filters.farm_id,farm);return {data:member?{farm_id:farm}:null};}
   assert(server);assert.equal(table,'fv_notification_preferences');assert.equal(filters.user_id,uid);return {data:{settings:defaults}};},
  async range(){queries.push({server,table,filters});assert(!server);if(table==='fv_family_records')assert.equal(filters.user_id,uid);else{assert.equal(table,'farm_records');assert.equal(filters.farm_id,farm);assert.equal(filters.record_type,'hatch');}return {data:[]};}};return q;}};
};
let src=readFileSync(new URL('../supabase/functions/fv-schedule-preview/index.ts',import.meta.url),'utf8').replace(/^import .*;$/gm,'');
const transpiled=stripTypeScriptTypes(src,{mode:'strip'});
new Function('createClient','defaults','validateSettings','planSchedules','Deno',transpiled)(mockCreateClient,defaults,validateSettings,planSchedules,{env:{get:k=>({SUPABASE_URL:'https://tyvyujedkecxdqdbuoii.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'service',SUPABASE_ANON_KEY:'anon'})[k]},serve:f=>handler=f});
const req=(body,token='valid',origin='https://clicksons26.github.io')=>handler(new Request('https://example.test',{method:'POST',headers:{authorization:'Bearer '+token,origin},body:JSON.stringify(body)}));
assert.equal((await req({accountId:uid,farmId:farm},'invalid')).status,401);
assert.equal((await req({accountId:'other',farmId:farm})).status,403);
assert.equal((await req({accountId:uid,farmId:'other'})).status,403);
assert.equal(queries.length,0);
member=false;assert.equal((await req({accountId:uid,farmId:farm})).status,403);assert.equal(queries.length,1);
member=true;queries=[];const res=await req({accountId:uid,farmId:farm});assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'no-store');assert.equal((await res.json()).schedulerActive,false);assert.equal(queries.length,5);
assert.equal((await req({accountId:uid,farmId:farm},'valid','https://not-allowed.example')).status,403);
console.log('PASS: verified account, explicit farm membership, user-RLS scoped reads, private settings, no writes, no send.');
