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

const more=[
 {...r('group',{nursery_group:true,brooder_pen_id:'pen',hatch_date:'2026-11-01',hatched_count:10,name:'Chicks'}),record_type:'hatch'},
 r('move',{brooder_group_event:true,group_id:'group',action:'transfer',count:3}),r('loss',{brooder_group_event:true,group_id:'group',action:'loss',count:2}),r('void',{brooder_group_event:true,action:'void',voids_event_id:'loss'}),
 r('empty',{nursery_group:true,brooder_pen_id:'pen',hatch_date:'2026-11-01',hatched_count:2}),r('emptyMove',{brooder_group_event:true,group_id:'empty',action:'transfer',count:2}),
 r('bad',{nursery_group:true,brooder_pen_id:'pen',hatch_date:'2026-11-01',hatched_count:10}),r('badMove',{brooder_group_event:true,group_id:'bad',action:'loss',count:-1}),
 r('over',{nursery_group:true,brooder_pen_id:'pen',hatch_date:'2026-11-01',hatched_count:2}),r('overMove',{brooder_group_event:true,group_id:'over',action:'transfer',count:3}),
 {...r('male',{name:'Roo'}),record_type:'bird'}, {...r('female',{name:'Hen'}),record_type:'bird'},
 r('plan',{fv426_pair_plan:true,fv426_male:'male',fv426_female:'female',fv426_status:'Planned',fv426_date:'2026-12-19'}),
 r('practicePlan',{fv426_pair_plan:true,fv426_status:'Planned',fv426_date:'2026-12-18',fv426_practice:true}),r('hold',{fv426_pair_plan:true,fv426_status:'On hold',fv426_date:'2026-12-18'}),
 r('started',{fv426_pair_plan:true,fv426_status:'Planned',fv426_date:'2026-12-18'}),r('startedEvent',{fv427_plan_event:true,fv427_plan_id:'started',fv427_kind:'activated'}),
 r('backup',{fv_chore_definition:true,title:'Backup: Export farm backup',frequency:'once',start_date:'2026-11-01'}),r('custom',{fv431_task:true,fv431_title:'Reminder: Order bedding',fv431_repeat:'once',fv431_start:'2026-12-20'}),
 r('completed',{fv_chore_definition:true,title:'Brooder: Review',frequency:'once',start_date:'2026-12-16'}),r('completedLog',{fv_chore_completion:true,chore_id:'completed',completed_date:'2026-12-16'}),
 r('weeklyBackup',{fv431_task:true,fv431_title:'Backup: Export',fv431_repeat:'weekly',fv431_start:'2026-12-16'}),r('weeklyBackupDone',{fv431_completion:true,fv431_task_id:'weeklyBackup',fv431_occurrence:'2026-12-16',fv431_done:true})
];
const before=JSON.stringify(more), newer=calculate(more,'2026-12-16',7,5,42);
assert(newer.some(a=>a.id==='group:brooder-review'&&a.date==='2026-12-13'&&a.detail.startsWith('7 recorded')));
assert(!newer.some(a=>/^(empty|bad|over):/.test(a.id)));
assert(!calculate(more,'2026-12-16').some(a=>a.id==='group:brooder-review'));
assert(newer.some(a=>a.id==='plan:breeding-review'&&a.title==='Roo × Hen'));
assert(!newer.some(a=>/^(practicePlan|hold|started):/.test(a.id)));
assert(newer.some(a=>a.id==='backup:2026-11-01'&&a.kind==='Backup reminder'));
assert(newer.some(a=>a.id==='custom:2026-12-20'&&a.kind==='Custom reminder'));
assert(!newer.some(a=>a.id==='completed:2026-12-16'||a.id==='weeklyBackup:2026-12-16'));
assert(newer.some(a=>a.id==='weeklyBackup:2026-12-23'));
assert.throws(()=>calculate(more,'2026-12-16',7,5,0));
assert.equal(JSON.stringify(more),before);
console.log('PASS: brooder remaining/voided/invalid ledgers, optional review age, breeding plans/practice/progress, custom and backup schedules, completion exclusion.');

