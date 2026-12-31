/* FlockVault Phase 53.0 — farm assistant and explicit manager chore actions. Shared by Beta and LIVE. */
(function(root){
'use strict';
const DAY=86400000;
const iso=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const shift=(x,n)=>iso(x)&&Number.isInteger(n)?new Date(Date.parse(x+'T00:00:00Z')+n*DAY).toISOString().slice(0,10):'';
const diff=(a,b)=>Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/DAY);
const localDay=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
const good=p=>p&&!p._fv_trashed_at&&!p.voided&&!p.is_test&&!p.test_mode&&!p.test_record&&!p.practice&&!p.is_practice&&!p.fv431_practice&&!p.fv436_practice&&!p.fv426_practice&&!p.fv427_practice;
const name=(v,f)=>String(v||f).slice(0,160);
const ownNum=x=>x!==null&&x!==undefined&&x!==''&&Number.isFinite(Number(x));
const taskInfo=(title,detail)=>{
 const raw=name(title,'Chore'),m=/^(backup|brooder|breeding|reminder)\s*:\s*(.+)$/i.exec(raw);
 if(!m)return {kind:'Chore',title:raw,detail};
 const kind={backup:'Backup reminder',brooder:'Brooder review',breeding:'Breeding review',reminder:'Custom reminder'}[m[1].toLowerCase()];
 return {kind,title:m[2],detail:detail+(kind==='Backup reminder'?' · manually export and verify your backup':kind==='Brooder review'||kind==='Breeding review'?' · review readiness; no automatic action':'')};
};
const count=x=>ownNum(x)&&Number.isSafeInteger(Number(x))&&Number(x)>=0?Number(x):null;
// Phase 58.1 — derived breeding reminders. No writes, bookings or biological readiness predictions.
const breedText=v=>String(v??'').trim(),breedLow=v=>breedText(v).toLowerCase();
const breedFlag=v=>v===true||breedLow(v)==='true';
const breedTestLabel=v=>/^(?:fv[ _-]*)?(?:test|practice|demo|qa)(?:[ _-]|$)/i.test(breedText(v));
const breedPractice=p=>['fv426_practice','fv427_practice','fv414_practice','is_test','test_mode','test_record','practice','is_practice'].some(k=>breedFlag(p[k]))||breedFlag(p.fv573_group?.practice)||breedTestLabel(p.name||p.bird_name||p.birdName)||breedTestLabel(p.id||p.bird_id||p.birdId)||['test','practice','demo'].includes(breedLow(p.status));
const breedPresent=p=>p&&!p._fv_trashed_at&&!breedFlag(p.voided)&&!breedFlag(p.is_voided);
const breedReal=p=>breedPresent(p)&&good(p)&&!breedPractice(p);
const breedAvailable=p=>breedReal(p)&&!breedFlag(p.sold)&&!breedFlag(p.retired_from_breeding)&&![p.status,p.bird_status].some(x=>['sold','deceased','dead','rehomed','transferred','inactive','archived','lost','disposed','retired'].includes(breedLow(x)));
function breedingAlerts(rows,today,horizon,details=false){
 const last=shift(today,horizon),alerts=[],rowsByBird=new Map(),pens=new Map(),aliases=new Map(),legacyProgress=new Set(),latest=new Map();
 const emit=(kind,date,title,detail,id,hub)=>{if(iso(date)&&date<=last)alerts.push({kind,date,title,detail,id,days:diff(date,today),...(hub?{breedingHub:true}:{})});};
 for(const r of rows){const p=r?.payload;if(!p)continue;if(r.record_type==='bird')rowsByBird.set(String(r.id),p);
  if(r.record_type==='pen'&&breedAvailable(p)&&!breedFlag(p.is_brooder)&&![p.type,p.pen_type,p.housing_type,p.kind].some(x=>['brooder','nursery'].includes(breedLow(x)))&&!/^hillbilly hatch house(?: \(brooder\))?$/i.test(breedText(p.name))){const id=String(r.id);pens.set(id,p);for(const v of new Set([id,p.id,p.pen_id,p.penId,p.uuid,p.name,p.pen_name,p.penName,p.label,p.pen_label,p.title].map(breedLow).filter(Boolean))){const ids=aliases.get(v)||new Set();ids.add(id);aliases.set(v,ids);}}
  if(!breedReal(p)||p.fv427_plan_event!==true||!p.fv427_plan_id)continue;
  const id=String(p.fv427_plan_id),kind=breedLow(p.fv427_kind);
  if(['activated','eggs','incubation','hatch'].includes(kind))legacyProgress.add(id);
  if(p.fv573_group_event===true&&['eggs','hatch'].includes(kind)&&iso(p.fv427_date)&&p.fv427_date<=today&&count(kind==='eggs'?p.fv427_eggs:p.fv427_hatched)!==null){
   const dates=latest.get(id)||[];dates.push(p.fv427_date);latest.set(id,dates);
  }
 }
 const resolve=v=>{const key=breedText(v);if(pens.has(key))return key;const ids=aliases.get(breedLow(key));return ids?.size===1?[...ids][0]:'';};
 const safeBird=id=>{const p=rowsByBird.get(String(id));return !p||!breedPractice(p);};
 const birdTitle=(id,fallback)=>{const p=rowsByBird.get(String(id));return p&&breedReal(p)?name(p.name||p.birdName||p.bird_name||p.bird_id||p.id,fallback):fallback;};
 const idsFor=p=>[breedText(p.fv426_male),breedText(p.fv426_female)];
 const realPair=p=>idsFor(p).every(safeBird)&&[p.fv573_group?.male_id,p.fv573_group?.female_id].every(safeBird);
 const plans=rows.filter(r=>r?.payload?.fv426_pair_plan===true&&breedReal(r.payload)&&realPair(r.payload));
 const pending=plans.filter(r=>{const p=r.payload;return !p.fv573_group&&['planned','considering'].includes(breedLow(p.fv426_status))&&!legacyProgress.has(String(r.id));});
 const planned=pending.filter(r=>breedLow(r.payload.fv426_status)==='planned'),datePens=new Map(),dateBirds=new Map(),activePens=new Set(),activeBirds=new Set(),occupancy=new Map();
 const bump=(map,k)=>map.set(k,(map.get(k)||0)+1);
 if(details){
  for(const r of planned){const p=r.payload,date=p.fv426_date;if(!iso(date))continue;const pen=resolve(p.fv571_pen_id);if(pen)bump(datePens,pen+'|'+date);for(const id of new Set(idsFor(p).filter(Boolean)))bump(dateBirds,id+'|'+date);}
  for(const r of plans){const g=r.payload.fv573_group;if(g?.state!=='Active')continue;const pen=resolve(g.pen_id);if(pen)activePens.add(pen);for(const id of [g.male_id,g.female_id].map(breedText).filter(Boolean))activeBirds.add(id);}
  for(const r of rows){const p=r?.payload;if(p?.fv_breeding_pair!==true||!breedReal(p)||!['','active'].includes(breedLow(p.state))||![p.male_id,p.female_id].every(safeBird))continue;const pen=resolve(p.pen_id||p.fv571_pen_id);if(pen)activePens.add(pen);for(const id of [p.male_id,p.female_id].map(breedText).filter(Boolean))activeBirds.add(id);}
  for(const [id,p] of rowsByBird){if(!breedAvailable(p))continue;const pen=resolve(p.pen||p.pen_id||p.penId);if(!pen)continue;const set=occupancy.get(pen)||new Set();set.add(id);occupancy.set(pen,set);}
 }
 for(const r of pending){const p=r.payload,modern=!!breedText(p.fv571_season)||Object.hasOwn(p,'fv571_pen_id'),date=p.fv426_date,plannedState=breedLow(p.fv426_status)==='planned',ids=idsFor(p);
  if(!iso(date)&&!(details&&plannedState))continue;
  const title=birdTitle(ids[0],'Selected male')+' × '+birdTitle(ids[1],'Selected female'),notes=[];
  if(modern)notes.push(name(p.fv571_season,'Saved pairing plan'));
  notes.push(plannedState?'Planned pairing':'Considering — tentative pairing');
  if(!iso(date))notes.push('Target date missing or invalid — review saved plan');
  else if(date<today)notes.push('Target date passed — confirm status');
  if(details&&plannedState){
   if(!ids.every(id=>rowsByBird.has(id)&&breedAvailable(rowsByBird.get(id)))||ids[0]===ids[1])notes.push('Selected birds need review');
   const raw=breedText(p.fv571_pen_id),pen=resolve(raw);
   if(raw&&!pen)notes.push('Planned pen unavailable or ambiguous');
   if(pen){if(iso(date)&&(datePens.get(pen+'|'+date)||0)>1)notes.push('Same pen assigned to another planned pairing on this target date');if(activePens.has(pen))notes.push('Pen assigned to an active breeding group');if([...(occupancy.get(pen)||[])].some(id=>!ids.includes(id)))notes.push('Other registered birds currently assigned to this pen');}
   if(ids.some(id=>iso(date)&&(dateBirds.get(id+'|'+date)||0)>1))notes.push('Bird also scheduled in another pairing on this target date');
   if(ids.some(id=>activeBirds.has(id)))notes.push('Selected bird already recorded in an active group');
  }
  notes.push('Review age, health, compatibility and goals; no automatic pairing or pen booking');
  emit('Breeding review',iso(date)?date:today,title,notes.join(' · '),String(r.id)+':breeding-review',modern);
 }
 if(details)for(const r of plans){const p=r.payload,g=p.fv573_group;if(g?.state!=='Active')continue;
  const start=g.started,title=name(g.name||p.fv571_season,'Activated group');
  if(!iso(start)||start>today){emit('Breeding progress review',today,title,'Actual start date missing or invalid — review saved group; no inventory change',String(r.id)+':breeding-progress',true);continue;}
  const valid=(latest.get(String(r.id))||[]).filter(d=>d>=start).sort(),recent=valid.at(-1),due=shift(recent||start,7);
  if(due<=today)emit('Breeding progress review',due,title,(recent?'Last recorded egg or hatch progress: '+recent:'No valid linked egg or hatch progress recorded')+' · Review after 7 days without logged progress; this is a recordkeeping check, not a production expectation',String(r.id)+':breeding-progress',true);
 }
 return alerts;
}
function calculate(rows,today,horizon=7,threshold=5,reviewDays=null,breedingDetails=false){
 if(!iso(today)||!Number.isInteger(horizon)||horizon<1||horizon>31||!Number.isFinite(threshold)||threshold<0)throw Error('Invalid reminder settings');
 if(reviewDays!==null&&(!Number.isInteger(reviewDays)||reviewDays<1||reviewDays>365))throw Error('Enter a brooder review age between 1 and 365 days, or leave blank.');
 const rs=rows.filter(r=>good(r.payload)).sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||''))||String(a.id).localeCompare(String(b.id)));
 const out=[],last=shift(today,horizon),events=new Map(),results=new Set(),done=new Set(),weekly=new Map(),treatDone=new Set(),used=new Map();
 const add=(kind,date,title,detail,id)=>{if(iso(date)&&date<=last)out.push({kind,date,title,detail,id,days:diff(date,today)});};
 const voids=new Set(),groupMoves=new Map(),invalidGroups=new Set();
 for(const r of rs){const p=r.payload;
  if(p.brooder_group_event&&p.action==='void'&&p.voids_event_id)voids.add(String(p.voids_event_id));
 }
 for(const r of rs){const p=r.payload;
  if(p.brooder_group_event&&['loss','transfer'].includes(p.action)&&p.group_id&&!voids.has(String(r.id))){
   const n=count(p.count),id=String(p.group_id);if(n===null||n===0)invalidGroups.add(id);else groupMoves.set(id,(groupMoves.get(id)||0)+n);
  }
  if(p.incubation_management_event&&p.batch_id){const v=events.get(p.batch_id)||{};if(p.action==='batch_correction')v.changes=p.changes||{};if(p.action==='archive_batch'||p.action==='restore_batch')v.archived=p.action==='archive_batch';events.set(p.batch_id,v);}
  if(p.incubation_hatch_result&&p.batch_id)results.add(p.batch_id);
  if(p.fv_chore_completion)done.add(p.chore_id+'|'+p.completed_date);
  if(p.fv431_completion)weekly.set(p.fv431_task_id+'|'+p.fv431_occurrence,!!p.fv431_done);
  if(p.fv436_completion)treatDone.add(p.fv436_schedule_id);
  if(p.fv_feed_usage&&ownNum(p.pounds)&&Number(p.pounds)>=0)used.set(p.purchase_id,(used.get(p.purchase_id)||0)+Number(p.pounds));
 }
 for(const r of rs){let p=r.payload;
  if(reviewDays!==null&&p.nursery_group===true&&iso(p.hatch_date)&&p.hatch_date<=today&&p.brooder_pen_id&&!invalidGroups.has(String(r.id))){
   const hatched=count(p.hatched_count),remaining=hatched===null?0:hatched-(groupMoves.get(String(r.id))||0);
   if(remaining>0)add('Brooder review',shift(p.hatch_date,reviewDays),name(p.name,'Hatch group'),remaining+' recorded chick(s) remaining · check feathering, conditions and readiness before any move',r.id+':brooder-review');
  }
  if(p.incubation_batch&&!results.has(r.id)&&!events.get(r.id)?.archived){
   p={...p,...events.get(r.id)?.changes};
   if(iso(p.set_date)&&Number.isInteger(Number(p.days))&&Number(p.days)>0&&Number(p.days)<=100){
    const due=shift(p.set_date,Number(p.days)),lock=Number(p.lockdown_day);
    const label=name(p.name,'Incubation batch'),detail=name(p.incubator,'Incubator not named');
    if(Number.isInteger(lock)&&lock>0&&lock<=Number(p.days)&&today<=due)add('Lockdown',shift(p.set_date,lock-1),label,detail,r.id+':lock');
    add('Expected hatch',due,label,detail+' · review outcome if past due',r.id+':hatch');
   }
  }
  if(p.fv_chore_definition&&iso(p.start_date)){
   const t=taskInfo(p.title,name(p.area,'General farm'));
   if(p.frequency==='once'&&t.kind!=='Chore'){if(!done.has(r.id+'|'+p.start_date))add(t.kind,p.start_date,t.title,t.detail,r.id+':'+p.start_date);continue;}
   for(let n=-14;n<=horizon;n++){const d=shift(today,n);if(d<p.start_date)continue;const due=p.frequency==='once'?d===p.start_date:p.frequency==='daily'?true:p.frequency==='weekly'?new Date(d+'T00:00:00Z').getUTCDay()===Number(p.weekday):false;
    if(due&&!done.has(r.id+'|'+d))add(t.kind,d,t.title,t.detail,r.id+':'+d);}
  }
  if(p.fv431_task&&iso(p.fv431_start)){
   const t=taskInfo(p.fv431_title,name(p.fv431_pen,'General farm'));
   if(p.fv431_repeat==='once'&&t.kind!=='Chore'){if(!weekly.get(r.id+'|'+p.fv431_start))add(t.kind,p.fv431_start,t.title,t.detail,r.id+':'+p.fv431_start);continue;}
   for(let n=-14;n<=horizon;n++){const d=shift(today,n),days=diff(d,p.fv431_start);if(days<0)continue;
    const dt=new Date(d+'T00:00:00Z'),base=new Date(p.fv431_start+'T00:00:00Z'),lastDay=new Date(Date.UTC(dt.getUTCFullYear(),dt.getUTCMonth()+1,0)).getUTCDate();
    const due=p.fv431_repeat==='once'?days===0:p.fv431_repeat==='daily'?true:p.fv431_repeat==='weekly'?days%7===0:p.fv431_repeat==='monthly'?dt.getUTCDate()===Math.min(base.getUTCDate(),lastDay):false;
    if(due&&!weekly.get(r.id+'|'+d))add(t.kind,d,t.title,t.detail,r.id+':'+d);}
  }
  if(p.fv436_schedule&&!treatDone.has(r.id))add('Treatment reminder',p.fv436_date,name(p.fv436_task,'Saved follow-up'),name(p.fv436_bird_name,'Bird')+' · verify instructions before treatment',r.id);
  if(p.fv_pen_maintenance&&iso(p.next_due))add('Maintenance',p.next_due,name(p.type,'Maintenance'),name(p.area,'General farm'),r.id);
  if(p.fv_supply_item&&String(p.category||'').toLowerCase()==='feed'&&ownNum(p.quantity)&&Number(p.quantity)===0)add('Feed stock',today,name(p.name,'Feed item'),'Recorded quantity is zero; check actual stock.',r.id);
  if(p.fv_feed_purchase&&ownNum(p.weight_lb)&&ownNum(p.bags)&&Number(p.weight_lb)>0&&Number(p.bags)>0){
   const pounds=Number(p.weight_lb)*Number(p.bags)-(used.get(r.id)||0);
   if(pounds>=0&&pounds<=threshold)add('Feed ledger',today,name(p.feed_name,'Feed purchase'),Math.round(pounds*100)/100+' lb remaining in this purchase · verify physical stock',r.id);
  }
 }
 out.push(...breedingAlerts(rows,today,horizon,breedingDetails));
 return out.sort((a,b)=>a.date.localeCompare(b.date)||a.kind.localeCompare(b.kind)||a.id.localeCompare(b.id));
}

