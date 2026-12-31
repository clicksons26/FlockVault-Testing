'use strict';
const assert=require('node:assert/strict'),{scan,read,sample}=require('../farm-data-health.js');
const farm='farm',today='2026-12-31',row=(id,record_type,payload,created_at='2026-12-01')=>({id,record_type,payload,farm_id:farm,created_at});
const bird=(id,p)=>row(id,'bird',{name:id,id,breed:'Marans',sex:'Hen/Female',hatch_date:'2026-07-01',pen:'p1',...p});
const batch=(id,p)=>row(id,'hatch',{incubation_batch:true,name:id,incubator:'Machine',species:'Chicken',breed:'Marans',eggs_set:12,set_date:'2026-11-01',days:21,...p});
const result=(id,batch_id,hatched,extra={})=>row(id,'hatch',{incubation_hatch_result:true,batch_id,hatched,outcome_date:'2026-11-24',...extra});
const event=(id,batch_id,action,extra={},date='2026-12-05')=>row(id,'hatch',{incubation_management_event:true,batch_id,action,...extra},date);
const nursery=(id,p)=>row(id,'hatch',{nursery_group:true,name:id,hatch_date:'2026-11-24',hatched_count:4,brooder_pen_id:'p1',...p});
const ledger=(id,group_id,action,count,extra={})=>row(id,'hatch',{brooder_group_event:true,group_id,action,count,...extra});
const rows=[
 row('p1','pen',{name:'North',id:'pen-north'}),row('p2','pen',{name:'Same'}),row('p3','pen',{name:'same'}),row('trashpen','pen',{name:'Removed',_fv_trashed_at:'x'}),
 bird('b1',{id:'BR-1',pen:'pen-north'}),bird('b2',{id:'br-1',pen:'missing'}),bird('b3',{pen:'',sex:'Unknown',hatch_date:''}),bird('b4',{pen:'same'}),bird('b5',{name:'Identical',id:'B-5',pen:'North'}),bird('b6',{name:'Identical',id:'B-6'}),bird('excluded',{status:'sold'}),bird('qa',{name:'TEST fake bird'}),bird('practice',{fv426_practice:true}),bird('arch',{archived:true}),bird('trash',{_fv_trashed_at:'x'}),bird('b7',{pen:'p2',nursery_group_id:'missing-group'}),
 batch('overdue',{}),batch('future-corrected',{}),event('correction','future-corrected','batch_correction',{changes:{set_date:'2026-12-20'}},'2026-12-21'),
 batch('archived',{}),event('archive','archived','archive_batch'),batch('restored',{}),event('archive2','restored','archive_batch'),event('restore','restored','restore_batch',{},'2026-12-07'),
 batch('finished',{}),result('res','finished',6),batch('duplicate1',{name:'Same hatch'}),batch('duplicate2',{name:'same hatch'}),batch('badresult',{}),result('r2','badresult',13),batch('history',{}),result('hist1','history',2),result('hist2','history',3),
 batch('testbatch',{name:'QA incubator batch'}),batch('missing',{days:null,eggs_set:0}),nursery('group',{incubation_batch_id:'finished',hatched_count:7}),
 nursery('dupgroup1',{name:'Same group'}),nursery('dupgroup2',{name:'same group'}),ledger('loss','group','loss',8),ledger('transfer','dupgroup1','transfer',3,{destination_pen_id:'missing'}),ledger('reconciled','dupgroup1','reconcile',4,{transfer_event_id:'transfer'}),ledger('voided-loss','dupgroup2','loss',8),ledger('void','dupgroup2','void',null,{voids_event_id:'voided-loss'}),
 nursery('transfergroup',{hatched_count:4}),ledger('unresolved-transfer','transfergroup','transfer',2,{destination_name:'no such pen'})
];
const before=JSON.stringify(rows),out=scan(rows,farm,today),head=(str)=>out.issues.some(x=>x.headline.includes(str)),has=(str,id)=>out.issues.some(x=>x.headline.includes(str)&&x.records.some(r=>r.id===id));
assert.deepEqual([out.counts.birds,out.counts.assigned,out.counts.unassigned,out.counts.unresolved],[7,4,1,2]);assert.equal(out.penCounts.reduce((n,p)=>n+p.count,0),4);
assert(head('Repeated bird ID: br-1')&&head('Similar bird profiles: Identical')&&head('Shared housing name')&&head('No pen assigned: b3')&&head('Profile details: b3'));
assert(has('Expected hatch date passed','overdue')&&has('Expected hatch date passed','restored'));for(const id of ['future-corrected','archived','finished','testbatch'])assert(!has('Expected hatch date passed',id));
assert(head('Possible duplicate batch')&&head('Possible duplicate nursery hatch')&&head('Multiple hatch results')&&head('Hatch outcome needs review')&&head('Batch details: missing'));
assert(head('Nursery ledger: group')&&head('Transfer reconciliation')&&head('Graduated group housing')&&head('Linked nursery counts exceed recorded result')&&head('Bird nursery link'));
assert(!has('Nursery ledger','dupgroup2'));assert(!out.issues.some(x=>x.records.some(r=>['excluded','qa','practice','arch','trash','testbatch'].includes(r.id))));
assert.equal(JSON.stringify(rows),before);assert.throws(()=>scan([...rows,{...rows[0],farm_id:'other'}],farm,today));assert.throws(()=>scan([rows[0],rows[0]],farm,today));assert.throws(()=>scan(rows,farm,'2026-02-30'));
assert.equal(scan([],farm,today).issues.length,0);const demo=sample(today);assert(scan(demo.rows,demo.farm,today).issues.length>5);
let user='u',guard=true,calls=0,mode='ok';
const many=Array.from({length:520},(_,i)=>bird('p'+i,{}));
const api={auth:{getUser:async()=>({data:{user:{id:user}}})},from(table){assert.equal(table,'farm_records');let scoped=false,type=false,selected=false,ordered=false;return {select(v){assert.equal(v,'id,farm_id,record_type,payload,created_at');selected=true;return this},eq(k,v){assert.deepEqual([k,v],['farm_id',farm]);scoped=true;return this},in(k,v){assert.equal(k,'record_type');assert.deepEqual(v,['bird','pen','hatch']);type=true;return this},order(k,v){assert.equal(k,'id');assert.equal(v.ascending,true);ordered=true;return this},async range(a,b){assert(scoped&&type&&selected&&ordered);calls++;if(mode==='foreign')return {data:[{...many[0],farm_id:'other'}]};if(mode==='duplicate')return {data:[many[0],many[0]]};if(mode==='stale'){guard=false;return {data:many.slice(a,b+1)}}return {data:many.slice(a,b+1)};}};}};
(async()=>{const s={api,uid:'u',farm,manager:true};assert.equal((await read(s,()=>guard)).length,520);assert.equal(calls,2);await assert.rejects(()=>read({...s,manager:false},()=>guard));user='bad';await assert.rejects(()=>read(s,()=>guard));user='u';mode='foreign';await assert.rejects(()=>read(s,()=>guard));mode='duplicate';await assert.rejects(()=>read(s,()=>guard));mode='stale';await assert.rejects(()=>read(s,()=>guard));console.log('PASS: data health flags, correct scope, duplicate candidates, resolved/unassigned counts, archived/test exclusion, corrections and results, nursery ledger, pagination, manager and session guards, no writes.');})().catch(e=>{console.error(e);process.exitCode=1});
