const assert=require('node:assert/strict'),m=require('../daily-overview.js'),farm=require('../smart-farm-assistant.js'),personal=require('../personal-planner.js'),house=require('../household-planner.js');
const today='2026-12-30',record=(id,payload,record_type='hatch')=>({id,payload,record_type,created_at:'2026-12-01'});
const rows=[
 record('chore',{fv_chore_definition:true,title:'Feed the flock',frequency:'daily',start_date:'2026-12-01',area:'Pens',fv529_routine:'morning'}),
 record('done',{fv_chore_definition:true,title:'Water',frequency:'daily',start_date:'2026-12-01'}),
 record('completion',{fv_chore_completion:true,chore_id:'done',completed_date:today}),
 record('practice',{fv_chore_definition:true,title:'Test chore',frequency:'daily',start_date:'2026-12-01',is_test:true}),
 record('inc',{incubation_batch:true,name:'Marans',set_date:'2026-12-15',days:21,lockdown_day:18}),
 record('old',{incubation_batch:true,name:'Old hatch',set_date:'2026-12-01',days:21,lockdown_day:18}),
 record('ended',{incubation_batch:true,name:'Already hatched',set_date:'2026-12-15',days:21,lockdown_day:18}),record('result',{incubation_hatch_result:true,batch_id:'ended'})
];
const f=m.farmCards(rows,today,farm);assert.equal(f.chores.total,2);assert.equal(f.chores.completed,1);assert.equal(f.chores.entries[0].title,'Feed the flock');assert(f.hatches.some(x=>x.title==='Marans'&&x.date==='2027-01-05'));assert(f.hatches.some(x=>x.title==='Old hatch'&&x.date<today));assert(!f.hatches.some(x=>x.title==='Already hatched'));
const a=(title,kind,start_date,repeat_rule='once',completed_dates=[],extra={})=>({title,kind,start_date,repeat_rule,completed_dates,archived_at:null,...extra});
const p=m.personalCards([a('Dentist','appointment','2027-01-02'),a('Old visit','appointment','2026-12-20'),a('Task','task','2026-12-29'),a('Done','task',today,'once',[today]),a('Private archive','task',today,'once',[],{archived_at:'x'}),a('Next month','appointment','2027-01-20')],today,personal);assert.deepEqual(p.appointments.map(x=>x.title),['Dentist']);assert.deepEqual(p.tasks.map(x=>x.title),['Task']);
const pj=(title,due_date,status='planned',archived_at=null)=>({title,due_date,status,archived_at});assert.deepEqual(m.projectCards([pj('Past','2026-12-20'),pj('Soon','2027-01-06'),pj('Far','2027-01-07'),pj('Done',today,'completed'),pj('Archived',today,'planned','x')],today).map(x=>x.title),['Past','Soon']);
const bill=(title,start_date,amount_cents,paid_dates=[],repeat_rule='once')=>({kind:'bill',title,start_date,amount_cents,paid_dates,repeat_rule,archived_at:null});
const h=m.householdCards([bill('Electric',today,7500),bill('Paid',today,10000,[today]),bill('Old unknown','2026-12-01',null),bill('Next','2027-01-03',2000),bill('Later','2027-01-07',10000)],today,house);assert.equal(h.cents,9500);assert.equal(h.unknown,1);assert.equal(h.bills.length,3);assert.equal(m.centralDay(new Date('2027-01-01T03:00:00Z')),'2026-12-31');
(async()=>{const q={select(){return q},eq(){return q},order(){return q},range(){return {data:[{id:'x',user_id:'other'}]}}};await assert.rejects(()=>m.page({from(){return q}},'fv_personal_planner','id,user_id','user_id','me',()=>true),/scope/);console.log('PASS: shared chore completion, real hatch and results, deadlines, private recurrence and paid exclusions, exact planned total, timezone, scoped read rejection.');})().catch(e=>{console.error(e);process.exitCode=1});