const viewAlerts=(alerts,view)=>alerts.filter(a=>view==='all'||(view==='today'&&a.days===0)||(view==='upcoming'&&a.days>0)||(view==='overdue'&&a.days<0));
const prefs=x=>({horizon:[3,7,14,30].includes(Number(x?.horizon))?Number(x.horizon):7,threshold:ownNum(x?.threshold)&&Number(x.threshold)>=0&&Number(x.threshold)<=100000?Number(x.threshold):5,reviewDays:Number.isInteger(Number(x?.reviewDays))&&Number(x?.reviewDays)>=1&&Number(x?.reviewDays)<=365?Number(x.reviewDays):null,view:['all','today','upcoming','overdue'].includes(x?.view)?x.view:'all'});
const routineOf=p=>['morning','evening','anytime'].includes(p?.fv529_routine)?p.fv529_routine:'anytime';
const routineLabels={morning:'Morning',evening:'Evening',anytime:'Anytime'};
function reminderPayload(kind,title,area,date,frequency,routine='anytime'){
 const prefix={custom:'Reminder',backup:'Backup',brooder:'Brooder',breeding:'Breeding',chore:''}[kind];
 title=String(title||'').trim();area=String(area||'').trim();
 if(!['morning','evening','anytime'].includes(routine)||prefix===undefined||!title||title.length>100||area.length>120||!iso(date)||!['once','daily','weekly'].includes(frequency))throw Error('Enter a valid reminder name, date and repeat.');
 return {fv_chore_definition:true,title:(prefix?prefix+': ':'')+title,area,frequency,weekday:new Date(date+'T00:00:00Z').getUTCDay(),start_date:date,notes:'',fv529_routine:routine};
}
function dueOn(p,date){return good(p)&&p.fv_chore_definition===true&&iso(date)&&iso(p.start_date)&&date>=p.start_date&&(p.frequency==='daily'||(p.frequency==='once'&&date===p.start_date)||(p.frequency==='weekly'&&new Date(date+'T00:00:00Z').getUTCDay()===Number(p.weekday)));}

function taskDueOn(p,date){
 if(!good(p)||p.fv431_task!==true||!iso(date)||!iso(p.fv431_start)||date<p.fv431_start)return false;
 const n=diff(date,p.fv431_start),freq=p.fv431_repeat,dt=new Date(date+'T00:00:00Z'),base=new Date(p.fv431_start+'T00:00:00Z');
 return freq==='once'?n===0:freq==='daily'?true:freq==='weekly'?n%7===0:freq==='monthly'?dt.getUTCDate()===Math.min(base.getUTCDate(),new Date(Date.UTC(dt.getUTCFullYear(),dt.getUTCMonth()+1,0)).getUTCDate()):false;
}
function checklistData(rows,today){
 if(!iso(today))throw Error('Invalid checklist date.');
 const schedules=new Map(),daily=new Map(),legacy=new Map(),start=shift(today,-6);
 const ordered=rows.filter(r=>r.record_type==='hatch').slice().sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||''))||String(a.id).localeCompare(String(b.id)));
 for(const r of ordered){const p=r.payload||{};
  if(p.fv_chore_definition===true||p.fv431_task===true)schedules.set(String(r.id),r);
  if(!good(p))continue;
  if(p.fv_chore_completion===true&&p.chore_id&&iso(p.completed_date)&&p.completed_date>=start&&p.completed_date<=today)daily.set(String(p.chore_id)+'|'+p.completed_date,r);
  if(p.fv431_completion===true&&p.fv431_task_id&&iso(p.fv431_occurrence)&&p.fv431_occurrence>=start&&p.fv431_occurrence<=today)legacy.set(String(p.fv431_task_id)+'|'+p.fv431_occurrence,r);
 }
 const items=[];
 for(const [id,r] of schedules){const p=r.payload,old=p.fv431_task===true;if(!(old?taskDueOn(p,today):dueOn(p,today)))continue;
  const done=old?legacy.get(id+'|'+today)?.payload?.fv431_done===true:daily.has(id+'|'+today);
  items.push({id,record:r,title:name(old?p.fv431_title:p.title,'Chore'),area:name(old?p.fv431_pen:p.area,'Unassigned area'),routine:routineOf(p),done,date:today});
 }
 items.sort((a,b)=>a.area.localeCompare(b.area)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
 const history=[];
 for(let i=0;i<7;i++){const date=shift(today,-i),completed=[];
  for(const [k,r] of daily){const p=r.payload;if(p.completed_date!==date)continue;const def=schedules.get(String(p.chore_id))?.payload;completed.push({id:k,title:name(p.chore_title||def?.title,'Completed chore'),area:name(p.area||def?.area,'Unassigned area')});}
  for(const [k,r] of legacy){const p=r.payload;if(p.fv431_occurrence!==date||p.fv431_done!==true)continue;const def=schedules.get(String(p.fv431_task_id))?.payload;completed.push({id:k,title:name(def?.fv431_title,'Completed task'),area:name(def?.fv431_pen,'Unassigned area')});}
  completed.sort((a,b)=>a.area.localeCompare(b.area)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));history.push({date,completed});
 }
 return {items,total:items.length,completed:items.filter(x=>x.done).length,history};
}

