'use strict';
const assert=require('node:assert/strict');
const assistant=require('../smart-farm-assistant.js');
const {monthBounds,moveMonth,calendarModel,scope,pageAll,sourcePanel}=require('../farm-calendar.js');
const today='2026-12-17',farm='farm-a';
const row=(id,payload,record_type='hatch',created_at='2026-12-01T00:00:00Z')=>({id,payload,record_type,created_at,farm_id:farm});
const rows=[
 row('daily',{fv_chore_definition:true,title:'Feed flock',area:'All pens',start_date:'2026-12-01',frequency:'daily'}),
 row('done',{fv_chore_completion:true,chore_id:'daily',completed_date:'2026-12-17'}),
 row('weekly',{fv_chore_definition:true,title:'Clean brooder',start_date:'2026-12-01',frequency:'weekly',weekday:4}),
 row('old',{fv_chore_definition:true,title:'Replace latch',start_date:'2026-10-02',frequency:'once'}),
 row('old-done',{fv_chore_definition:true,title:'Finished once',start_date:'2026-10-02',frequency:'once'}),
 row('old-done-log',{fv_chore_completion:true,chore_id:'old-done',completed_date:'2026-10-02'}),
 row('monthly',{fv431_task:true,fv431_title:'Monthly inventory',fv431_start:'2026-10-31',fv431_repeat:'monthly',fv431_pen:'Barn'}),
 row('monthly-old-done',{fv431_completion:true,fv431_task_id:'monthly',fv431_occurrence:'2026-11-30',fv431_done:true}),
 row('archived',{fv_chore_definition:true,title:'Archived',start_date:'2026-12-01',frequency:'daily',_fv_trashed_at:'2026-12-02'}),
 row('practice',{fv431_task:true,fv431_title:'Practice task',fv431_start:'2026-12-01',fv431_repeat:'daily',fv431_practice:true}),
 row('batch',{incubation_batch:true,name:'Chicks',incubator:'Machine A',set_date:'2026-12-01',days:21,lockdown_day:18}),
 row('batch-correction',{incubation_management_event:true,batch_id:'batch',action:'batch_correction',changes:{set_date:'2026-12-03'}},'hatch','2026-12-04T00:00:00Z'),
 row('finished',{incubation_batch:true,name:'Finished hatch',set_date:'2026-12-01',days:21,lockdown_day:18}),
 row('result',{incubation_hatch_result:true,batch_id:'finished'}),
 row('archived-batch',{incubation_batch:true,name:'Archived hatch',set_date:'2026-12-01',days:21,lockdown_day:18}),
 row('archive-event',{incubation_management_event:true,batch_id:'archived-batch',action:'archive_batch'}),
 row('brooder',{nursery_group:true,name:'Recent babies',hatch_date:'2026-12-12',brooder_pen_id:'brooder-1',hatched_count:4}),
 row('feed',{fv_supply_item:true,category:'feed',name:'Grower',quantity:0},'feed'),
 row('maintenance',{fv_pen_maintenance:true,type:'Fix roof',area:'Pen',next_due:'2026-12-20'}),
 row('backup',{fv_chore_definition:true,title:'Backup: Export records',start_date:'2026-12-20',frequency:'once'})
];
const order=(id,status,pickup_date)=>({id,status,pickup_date,description:'Synthetic '+id,quantity:3,farm_id:farm});
const orders=[order('p1','ready','2026-12-19'),order('p2','reserved','2026-11-30'),order('p3','reserved',null),order('p4','completed','2026-12-19'),order('p5','cancelled','2026-12-19'),order('p6','voided','2026-12-19'),order('p7','ready','2027-01-01')];
assert.deepEqual(monthBounds('2028-02'),{start:'2028-02-01',last:'2028-02-29',count:29,offset:2});
assert.equal(monthBounds('2026-02').count,28);assert.equal(moveMonth('2026-12',1),'2027-01');assert.equal(moveMonth('2027-01',-1),'2026-12');
assert.throws(()=>monthBounds('2026-13'));assert.equal(moveMonth('2099-12',1),'2099-12');
const m=calendarModel(rows,orders,'2026-12',today,{reviewDays:7,threshold:5},assistant);
const e=m.events,find=(id,date,kind)=>e.find(a=>a.id===id&&a.date===date&&(!kind||a.kind===kind));
assert(find('daily:2026-12-01','2026-12-01'));assert(!find('daily:2026-12-17','2026-12-17'));assert(find('daily:2026-12-31','2026-12-31'));
assert(!e.some(a=>a.title==='Archived'||a.title==='Practice task'));
assert(find('batch:lock','2026-12-20','Lockdown'));assert(find('batch:hatch','2026-12-24','Expected hatch'));assert(!e.some(a=>a.id.startsWith('finished:')||a.id.startsWith('archived-batch:')));
assert(find('brooder:brooder-review','2026-12-19'));assert.equal(e.filter(a=>a.id==='feed').length,1);assert(find('feed',today,'Feed stock'));assert(!find('feed','2026-12-01'));
assert(find('monthly:2026-12-31','2026-12-31'));assert(!m.overdue.some(x=>x.id==='monthly:2026-11-30'));
assert(find('p1','2026-12-19','Pickup'));assert(!e.some(x=>['p4','p5','p6','p7'].includes(x.id)));assert(m.overdue.some(x=>x.id==='p2'));assert.equal(m.undated.length,1);assert.equal(m.undated[0].id,'p3');
assert(m.overdue.some(x=>x.id==='old:2026-10-02'));assert(!m.overdue.some(x=>x.id==='old-done:2026-10-02'));
assert(find('maintenance','2026-12-20'));assert(find('backup:2026-12-20','2026-12-20','Backup reminder'));
assert.equal(new Set(e.map(x=>x.kind+'|'+x.id+'|'+x.date)).size,e.length);
assert.deepEqual(sourcePanel(find('p1','2026-12-19')),['salesPanel','Open Sales']);
assert.deepEqual(sourcePanel(find('daily:2026-12-18','2026-12-18')),['fvChoresPanel','Open chores']);
assert.deepEqual(sourcePanel(find('monthly:2026-12-31','2026-12-31')),['fvCommandPanel','Open task manager']);
const jan=calendarModel(rows,orders,'2027-01',today,{},assistant);assert(jan.events.some(x=>x.id==='p7'));assert(!jan.events.some(x=>x.kind.startsWith('Feed')));
const oldBatch=calendarModel([row('past',{incubation_batch:true,name:'Past hatch',set_date:'2026-11-25',days:14,lockdown_day:11})],[],'2026-12',today,{},assistant);
assert(!oldBatch.events.some(x=>x.kind==='Lockdown'));assert(oldBatch.overdue.some(x=>x.kind==='Expected hatch'));
assert.equal(scope({api:{},ctx:{farm_id:farm},me:{id:'u'},manager:false}),'farm-a|u|member');
assert.notEqual(scope({api:{},ctx:{farm_id:farm},me:{id:'u'},manager:false}),scope({api:{},ctx:{farm_id:farm},me:{id:'u'},manager:true}));
(async()=>{
 const calls=[];
 const api={from(table){const q={select(s){calls.push(['select',s]);return q},eq(k,v){calls.push([k,v]);return q},in(k,v){return q},order(){return q},range(){return Promise.resolve({data:[{id:'r',farm_id:farm}],error:null})}};return q}};
 const b={api,ctx:{farm_id:farm}};assert.equal((await pageAll(b,'farm_records','id,farm_id',q=>q,()=>true)).length,1);
 assert(calls.some(x=>x[0]==='farm_id'&&x[1]===farm));await assert.rejects(()=>pageAll(b,'farm_records','id,farm_id',q=>q,()=>false),/session changed/);
 await assert.rejects(()=>pageAll({...b,ctx:{farm_id:'other'}},'farm_records','id,farm_id',q=>q,()=>true),/changed during reading/);
 console.log('PASS: calendar boundaries / leap day, recurring and completed chores, hatch corrections/results/archive, brooder and actual stock dates, overdue one-time deadlines, private open pickups, missing dates, scope and paging.');
})().catch(e=>{console.error(e);process.exitCode=1});
