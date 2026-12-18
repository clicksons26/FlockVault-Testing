(function(root){
'use strict';
const txt=(v,n=1500)=>String(v??'').trim().slice(0,n),truth=v=>v===true||v===1||v==='true'||v==='1';
const actual=p=>!!p&&!p._fv_trashed_at&&!p.trashed_at&&!['is_test','test','test_mode','practice','fv414_practice','fv434_practice','fv436_practice','fv549_practice','voided','is_voided'].some(k=>truth(p[k]));
const day=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const d=new Date(v+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v?v:null;};
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
const offset=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const names=['Quarantine / new arrival','Injury recovery','Illness monitoring','Other separation'];
const events=['Check-in','Location observation','Returned to flock','Closed without return'];
const closedType=t=>t==='Returned to flock'||t==='Closed without return';
const birdName=b=>txt(b?.payload?.name||b?.payload?.bird_name||b?.payload?.birdName||'Unnamed bird',180);
const birdLabel=b=>[birdName(b),txt(b?.payload?.bird_tag||b?.payload?.bird_id||b?.payload?.tag,80),txt(b?.payload?.status,40)].filter(Boolean).join(' · ');
const stamp=r=>String(r.created_at||r.payload?.fv549_created_at||'')+'|'+String(r.id);
const base=(user,at)=>({fv549_practice:false,fv549_user_id:user,fv549_created_at:at,_flockvault_source:'phase54-9-quarantine-recovery'});
function buildCase(v,bird,health,asOf,user,at=new Date().toISOString()){
 if(!bird?.id||bird.record_type!=='bird'||!actual(bird.payload))throw Error('Choose a registered bird from this farm.');
 if(!v.confirmed)throw Error('Confirm this is an actual isolation or recovery record.');
 if(!day(v.date)||v.date>asOf)throw Error('Enter an actual start date no later than today.');
 if(!names.includes(v.kind))throw Error('Choose a case type.');
 if(!txt(v.reason)||!txt(v.location,200))throw Error('Enter the reason and actual temporary location.');
 if(v.followup&&(!day(v.followup)||v.followup<v.date))throw Error('Choose a follow-up date on or after the start date.');
 if(v.health&&(!health||String(health.id)!==String(v.health)||health.record_type!=='hatch'||!truth(health.payload?.fv434_health)||!actual(health.payload)||String(health.payload.fv434_bird_id)!==String(bird.id)||!day(health.payload.fv434_date)||health.payload.fv434_date>asOf))throw Error('Choose an actual health entry for this bird, or leave the link blank.');
 return {...base(user,at),fv549_case:true,fv549_bird_id:String(bird.id),fv549_bird_name:birdName(bird),fv549_kind:v.kind,fv549_date:v.date,fv549_reason:txt(v.reason),fv549_location:txt(v.location,200),fv549_health_id:v.health||null,fv549_followup:v.followup||null};
}
function buildEvent(v,c,asOf,user,at=new Date().toISOString()){
 if(!c||c.status!=='Open'||c.problem||!c.linkedBird)throw Error('Choose an open case with a registered bird and no unresolved record conflicts.');
 if(!v.confirmed)throw Error('Confirm this event actually occurred.');
 if(!events.includes(v.kind)||!day(v.date)||v.date<c.start||v.date>asOf)throw Error('Choose a valid event date between the start and today.');
 if(closedType(v.kind)&&v.date<c.last)throw Error('A closure cannot precede a later recorded check-in. Review the case history.');
 const notes=txt(v.notes),location=txt(v.location,200);
 if(!notes)throw Error('Enter your actual observation or closure notes.');
 if((v.kind==='Location observation'||v.kind==='Returned to flock')&&!location)throw Error('Enter the actual location or return destination.');
 if(v.followup&&(!day(v.followup)||v.followup<v.date||closedType(v.kind)))throw Error('Enter a valid later review date for an open case only.');
 if(v.clear&&v.followup)throw Error('Choose a new follow-up date or clear it, not both.');
 return {...base(user,at),fv549_event:true,fv549_case_id:c.id,fv549_bird_id:c.birdId,fv549_event_kind:v.kind,fv549_date:v.date,fv549_notes:notes,fv549_location:location,fv549_followup:v.followup||null,fv549_clear_followup:!!v.clear};
}
function calculate(rows,asOf,horizon=14){
 if(!day(asOf)||![7,14,30].includes(horizon))throw Error('Choose a valid review window.');
 const end=offset(asOf,horizon),birds=new Map(),health=new Map(),cases=new Map(),log=[],seen=new Set(),quality={excluded:0,duplicates:0,invalidCases:0,invalidEvents:0,missingBirds:0,invalidHealthLinks:0,eventsAfterClosure:0,duplicateOpenBirds:0};
 for(const r of rows||[]){
  const p=r?.payload;if(!r?.id||!p)continue;const id=String(r.id),interest=r.record_type==='bird'||r.record_type==='hatch'&&['fv434_health','fv549_case','fv549_event'].some(k=>truth(p[k]));if(!interest)continue;
  if(seen.has(id)){quality.duplicates++;continue;}seen.add(id);
  if(!actual(p)){quality.excluded++;continue;}
  if(r.record_type==='bird'){birds.set(id,r);continue;}
  if(truth(p.fv434_health)){if(day(p.fv434_date)&&p.fv434_date<=asOf)health.set(id,r);continue;}
  if(truth(p.fv549_case)&&truth(p.fv549_event)){quality.invalidCases++;quality.invalidEvents++;continue;}
  if(truth(p.fv549_case)){
   const start=day(p.fv549_date),birdId=String(p.fv549_bird_id||''),reason=txt(p.fv549_reason),location=txt(p.fv549_location,200),kind=txt(p.fv549_kind,80);
   if(!start||start>asOf||!birdId||!reason||!location||!names.includes(kind)){quality.invalidCases++;continue;}
   const followup=day(p.fv549_followup),badFollow=!!p.fv549_followup&&(!followup||followup<start),healthId=String(p.fv549_health_id||'');
   if(badFollow)quality.invalidCases++;
   cases.set(id,{id,birdId,start,kind,reason,location,healthId,followup:badFollow?null:followup,bird:'',savedBird:txt(p.fv549_bird_name,180),linkedBird:false,healthLabel:'',status:'Open',problem:badFollow,history:[],ended:null,last:start,returnLocation:'',closeNotes:''});
  }else log.push(r);
 }
 for(const c of cases.values()){
  c.linkedBird=birds.has(c.birdId);
  c.bird=c.linkedBird?birdLabel(birds.get(c.birdId)):c.savedBird||'Historical / missing bird';
  if(!c.linkedBird)quality.missingBirds++;
  if(c.healthId){const linked=health.get(c.healthId);if(!linked||String(linked.payload.fv434_bird_id)!==c.birdId){quality.invalidHealthLinks++;c.healthLabel='Linked health record needs review';}else c.healthLabel=[linked.payload.fv434_date,linked.payload.fv434_type].join(' · ');}
 }
 log.sort((a,b)=>String(a.payload.fv549_date||'').localeCompare(String(b.payload.fv549_date||''))||stamp(a).localeCompare(stamp(b)));
 for(const r of log){
  const p=r.payload,c=cases.get(String(p.fv549_case_id||'')),d=day(p.fv549_date),kind=txt(p.fv549_event_kind,80),notes=txt(p.fv549_notes),loc=txt(p.fv549_location,200),next=day(p.fv549_followup),clear=truth(p.fv549_clear_followup);
  const valid=!!c&&String(p.fv549_bird_id||'')===c.birdId&&!!d&&d>=c.start&&d<=asOf&&events.includes(kind)&&!!notes&&(!['Location observation','Returned to flock'].includes(kind)||!!loc)&&(!p.fv549_followup||!!next&&next>=d&&!closedType(kind))&&(!clear||!next);
  if(!valid){quality.invalidEvents++;if(c)c.problem=true;continue;}
  if(c.status!=='Open'){quality.eventsAfterClosure++;c.problem=true;c.history.push({date:d,kind,notes,location:loc,followup:next,ignored:true});continue;}
  c.history.push({date:d,kind,notes,location:loc,followup:next,ignored:false});c.last=d;
  if(closedType(kind)){c.status=kind==='Returned to flock'?'Returned (recorded)':'Closed without return';c.ended=d;c.returnLocation=loc;c.closeNotes=notes;c.followup=null;}
  else{if(loc)c.location=loc;if(next)c.followup=next;else if(clear)c.followup=null;}
 }
 const result=[...cases.values()].sort((a,b)=>b.start.localeCompare(a.start)||a.bird.localeCompare(b.bird)||a.id.localeCompare(b.id)),byBird=new Map();
 for(const c of result)if(c.status==='Open')byBird.set(c.birdId,(byBird.get(c.birdId)||0)+1);
 for(const c of result){if(c.status==='Open'&&byBird.get(c.birdId)>1){c.problem=true;quality.duplicateOpenBirds++;}c.review=c.status!=='Open'?'Closed case':!c.followup?'Not scheduled':c.followup<asOf?'Overdue':c.followup===asOf?'Today':c.followup<=end?'Upcoming':'Later';if(c.problem)c.review='Review record conflict';}
 return {asOf,end,cases:result,birds:[...birds.values()].sort((a,b)=>birdLabel(a).localeCompare(birdLabel(b))),health:[...health.values()],quality,open:result.filter(c=>c.status==='Open').length,due:result.filter(c=>['Overdue','Today','Upcoming'].includes(c.review)).length,returned:result.filter(c=>c.status==='Returned (recorded)').length,closed:result.filter(c=>c.status==='Closed without return').length};
}
const cell=v=>{let s=String(v??'');if(/^\s*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
function csv(r){return '\ufeff'+[['FlockVault quarantine and recovery records',r.asOf],['Documented observations only; no medical clearance or automatic bird movement.'],[],['Case ID','Bird','Type','Start','Reason','Recorded location','Next review','Recorded case status','Actual closure date','Return destination','Closure notes','Health link','Record conflict'],...r.cases.map(c=>[c.id,c.bird,c.kind,c.start,c.reason,c.location,c.followup,c.status,c.ended,c.returnLocation,c.closeNotes,c.healthLabel,c.problem?'Review':'']),[],['Case ID','Bird','Event date','Event','Notes','Location','Next review','Ignored conflict'],...r.cases.flatMap(c=>c.history.map(e=>[c.id,c.bird,e.date,e.kind,e.notes,e.location,e.followup,e.ignored?'Review':'']))].map(r=>r.map(cell).join(',')).join('\r\n');}
function init(getBridge){
 const $=id=>document.getElementById(id),panel=$('fv549RecoveryPanel');if(!panel)return;
 let scope=null,serial=0,records=null,report=null,loading=false,saving=false,pending=null;
 const get=()=>{const b=getBridge();return b?.api&&b?.ctx?.farm_id&&b?.me?.id&&b.manager===true?b:null;};
 const same=b=>{const x=get();return !!x&&x.api===b.api&&x.ctx.farm_id===b.ctx.farm_id&&x.me.id===b.me.id;};
 const status=s=>{$('fv549Status').textContent=s;},saveStatus=s=>{$('fv549SaveStatus').textContent=s;};
 const el=(p,t,v)=>{const e=document.createElement(t);e.textContent=String(v);p.append(e);return e;};
 const startFields=['StartBird','StartHealth','StartDate','StartKind','StartReason','StartLocation','StartFollowup','StartConfirmed'],eventFields=['EventCase','EventKind','EventDate','EventNotes','EventLocation','EventFollowup','EventClear','EventConfirmed'];
 const formFields=[...startFields,...eventFields];
 function resetForms(){for(const f of formFields){const e=$('fv549'+f);if(['StartConfirmed','EventConfirmed','EventClear'].includes(f))e.checked=false;else e.value='';}$('fv549StartDate').value=today();$('fv549StartKind').value=names[0];$('fv549EventDate').value=today();$('fv549EventKind').value=events[0];}
 function buttons(){for(const id of formFields)$('fv549'+id).disabled=saving||!!pending;const block=saving||loading||!scope||(!records&&!pending);$('fv549SaveStart').disabled=block||!!pending&&pending.kind!=='start';$('fv549SaveEvent').disabled=block||!!pending&&pending.kind!=='event';$('fv549SaveStart').textContent=pending?.kind==='start'?'Retry same case / confirm save':'Save actual isolation case';$('fv549SaveEvent').textContent=pending?.kind==='event'?'Retry same event / confirm save':'Save actual recovery event';$('fv549Refresh').disabled=loading||saving;$('fv549CSV').disabled=loading||!report;}
 function clear(){records=null;report=null;for(const id of ['Metrics','Cases','History','Quality','StartBird','StartHealth','EventCase','Filter'])$('fv549'+id).replaceChildren();$('fv549Report').hidden=true;}
 function reset(){serial++;scope=null;pending=null;loading=false;saving=false;clear();resetForms();$('fv549Horizon').value='14';$('fv549Show').value='all';saveStatus('');status('Refresh to load birds and case records.');buttons();}
 function sync(){const b=get();if(!b){panel.hidden=true;if(scope)reset();return;}panel.hidden=false;if(!scope||!same(scope)){reset();scope=b;buttons();}}
 function opts(id,items,placeholder){const e=$(id),prev=e.value;e.replaceChildren();el(e,'option',placeholder).value='';for(const [id,label] of items)el(e,'option',label).value=id;if(items.some(([id])=>id===prev))e.value=prev;}
 function healthOpts(){if(!report)return;const b=$('fv549StartBird').value;opts('fv549StartHealth',report.health.filter(h=>String(h.payload.fv434_bird_id)===b).map(h=>[String(h.id),[h.payload.fv434_date,h.payload.fv434_type,txt(h.payload.fv434_details,80)].filter(Boolean).join(' · ')]),'No health link (optional)');}
 function table(id,values,empty,span){const t=$(id);t.replaceChildren();if(!values.length){const tr=el(t,'tr','');el(tr,'td',empty).colSpan=span;}for(const vs of values){const tr=el(t,'tr','');for(const v of vs)el(tr,'td',v??'—');}}
 function render(){
  if(!scope||!same(scope)||!records){clear();buttons();return;}
  try{report=calculate(records,today(),Number($('fv549Horizon').value));}catch(e){clear();status(e.message);buttons();return;}const r=report;$('fv549Report').hidden=false;const available=r.birds.filter(b=>!r.cases.some(c=>c.birdId===String(b.id)&&c.status==='Open'));
  opts('fv549StartBird',available.map(b=>[String(b.id),birdLabel(b)]),'Choose a bird without an open case');healthOpts();opts('fv549EventCase',r.cases.filter(c=>c.status==='Open'&&c.linkedBird&&!c.problem).map(c=>[c.id,c.bird+' · '+c.kind+' · '+c.start]),'Choose open case');opts('fv549Filter',r.cases.map(c=>[c.id,c.bird+' · '+c.kind+' · '+c.start]),'All cases');
  const cards=$('fv549Metrics');cards.replaceChildren();for(const [label,value,note] of [['Open cases',r.open,'Recorded isolation / recovery cases'],['Reviews due',r.due,'Overdue through '+r.end],['Returned to flock',r.returned,'Recorded actual returns'],['Closed without return',r.closed,'Recorded closures']]){const c=el(cards,'div','');c.className='fv549-metric';el(c,'span',label);el(c,'strong',value);el(c,'small',note);}
  const filter=$('fv549Filter').value,show=$('fv549Show').value,shown=r.cases.filter(c=>(!filter||c.id===filter)&&(show==='all'||show==='open'&&c.status==='Open'||show==='closed'&&c.status!=='Open'));
  table('fv549Cases',shown.map(c=>[c.bird,c.kind,c.start,c.reason,c.location,c.healthLabel||'—',c.followup||'—',c.review,c.status,c.ended||'—',c.returnLocation||'—']), 'No matching actual isolation cases.',11);
  const entries=shown.flatMap(c=>c.history.map(e=>[c.bird,e.date,e.kind,e.notes,e.location||'—',e.followup||'—',e.ignored?'Record conflict — not applied':'Recorded']));table('fv549History',entries,'No recovery check-ins or closure events.',7);
  $('fv549Quality').textContent=Object.entries(r.quality).map(([k,v])=>({excluded:'practice / void / trash excluded',duplicates:'duplicate fetched rows',invalidCases:'invalid case records',invalidEvents:'invalid linked events',missingBirds:'missing registered birds',invalidHealthLinks:'invalid linked health records',eventsAfterClosure:'events after closure',duplicateOpenBirds:'conflicting open cases'}[k])+': '+v).join(' · ');
  status('Actual quarantine and recovery records refreshed.');buttons();
 }
 async function read(b,type,run){const out=[];for(let i=0;i<30000;i+=500){const q=await b.api.from('farm_records').select('id,record_type,payload,created_at').eq('farm_id',b.ctx.farm_id).eq('record_type',type).order('id',{ascending:true}).range(i,i+499);if(!same(b)||run!==serial)throw Error('Farm changed.');if(q.error)throw q.error;const batch=q.data||[];out.push(...batch);if(batch.length<500)return out;}throw Error('Record limit reached; no partial report displayed.');}
 async function fetchAll(b,run){return (await Promise.all(['bird','hatch'].map(t=>read(b,t,run)))).flat();}
 async function refresh(){sync();const b=scope;if(!b||saving)return;const run=++serial;loading=true;buttons();status('Loading saved case records…');try{const data=await fetchAll(b,run);if(!same(b)||run!==serial)return;records=data;render();}catch(e){if(same(b)&&run===serial){clear();status('Unable to load complete records: '+(e.message||e));}}finally{if(same(b)&&run===serial){loading=false;buttons();}}}
 function input(prefix,fields){const v={};for(const f of fields){const key=f.slice(prefix.length),k=key[0].toLowerCase()+key.slice(1),e=$('fv549'+f);v[k]=['Confirmed','Clear'].includes(key)?e.checked:e.value;}return v;}
 async function confirmExisting(b,entry){const q=await b.api.from('farm_records').select('id,payload').eq('farm_id',b.ctx.farm_id).eq('record_type','hatch').eq('id',entry.id).maybeSingle();if(!same(b))throw Error('Farm changed.');if(q.error)throw q.error;const p=q.data?.payload;return q.data?.id===entry.id&&p?.fv549_user_id===b.me.id&&p?.fv549_created_at===entry.payload.fv549_created_at&&p?.fv549_bird_id===entry.payload.fv549_bird_id;}
 async function save(kind){sync();const b=scope;if(!b||saving||loading||(!records&&!pending)||pending&&pending.kind!==kind)return;saving=true;buttons();try{
  if(!pending){const v=kind==='start'?input('Start',startFields):input('Event',eventFields),run=++serial,data=await fetchAll(b,run);if(!same(b))return;const fresh=calculate(data,today(),14);let payload;
   if(kind==='start'){if(fresh.cases.some(c=>c.birdId===v.bird&&c.status==='Open'))throw Error('This bird already has an open case. Refresh and log a check-in instead.');payload=buildCase(v,fresh.birds.find(x=>String(x.id)===v.bird),fresh.health.find(x=>String(x.id)===v.health),today(),b.me.id);}
   else payload=buildEvent(v,fresh.cases.find(c=>c.id===v.case),today(),b.me.id);
   pending={kind,entry:{id:root.crypto.randomUUID(),farm_id:b.ctx.farm_id,record_type:'hatch',created_by:b.me.id,payload}};
  }else if(await confirmExisting(b,pending.entry)){pending=null;resetForms();saveStatus('Actual case record previously saved; confirmation recovered.');saving=false;await refresh();return;}else{
   const data=await fetchAll(b,++serial);if(!same(b))return;const current=calculate(data,today(),14),p=pending.entry.payload;
   const invalid=kind==='start'?current.cases.some(c=>c.birdId===p.fv549_bird_id&&c.status==='Open')||!current.birds.some(x=>String(x.id)===p.fv549_bird_id):!current.cases.some(c=>c.id===p.fv549_case_id&&c.status==='Open'&&!c.problem&&c.linkedBird&&(!closedType(p.fv549_event_kind)||p.fv549_date>=c.last));
   if(invalid){pending=null;records=data;render();throw Error('Case or bird changed before retry. Review refreshed records before saving a new entry.');}
  }
  const entry=pending.entry,q=await b.api.from('farm_records').insert(entry).select('id').single();if(!same(b))return;let ok=!q.error&&q.data?.id===entry.id;if(!ok)ok=await confirmExisting(b,entry);
  if(!ok)throw Error(q.error?.message||'Save not confirmed. Retry the same request.');
  pending=null;resetForms();saveStatus('Actual record saved and confirmed. No inventory movement was performed.');saving=false;await refresh();
 }catch(e){if(same(b))saveStatus((pending?'Save not confirmed. Retry uses the same record ID. ':'')+(e.message||e));}finally{if(same(b)){saving=false;buttons();}}}
 $('fv549Refresh').onclick=refresh;$('fv549SaveStart').onclick=()=>save('start');$('fv549SaveEvent').onclick=()=>save('event');$('fv549StartBird').onchange=healthOpts;for(const id of ['Horizon','Filter','Show'])$('fv549'+id).onchange=render;
 $('fv549Health').onclick=()=>{if(get())root.fv46Navigate?.('fv548HealthPanel');};$('fv549Flock').onclick=()=>{if(get())root.fv46Navigate?.('viewer');};
 $('fv549CSV').onclick=()=>{if(!report||!scope||!same(scope)||loading)return;const url=URL.createObjectURL(new Blob([csv(report)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='FlockVault-recovery-'+report.asOf+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 root.fv549RecoveryRefresh=refresh;sync();return {sync,refresh,save};
}
if(typeof module!=='undefined')module.exports={buildCase,buildEvent,calculate,csv,init};else {root.fvInitRecoveryCenter=init;root.fv55RecoveryModel=calculate;}
})(typeof window==='undefined'?globalThis:window);