// Phase 59.1: explicit shared chore alert times and read-only Central-time preview.
// These values do not enroll a device, queue jobs, or send notifications.
const reminderClock=t=>typeof t==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
const choreSource=p=>good(p)&&!breedFlag(p.is_voided)&&!breedFlag(p.fv414_practice)&&((p.fv431_task===true&&iso(p.fv431_start)&&['once','daily','weekly','monthly'].includes(p.fv431_repeat))||(p.fv431_task!==true&&p.fv_chore_definition===true&&iso(p.start_date)&&['once','daily','weekly'].includes(p.frequency)));
const choreAlertTime=p=>reminderClock(p?.fv591_alert_time)?p.fv591_alert_time:'';
function timedChoreRows(rows){return rows.filter(r=>r.record_type==='hatch'&&choreSource(r.payload)).map(r=>({id:String(r.id),record:r,title:name(r.payload.fv431_task===true?r.payload.fv431_title:r.payload.title,'Chore'),area:name(r.payload.fv431_task===true?r.payload.fv431_pen:r.payload.area,'Unassigned area'),time:choreAlertTime(r.payload),routine:routineOf(r.payload),legacy:r.payload.fv431_task===true})).sort((a,b)=>a.area.localeCompare(b.area)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));}
const choreCentralFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function choreCentralParts(ms){const p=Object.fromEntries(choreCentralFormat.formatToParts(ms).map(x=>[x.type,x.value]));return {day:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute};}
function choreCentralCandidates(day,time){
 if(!iso(day)||!reminderClock(time))return [];
 const wanted=Date.parse(day+'T'+time+':00Z'),candidates=[];
 for(const t of [wanted-DAY,wanted,wanted+DAY]){const p=choreCentralParts(t),offset=Date.parse(p.day+'T'+p.time+':00Z')-t,c=wanted-offset,v=choreCentralParts(c);if(v.day===day&&v.time===time)candidates.push(c);}
 return [...new Set(candidates)].sort((a,b)=>a-b);
}
const choreCentralInstant=(day,time)=>choreCentralCandidates(day,time)[0]??null;
function choreQuiet(ms,settings){
 const p=choreCentralParts(ms),a=settings.quietStart,b=settings.quietEnd,quiet=a<b?p.time>=a&&p.time<b:p.time>=a||p.time<b;
 if(!quiet)return ms;
 const day=a>b&&p.time>=a?shift(p.day,1):p.day;let end=choreCentralCandidates(day,b).find(t=>t>=ms)??null;
 // Quiet-end DST gap: first actual local minute after the saved end.
 if(end===null){const naive=Date.parse(day+'T'+b+':00Z');for(let i=1;i<=120;i++){const d=new Date(naive+i*60000).toISOString();end=choreCentralCandidates(d.slice(0,10),d.slice(11,16)).find(t=>t>=ms)??null;if(end!==null)break;}}
 return end;
}
function planChoreAlerts(rows,settings,now=Date.now(),days=14){
 if(!Array.isArray(rows)||!Number.isFinite(now)||!Number.isInteger(days)||days<1||days>30||!settings||typeof settings.enabled!=='boolean'||settings.timezone!=='America/Chicago'||typeof settings.categories?.chores!=='boolean'||typeof settings.categories?.overdue!=='boolean'||![settings.morning,settings.quietStart,settings.quietEnd].every(reminderClock)||settings.quietStart===settings.quietEnd)throw Error('Saved reminder preferences or preview dates are invalid.');
 const today=choreCentralParts(now).day,schedules=timedChoreRows(rows),daily=new Set(),legacy=new Map(),out=[],missing=new Set(),notes={quietSkipped:0,invalidTime:0,overdueOccurrences:0,overdueTasks:0,missingTime:0};
 for(const r of rows.filter(r=>r.record_type==='hatch'&&good(r.payload)&&!breedFlag(r.payload.is_voided)&&!breedFlag(r.payload.fv414_practice)).sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||''))||String(a.id).localeCompare(String(b.id)))){const p=r.payload;if(p.fv_chore_completion===true&&p.chore_id&&iso(p.completed_date))daily.add(String(p.chore_id)+'|'+p.completed_date);if(p.fv431_completion===true&&p.fv431_task_id&&iso(p.fv431_occurrence))legacy.set(String(p.fv431_task_id)+'|'+p.fv431_occurrence,p.fv431_done===true);}
 const due=(x,d)=>x.legacy?taskDueOn(x.record.payload,d):dueOn(x.record.payload,d),done=(x,d)=>x.legacy?legacy.get(x.id+'|'+d)===true:daily.has(x.id+'|'+d);
 const add=(category,title,area,day,time,extra={})=>{const raw=choreCentralInstant(day,time);if(raw===null){notes.invalidTime++;return false;}if(raw<now)return false;const at=choreQuiet(raw,settings);if(at===null||choreCentralParts(at).day!==day){notes.quietSkipped++;return false;}out.push({category,title,area,eventDate:day,eventTime:time,sendAt:new Date(at).toISOString(),quietAdjusted:at!==raw,...extra});return true;};
 for(const x of schedules){
  if(settings.categories.chores)for(let n=0;n<days;n++){const d=shift(today,n);if(!due(x,d)||done(x,d))continue;if(!x.time){missing.add(x.id);continue;}add('chores',x.title,x.area,d,x.time,{id:x.id});}
  if(settings.categories.overdue){let count=0;for(let n=-14;n<0;n++){const d=shift(today,n);if(due(x,d)&&!done(x,d))count++;}if(count){notes.overdueOccurrences+=count;notes.overdueTasks++;}}
 }
 // Only already-overdue occurrences inform this single preview; don't predict future missed chores.
 if(settings.categories.overdue&&notes.overdueOccurrences){const raw=choreCentralInstant(today,settings.morning),d=raw!==null&&raw>=now?today:shift(today,1);if(d<=shift(today,days-1))add('overdue','Overdue task summary',notes.overdueOccurrences+' unfinished occurrence(s) across '+notes.overdueTasks+' task(s) in the past 14 days; recheck before delivery',d,settings.morning,{id:'overdue'});}
 notes.missingTime=missing.size;out.sort((a,b)=>a.sendAt.localeCompare(b.sendAt)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));return {items:out.slice(0,200),total:out.length,notes,today,days,masterEnabled:settings.enabled,schedulerActive:false};
}

function notificationCapability(env){
 if(env.isSecureContext!==true)return 'unavailable';
 if(!env.Notification||typeof env.Notification.requestPermission!=='function'||typeof env.navigator?.serviceWorker?.getRegistration!=='function')return 'unavailable';
 return ['default','granted','denied'].includes(env.Notification.permission)?env.Notification.permission:'unavailable';
}
function requestDevicePermission(env){
 const state=notificationCapability(env);
 if(state==='unavailable')return Promise.reject(Error('Notifications are unavailable on this device or browser.'));
 if(state!=='default')return Promise.resolve(state);
 // Call immediately from the user's button click, never from a load or timer.
 return env.Notification.requestPermission();
}
async function showTestNotification(env,stillCurrent){
 if(!stillCurrent())throw Error('Sign in to your farm first.');
 if(notificationCapability(env)!=='granted')throw Error('Enable device notifications first.');
 const expected=new URL('./',env.location.href).href;
 const reg=await env.navigator.serviceWorker.getRegistration(expected);
 if(!stillCurrent())throw Error('Account changed. No notification sent.');
 if(!reg?.active||reg.scope!==expected||typeof reg.showNotification!=='function')throw Error('App notification service is not ready. Reload FlockVault and try again.');
 if(notificationCapability(env)!=='granted')throw Error('Notification permission changed.');
 const environment=new URL(expected).pathname.toLowerCase().includes('flockvault-testing')?'BETA':'LIVE';
 await reg.showNotification('FlockVault '+environment+' · Test notification',{body:'Notification test. No farm data was included.',tag:'flockvault-530-test',icon:new URL('icons/flockvault-192.png',expected).href,data:{fv530Test:true}});
 return 'Test sent to your device. Check its notification tray.';
}
// Phase 56.3.1: BETA one-shot background transport; no automatic reminders yet.
function betaPushScope(env){
 const expected=new URL('./',env.location.href);
 return expected.pathname.toLowerCase()==='/flockvault-testing/'?expected.href:'';
}
async function pushInvoke(api,body){
 if(typeof api?.functions?.invoke!=='function')throw Error('Background test service is unavailable.');
 const {data,error}=await api.functions.invoke('fv-background-test',{body});
 if(error){
  let message='Background test service did not confirm the request.';
  try{const detail=await error.context?.json();if(typeof detail?.error==='string')message=detail.error;}catch{}
  throw Error(message);
 }
 if(!data||typeof data!=='object')throw Error('Background test service returned no result.');
 return data;
}
async function prepareBackgroundPush(env,api,stillCurrent){
 if(!stillCurrent())throw Error('Sign in to BETA first.');
 if(notificationCapability(env)!=='granted')throw Error('Enable device notifications first.');
 const expected=betaPushScope(env);
 if(!expected)throw Error('Background test is available in BETA only.');
 const reg=await env.navigator.serviceWorker.getRegistration(expected);
 if(!stillCurrent())throw Error('Account changed.');
 if(!reg?.active||reg.scope!==expected||typeof reg.pushManager?.subscribe!=='function'||typeof reg.pushManager?.getSubscription!=='function')throw Error('Background push is not ready on this device. Reload the BETA app.');
 const result=await pushInvoke(api,{action:'key'});
 if(!stillCurrent())throw Error('Account changed.');
 if(typeof result.publicKey!=='string'||!/^[A-Za-z0-9_-]{87}$/.test(result.publicKey))throw Error('Invalid test server key.');
 const raw=env.atob(result.publicKey.replace(/-/g,'+').replace(/_/g,'/')+'=');
 const key=Uint8Array.from(raw,x=>x.charCodeAt(0));
 if(key.length!==65||key[0]!==4)throw Error('Invalid test server key.');
 const existing=await reg.pushManager.getSubscription();
 if(!stillCurrent())throw Error('Account changed.');
 if(existing){
  const previous=existing.options?.applicationServerKey;
  if(!previous||new Uint8Array(previous).length!==key.length||!new Uint8Array(previous).every((b,i)=>b===key[i]))throw Error('This BETA device already has a different push subscription. No changes made.');
 }
 return {reg,key,existing,expected};
}
async function queueBackgroundPush(env,api,prepared,stillCurrent){
 if(!stillCurrent())throw Error('Account changed. No test queued.');
 if(!prepared||prepared.expected!==betaPushScope(env)||notificationCapability(env)!=='granted')throw Error('Prepare the background test again.');
 // Called directly by a tap, so the browser can use the user gesture.
 const sub=prepared.existing||await prepared.reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:prepared.key});
 if(!stillCurrent())throw Error('Account changed. No test queued.');
 if(notificationCapability(env)!=='granted')throw Error('Notification permission changed. No test queued.');
 const result=await pushInvoke(api,{action:'test',subscription:sub.toJSON()});
 if(result.state!=='queued'||result.delaySeconds!==15)throw Error('The background server did not confirm the test.');
 return result;
}

async function enrollBackgroundDevice(env,api,prepared,accountId,label,stillCurrent){
 if(!stillCurrent()||!accountId)throw Error('Account changed. No device enrolled.');
 if(!prepared||prepared.expected!==betaPushScope(env)||notificationCapability(env)!=='granted')throw Error('Prepare this device again.');
 if(typeof label!=='string'||!label.trim()||label.trim().length>60)throw Error('Enter a device name (up to 60 characters).');
 const sub=prepared.existing||await prepared.reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:prepared.key});
 if(!stillCurrent()||notificationCapability(env)!=='granted')throw Error('Account or permission changed. No device enrolled.');
 const result=await pushInvoke(api,{action:'enroll-device',accountId,label:label.trim(),subscription:sub.toJSON()});
 if(!result.enrolledId||!Array.isArray(result.devices))throw Error('Enrollment not confirmed.');
 return result;
}

const scope=b=>b?.ctx?.farm_id&&b?.me?.id?String(b.ctx.farm_id)+'|'+String(b.me.id):'';
async function checkedContext(get,current){
 const b=get();if(!current||scope(b)!==current||b.manager!==true)throw Error('Manager sign-in required.');
 const auth=await b.api.auth.getUser();if(auth.error||auth.data?.user?.id!==b.me.id)throw Error('Session could not be verified.');
 const ensure=()=>{const n=get();if(scope(n)!==current||n.manager!==true||n.api!==b.api)throw Error('Farm or permissions changed. Refresh before trying again.');};ensure();return {b,ensure};
}
async function assignRoutine(get,current,id,routine,expected){
 if(!['morning','evening','anytime'].includes(routine))throw Error('Choose a valid routine.');
 const {b,ensure}=await checkedContext(get,current);
 const q=await b.api.from('farm_records').select('id,payload').eq('farm_id',b.ctx.farm_id).eq('record_type','hatch').eq('id',id).maybeSingle();
 ensure();if(q.error)throw q.error;const p=q.data?.payload;
 if(!good(p)||!(p.fv_chore_definition===true||p.fv431_task===true)||JSON.stringify(choreCanonical(p))!==JSON.stringify(choreCanonical(expected)))throw Error('Chore changed. Refresh before assigning its routine.');
 if(routineOf(p)===routine)return 'Routine already assigned.';
 const w=await b.api.from('farm_records').update({payload:{...p,fv529_routine:routine}}).eq('farm_id',b.ctx.farm_id).eq('record_type','hatch').eq('id',id).eq('payload',JSON.stringify(p)).select('id').maybeSingle();
 ensure();if(w.error||w.data?.id!==id)throw w.error||Error('Routine could not be confirmed. Refresh before retrying.');return 'Routine saved.';
}
function choreCanonical(v){return Array.isArray(v)?v.map(choreCanonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,choreCanonical(v[k])])):v;}
async function assignChoreAlertTime(get,current,id,time,expected){
 if(time!==''&&!reminderClock(time))throw Error('Choose a valid Central-time alert time or leave blank.');
 const {b,ensure}=await checkedContext(get,current);
 const q=await b.api.from('farm_records').select('id,payload').eq('farm_id',b.ctx.farm_id).eq('record_type','hatch').eq('id',id).maybeSingle();
 ensure();if(q.error)throw q.error;const p=q.data?.payload;
 if(!choreSource(p)||JSON.stringify(p)!==JSON.stringify(expected))throw Error('Chore changed. Refresh before saving an alert time.');
 if(time?choreAlertTime(p)===time:!Object.hasOwn(p,'fv591_alert_time'))return 'Alert time already set.';
 const payload={...p};if(time)payload.fv591_alert_time=time;else delete payload.fv591_alert_time;
 const w=await b.api.from('farm_records').update({payload}).eq('farm_id',b.ctx.farm_id).eq('record_type','hatch').eq('id',id).eq('payload',JSON.stringify(p)).select('id,payload').maybeSingle();
 ensure();if(w.error||w.data?.id!==id||JSON.stringify(choreCanonical(w.data?.payload))!==JSON.stringify(choreCanonical(payload)))throw w.error||Error('Alert time could not be confirmed. Refresh before retrying.');
 return time?'Chore alert time saved · '+time+' Central. No notification scheduled.':'Chore alert time removed. No notification scheduled.';
}