const {viewAlerts,prefs,reminderPayload,dueOn,saveReminder,completeChore}=require('../smart-farm-assistant.js');
assert.equal(viewAlerts([{days:-1},{days:0},{days:1}],'today').length,1);
assert.equal(viewAlerts([{days:-1},{days:0},{days:1}],'all').length,3);
assert.deepEqual(prefs({horizon:30,threshold:0,reviewDays:42,view:'today'}),{horizon:30,threshold:0,reviewDays:42,view:'today'});
assert.deepEqual(prefs({horizon:999,threshold:-2,reviewDays:0,view:'wrong'}),{horizon:7,threshold:5,reviewDays:null,view:'all'});
const payload=reminderPayload('backup','Export','Admin','2026-12-16','weekly');
assert.equal(payload.title,'Backup: Export');assert.equal(payload.weekday,3);
assert(dueOn(payload,'2026-12-23'));assert(!dueOn(payload,'2026-12-24'));assert(!dueOn({...payload,_fv_trashed_at:'x'},'2026-12-23'));
assert.throws(()=>reminderPayload('custom','','','2026-12-16','once'));assert.throws(()=>reminderPayload('custom','A','','2026-02-30','once'));
(async()=>{
 let records=[{id:'task',farm_id:'farm',record_type:'hatch',payload},{id:'legacy',farm_id:'farm',record_type:'hatch',payload:{fv431_task:true,fv431_start:'2026-12-16',fv431_repeat:'weekly'}},{id:'legacy2',farm_id:'farm',record_type:'hatch',payload:{fv431_task:true,fv431_start:'2026-12-16',fv431_repeat:'weekly'}},{id:'reopened',farm_id:'farm',record_type:'hatch',payload:{fv431_completion:true,fv431_task_id:'legacy2',fv431_occurrence:'2026-12-16',fv431_done:false}}],writes=0,manager=true,farm='farm',uid='user',beforeInsert=null;
 const api={auth:{getUser:async()=>({data:{user:{id:uid}}})},from(table){assert.equal(table,'farm_records');let filters=[],inserted,patch;const query={select(){return this},eq(k,v){filters.push(r=>(k==='payload'?JSON.stringify(r[k]):r[k])===v);return this},contains(k,v){filters.push(r=>Object.entries(v).every(([a,b])=>r[k]?.[a]===b));return this},async maybeSingle(){const row=records.find(r=>filters.every(f=>f(r)));if(row&&patch){Object.assign(row,patch);writes++;}return {data:row||null}},async limit(){return {data:records.filter(r=>filters.every(f=>f(r)))}},update(p){patch=p;return this},insert(r){assert.equal(r.farm_id,farm);assert.equal(r.created_by,uid);assert.equal(r.record_type,'hatch');inserted=r;return this},async single(){if(beforeInsert)beforeInsert();writes++;records.push(inserted);return {data:{id:inserted.id}}}};return query}};
 const get=()=>({api,ctx:{farm_id:farm},me:{id:uid},manager});
 const p=reminderPayload('custom','Test','','2026-12-16','once');
 await saveReminder(get,'farm|user',p,'new');await saveReminder(get,'farm|user',p,'new');assert.equal(writes,1);
 assert.equal(await completeChore(get,'farm|user','task','2026-12-16',async()=> 'done','2026-12-16'),'Chore completed.');
 assert.equal(await completeChore(get,'farm|user','task','2026-12-16',async()=> 'done','2026-12-16'),'Already completed.');assert.equal(writes,2);
 await assert.rejects(completeChore(get,'farm|user','task','2026-12-23',async()=> 'x','2026-12-16'));
 assert.equal(await completeChore(get,'farm|user','legacy','2026-12-16',async()=> 'legacydone','2026-12-16',true),'Chore completed.');
 assert.equal(await completeChore(get,'farm|user','legacy','2026-12-16',async()=> 'legacydone','2026-12-16',true),'Already completed.');
 assert.equal(await completeChore(get,'farm|user','legacy2','2026-12-16',async()=> 'unused','2026-12-16',true),'Chore completed.');
 assert(records.find(r=>r.id==='reopened').payload.fv431_done);assert.equal(writes,4);
 manager=false;await assert.rejects(saveReminder(get,'farm|user',p,'forbidden'));manager=true;farm='other';await assert.rejects(saveReminder(get,'farm|user',p,'forbidden'));assert.equal(writes,4);
 console.log('PASS: filters/preferences, reminder payload, scoped manager writes, duplicate retries, future completion and cross-farm/viewer refusal.');
})().catch(e=>{console.error(e);process.exitCode=1});

const {checklistData,assignRoutine}=require('../smart-farm-assistant.js');
const h=(id,payload,created_at='2026-12-16')=>({id,payload,created_at,record_type:'hatch'});
const ledger=[
 h('morning',{fv_chore_definition:true,title:'Feed',area:'Pen A',frequency:'daily',start_date:'2026-12-10',fv529_routine:'morning'}),
 h('evening',{fv_chore_definition:true,title:'Water',area:'Pen B',frequency:'daily',start_date:'2026-12-10',fv529_routine:'evening'}),
 h('any',{fv431_task:true,fv431_title:'Check',fv431_pen:'Pen A',fv431_repeat:'daily',fv431_start:'2026-12-16'}),
 h('future',{fv_chore_definition:true,title:'Future',frequency:'once',start_date:'2026-12-17'}),
 h('practice',{fv431_task:true,fv431_start:'2026-12-16',fv431_repeat:'daily',fv431_practice:true}),
 h('archived',{fv_chore_definition:true,title:'Archived',frequency:'daily',start_date:'2026-12-10',_fv_trashed_at:'2026-12-16'}),
 h('m1',{fv_chore_completion:true,chore_id:'morning',completed_date:'2026-12-16',chore_title:'Feed',area:'Pen A'}),
 h('m2',{fv_chore_completion:true,chore_id:'morning',completed_date:'2026-12-16',chore_title:'Feed',area:'Pen A'}),
 h('e1',{fv_chore_completion:true,chore_id:'evening',completed_date:'2026-12-16',_fv_trashed_at:'2026-12-16'}),
 h('archdone',{fv_chore_completion:true,chore_id:'archived',completed_date:'2026-12-15',chore_title:'Archived'}),
 h('l1',{fv431_completion:true,fv431_task_id:'any',fv431_occurrence:'2026-12-16',fv431_done:true},'2026-12-16T08:00:00'),
 h('l2',{fv431_completion:true,fv431_task_id:'any',fv431_occurrence:'2026-12-16',fv431_done:false},'2026-12-16T09:00:00')
];
const daily=checklistData(ledger,'2026-12-16');assert.equal(daily.total,3);assert.equal(daily.completed,1);assert.equal(daily.history.length,7);assert.equal(daily.history[0].completed.length,1);assert.equal(daily.history[1].completed.length,1);assert.equal(daily.items.find(x=>x.id==='any').routine,'anytime');assert.equal(daily.items.find(x=>x.id==='evening').routine,'evening');
assert.equal(reminderPayload('chore','Water','Pen A','2026-12-16','daily','evening').fv529_routine,'evening');
assert.throws(()=>reminderPayload('chore','Water','Pen A','2026-12-16','daily','invalid'));
console.log('PASS: daily progress, routines, pen grouping, active schedules, deduplicated/reopened/trashed completions and seven-day history.');
