'use strict';
const assert=require('node:assert/strict');
const {index,match,read}=require('../smart-search.js');
const u='user-one',f='farm-one',scope={uid:u,farm:f,manager:true};
const row=(id,record_type,payload,farm_id=f)=>({id,record_type,payload,farm_id,created_at:'2026-12-31'});
const farm=[
 row('b','bird',{name:'Copper Queen',breed:'Black Copper Marans',pen:'p'}),
 row('p','pen',{name:'Copper Lane'}),row('m','hatch',{fv_incubator:true,name:'Test incubator'}),
 row('h','hatch',{incubation_batch:true,name:'Original batch',incubator:'Test incubator',breed:'Marans'}),
 row('cor','hatch',{incubation_management_event:true,batch_id:'h',action:'batch_correction',changes:{name:'Corrected batch'}}),
 row('a','hatch',{incubation_batch:true,name:'Hidden archived'}),row('arch','hatch',{incubation_management_event:true,batch_id:'a',action:'archive_batch'}),
 row('nur','hatch',{nursery_group:true,name:'Nursery group'}),
 row('plan','hatch',{fv426_pair_plan:true,fv571_season:'Spring copper',fv426_male:'b'}),
 row('task','hatch',{fv_chore_definition:true,title:'Clean copper pen',area:'Copper Lane'}),
 row('sale','sale',{description:'Copper egg sale'}),row('void','sale',{description:'Void secret',voided:true}),
 row('test','bird',{name:'Practice secret',is_test:true}),row('trash','bird',{name:'Trash secret',_fv_trashed_at:'today'}),
 row('other','bird',{name:'Other farm secret'},'other-farm')];
const family=[{id:'pet',user_id:u,kind:'pet',label:'Test pup',detail:{species:'Dog',breed:'Shepherd',vet_date:'2027-01-05'}},{id:'foreign',user_id:'other',kind:'pet',label:'Private secret'}];
const projects=[{id:'project',farm_id:f,title:'New coop',category:'pens',status:'planned'},{id:'bad',farm_id:'other',title:'Foreign project secret'}];
const entries=index(farm,family,projects,scope);
assert.equal(match(entries,'black copper marans','bird')[0].id,'b');
assert.equal(match(entries,'copper lane','bird')[0].id,'b');
assert.equal(match(entries,'corrected batch')[0].id,'h');
assert.equal(match(entries,'original batch').length,0);
assert.equal(match(entries,'test incubator','machine')[0].id,'m');
assert.equal(match(entries,'shepherd')[0].id,'pet');
assert.equal(match(entries,'vet visit')[0].category,'task');
assert.equal(match(entries,'new coop')[0].id,'project');
assert.equal(match(entries,'secret').length,0);
assert.equal(match(entries,'hidden archived').length,0);
assert.equal(match(entries,'').length,0);
const viewer=index(farm,family,projects,{...scope,manager:false});
assert.equal(viewer.some(x=>x.category==='sale'||x.route==='fv571Panel'),false);
assert.equal(viewer.some(x=>x.category==='pet'),true);
function mock(data,failTable){const reads=[];let verified=0;const api={auth:{getUser:async()=>{verified++;return {data:{user:{id:u}}}}},from(table){const c={table,eqs:[],types:null,select(){return c},eq(k,v){c.eqs.push([k,v]);return c},in(k,v){c.types=v;return c},order(){return c},async range(a,b){reads.push({table,eqs:c.eqs,types:c.types});if(table===failTable)return {error:{message:'denied'}};let rows=data[table]||[];rows=rows.filter(r=>c.eqs.every(([k,v])=>r[k]===v)&&(!c.types||c.types.includes(r.record_type)));return {data:rows.slice(a,b+1)}}};return c;}};return {api,reads,verified:()=>verified}}
(async()=>{const m=mock({farm_records:farm,fv_family_records:family,fv_farm_projects:projects});const result=await read({...scope,manager:false,api:m.api},()=>true);assert.equal(m.verified(),2);assert.equal(result.entries.some(x=>x.category==='sale'),false);assert.ok(m.reads.every(r=>r.eqs[0][1]===(r.table==='fv_family_records'?u:f)));assert.ok(!m.reads.find(r=>r.table==='farm_records').types.includes('sale'));
const denied=mock({farm_records:farm},'fv_family_records');const partial=await read({...scope,api:denied.api},()=>true);assert.ok(partial.unavailable.includes('Private family'));assert.ok(partial.entries.some(x=>x.category==='bird'));
await assert.rejects(read({...scope,api:m.api},()=>false));console.log('Phase 61.2 index, search, archive, permissions and request guards passed.');})().catch(e=>{console.error(e);process.exitCode=1});