async function saveReminder(get,current,p,id){
 const {b,ensure}=await checkedContext(get,current);
 const read=()=>b.api.from('farm_records').select('id,payload').eq('farm_id',b.ctx.farm_id).eq('record_type','hatch').eq('id',id).maybeSingle();
 const prev=await read();ensure();if(prev.error)throw prev.error;
 if(prev.data){if(JSON.stringify(prev.data.payload)!==JSON.stringify(p)&&!Object.keys(p).every(k=>prev.data.payload?.[k]===p[k]))throw Error('Reminder ID already used. Refresh before trying again.');return 'Reminder already saved.';}
 const q=await b.api.from('farm_records').insert({id,farm_id:b.ctx.farm_id,record_type:'hatch',payload:p,created_by:b.me.id}).select('id').single();
 ensure();if(q.error||q.data?.id!==id)throw q.error||Error('Save not confirmed. Refresh before retrying.');return 'Reminder saved.';
}
async function completeChore(get,current,id,date,uuidFor,today=localDay(),legacy=false){
 if(!iso(date)||date>today)throw Error('Only today or overdue chores can be completed here.');
 const {b,ensure}=await checkedContext(get,current);
 const q=await b.api.from('farm_records').select('id,payload').eq('farm_id',b.ctx.farm_id).eq('record_type','hatch').eq('id',id).maybeSingle();ensure();if(q.error)throw q.error;
 const p=q.data?.payload;if(!(legacy?taskDueOn(p,date):dueOn(p,date)))throw Error('Chore changed or no longer scheduled. Refresh reminders.');
 const logs=await b.api.from('farm_records').select('id,payload').eq('farm_id',b.ctx.farm_id).eq('record_type','hatch').contains('payload',legacy?{fv431_completion:true,fv431_task_id:id,fv431_occurrence:date}:{fv_chore_completion:true,chore_id:id,completed_date:date}).limit(1000);
 ensure();if(logs.error)throw logs.error;if((logs.data||[]).length>=1000)throw Error('Completion history limit reached.');
 const active=(logs.data||[]).filter(r=>good(r.payload));
 if(!legacy&&active.length)return 'Already completed.';
 if(legacy&&active.length>1)throw Error('Multiple completion entries found. Open the task manager to review.');
 if(legacy&&active.length===1){
  const old=active[0];if(old.payload.fv431_done)return 'Already completed.';
  const update=await b.api.from('farm_records').update({payload:{...old.payload,fv431_done:true}}).eq('farm_id',b.ctx.farm_id).eq('record_type','hatch').eq('id',old.id).eq('payload',JSON.stringify(old.payload)).select('id').maybeSingle();ensure();
  if(update.error||update.data?.id!==old.id)throw update.error||Error('Completion changed. Refresh before retrying.');return 'Chore completed.';
 }
 // Stable ID for simultaneous dashboard completion attempts from the same ledger state.
 const newId=await uuidFor([b.ctx.farm_id,id,date,...(logs.data||[]).map(r=>r.id).sort()].join('|'));ensure();
 const payload=legacy?{fv431_completion:true,fv431_task_id:id,fv431_occurrence:date,fv431_done:true,fv431_practice:false}:{fv_chore_completion:true,chore_id:id,chore_title:p.title,area:p.area||'',completed_date:date,completed_at:new Date().toISOString()};
 const w=await b.api.from('farm_records').insert({id:newId,farm_id:b.ctx.farm_id,record_type:'hatch',payload,created_by:b.me.id}).select('id').single();ensure();
 if(w.error?.code==='23505')throw Error('Completion may already be saved. Refresh before retrying.');
 if(w.error||w.data?.id!==newId)throw w.error||Error('Completion not confirmed. Refresh before retrying.');return 'Chore completed.';
}
if(typeof module==='object'&&module.exports)module.exports={calculate,breedingAlerts,shift,localDay,viewAlerts,prefs,reminderPayload,dueOn,taskDueOn,saveReminder,completeChore,checklistData,assignRoutine,assignChoreAlertTime,planChoreAlerts,timedChoreRows,notificationCapability,requestDevicePermission,showTestNotification,prepareBackgroundPush,queueBackgroundPush,enrollBackgroundDevice,betaPushScope,good,taskInfo};
if(!root.document)return;
// Calendar uses the same reminder rules as the Assistant; no independent ledger.
root.fv54CalendarSource=Object.freeze({calculate,prefs,good,taskInfo,reminderPayload,saveReminder,completeChore,dueOn,taskDueOn,checklistData});
root.fvCancelScheduledPilotBeforeSignOut=async(api)=>{
 try{if(!betaPushScope(root)||!api)return;const {data,error}=await api.auth.getUser();if(error||!data?.user?.id)return;
 await Promise.race([api.functions.invoke('fv-scheduled-pilot',{body:{action:'cancel-session',accountId:data.user.id}}),new Promise(resolve=>root.setTimeout(resolve,3000))]);
 }catch{/* Generic pilot also checks session and membership in the cron job. Never block sign-out. */}
};
const doc=root.document;
function boot(){
 const target=doc.getElementById('commandCenter');if(!target||doc.getElementById('fv526Assistant'))return;
 const section=doc.createElement('section');section.id='fv526Assistant';section.className='card';section.hidden=true;
 const node=(tag,value,parent=section)=>{const e=doc.createElement(tag);if(value!==undefined)e.textContent=value;parent.append(e);return e;};
 const btn=(label,parent,fn)=>{const e=node('button',label,parent);e.type='button';e.addEventListener('click',fn);return e;};
 const grid=parent=>{const e=node('div',undefined,parent);e.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%, 170px),1fr));gap:10px;align-items:end';return e;};
 const field=(label,tag,parent)=>{const l=node('label',label,parent),e=node(tag,undefined,l);e.style.cssText='display:block;width:100%;min-width:0;margin-top:5px';return e;};
 const options=(sel,items)=>{for(const [v,label] of items){const o=node('option',label,sel);o.value=String(v);}};
 const notificationPage=doc.getElementById('fv593NotificationPanel');
 const notificationRoot=notificationPage||section;
 const notifyCard=(parent)=>{const e=node('section',undefined,parent);e.className='card';e.style.cssText='margin:12px 0;min-width:0;overflow-wrap:anywhere';return e;};
 if(notificationPage){
  node('h2','🔔 Notifications',notificationPage);
  node('p','Phase 59.3 BETA · Automatic recurring alerts are not active. Test alerts send only when you request them.',notificationPage).className='muted';
 }
 node('h3','🌿 Smart Farm Assistant · Phase 58.1');
 node('p','See due reminders and manage your scheduled chores. Breeding alerts use saved real records; active plan-linked groups are reviewed after 7 days without logged egg or hatch progress.');
 const dashboardActions=node('div',undefined,section);dashboardActions.className='fv611-assistant-actions';
 if(notificationPage)btn('🔔 Open Notifications',dashboardActions,()=>navigate('fv593NotificationPanel'));
 const reminderSettings=node('details',undefined,section);reminderSettings.className='fv611-reminder-settings';node('summary','Reminder filters & thresholds',reminderSettings);
 const settings=grid(reminderSettings),pick=field('Look ahead','select',settings);options(pick,[3,7,14,30].map(x=>[x,x+' days']));
 const limit=field('Low feed per purchase (lb)','input',settings);limit.type='number';limit.min='0';limit.step='1';
 const age=field('Brooder review age (days; optional)','input',settings);age.type='number';age.min='1';age.max='365';age.placeholder='Your review age';
 const button=btn('Refresh reminders',dashboardActions,()=>refresh());
 const addBox=node('details');node('summary','➕ Create reminder',addBox);const form=grid(addBox);
 const category=field('Type','select',form);options(category,[['custom','Custom reminder'],['backup','Backup'],['brooder','Brooder review'],['breeding','Breeding review'],['chore','Chore']]);
 const title=field('Reminder name','input',form);title.maxLength=100;title.placeholder='e.g. Export farm backup';
 const date=field('Due date','input',form);date.type='date';
 const repeat=field('Repeat','select',form);options(repeat,[['once','One-time'],['daily','Daily'],['weekly','Weekly']]);
 const area=field('Pen or area (optional)','input',form);area.maxLength=120;
 const routine=field('Routine','select',form);options(routine,[['anytime','Anytime'],['morning','Morning'],['evening','Evening']]);
 const save=btn('Save reminder',form,()=>create());
 const actionStatus=node('p','');actionStatus.setAttribute('role','status');
 const notifyBox=notifyCard(notificationRoot);node('h3','Your device',notifyBox);
 const notifyState=node('p','Checking notification support…',notifyBox);notifyState.setAttribute('role','status');
 const notifyActions=node('div',undefined,notifyBox);notifyActions.style.cssText='display:flex;flex-wrap:wrap;gap:8px';
 const allowNotify=btn('Enable notifications',notifyActions,()=>enableNotifications());
 const sendNotify=btn('Send test notification',notifyActions,()=>testNotification());
 const notifyMessage=node('p','',notifyBox);notifyMessage.setAttribute('role','status');
 node('p','The local test checks this device while FlockVault is open. On iPhone or iPad, use the Home Screen app if needed. LIVE and BETA may share browser permission.',notifyBox).className='muted';
 const enrollmentSlot=node('div',undefined,notifyBox);enrollmentSlot.hidden=true;
 const timeSlot=node('div',undefined,notificationRoot);
 const notificationSettings=notifyCard(notificationRoot);
 const advancedBox=node('details',undefined,notificationRoot);advancedBox.id='fv593Advanced';node('summary','Advanced tests & diagnostics',advancedBox);
 const betaPush=!!betaPushScope(root);
 const pushBox=node('details',undefined,advancedBox);pushBox.hidden=!betaPush;
 node('summary','🌿 Background push · Phase 56.3.1 BETA test',pushBox);
 node('p','Prepare the test, then queue a server-sent notification. Once the server confirms, close FlockVault. It will attempt a generic test alert in 15 seconds. Automatic reminders are not enabled.',pushBox);
 const prepPush=btn('Prepare background test',pushBox,()=>preparePush());
 const queuePush=btn('Queue 15-second background test',pushBox,()=>sendPush());
 const checkPush=btn('Check background test status',pushBox,()=>checkPushStatus());
 const pushStatus=node('p','',pushBox);pushStatus.setAttribute('role','status');
 let pushPrepared=null,pushLocked=false,pushToken=0;
 function pushControls(){const enabled=betaPush&&!!identity&&notificationCapability(root)==='granted';prepPush.disabled=!enabled||pushLocked;queuePush.disabled=!enabled||pushLocked||!pushPrepared;checkPush.disabled=!betaPush||!identity||pushLocked;}
 function pushCurrent(id,t){return t===pushToken&&id===identity&&scope(bridge())===id;}
 async function preparePush(){
  if(pushLocked||!betaPush||!identity)return;
  const id=identity,t=++pushToken,b=bridge();pushLocked=true;pushPrepared=null;pushStatus.textContent='Checking BETA background push…';pushControls();
  try{const prepared=await prepareBackgroundPush(root,b.api,()=>pushCurrent(id,t));if(pushCurrent(id,t)){pushPrepared=prepared;pushStatus.textContent='Ready. Tap Queue 15-second background test.';}}
  catch(e){if(pushCurrent(id,t))pushStatus.textContent=String(e?.message||e);}
  finally{if(pushCurrent(id,t)){pushLocked=false;pushControls();}}
 }
 async function sendPush(){
  if(pushLocked||!pushPrepared||!betaPush||!identity)return;
  const id=identity,t=++pushToken,b=bridge(),prepared=pushPrepared;pushLocked=true;pushPrepared=null;pushStatus.textContent='Queuing background test…';pushControls();
  try{await queueBackgroundPush(root,b.api,prepared,()=>pushCurrent(id,t));if(pushCurrent(id,t))pushStatus.textContent='Server confirmed: test queued. Close the BETA app now and check your notification tray in about 15 seconds.';}
  catch(e){if(pushCurrent(id,t))pushStatus.textContent='Not confirmed: '+String(e?.message||e);}
  finally{if(pushCurrent(id,t)){pushLocked=false;pushControls();}}
 }
 async function checkPushStatus(){
  if(pushLocked||!betaPush||!identity)return;
  const id=identity,t=++pushToken,b=bridge();pushLocked=true;pushStatus.textContent='Checking last test…';pushControls();
  try{const result=await pushInvoke(b.api,{action:'status'});if(pushCurrent(id,t))pushStatus.textContent=({none:'No background test requested yet.',queued:'Test queued; delivery is not confirmed.',accepted:'Push provider accepted the test. Check your notification tray; this does not prove it appeared.',expired:'Device subscription expired. No receipt confirmed.',failed:'The server could not deliver this test.'})[result.state]||'Delivery status unavailable.';}
  catch(e){if(pushCurrent(id,t))pushStatus.textContent=String(e?.message||e);}
  finally{if(pushCurrent(id,t)){pushLocked=false;pushControls();}}
 }
 notificationSettings.hidden=!betaPush;advancedBox.hidden=!betaPush;
 node('h3','Timed chore test',notificationSettings);
 node('p','Save a chore time 3–60 minutes ahead. With this device connected and chore reminders enabled, preview alerts and queue your test.',notificationSettings);
 const nsLoad=btn('Load notification settings',notificationSettings,()=>loadNotificationSettings());
 const nsStatus=node('p','',notificationSettings);nsStatus.setAttribute('role','status');
 const nsPanel=node('div',undefined,notificationSettings);nsPanel.hidden=true;
 const choreTestSlot=node('div',undefined,nsPanel);
 const preferencesBox=node('details',undefined,nsPanel);preferencesBox.id='fv593Preferences';
 node('summary','Preferences & quiet hours',preferencesBox);
 const labelCheck=(parent,label)=>{const l=node('label',undefined,parent);l.style.cssText='display:flex;align-items:center;gap:8px';const i=node('input',undefined,l);i.type='checkbox';node('span',label,l);return i;};
 const nsMaster=labelCheck(preferencesBox,'Enable future scheduled reminders (not sending yet)');
 node('h4','Reminder categories',preferencesBox);
 const nsCats={};for(const [k,label] of [['lockdown','Incubator lockdown'],['hatch','Expected hatch · morning'],['vet','Veterinary appointments'],['medications','Vaccinations and medications · recorded times'],['puppy','Puppy milestones · morning'],['chores','Daily chores · scheduled time'],['feed','Low feed inventory · below minimum'],['overdue','Overdue tasks · morning summary'],['personal','Personal appointments · future module'],['bills','Upcoming bills · future module']])nsCats[k]=labelCheck(preferencesBox,label);
 node('h4','Reminder timing · Central time',preferencesBox);
 const nsTiming=grid(preferencesBox);
 const nsLock=field('Lockdown lead (days)', 'input',nsTiming);nsLock.type='number';nsLock.min='1';nsLock.max='7';nsLock.step='1';
 const nsVet1=field('Vet first alert (hours before)','input',nsTiming);nsVet1.type='number';nsVet1.min='1';nsVet1.max='168';nsVet1.step='1';
 const nsVet2=field('Vet second alert (hours before)','input',nsTiming);nsVet2.type='number';nsVet2.min='0';nsVet2.max='24';nsVet2.step='1';
 const nsBills=field('Bill alert (days before)','input',nsTiming);nsBills.type='number';nsBills.min='1';nsBills.max='14';nsBills.step='1';
 const nsMorning=field('Morning alerts','input',nsTiming);nsMorning.type='time';
 const nsQuietStart=field('Quiet hours start','input',nsTiming);nsQuietStart.type='time';
 const nsQuietEnd=field('Quiet hours end','input',nsTiming);nsQuietEnd.type='time';
 const nsSave=btn('Save notification preferences',preferencesBox,()=>saveNotificationSettings());
 const previewBox=node('details',undefined,advancedBox);
 node('summary','📅 Schedule preview · Phase 56.3.3A BETA',previewBox);
 node('p','See the next 30 days of possible alerts from saved settings and current farm and family records. Preview only: nothing is queued or sent.',previewBox);
 const previewLoad=btn('Preview upcoming notifications',previewBox,()=>previewSchedules());
 const previewStatus=node('p','',previewBox);previewStatus.setAttribute('role','status');
 const previewList=node('div',undefined,previewBox);previewList.style.cssText='display:grid;gap:8px;max-height:480px;overflow:auto';
 function clearPreview(){previewList.replaceChildren();previewStatus.textContent='';}
 async function previewSchedules(){
  if(nsBusy||!nsLoaded||!identity)return;const id=identity,t=++nsToken,b=bridge();if(!b)return;
  nsBusy=true;clearPreview();previewStatus.textContent='Calculating alerts from saved records…';nsControls();
  try{
   const {data,error}=await b.api.functions.invoke('fv-schedule-preview',{body:{accountId:b.me.id,farmId:b.ctx.farm_id}});
   if(!nsCurrent(id,t))return;
   if(error||!data||data.schedulerActive!==false||!Array.isArray(data.items)||!Number.isInteger(data.total))throw Error('Preview was not confirmed.');
   previewStatus.textContent=data.total+' possible alerts in the next 30 days · '+(data.masterEnabled?'Future alerts preference is on.':'Future alerts preference is off.')+' Nothing will be sent.';
   const format=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',dateStyle:'medium',timeStyle:'short'});
   for(const a of data.items){
    if(!a||typeof a.sendAt!=='string'||!Number.isFinite(Date.parse(a.sendAt)))continue;
    const r=node('div',undefined,previewList);r.className='card';
    node('strong',String(a.label||'Reminder')+' · '+String(a.subject||'Saved record'),r);
    node('p',format.format(new Date(a.sendAt))+' CT'+(a.quietAdjusted?' · adjusted for quiet hours':'')+(a.category==='vet'?' · '+a.leadHours+' hours before appointment':''),r);
   }
   if(!data.items.length)node('p','No upcoming alerts in the supported categories. Add a dated record or check your saved preferences.',previewList);
   if(data.total>data.items.length)node('p','Showing first '+data.items.length+' alerts.',previewList);
   if(data.notes?.missingTime)node('p',data.notes.missingTime+' vet date(s) need an appointment time.',previewList);
   if(data.notes?.quietSkipped)node('p',data.notes.quietSkipped+' alert(s) skipped because quiet hours would delay them past their due time.',previewList);
   if(data.notes?.invalidTime)node('p',data.notes.invalidTime+' alert(s) have an invalid or skipped local time.',previewList);
   node('p','This preview supports incubation, veterinary appointments, entered medication/vaccination dates and puppy milestones. Chores, feed and overdue summaries are not scheduled yet.',previewList).className='muted';
  }catch(e){if(nsCurrent(id,t)){clearPreview();previewStatus.textContent='Unable to calculate this preview. No notification was sent.';}}
  finally{if(nsCurrent(id,t)){nsBusy=false;nsControls();}}
 }
 const chorePreviewBox=node('div',undefined,choreTestSlot);chorePreviewBox.id='fv591Preview';
 const chorePreviewLoad=btn('Preview chore and overdue alerts',chorePreviewBox,()=>previewChoreSchedules());chorePreviewLoad.id='fv591PreviewLoad';
 const chorePreviewStatus=node('p','',chorePreviewBox);chorePreviewStatus.id='fv591PreviewStatus';chorePreviewStatus.setAttribute('role','status');
 const choreTestBox=node('div',undefined,chorePreviewBox);choreTestBox.id='fv592Test';
 const choreTestSelect=field('Select upcoming chore test','select',choreTestBox);
 const choreTestButton=btn('Queue timed chore test',choreTestBox,()=>queueChoreTest());
 const choreTestCheck=btn('Check chore test status',choreTestBox,()=>pilotRequest('status'));
 const choreTestCancel=btn('Cancel chore test',choreTestBox,()=>pilotJob?.id?pilotRequest('cancel',{id:pilotJob.id}):undefined);
 const choreTestStatus=node('p','',choreTestBox);choreTestStatus.setAttribute('role','status');
 node('p','One private test only. Quiet-hour-adjusted alerts are not eligible.',choreTestBox).className='muted';
 const previewResults=node('details',undefined,chorePreviewBox);node('summary','See full 14-day chore & overdue preview',previewResults);
 const chorePreviewList=node('div',undefined,previewResults);chorePreviewList.id='fv591PreviewList';chorePreviewList.style.cssText='display:grid;gap:6px;max-height:400px;overflow:auto';
 let choreChoices=[];
 const selectedChoreTest=()=>choreChoices.find(x=>x.key===choreTestSelect.value&&Date.parse(x.sendAt)-Date.now()>=180000&&Date.parse(x.sendAt)-Date.now()<=3600000);
 function setChoreChoices(data){
  choreChoices=data?.masterEnabled?data.items.filter(a=>a.category==='chores'&&!a.quietAdjusted&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(a.id)&&Date.parse(a.sendAt)-Date.now()>=180000&&Date.parse(a.sendAt)-Date.now()<=3600000).map(a=>({...a,key:a.id+'|'+a.eventDate})):[];choreTestSelect.replaceChildren();
  options(choreTestSelect,[['',choreChoices.length?'Choose chore occurrence':'No eligible chore in the next hour'],...choreChoices.map(a=>[a.key,a.title+' · '+a.eventTime+' CT'])]);choreTestSelect.value='';
 }
 choreTestSelect.addEventListener('change',()=>nsControls());
 function clearChorePreview(){chorePreviewList.replaceChildren();chorePreviewStatus.textContent='';setChoreChoices(null);}
 async function previewChoreSchedules(){
  if(nsBusy||busy||!nsLoaded||!identity||scope(bridge())!==identity)return;
  const id=identity,t=++nsToken,b=bridge(),sourceToken=token,mt=mutation;
  nsBusy=true;clearChorePreview();chorePreviewStatus.textContent='Reading saved settings and chores…';nsControls();
  const current=()=>nsCurrent(id,t)&&sourceToken===token&&mt===mutation;
  try{
   const auth=await b.api.auth.getUser();if(!current())return;if(auth.error||auth.data?.user?.id!==b.me.id)throw Error('Session could not be verified.');
   const result=await pushInvoke(b.api,{action:'settings',accountId:b.me.id});if(!current())return;if(result.schedulerActive!==false)throw Error('Preview settings were not confirmed.');
   const loaded=[],ids=new Set();
   for(let offset=0;offset<20000;offset+=500){const q=await b.api.from('farm_records').select('id,record_type,payload,created_at').eq('farm_id',b.ctx.farm_id).eq('record_type','hatch').order('id').range(offset,offset+499);if(!current())return;if(q.error||!Array.isArray(q.data))throw q.error||Error('Chore records were not confirmed.');for(const r of q.data){if(!r.id||ids.has(r.id))throw Error('Records changed during scan. Run preview again.');ids.add(r.id);loaded.push(r);}if(q.data.length<500)break;if(offset===19500)throw Error('Reminder scan limit reached.');}
   const data=planChoreAlerts(loaded,result.settings);if(!current())return;setChoreChoices(data);
   chorePreviewStatus.textContent=data.total+' possible alerts in the next 14 days · '+(data.masterEnabled?'Future alerts preference is on.':'Future alerts preference is off.')+' Preview only. Nothing queued or sent.';
   const format=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',dateStyle:'medium',timeStyle:'short'});
   for(const a of data.items){const card=node('div',undefined,chorePreviewList);card.className='card';card.style.cssText='margin:0;min-width:0;overflow-wrap:anywhere';node('strong',a.title+' · '+a.area,card);node('p',format.format(new Date(a.sendAt))+' CT'+(a.quietAdjusted?' · adjusted for quiet hours':''),card);}
   if(data.total>data.items.length)node('p','Showing the first '+data.items.length+' alerts.',chorePreviewList);
   node('p',data.notes.missingTime+' chore(s) without alert times · '+data.notes.quietSkipped+' outside the same-day quiet-hours window · '+data.notes.invalidTime+' invalid local times (daylight saving) · '+data.notes.overdueOccurrences+' existing overdue occurrence(s). Completed chores are excluded.',chorePreviewList).className='muted';
  }catch(e){if(current())chorePreviewStatus.textContent='Unable to preview: '+String(e?.message||e);}
  finally{if(nsCurrent(id,t)){if(!current()){clearChorePreview();chorePreviewStatus.textContent='Farm records refreshed. Run preview again.';}nsBusy=false;nsControls();}}
 }
 const pilotBox=node('details',undefined,advancedBox);
 node('summary','🔔 Scheduled background test · Phase 56.3.3B BETA',pilotBox);
 node('p','Connect your private device in Your device, then request one generic test notification. It is queued on the server for about 2–3 minutes and may arrive while FlockVault is closed. No farm or pet details are sent. This is not automatic reminder delivery.',pilotBox);
 const pilotQueue=btn('Queue scheduled test',pilotBox,()=>queuePilot());
 const pilotCheck=btn('Check scheduled test status',pilotBox,()=>pilotRequest('status'));
 const pilotCancel=btn('Cancel scheduled test',pilotBox,()=>pilotJob?.id?pilotRequest('cancel',{id:pilotJob.id}):undefined);
 const pilotStatus=node('p','',pilotBox);pilotStatus.setAttribute('role','status');
 let pilotJob=null;
 function pilotMessage(message){pilotStatus.textContent=message;choreTestStatus.textContent=message;}
 function clearPilot(){pilotJob=null;pilotMessage('');}
 function pilotWorkerReady(worker,chore=false){
  if(typeof worker?.postMessage!=='function'||typeof root.MessageChannel!=='function')return Promise.resolve(false);
  return new Promise(resolve=>{
   const channel=new root.MessageChannel();let done=false;
   const finish=ok=>{if(done)return;done=true;root.clearTimeout(timer);channel.port1.close();resolve(ok);};
   const timer=root.setTimeout(()=>finish(false),1800);
   channel.port1.onmessage=e=>finish(e.data?.type===(chore?'fv592-ready':'fv5633b-ready'));
   try{worker.postMessage({type:chore?'fv592-check-ready':'fv5633b-check-ready'},[channel.port2]);}catch{finish(false);}
  });
 }
 async function pilotRequest(action,extra={}){
  if(nsBusy||!nsLoaded||!identity||!betaPush)return;
  const id=identity,t=++nsToken,b=bridge();if(!b)return;
  nsBusy=true;pilotMessage('Checking scheduled test…');nsControls();
  try{
   const payload={action,accountId:b.me.id,farmId:b.ctx.farm_id,...extra};
   if(action==='queue'||action==='queue-chore'){
    if(notificationCapability(root)!=='granted')throw Error('Enable notifications first.');
    const expected=betaPushScope(root),reg=await root.navigator.serviceWorker.getRegistration(expected);
    if(!nsCurrent(id,t))return;
    if(!reg?.active||reg.scope!==expected)throw Error('Reload BETA to prepare this device.');
    const ready=await pilotWorkerReady(reg.active,action==='queue-chore');
    if(!nsCurrent(id,t))return;
    if(!ready)throw Error('The scheduled-test update has not loaded on this device. Refresh BETA and try again.');
    const sub=await reg.pushManager.getSubscription();
    if(!nsCurrent(id,t))return;
    if(!sub)throw Error('Prepare and connect this device below first.');
    if(notificationCapability(root)!=='granted')throw Error('Notification permission changed.');
    payload.subscription=sub.toJSON();
   }
   if(!nsCurrent(id,t))return;
   const {data,error}=await b.api.functions.invoke('fv-scheduled-pilot',{body:payload});
   if(!nsCurrent(id,t))return;
   if(error){let msg='Test not confirmed. Check status before retrying.';try{const d=await error.context?.json();if(typeof d?.error==='string')msg=d.error;}catch{}throw Error(msg);}
   if(!data||!Object.prototype.hasOwnProperty.call(data,'job'))throw Error('Test status not confirmed.');
   pilotJob=data.job;
   if(!pilotJob)pilotMessage('No scheduled test in this signed-in session.');
   else{
    const labels={pending:'Scheduled on server. Close BETA now and check notifications in about 2–3 minutes.',offered:'Server started dispatch. Check your notification tray.',sending:'Delivery attempt in progress.',accepted:'Push provider accepted the test. Check your notification tray for actual receipt.',canceled:'Scheduled test canceled.',expired:'Scheduled test expired. No receipt confirmed.',failed:'Scheduled test could not be delivered.',uncertain:'Delivery not confirmed; there is no automatic retry.'};
    let message=(pilotJob.chore_test?'Timed chore test · ':'')+(pilotJob.chore_test&&pilotJob.state==='pending'?'Scheduled on server. Close BETA without signing out and wait until the saved time (allow up to two minutes).':labels[pilotJob.state]||'Unknown test status.');
    if(pilotJob.state==='pending'&&pilotJob.due_at)message+=' Earliest attempt: '+new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hour:'numeric',minute:'2-digit'}).format(new Date(pilotJob.due_at))+' CT.';pilotMessage(message);
   }
  }catch(e){if(nsCurrent(id,t))pilotMessage('Not confirmed: '+String(e?.message||e));}
  finally{if(nsCurrent(id,t)){nsBusy=false;nsControls();}}
 }
 function queuePilot(){
  if(nsBusy||!nsLoaded||!root.confirm('Send ONE generic scheduled test to this private device while BETA is closed?'))return;
  return pilotRequest('queue',{id:root.crypto.randomUUID(),consent:true});
 }
 function queueChoreTest(){
  const a=selectedChoreTest();if(nsBusy||busy||!nsLoaded||!a||!root.confirm('Queue ONE private timed chore notification for '+a.eventDate+' '+a.eventTime+' Central time? No farm details will be sent.'))return;
  return pilotRequest('queue-chore',{id:root.crypto.randomUUID(),consent:true,choreId:a.id,eventDate:a.eventDate,sendAt:a.sendAt});
 }
 const vetBox=node('details',undefined,advancedBox);
 node('summary','🐾 Vet alert rehearsal · Phase 56.3.4A BETA',vetBox);
 node('p','Rehearse the next saved timed pet vet alert. The server checks your appointment and notification preferences again in about 2–3 minutes. This is a dry run: no phone notification will be sent, and no appointments or preferences will be changed.',vetBox);
 const vetQueue=btn('Start vet alert rehearsal',vetBox,()=>{if(!nsLoaded||nsBusy||!root.confirm('Rehearse the next saved veterinary alert? No phone notification will be sent.'))return;return vetRequest('queue',{consent:true});});
 const vetCheck=btn('Check vet rehearsal status',vetBox,()=>vetRequest('status'));
 const vetCancel=btn('Cancel vet rehearsal',vetBox,()=>vetJob?.id?vetRequest('cancel',{id:vetJob.id}):undefined);
 const vetStatus=node('p','',vetBox);vetStatus.setAttribute('role','status');
 let vetJob=null;
 function clearVet(){vetJob=null;vetStatus.textContent='';}
 const vetTime=x=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(x))+' CT';
 async function vetRequest(action,extra={}){
  if(nsBusy||!nsLoaded||!identity||!betaPush)return;
  const id=identity,t=++nsToken,b=bridge();if(!b)return;
  nsBusy=true;vetStatus.textContent='Checking vet rehearsal…';nsControls();
  try{
   const {data,error}=await b.api.functions.invoke('fv-vet-rehearsal',{body:{action,accountId:b.me.id,farmId:b.ctx.farm_id,...extra}});
   if(!nsCurrent(id,t))return;
   if(error){let msg='Rehearsal not confirmed. Check status before retrying.';try{const d=await error.context?.json();if(typeof d?.error==='string')msg=d.error;}catch{}throw Error(msg);}
   if(!data||!Object.prototype.hasOwnProperty.call(data,'job'))throw Error('Rehearsal status not confirmed.');
   vetJob=data.job;
   if(!vetJob){vetStatus.textContent='No vet rehearsal in this signed-in session.';return;}
   const labels={pending:'Rehearsal queued. Close BETA without signing out, wait 2–3 minutes, then check its status.',verified:'PASS: The server rechecked your appointment and preferences. The planned alert is still valid.',changed:'SAFE STOP: Your appointment or preferences changed, or the appointment passed. Start a new rehearsal if needed.',canceled:'Rehearsal canceled.',expired:'Rehearsal expired before the server checked it.'};
   vetStatus.textContent=(labels[vetJob.state]||'Unknown rehearsal status.')+' No phone notification sent.';
   if(vetJob.appointment_at&&vetJob.planned_send_at)vetStatus.textContent+=' Appointment: '+vetTime(vetJob.appointment_at)+' · planned alert: '+vetTime(vetJob.planned_send_at)+'.';
  }catch(e){if(nsCurrent(id,t))vetStatus.textContent='Not confirmed: '+String(e?.message||e);}
  finally{if(nsCurrent(id,t)){nsBusy=false;nsControls();}}
 }
 node('h4','Connected devices',enrollmentSlot);
 node('p','Connect a private device once for background alerts. Remove it before sharing it or switching accounts.',enrollmentSlot).className='muted';
 const nsList=node('div',undefined,enrollmentSlot);
 const nsDeviceName=field('Device name','input',enrollmentSlot);nsDeviceName.maxLength=60;nsDeviceName.placeholder='e.g. My Motorola or Work computer';
 const nsPrepare=btn('Prepare this device',enrollmentSlot,()=>prepareEnrollment());
 const nsEnroll=btn('Connect this device',enrollmentSlot,()=>connectEnrollment());
 let nsLoaded=false,nsBusy=false,nsPrepared=null,nsToken=0,nsRows=[],nsButtons=[];
 function nsControls(){
  const visible=betaPush&&!!identity, ready=visible&&nsLoaded&&!nsBusy;
  vetQueue.disabled=!ready||vetJob?.state==='pending';vetCheck.disabled=!ready;vetCancel.disabled=!ready||vetJob?.state!=='pending';nsLoad.disabled=!visible||nsBusy;nsSave.disabled=!ready;previewLoad.disabled=!ready;chorePreviewLoad.disabled=!ready||busy;nsPanel.hidden=!nsLoaded;enrollmentSlot.hidden=!nsLoaded||!betaPush;
  const allowed=ready&&notificationCapability(root)==='granted';
  nsPrepare.disabled=!allowed;nsEnroll.disabled=!allowed||!nsPrepared;pilotQueue.disabled=!allowed||!nsRows.length||['pending','offered','sending'].includes(pilotJob?.state);pilotCheck.disabled=!ready;pilotCancel.disabled=!ready||!pilotJob||!['pending','offered'].includes(pilotJob.state);
  choreTestSelect.disabled=!ready||busy;choreTestButton.disabled=!allowed||busy||!nsRows.length||!selectedChoreTest()||['pending','offered','sending'].includes(pilotJob?.state);choreTestCheck.disabled=!ready;choreTestCancel.disabled=!ready||!pilotJob||!['pending','offered'].includes(pilotJob.state);
  for(const e of [nsMaster,...Object.values(nsCats),nsLock,nsVet1,nsVet2,nsBills,nsMorning,nsQuietStart,nsQuietEnd,nsDeviceName])e.disabled=!ready;
  for(const e of nsButtons)e.disabled=!ready;
 }
 function nsCurrent(id,t){return !!id&&t===nsToken&&identity===id&&scope(bridge())===id;}
 function resetNotificationSettings(){clearVet();clearPilot();clearPreview();clearChorePreview();nsToken++;nsLoaded=false;nsBusy=false;nsPrepared=null;nsRows=[];nsButtons=[];nsList.replaceChildren();nsStatus.textContent='';nsDeviceName.value='';nsPanel.hidden=true;enrollmentSlot.hidden=true;preferencesBox.open=false;advancedBox.open=false;}
 function nsApply(result,applyPrefs=true){
  const s=result.settings;
  if(!s||typeof s.enabled!=='boolean'||!s.categories||!Array.isArray(result.devices)||result.schedulerActive!==false)throw Error('Notification settings were not confirmed.');
  if(applyPrefs){
   if(notificationPage&&!nsLoaded&&(!s.enabled||s.categories.chores!==true))preferencesBox.open=true;
   nsMaster.checked=s.enabled;for(const [k,el] of Object.entries(nsCats))el.checked=s.categories[k]===true;
   nsLock.value=String(s.lockdownDays);nsVet1.value=String(s.vetHoursFirst);nsVet2.value=String(s.vetHoursSecond);nsBills.value=String(s.billsDays);
   nsMorning.value=s.morning;nsQuietStart.value=s.quietStart;nsQuietEnd.value=s.quietEnd;
  }
  nsLoaded=true;nsRows=result.devices;nsList.replaceChildren();nsButtons=[];
  if(!nsRows.length)node('p','No devices connected yet.',nsList);
  for(const d of nsRows){
   const row=node('div',undefined,nsList);row.style.cssText='display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px;border-bottom:1px solid #ccd8ca';
   node('strong',String(d.label||'Connected device'),row);
   nsButtons.push(btn('Remove device',row,()=>removeEnrollment(d.id,d.label)));
  }
  nsControls();
 }
 async function nsAction(action,message,success,applyPrefs=true){
  if(nsBusy||!betaPush||!identity)return;
  const id=identity,t=++nsToken,b=bridge();if(!b)return;
  nsBusy=true;nsStatus.textContent=message;nsControls();
  try{const result=await action(b,()=>nsCurrent(id,t));if(nsCurrent(id,t)){nsApply(result,applyPrefs);nsStatus.textContent=success;}}
  catch(e){if(nsCurrent(id,t))nsStatus.textContent='Not confirmed: '+String(e?.message||e);}
  finally{if(nsCurrent(id,t)){nsBusy=false;nsControls();}}
 }
 async function loadNotificationSettings(){
  clearPreview();clearChorePreview();nsPrepared=null;
  await nsAction(b=>pushInvoke(b.api,{action:'settings',accountId:b.me.id}),'Loading your notification settings…','Settings loaded. Automatic reminders are not active.');
 }
 async function saveNotificationSettings(){
  if(!nsLoaded)return;clearPreview();clearChorePreview();
  const settings={enabled:nsMaster.checked===true,categories:Object.fromEntries(Object.entries(nsCats).map(([k,v])=>[k,v.checked===true])),lockdownDays:Number(nsLock.value),vetHoursFirst:Number(nsVet1.value),vetHoursSecond:Number(nsVet2.value),billsDays:Number(nsBills.value),morning:nsMorning.value,quietStart:nsQuietStart.value,quietEnd:nsQuietEnd.value,timezone:'America/Chicago'};
  await nsAction(b=>pushInvoke(b.api,{action:'save-settings',accountId:b.me.id,settings}),'Saving your notification preferences…','Preferences saved privately. Automatic reminders are not active.');
 }
 async function prepareEnrollment(){
  if(nsBusy||!nsLoaded||!betaPush||!identity)return;
  const id=identity,t=++nsToken,b=bridge();if(!b)return;
  nsBusy=true;nsPrepared=null;nsStatus.textContent='Preparing this device…';nsControls();
  try{const prepared=await prepareBackgroundPush(root,b.api,()=>nsCurrent(id,t));if(nsCurrent(id,t)){nsPrepared=prepared;nsStatus.textContent='Device ready. Enter a name and tap Connect this device.';}}
  catch(e){if(nsCurrent(id,t))nsStatus.textContent=String(e?.message||e);}
  finally{if(nsCurrent(id,t)){nsBusy=false;nsControls();}}
 }
 async function connectEnrollment(){
  if(!nsPrepared||!nsLoaded)return;
  const prepared=nsPrepared,label=nsDeviceName.value;nsPrepared=null;
  await nsAction((b,current)=>enrollBackgroundDevice(root,b.api,prepared,b.me.id,label,current),'Connecting this device…','Device connected. Automatic reminders are not active.',false);
 }
 async function removeEnrollment(deviceId,label){
  if(!nsLoaded||nsBusy||!root.confirm('Remove '+String(label||'this device')+' from future notifications?'))return;
  await nsAction(b=>pushInvoke(b.api,{action:'remove-device',accountId:b.me.id,deviceId}),'Removing the device…','Device removed from notification enrollment.',false);
 }

 const dailyBox=node('details');dailyBox.open=true;dailyBox.className='card';node('summary','📋 Daily Farm Checklist',dailyBox);
 const dailyStatus=node('p','Loading checklist…',dailyBox);dailyStatus.setAttribute('role','status');
 const progress=node('progress',undefined,dailyBox);progress.max=1;progress.value=0;progress.style.cssText='width:100%;height:18px';progress.setAttribute('aria-label','Today chore completion');
 const dailyControls=grid(dailyBox),routineFilter=field('Show routine','select',dailyControls);options(routineFilter,[['all','All routines'],['morning','Morning'],['evening','Evening'],['anytime','Anytime']]);routineFilter.value='all';routineFilter.addEventListener('change',()=>drawChecklist());
 const completedLabel=node('label','Show completed chores',dailyControls),completedToggle=node('input',undefined,completedLabel);completedToggle.type='checkbox';completedToggle.checked=false;completedToggle.addEventListener('change',()=>drawChecklist());
 const checklist=node('div',undefined,dailyBox);checklist.style.cssText='display:grid;gap:8px;max-height:560px;overflow:auto';
 const historyBox=node('details',undefined,dailyBox);node('summary','Last 7 days · completion history',historyBox);const historyList=node('div',undefined,historyBox);
 node('p','Chores without an assigned routine appear under Anytime. Pen groups use the area saved on each chore. History shows recorded completions by scheduled date.',dailyBox).className='muted';
 const timeBox=notifyCard(timeSlot);timeBox.id='fv591Times';
 node('h3','Chore alert times · Central time',timeBox);
 const timeRefresh=btn('Refresh chores',timeBox,()=>refresh());
 node('p','Optional exact Central-time alert times for saved farm chores. Leave blank for no timed alert. This does not change the checklist or send notifications.',timeBox);
 const timeStatus=node('p','',timeBox);timeStatus.id='fv591TimeStatus';
 const timeMessage=node('p','',timeBox);timeMessage.setAttribute('role','status');
 const timeList=node('div',undefined,timeBox);timeList.id='fv591TimeList';timeList.style.cssText='display:grid;gap:8px;max-height:500px;overflow:auto';
 function drawChoreTimes(){
  timeList.replaceChildren();if(!rows||scope(bridge())!==identity){timeStatus.textContent='Refresh reminders to load chores.';return;}
  const data=timedChoreRows(rows),manager=bridge()?.manager===true;
  timeStatus.textContent=data.length+' saved chore(s) · '+data.filter(x=>x.time).length+' with alert times.'+(manager?'':' Only farm managers can edit alert times.');
  for(const x of data){const card=node('div',undefined,timeList);card.className='card';card.style.cssText='margin:0;min-width:0;overflow-wrap:anywhere';card.setAttribute('data-fv591-chore',x.id);node('strong',x.title+' · '+x.area,card);
   if(!manager){node('p',x.time?x.time+' CT':'No timed alert',card);continue;}
   const input=field('Alert time (Central)','input',card);input.type='time';input.value=x.time;input.disabled=busy;
   const saveTime=btn('Save alert time',card,()=>{const value=input.value;mutate(key=>assignChoreAlertTime(bridge,key,x.id,value,x.record.payload),()=>{},timeMessage);}); 
   const update=()=>{saveTime.disabled=busy||input.value===x.time||(input.value!==''&&!reminderClock(input.value));};input.addEventListener('change',update);input.addEventListener('input',update);update();
  }
 }
 const tabs=node('div');tabs.style.cssText='display:flex;flex-wrap:wrap;gap:6px;margin:12px 0';tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Reminder filters');
 const tabButtons={};for(const [k,label] of [['all','All'],['today','Today'],['upcoming','Upcoming'],['overdue','Overdue']])tabButtons[k]=btn(label,tabs,()=>{view=k;savePrefs();draw();});
 const status=node('p','');status.setAttribute('role','status');
 const list=node('div');list.className='fv611-reminder-list';list.style.cssText='max-height:520px;overflow:auto;display:grid;gap:8px';
 // Keep the saved reminder results above the checklist; do not hide alerts in a disclosure.
 if(typeof dailyBox.before==='function'){const heading=doc.createElement('h4');heading.textContent='Due & upcoming reminders';heading.className='fv611-reminder-heading';dailyBox.before(heading,tabs,status,list);}

 const notice=node('p','Preferences are saved on this device per farm and account. Recurring chores show the past 14 days. Brooder review is for hatch groups only. Backup reminders do not verify backups. Automatic reminder notifications are not enabled.');notice.className='muted';
 const anchor=target.querySelector('h2');if(anchor)anchor.after(section);else target.prepend(section);
 let identity='',token=0,rows=null,loadedAt=0,wasVisible=false,wasNotificationsVisible=false,view='all',busy=false,mutation=0,pendingCreate=null,notifyToken=0,notifyBusy=false,previousPermission='';
 function bridge(){const b=root.__fvBreedingResultsBridge?.();return b?.api&&b?.ctx?.farm_id&&b?.me?.id?b:null;}
 function drawNotificationState(){
  const p=notificationCapability(root);previousPermission=p;
  const labels={default:'Permission: Not enabled',granted:'Permission: Allowed on this device',denied:'Permission: Blocked. Change it in browser or device notification settings.',unavailable:'Notifications unavailable on this browser/device.'};
  notifyState.textContent=labels[p];
  allowNotify.disabled=notifyBusy||p!=='default'||!identity;
  sendNotify.disabled=notifyBusy||p!=='granted'||!identity;pushControls();nsControls();
 }
 function notifyCurrent(id,t){return t===notifyToken&&!!id&&id===identity&&scope(bridge())===id;}
 async function enableNotifications(){
  const id=identity;if(notifyBusy||!id||scope(bridge())!==id)return;
  const t=++notifyToken;notifyBusy=true;notifyMessage.textContent='Waiting for device permission…';drawNotificationState();
  try{const result=await requestDevicePermission(root);if(notifyCurrent(id,t))notifyMessage.textContent=result==='granted'?'Permission granted. Select Send test notification.':result==='denied'?'Permission was blocked. No notifications will be sent.':'Permission was not granted.';}
  catch(e){if(notifyCurrent(id,t))notifyMessage.textContent=String(e?.message||e);}
  finally{if(notifyCurrent(id,t)){notifyBusy=false;drawNotificationState();}}
 }
 async function testNotification(){
  const id=identity;if(notifyBusy||!id||scope(bridge())!==id)return;
  const t=++notifyToken;notifyBusy=true;notifyMessage.textContent='Sending test…';drawNotificationState();
  try{const result=await showTestNotification(root,()=>notifyCurrent(id,t));if(notifyCurrent(id,t))notifyMessage.textContent=result;}
  catch(e){if(notifyCurrent(id,t))notifyMessage.textContent='Test not confirmed: '+String(e?.message||e);}
  finally{if(notifyCurrent(id,t)){notifyBusy=false;drawNotificationState();}}
 }
 const prefKey=()=> 'flockvault.528.'+String(root.location?.pathname||'')+'.'+identity;
 function loadPrefs(){let p;try{p=JSON.parse(root.localStorage.getItem(prefKey()));}catch{}p=prefs(p);pick.value=String(p.horizon);limit.value=String(p.threshold);age.value=p.reviewDays===null?'':String(p.reviewDays);view=p.view;}
 function savePrefs(){if(!identity||scope(bridge())!==identity)return;try{root.localStorage.setItem(prefKey(),JSON.stringify(prefs({horizon:pick.value,threshold:limit.value,reviewDays:age.value,view})));}catch{}}
 function resetForm(){title.value='';area.value='';date.value=localDay();category.value='custom';repeat.value='once';routine.value='anytime';pendingCreate=null;}
 function clear(msg){token++;rows=null;loadedAt=0;timeList.replaceChildren();timeStatus.textContent=msg;clearChorePreview();list.replaceChildren();checklist.replaceChildren();historyList.replaceChildren();dailyStatus.textContent=msg;progress.max=1;progress.value=0;status.textContent=msg;for(const [k,e] of Object.entries(tabButtons)){e.textContent=k[0].toUpperCase()+k.slice(1);e.setAttribute('aria-pressed',String(k===view));e.className=k===view?'':'secondary';}button.disabled=busy;}
 function navigate(panel){if(scope(bridge())!==identity)return;if(typeof root.fv46Navigate==='function'&&doc.getElementById(panel))root.fv46Navigate(panel);else{const n=doc.querySelector('[data-fvjump="'+panel+'"]');if(n)n.click();else actionStatus.textContent='Open this section from the farm menu.';}}
 function related(a){if(['Lockdown','Expected hatch'].includes(a.kind))return ['fv461Panel','Incubators'];if(a.kind==='Brooder review')return ['groupBrooderPanel','Group graduation'];if(a.breedingHub)return ['fv571Panel','Breeding Hub'];if(a.kind==='Breeding review')return ['fvBreedingPanel','Breeding plans'];if(a.kind==='Backup reminder')return ['fvBackupPanel','Backup'];if(a.kind==='Maintenance')return ['fvMaintenancePanel','Maintenance'];if(a.kind.startsWith('Feed'))return ['fvInventoryPanel','Supplies & feed'];return null;}
 function choreFor(a){return rows?.find(r=>r.record_type==='hatch'&&(r.payload?.fv_chore_definition===true||r.payload?.fv431_task===true)&&r.id+':'+a.date===a.id);}
 function drawChecklist(){
  checklist.replaceChildren();historyList.replaceChildren();if(!rows||scope(bridge())!==identity){dailyStatus.textContent='Refresh to load today’s checklist.';progress.max=1;progress.value=0;return;}
  const data=checklistData(rows,localDay());progress.max=Math.max(1,data.total);progress.value=data.completed;
  const left=data.total-data.completed;dailyStatus.textContent=data.total?data.completed+' of '+data.total+' completed today · '+left+' remaining · '+Math.round(100*data.completed/data.total)+'%':'No chores scheduled today.';
  const shown=data.items.filter(x=>(routineFilter.value==='all'||x.routine===routineFilter.value)&&(completedToggle.checked||!x.done));
  if(!shown.length)node('p',data.total&&left===0?'All scheduled chores completed!':'No chores in this view.',checklist);
  let last=null,group;
  for(const x of shown.slice(0,120)){if(last!==x.area){last=x.area;group=node('div',undefined,checklist);group.className='card';group.style.cssText='margin:0;min-width:0;overflow-wrap:anywhere';node('h4',x.area,group);}
   const row=node('div',undefined,group);row.style.cssText='border-top:1px solid #c6d2c0;padding:9px 0';
   node('strong',(x.done?'✓ ':'')+x.title,row);node('p',routineLabels[x.routine]+(x.done?' · Completed':' · Unfinished'),row);
   if(bridge()?.manager===true){const controls=node('div',undefined,row);controls.style.cssText='display:flex;flex-wrap:wrap;align-items:end;gap:8px';
    if(!x.done){const e=btn('Complete chore',controls,()=>finish(x.record,x));e.disabled=busy;}
    const select=field('Assign routine','select',controls);options(select,[['anytime','Anytime'],['morning','Morning'],['evening','Evening']]);select.value=x.routine;select.disabled=busy;
    const change=btn('Save routine',controls,()=>{const chosen=select.value;if(chosen===x.routine||!root.confirm('Assign '+x.title+' to '+routineLabels[chosen]+' for its future occurrences as well?'))return;mutate(key=>assignRoutine(bridge,key,x.id,chosen,x.record.payload),()=>{});});change.disabled=true;select.addEventListener('change',()=>{change.disabled=busy||select.value===x.routine;});
   }
  }
  if(shown.length>120)node('p','Showing first 120 chores. Choose a routine to narrow the list.',checklist);
  for(const d of data.history){const e=node('div',undefined,historyList);e.style.cssText='border-top:1px solid #c6d2c0;padding:6px 0';node('strong',d.date+' · '+d.completed.length+' completed',e);for(const x of d.completed.slice(0,12))node('p',x.title+' · '+x.area,e);if(d.completed.length>12)node('p','And '+(d.completed.length-12)+' more. See chore history for details.',e);}
 }
 function draw(){if(scope(bridge())!==identity){clear('Farm changed. Refresh reminders.');return;}if(!rows)return;drawChecklist();drawChoreTimes();list.replaceChildren();let alerts;
  try{if(limit.value.trim()==='')throw Error('Enter a feed threshold.');alerts=calculate(rows,localDay(),Number(pick.value),Number(limit.value),age.value.trim()===''?null:Number(age.value),true);}catch(e){status.textContent=e.message;return;}
  for(const [k,e] of Object.entries(tabButtons)){e.textContent=k[0].toUpperCase()+k.slice(1)+' ('+viewAlerts(alerts,k).length+')';e.setAttribute('aria-pressed',String(k===view));e.className=k===view?'':'secondary';}
  const shown=viewAlerts(alerts,view);status.textContent=shown.length+' of '+alerts.length+' reminders · refreshed '+new Date(loadedAt).toLocaleTimeString();
  if(!shown.length)node('p','No reminders in this view.',list);
  for(const a of shown.slice(0,120)){const card=node('div',undefined,list);card.className='card';card.style.cssText='margin:0;min-width:0;overflow-wrap:anywhere;border-left:4px solid '+(a.days<0?'#a94b3d':a.days===0?'#b88831':'#46714d');node('strong',a.kind+' · '+a.title,card);node('p',a.date+' · '+(a.days<0?Math.abs(a.days)+' day(s) overdue':a.days===0?'Today':'In '+a.days+' day(s)')+' · '+a.detail,card);
   const links=node('div',undefined,card);links.style.cssText='display:flex;flex-wrap:wrap;gap:6px';
   const chore=choreFor(a),rel=related(a);if(chore&&a.days<=0&&bridge()?.manager===true){const e=btn('✓ Complete',links,()=>finish(chore,a));e.disabled=busy;}
   if(chore){const legacy=chore.payload.fv431_task===true;btn(legacy?'Open task manager':'Open chores',links,()=>{navigate(legacy?'fvCommandPanel':'fvChoresPanel');if(legacy)doc.getElementById('fv431Panel')?.scrollIntoView?.({block:'start'});});}
   if(rel)btn('Open '+rel[1],links,()=>navigate(rel[0]));
  }
  if(shown.length>120)node('p','Showing first 120 reminders. Shorten look-ahead to narrow the list.',list);
 }
 async function refresh(){const b=bridge(),id=scope(b);if(!id||id!==identity||busy)return;clear('Loading saved reminders…');const t=token;button.disabled=true;timeRefresh.disabled=true;
  try{const auth=await b.api.auth.getUser();if(auth.error||auth.data?.user?.id!==b.me.id)throw Error('Session could not be verified. Sign in again.');
   const loaded=[];for(let offset=0;offset<20000;offset+=500){if(t!==token||scope(bridge())!==id)return;const q=await b.api.from('farm_records').select('id,record_type,payload,created_at').eq('farm_id',b.ctx.farm_id).in('record_type',['hatch','health','chore','feed','bird','pen']).order('id').range(offset,offset+499);if(q.error)throw q.error;loaded.push(...(q.data||[]));if((q.data||[]).length<500)break;if(offset===19500)throw Error('Reminder scan limit reached.');}
   if(t!==token||scope(bridge())!==id)return;rows=loaded;loadedAt=Date.now();draw();
  }catch(e){if(t===token&&scope(bridge())===id){rows=null;list.replaceChildren();checklist.replaceChildren();historyList.replaceChildren();dailyStatus.textContent='Unable to load checklist.';progress.max=1;progress.value=0;status.textContent='Unable to load reminders: '+String(e?.message||e);}}finally{if(t===token){button.disabled=busy;timeRefresh.disabled=busy;}}}
 function controls(){save.disabled=busy;button.disabled=busy;timeRefresh.disabled=busy;for(const e of [title,area,date,category,repeat,routine])e.disabled=busy;draw();}
 async function mutate(action,success,messageEl=actionStatus){if(busy||!identity||scope(bridge())!==identity||bridge()?.manager!==true)return;const id=identity,t=++mutation;busy=true;messageEl.textContent='Saving…';controls();nsControls();
  try{const message=await action(id);if(t!==mutation||scope(bridge())!==id)return;success();messageEl.textContent=message;}
  catch(e){if(t===mutation&&scope(bridge())===id)messageEl.textContent='Not confirmed: '+String(e?.message||e);}
  finally{if(t===mutation&&scope(bridge())===id){busy=false;controls();nsControls();await refresh();}}
 }
 function create(){let p;try{p=reminderPayload(category.value,title.value,area.value,date.value,repeat.value,routine.value);const signature=JSON.stringify(p);if(!pendingCreate||pendingCreate.signature!==signature)pendingCreate={signature,id:root.crypto.randomUUID()};}catch(e){actionStatus.textContent=e.message;return;}const id=pendingCreate.id;mutate(key=>saveReminder(bridge,key,p,id),()=>{resetForm();addBox.open=false;});}
 async function uuidFor(input){const b=new Uint8Array(await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(input)));b[6]=(b[6]&15)|128;b[8]=(b[8]&63)|128;const h=Array.from(b.slice(0,16),x=>x.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);}
 function finish(chore,a){if(busy||!root.confirm('Mark '+a.title+' complete for '+a.date+'?'))return;mutate(key=>completeChore(bridge,key,chore.id,a.date,uuidFor,localDay(),chore.payload.fv431_task===true),()=>{});}
 for(const e of [pick,limit,age])e.addEventListener('change',()=>{savePrefs();draw();});
 let lastManager=null;
 function sync(){const b=bridge(),id=scope(b),manager=b?.manager===true;if(id!==identity){reminderSettings.open=false;dailyBox.open=true;identity=id;mutation++;notifyToken++;notifyBusy=false;notifyMessage.textContent='';pushToken++;pushLocked=false;pushPrepared=null;pushStatus.textContent='';resetNotificationSettings();drawNotificationState();busy=false;resetForm();routineFilter.value='all';completedToggle.checked=false;historyBox.open=false;loadPrefs();actionStatus.textContent='';timeMessage.textContent='';clear(id?'Refresh reminders to load your farm.':'');wasVisible=false;wasNotificationsVisible=false;controls();}
  if(manager!==lastManager){lastManager=manager;addBox.hidden=!manager;draw();}
  if(notificationCapability(root)!==previousPermission)drawNotificationState();section.hidden=!id;if(notificationPage)notificationPage.hidden=!id;
  const visible=!!id&&target.getClientRects().length>0,notificationVisible=!!id&&!!notificationPage&&notificationPage.getClientRects().length>0;
  if(((visible&&!wasVisible)||(notificationVisible&&!wasNotificationsVisible))&&!button.disabled)refresh();
  if(notificationVisible&&!wasNotificationsVisible&&betaPush&&!nsLoaded&&!nsBusy)loadNotificationSettings();
  wasVisible=visible;wasNotificationsVisible=notificationVisible;
 }
 root.setInterval(sync,600);sync();
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(typeof window==='undefined'?globalThis:window);
