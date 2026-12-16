const assert=require('node:assert/strict');
const {calculate,shift}=require('../smart-farm-assistant.js');
const r=(id,payload,created_at='2026-12-01')=>({id,payload,created_at});
const rows=[
r('a',{incubation_batch:true,name:'Batch A',set_date:'2026-12-01',days:21,lockdown_day:18}),
r('b',{incubation_batch:true,name:'Finished',set_date:'2026-12-01',days:21,lockdown_day:18}),
r('result',{incubation_hatch_result:true,batch_id:'b'}),
r('c',{incubation_batch:true,name:'Archived',set_date:'2026-12-01',days:21,lockdown_day:18}),
r('archive',{incubation_management_event:true,batch_id:'c',action:'archive_batch'}),
r('d',{incubation_batch:true,name:'Corrected',set_date:'2026-12-01',days:21,lockdown_day:18}),
r('revision',{incubation_management_event:true,batch_id:'d',action:'batch_correction',changes:{set_date:'2026-12-10'}},'2026-12-11'),
r('task',{fv_chore_definition:true,title:'Water',frequency:'daily',start_date:'2026-12-15'}),
r('done',{fv_chore_completion:true,chore_id:'task',completed_date:'2026-12-16'}),
r('weekly',{fv431_task:true,fv431_title:'Check',fv431_start:'2026-12-09',fv431_repeat:'weekly'}),
r('health',{fv436_schedule:true,fv436_task:'Follow-up',fv436_date:'2026-12-16'}),
r('donehealth',{fv436_schedule:true,fv436_task:'Finished health',fv436_date:'2026-12-16'}),
r('healthdone',{fv436_completion:true,fv436_schedule_id:'donehealth'}),
r('practice',{fv436_schedule:true,fv436_practice:true,fv436_date:'2026-12-16',fv436_task:'Practice'}),
r('feed',{fv_feed_purchase:true,feed_name:'Pellets',weight_lb:50,bags:1}),
r('use',{fv_feed_usage:true,purchase_id:'feed',pounds:47}),
r('trash',{fv_supply_item:true,category:'Feed',quantity:0,_fv_trashed_at:'2026-12-02'}),
r('month',{fv431_task:true,fv431_start:'2026-01-31',fv431_repeat:'monthly',fv431_title:'Monthly'})
];
const snapshot=JSON.stringify(rows), alerts=calculate(rows,'2026-12-16',7,5);
assert(alerts.some(a=>a.id==='a:lock'&&a.date==='2026-12-18'));
assert(alerts.some(a=>a.id==='a:hatch'&&a.date==='2026-12-22'));
assert(!alerts.some(a=>/^[bcd]:/.test(a.id)));
assert(!alerts.some(a=>a.id==='task:2026-12-16'));
assert(alerts.some(a=>a.id==='task:2026-12-15'&&a.days===-1));
assert(alerts.some(a=>a.id==='weekly:2026-12-16'));
assert(alerts.some(a=>a.id==='health'));
assert(!alerts.some(a=>['donehealth','practice','trash'].includes(a.id)));
assert(alerts.some(a=>a.id==='feed'&&a.detail.startsWith('3 lb')));
assert(!calculate(rows,'2026-12-16',7,2).some(a=>a.id==='feed'));
assert(calculate(rows,'2026-02-28',1).some(a=>a.id==='month:2026-02-28'));
assert.equal(shift('2026-02-30',1),'');
assert.equal(JSON.stringify(rows),snapshot);
assert.equal(calculate([],'2026-12-16').length,0);
console.log('PASS: incubation corrections/results/archive, dates, chores/completions, practice exclusion, treatment reminders, feed thresholds, no mutation, empty data.');
