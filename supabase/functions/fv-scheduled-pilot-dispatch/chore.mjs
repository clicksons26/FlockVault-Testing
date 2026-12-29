const DAY=86400000;
const iso=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const shift=(x,n)=>iso(x)&&Number.isInteger(n)?new Date(Date.parse(x+'T00:00:00Z')+n*DAY).toISOString().slice(0,10):'';
const diff=(a,b)=>Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/DAY);
const good=p=>p&&!p._fv_trashed_at&&!p.voided&&!p.is_test&&!p.test_mode&&!p.test_record&&!p.practice&&!p.is_practice&&!p.fv431_practice&&!p.fv436_practice&&!p.fv426_practice&&!p.fv427_practice;
const name=(v,f)=>String(v||f).slice(0,160);
const breedText=v=>String(v??'').trim(),breedLow=v=>breedText(v).toLowerCase();
const breedFlag=v=>v===true||breedLow(v)==='true';
const routineOf=p=>['morning','evening','anytime'].includes(p?.fv529_routine)?p.fv529_routine:'anytime';
function dueOn(p,date){return good(p)&&p.fv_chore_definition===true&&iso(date)&&iso(p.start_date)&&date>=p.start_date&&(p.frequency==='daily'||(p.frequency==='once'&&date===p.start_date)||(p.frequency==='weekly'&&new Date(date+'T00:00:00Z').getUTCDay()===Number(p.weekday)));}

function taskDueOn(p,date){
 if(!good(p)||p.fv431_task!==true||!iso(date)||!iso(p.fv431_start)||date<p.fv431_start)return false;
 const n=diff(date,p.fv431_start),freq=p.fv431_repeat,dt=new Date(date+'T00:00:00Z'),base=new Date(p.fv431_start+'T00:00:00Z');
 return freq==='once'?n===0:freq==='daily'?true:freq==='weekly'?n%7===0:freq==='monthly'?dt.getUTCDate()===Math.min(base.getUTCDate(),new Date(Date.UTC(dt.getUTCFullYear(),dt.getUTCMonth()+1,0)).getUTCDate()):false;
}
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


// Server-authoritative, one explicitly selected occurrence. No quiet-hour deferral in this pilot.
export function choreTestCandidate(rows,settings,id,day,sendAt,now=Date.now(),dispatch=false){
 const due=Date.parse(sendAt);
 if(!Number.isFinite(due)||new Date(due).toISOString()!==sendAt||!iso(day)||!settings||settings.enabled!==true||settings.categories?.chores!==true) return null;
 const delta=due-now;
 if(dispatch?(delta>0||delta<=-120000):(delta<180000||delta>3600000))return null;
 const plan=planChoreAlerts(rows,{...settings,categories:{...settings.categories,overdue:false}},dispatch?due-1:now,2);
 return plan.items.find(a=>a.category==='chores'&&a.id===id&&a.eventDate===day&&a.sendAt===sendAt&&!a.quietAdjusted)||null;
}
export async function readChoreTestRows(client,farm,id,day){
 const base=()=>client.from('farm_records').select('id,record_type,payload,created_at').eq('farm_id',farm).eq('record_type','hatch');
 const chosen=await base().eq('id',id).maybeSingle();if(chosen.error)throw Error('Chore lookup failed');if(!chosen.data)return [];
 const rows=[chosen.data];
 for(const filter of [{fv_chore_completion:true,chore_id:id,completed_date:day},{fv431_completion:true,fv431_task_id:id,fv431_occurrence:day}]){
  for(let start=0;start<5000;start+=500){const q=await base().contains('payload',filter).order('id').range(start,start+499);if(q.error||!Array.isArray(q.data))throw Error('Completion check failed');rows.push(...q.data);if(q.data.length<500)break;if(start===4500)throw Error('Completion scan limit');}
 }
 return rows;
}
export async function fingerprint(endpoint,p256dh,auth){
 const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
 return hash(await hash(endpoint)+':'+p256dh+':'+auth);
}
