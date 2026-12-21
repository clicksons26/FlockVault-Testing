// Phase 56.3.3A: pure, read-only Central-time schedule calculation.
// No queue, network, persistence, treatment advice or automatic sends.
export const defaults={enabled:false,categories:{lockdown:true,hatch:true,vet:true,medications:true,puppy:true,chores:true,feed:true,overdue:true,personal:true,bills:true},lockdownDays:3,vetHoursFirst:24,vetHoursSecond:2,billsDays:3,morning:'07:00',quietStart:'21:00',quietEnd:'05:00',timezone:'America/Chicago'};
const DAY=86400000,HOUR=3600000;
const clock=t=>typeof t==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
const iso=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
export function validateSettings(s){
 const num=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
 if(!s||typeof s.enabled!=='boolean'||s.timezone!==defaults.timezone||!s.categories||Object.keys(defaults.categories).some(k=>typeof s.categories[k]!=='boolean')||!num(s.lockdownDays,1,7)||!num(s.vetHoursFirst,1,168)||!num(s.vetHoursSecond,0,24)||s.vetHoursFirst<=s.vetHoursSecond||!clock(s.morning)||!clock(s.quietStart)||!clock(s.quietEnd)||s.quietStart===s.quietEnd||!num(s.billsDays,1,14))throw Error('Saved settings invalid');
 return s;
}
const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function localParts(ms){const p=Object.fromEntries(fmt.formatToParts(ms).map(x=>[x.type,x.value]));return {day:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute};}
function centralCandidates(day,time){
 if(!iso(day)||!clock(time))return [];
 const wanted=Date.parse(day+'T'+time+':00Z');
 const possibilities=[];
 // Central zone offsets around the desired day. Exact roundtrip rejects spring-forward gaps.
 for(const t of [wanted-DAY,wanted,wanted+DAY]){
  const p=localParts(t),offset=Date.parse(p.day+'T'+p.time+':00Z')-t;
  const candidate=wanted-offset,p2=localParts(candidate);
  if(p2.day===day&&p2.time===time)possibilities.push(candidate);
 }
 // Fall-back ambiguous time: use the first occurrence, never twice.
 return [...new Set(possibilities)].sort((a,b)=>a-b);
}
export function centralInstant(day,time){return centralCandidates(day,time)[0]??null;}
export function applyQuiet(ms,settings){
 const p=localParts(ms),a=settings.quietStart,b=settings.quietEnd;
 const quiet=a<b?(p.time>=a&&p.time<b):(p.time>=a||p.time<b);
 if(!quiet)return ms;
 const day=a>b&&p.time>=a?shift(p.day,1):p.day;
 // If configured wake time falls in DST gap, find the first valid non-quiet local minute.
 let end=centralCandidates(day,b).find(t=>t>=ms)??null;
 if(end===null){const naive=Date.parse(day+'T'+b+':00Z');for(let i=1;i<=120;i++){const x=new Date(naive+i*60000).toISOString();end=centralCandidates(x.slice(0,10),x.slice(11,16)).find(t=>t>=ms)??null;if(end!==null)break;}}
 return end;
}
const good=p=>p&&!p._fv_trashed_at&&!p.voided&&!p.is_test&&!p.test_mode&&!p.test_record&&!p.practice&&!p.is_practice&&!p.fv431_practice&&!p.fv436_practice&&!p.fv426_practice&&!p.fv427_practice;
const safeName=(v,f)=>String(v||f).slice(0,160);
const active=r=>r&&!r.archived_at&&!(r.kind==='puppy'&&['Deceased','Rehomed'].includes(r.detail?.placement));
const catOf=t=>({'Vet visit':'vet','Medication':'medications','Vaccination':'medications','Deworming':'medications','Milestone':'puppy'})[t];
export function planSchedules({farmRows,familyRows,settings=defaults,now=Date.now(),days=30}){
 validateSettings(settings);
 if(!Number.isFinite(now)||!Number.isInteger(days)||days<1||days>30)throw Error('Invalid preview range');
 const end=now+days*DAY,today=localParts(now).day,out=new Map(),notes={missingTime:0,quietSkipped:0,invalidTime:0};
 function add({key,category,label,subject,due,date,at,lead=0,dateOnly=false}){
  if(!settings.categories[category]||!iso(date)||!clock(at))return;
  if(date<today||date>shift(today,days+8))return;
  const event=centralInstant(date,at);
  if(event===null){notes.invalidTime++;return;}
  const raw=due??event-lead*HOUR;
  if(raw<now||raw>end)return;
  const send=applyQuiet(raw,settings);
  // Date-only events can be sent later the same local day. Never delay beyond a timed appointment or other timed event.
  const latest=dateOnly?centralInstant(shift(date,1),'00:00')-1:event;
  if(send===null||send>latest||send>end){notes.quietSkipped++;return;}
  const id=key+'|'+send;
  if(!out.has(id))out.set(id,{category,label:safeName(label,'Reminder'),subject:safeName(subject,'Record'),sendAt:new Date(send).toISOString(),eventDate:date,eventTime:dateOnly?null:at,leadHours:lead,quietAdjusted:send!==raw});
 }
 const family=new Map(familyRows.map(r=>[String(r.id),r]));
 function subjectActive(r){if(!active(r))return false;const visited=new Set();while(r?.parent_id){if(visited.has(r.id))return false;visited.add(r.id);r=family.get(String(r.parent_id));if(!active(r))return false;}return true;}
 function care(r,subject,category,date,time,slot,label){
  if(!category||!settings.categories[category]||!iso(date)||date<today||date>shift(today,days+8))return;
  const name=subject.label, timed=clock(time);
  if(category==='vet'&&timed){
   for(const lead of [settings.vetHoursFirst,settings.vetHoursSecond])add({key:'vet|'+subject.id+'|'+date+'|'+time,category,label:'Vet appointment',subject:name,date,at:time,lead});
  }else{
   if(category==='vet'&&!timed){notes.missingTime++;return;} // Do not invent appointment times.
   add({key:category+'|'+r.id+'|'+date+'|'+(category==='puppy'?settings.morning:time||settings.morning),category,label,subject:name,date,at:category==='puppy'?settings.morning:timed?time:settings.morning,dateOnly:category==='puppy'||!timed});
  }
 }
 for(const r of familyRows){
  if(!subjectActive(r))continue;
  const d=r.detail||{};
  if(r.kind==='pet'&&d.vet_date)care(r,r,'vet',d.vet_date,d.vet_time,'pet','Vet appointment');
  if(r.kind!=='event')continue;
  const subject=family.get(String(r.parent_id));if(!subjectActive(subject)||d.status==='Canceled')continue;
  const cat=catOf(d.event_type);
  if(d.status==='Planned')care(r,subject,cat,r.entry_date,d.event_time,'planned',r.label);
  if(d.due_status!=='Done'&&d.next_due_date)care(r,subject,cat,d.next_due_date,d.next_due_time,'follow-up',d.follow_up||r.label);
 }
 // Follow the app's correction/archive and hatch-result rules.
 const rows=farmRows.filter(r=>good(r.payload)).slice().sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||''))||String(a.id).localeCompare(String(b.id)));
 const state=new Map(),hatched=new Set();
 for(const r of rows){const p=r.payload;if(p.incubation_management_event&&p.batch_id){const s=state.get(p.batch_id)||{};if(p.action==='batch_correction')s.changes=p.changes||{};if(['archive_batch','restore_batch'].includes(p.action))s.archived=p.action==='archive_batch';state.set(p.batch_id,s);}if(p.incubation_hatch_result&&p.batch_id)hatched.add(p.batch_id);}
 for(const r of rows){const s=state.get(r.id);if(!r.payload.incubation_batch||hatched.has(r.id)||s?.archived)continue;const p={...r.payload,...s?.changes},n=Number(p.days);if(!iso(p.set_date)||!Number.isInteger(n)||n<1||n>100)continue;
  const hatch=shift(p.set_date,n),lock=shift(hatch,-settings.lockdownDays),label=safeName(p.name,'Incubation batch');
  if(lock>=p.set_date)add({key:'lockdown|'+r.id,category:'lockdown',label:'Incubator lockdown',subject:label,date:lock,at:settings.morning,dateOnly:true});
  add({key:'hatch|'+r.id,category:'hatch',label:'Expected hatch',subject:label,date:hatch,at:settings.morning,dateOnly:true});
 }
 const all=[...out.values()].sort((a,b)=>a.sendAt.localeCompare(b.sendAt)||a.category.localeCompare(b.category)||a.subject.localeCompare(b.subject));
 return {items:all.slice(0,200),total:all.length,notes,masterEnabled:settings.enabled,schedulerActive:false,rangeDays:days,supported:['lockdown','hatch','vet','medications','puppy']};
}
