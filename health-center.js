(function(root){
'use strict';
const text=(v,max=1500)=>String(v??'').trim().slice(0,max);
const truth=v=>v===true||v===1||v==='true'||v==='1';
const actual=p=>!!p&&!p._fv_trashed_at&&!p.trashed_at&&!['is_test','test','test_mode','practice','fv414_practice','fv434_practice','fv435_practice','fv436_practice','voided','is_voided'].some(k=>truth(p[k]));
const day=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const d=new Date(v+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v?v:null;};
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
const offset=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const types=['Illness / symptoms','Injury','Medication / treatment','Routine health check','Parasite check','Quarantine','Other'];
const states=['Ongoing','Monitoring','Resolved'];
const birdName=b=>text(b?.payload?.name||b?.payload?.bird_name||b?.payload?.birdName||'Unnamed bird',200);
const birdLabel=b=>[birdName(b),text(b?.payload?.bird_tag||b?.payload?.bird_id||b?.payload?.tag,80),text(b?.payload?.status,40)].filter(Boolean).join(' · ');
function buildHealth(input,bird,asOf,userId,stamp=new Date().toISOString()){
 if(!bird?.id||!actual(bird.payload)||bird.record_type!=='bird')throw Error('Choose a saved bird from this farm.');
 if(!day(asOf)||!day(input.date)||input.date>asOf)throw Error('Record an actual observation or treatment date no later than today.');
 if(!types.includes(input.type)||!states.includes(input.state))throw Error('Choose a valid entry type and status.');
 if(!input.confirmed)throw Error('Confirm this is an actual farm record.');
 const details=text(input.details),treatment=text(input.treatment,300),dose=text(input.dose,200),withdrawal=text(input.withdrawal,500),source=text(input.source,300);
 if(!details&&!treatment)throw Error('Enter an observation or actual treatment.');
 if(dose&&!treatment)throw Error('Enter the treatment name if documenting dose/route.');
 const dates={};for(const k of ['start','end','followup','eggReview','meatReview']){if(input[k]&&!day(input[k]))throw Error('Enter valid dates or leave them blank.');dates[k]=input[k]||null;}
 if(dates.start&&dates.end&&dates.end<dates.start)throw Error('Treatment end cannot precede its start.');
 if(dates.start&&dates.start>asOf)throw Error('Only record an actual start date. Use the reminder calendar for planned treatment.');
 if(dates.end&&dates.end>asOf)throw Error('Only enter an actual treatment end date. Leave blank if ongoing.');
 if(dates.followup&&dates.followup<input.date)throw Error('Follow-up cannot precede the entry date.');
 if((dates.eggReview||dates.meatReview)&&(!withdrawal||!source))throw Error('For withdrawal review dates, enter the verified instructions and their label/veterinary source.');
 for(const k of ['eggReview','meatReview'])if(dates[k]&&(dates[k]<input.date||(dates.end&&dates[k]<dates.end)||(dates.start&&dates[k]<dates.start)))throw Error('Withdrawal review dates cannot precede the recorded observation or treatment dates.');
 return {fv434_health:true,fv434_bird_id:String(bird.id),fv434_bird_name:birdName(bird),fv434_date:input.date,fv434_type:input.type,fv434_status:input.state,fv434_details:details,fv434_treatment:treatment,fv434_dose:dose,fv434_start:dates.start,fv434_end:dates.end,fv434_followup:dates.followup,fv434_withdrawal:withdrawal,fv434_practice:false,fv434_created_at:stamp,fv434_user_id:userId,fv548_egg_review:dates.eggReview,fv548_meat_review:dates.meatReview,fv548_withdrawal_source:source,_flockvault_source:'phase54-8-health'};
}
function calculate(records,asOf,horizon=14){
 if(!day(asOf)||![7,14,30].includes(horizon))throw Error('Choose a valid reminder window.');
 const end=offset(asOf,horizon),seen=new Set(),birds=new Map(),hatch=[],quality={excluded:0,duplicates:0,invalidHealthDates:0,invalidReminderDates:0,missingBird:0,invalidLinkedReminder:0,orphanCompletion:0,invalidReviewDates:0};
 for(const r of records||[]){
  if(!r?.id||!r.payload)continue;const p=r.payload,k=String(r.id),interest=r.record_type==='bird'||r.record_type==='hatch'&&['fv434_health','fv436_schedule','fv436_completion','fv435_metadata','fv_supply_item'].some(t=>truth(p[t]));
  if(!interest)continue;if(seen.has(k)){quality.duplicates++;continue;}seen.add(k);if(!actual(p)){quality.excluded++;continue;}
  if(r.record_type==='bird')birds.set(k,r);else hatch.push(r);
 }
 const health=new Map(),schedule=new Map(),completions=[],supply=new Map(),metadata=new Map();
 const label=(id,fallback)=>birds.has(String(id))?birdLabel(birds.get(String(id))):text(fallback,200)||'Bird not found';
 const dateState=d=>d<asOf?'Overdue':d===asOf?'Today':d<=end?'Upcoming':'Later';
 for(const r of hatch){
  const p=r.payload,id=String(r.id);
  if(truth(p.fv434_health)){
   const linked=birds.has(String(p.fv434_bird_id));if(!linked)quality.missingBird++;
   const d=day(p.fv434_date);if(!d||d>asOf)quality.invalidHealthDates++;
   health.set(id,{id,birdId:String(p.fv434_bird_id||''),bird:label(p.fv434_bird_id,p.fv434_bird_name),date:d||'',type:text(p.fv434_type,100)||'Health entry',state:text(p.fv434_status,60)||'Not recorded',details:text(p.fv434_details),treatment:text(p.fv434_treatment,300),dose:text(p.fv434_dose,200),start:day(p.fv434_start),end:day(p.fv434_end),followup:day(p.fv434_followup),rawFollowup:p.fv434_followup,withdrawal:text(p.fv434_withdrawal,500),eggReview:day(p.fv548_egg_review),meatReview:day(p.fv548_meat_review),rawEgg:p.fv548_egg_review,rawMeat:p.fv548_meat_review,source:text(p.fv548_withdrawal_source,300),validDate:!!d&&d<=asOf,linked});
  }
  if(truth(p.fv436_schedule))schedule.set(id,{id,birdId:String(p.fv436_bird_id||''),bird:label(p.fv436_bird_id,p.fv436_bird_name),healthId:String(p.fv436_health_id||''),date:day(p.fv436_date),task:text(p.fv436_task,160)||'Treatment reminder',notes:text(p.fv436_notes,500),completed:false,completedAt:'',badLink:false});
  if(truth(p.fv436_completion))completions.push(p);
  if(truth(p.fv_supply_item))supply.set(id,p);
  if(truth(p.fv435_metadata)&&p.fv435_item_id){const k=String(p.fv435_item_id),stamp=String(p.fv435_created_at||r.created_at||'')+'|'+id,old=metadata.get(k);if(!old||stamp>old.stamp)metadata.set(k,{stamp,p});}
 }
 for(const s of schedule.values()){
  if(!s.date)quality.invalidReminderDates++;
  if(s.healthId&&(!health.has(s.healthId)||health.get(s.healthId).birdId!==s.birdId)){s.badLink=true;quality.invalidLinkedReminder++;}
 }
 for(const p of completions){
  const s=schedule.get(String(p.fv436_schedule_id||'')),stamp=String(p.fv436_completed_at||''),t=Date.parse(stamp);
  if(!s||!s.date||!Number.isFinite(t)||!/^\d{4}-\d{2}-\d{2}T/.test(stamp)||stamp.slice(0,10)>offset(asOf,1)){quality.orphanCompletion++;continue;}
  s.completed=true;if(!s.completedAt||stamp>s.completedAt)s.completedAt=stamp;
 }
 const reminders=[...schedule.values()].map(s=>({...s,status:!s.date?'Review invalid date':s.badLink?'Review linked health record':s.completed?'Recorded completed':dateState(s.date)})).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||a.bird.localeCompare(b.bird));
 const followups=[],withdrawals=[];
 for(const h of health.values()){
  if(h.rawFollowup&&!h.followup)quality.invalidReminderDates++;
  if(h.followup&&h.validDate){
   const linked=reminders.filter(s=>!s.badLink&&s.healthId===h.id&&s.date===h.followup);
   followups.push({id:h.id,bird:h.bird,birdId:h.birdId,date:h.followup,task:h.type,status:linked.some(s=>s.completed)?'Linked reminder recorded completed; review entry':dateState(h.followup),linked:linked.length>0});
  }
  for(const k of ['egg','meat']){
   const raw=h[k==='egg'?'rawEgg':'rawMeat'],d=h[k==='egg'?'eggReview':'meatReview'];
   if(!raw)continue;
   const valid=!!d&&h.validDate&&d>=h.date&&(!h.start||d>=h.start)&&(!h.end||d>=h.end)&&!!h.source&&!!h.withdrawal;
   if(!valid)quality.invalidReviewDates++;
   withdrawals.push({id:h.id,bird:h.bird,birdId:h.birdId,product:k==='egg'?'Eggs':'Meat',date:d||'',notes:h.withdrawal,source:h.source,status:!valid?'Verify recorded information':d<=asOf?'Review required — no automatic clearance':'Recorded future review date'});
  }
  if(h.withdrawal&&!h.eggReview&&!h.meatReview&&!h.rawEgg&&!h.rawMeat)withdrawals.push({id:h.id,bird:h.bird,birdId:h.birdId,product:'Not specified',date:'',notes:h.withdrawal,source:h.source,status:'No verified review date recorded'});
 }
 const expirations=[];for(const [id,{p}] of metadata){if(!supply.has(id)||!p.fv435_expiry)continue;const d=day(p.fv435_expiry);if(!d){quality.invalidReminderDates++;continue;}if(d<=end)expirations.push({name:text(supply.get(id).name||p.fv435_item_name||'Supply',160),date:d,status:d<asOf?'Recorded expiry passed':d===asOf?'Recorded expiry today':'Upcoming recorded expiry'});}
 const history=[...health.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.bird.localeCompare(b.bird)||a.id.localeCompare(b.id));
 const order=(a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||a.bird.localeCompare(b.bird);
 return {asOf,end,history,birds:[...birds.values()].sort((a,b)=>birdLabel(a).localeCompare(birdLabel(b))),reminders,followups:followups.sort(order),withdrawals:withdrawals.sort(order),expirations:expirations.sort((a,b)=>a.date.localeCompare(b.date)),quality,
  activeEntries:history.filter(h=>h.validDate&&['Ongoing','Monitoring'].includes(h.state)).length,
  due:reminders.filter(s=>['Overdue','Today','Upcoming'].includes(s.status)).length,
  completed:reminders.filter(s=>s.status==='Recorded completed').length};
}
const csvCell=v=>{let s=String(v??'');if(/^\s*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
function csv(r){
 const rows=[['FlockVault farm health records',r.asOf],['Recordkeeping only. Withdrawal review is not clearance.'],[],['Bird','Date','Type','Recorded status','Observations','Treatment','Documented dose/route','Actual start','Actual end','Follow-up','Withdrawal note','Egg review date','Meat review date','Source'],...r.history.map(h=>[h.bird,h.date,h.type,h.state,h.details,h.treatment,h.dose,h.start,h.end,h.followup,h.withdrawal,h.eggReview,h.meatReview,h.source]),[],['Bird','Follow-up date','Type','Status'],...r.followups.map(x=>[x.bird,x.date,x.task,x.status]),[],['Bird','Treatment due','Reminder','Notes','Recorded completion status'],...r.reminders.map(s=>[s.bird,s.date,s.task,s.notes,s.status]),[],['Bird','Product','Review date','Recorded instructions','Source','Review status'],...r.withdrawals.map(w=>[w.bird,w.product,w.date,w.notes,w.source,w.status]),[],['Supply','Recorded expiry','Alert'],...r.expirations.map(x=>[x.name,x.date,x.status])];return '\ufeff'+rows.map(x=>x.map(csvCell).join(',')).join('\r\n');
}
function init(getBridge){
 const $=id=>document.getElementById(id),panel=$('fv548HealthPanel');if(!panel)return;
 let scope=null,serial=0,records=null,report=null,loading=false,saving=false,pending=null;
 const get=()=>{const b=getBridge();return b?.api&&b?.ctx?.farm_id&&b?.me?.id&&b.manager===true?b:null;};
 const same=b=>{const x=get();return !!x&&x.api===b.api&&x.ctx.farm_id===b.ctx.farm_id&&x.me.id===b.me.id;};
 const status=s=>{$('fv548Status').textContent=s;},saveStatus=s=>{$('fv548SaveStatus').textContent=s;};
 const el=(p,t,v)=>{const e=document.createElement(t);e.textContent=String(v);p.append(e);return e;};
 const fields=['Bird','Date','Type','State','Details','Treatment','Dose','Start','End','Followup','Withdrawal','EggReview','MeatReview','Source','Confirmed'];
 function formReset(){for(const f of fields){const e=$('fv548'+f);if(f==='Confirmed')e.checked=false;else e.value='';}$('fv548Date').value=today();$('fv548Type').value=types[0];$('fv548State').value='Ongoing';}
 function buttons(){for(const f of fields)$('fv548'+f).disabled=saving||!!pending;$('fv548Save').disabled=saving||loading||(!records&&!pending)||!scope;$('fv548Save').textContent=saving?'Saving…':pending?'Retry same entry / confirm save':'Save actual health entry';$('fv548Refresh').disabled=loading||saving;$('fv548CSV').disabled=loading||!report;}
 function clear(){records=null;report=null;for(const id of ['Metrics','History','Reminders','Followups','WithdrawalRows','Expirations','Quality','Bird','Filter'])$('fv548'+id).replaceChildren();$('fv548Report').hidden=true;}
 function reset(){serial++;scope=null;pending=null;loading=false;saving=false;clear();formReset();$('fv548Horizon').value='14';$('fv548Search').value='';saveStatus('');status('Refresh to load your registered birds and health records.');buttons();}
 function sync(){const b=get();if(!b){panel.hidden=true;if(scope)reset();return;}panel.hidden=false;if(!scope||!same(scope)){reset();scope=b;buttons();}}
 function table(id,values,empty,span){const t=$(id);t.replaceChildren();if(!values.length){const tr=el(t,'tr','');el(tr,'td',empty).colSpan=span;}for(const row of values){const tr=el(t,'tr','');for(const v of row)el(tr,'td',v??'—');}}
 function options(id,items,placeholder){const e=$(id),old=e.value;e.replaceChildren();el(e,'option',placeholder).value='';for(const [val,label] of items)el(e,'option',label).value=val;if(items.some(([id])=>id===old))e.value=old;}
 function render(){
  if(!scope||!same(scope)||!records){clear();buttons();return;}
  try{report=calculate(records,today(),Number($('fv548Horizon').value));}catch(e){status(e.message);clear();buttons();return;}
  const r=report;$('fv548Report').hidden=false;const opts=r.birds.map(b=>[String(b.id),birdLabel(b)]);options('fv548Bird',opts,'Choose a registered bird');options('fv548Filter',opts,'All birds');
  const cards=$('fv548Metrics');cards.replaceChildren();for(const [label,v,note] of [['Health entries',r.history.length,'Actual saved entries, not number of cases'],['Ongoing / monitoring entries',r.activeEntries,'Recorded status, not current diagnosis'],['Treatment reminders due',r.due,'Overdue through '+r.end],['Recorded completions',r.completed,'User-confirmed reminders, not recovery'],['Withdrawal records to review',r.withdrawals.length,'No automatic food-safety clearance']]){const c=el(cards,'div','');c.className='fv548-metric';el(c,'span',label);el(c,'strong',v);el(c,'small',note);}
  const selected=$('fv548Filter').value,term=$('fv548Search').value.trim().toLowerCase(),match=x=>!selected||x.birdId===selected,history=r.history.filter(x=>match(x)&&(!term||[x.bird,x.type,x.state,x.details,x.treatment,x.withdrawal].join(' ').toLowerCase().includes(term)));
  $('fv548Shown').textContent='Showing '+Math.min(history.length,150)+' of '+history.length+' matching entries. CSV includes complete loaded history.';
  table('fv548History',history.slice(0,150).map(h=>[h.date||'Missing date',h.bird,h.type,h.state,h.details||'—',[h.treatment,h.dose].filter(Boolean).join(' · ')||'—',[h.start,h.end].filter(Boolean).join(' → ')||'—',h.followup||'—',h.validDate?(h.linked?'Recorded':'Bird not found'):'Review date']), 'No actual matching health records.',9);
  table('fv548Reminders',r.reminders.filter(x=>match(x)&&(!x.date||x.date<=r.end||x.completed)).map(x=>[x.date||'—',x.bird,x.task,x.notes||'—',x.status]),'No treatment reminders in this view.',5);
  table('fv548Followups',r.followups.filter(x=>match(x)&&x.date<=r.end).map(x=>[x.date,x.bird,x.task,x.status,x.linked?'Linked':'Not scheduled']), 'No recorded health follow-ups through this period.',5);
  table('fv548WithdrawalRows',r.withdrawals.filter(match).map(w=>[w.bird,w.product,w.date||'Not recorded',w.notes||'—',w.source||'Not recorded',w.status]),'No recorded withdrawal notes or review dates. This does not establish food safety.',6);
  table('fv548Expirations',r.expirations.map(x=>[x.date,x.name,x.status]),'No recorded supply expiry dates through this period.',3);
  $('fv548Quality').textContent=Object.entries(r.quality).map(([k,v])=>({excluded:'practice / void / trash excluded',duplicates:'duplicate fetched rows',invalidHealthDates:'invalid or future health dates',invalidReminderDates:'invalid reminder / expiry dates',missingBird:'health entries with missing registered bird',invalidLinkedReminder:'invalid reminder links',orphanCompletion:'unverified completion records',invalidReviewDates:'withdrawal review dates requiring verification'}[k])+': '+v).join(' · ');buttons();status('Health records refreshed.');
 }
 async function read(b,type,run){const data=[];for(let i=0;i<30000;i+=500){const q=await b.api.from('farm_records').select('id,record_type,payload,created_at').eq('farm_id',b.ctx.farm_id).eq('record_type',type).order('id',{ascending:true}).range(i,i+499);if(!same(b)||run!==serial)throw Error('Farm changed.');if(q.error)throw q.error;const batch=q.data||[];data.push(...batch);if(batch.length<500)return data;}throw Error('Record limit reached; no partial report shown.');}
 async function refresh(){sync();const b=scope;if(!b||saving)return;const run=++serial;loading=true;buttons();status('Loading actual health records…');try{const data=await Promise.all(['bird','hatch'].map(t=>read(b,t,run)));if(!same(b)||run!==serial)return;records=data.flat();render();}catch(e){if(same(b)&&run===serial){clear();status('Unable to load complete report: '+(e.message||e));}}finally{if(same(b)&&run===serial){loading=false;buttons();}}}
 async function findRecord(b,type,id){const q=await b.api.from('farm_records').select('id,record_type,payload').eq('farm_id',b.ctx.farm_id).eq('record_type',type).eq('id',id).maybeSingle();if(!same(b))throw Error('Farm changed.');if(q.error)throw q.error;return q.data;}
 function input(){const v={};for(const f of fields){const k=f[0].toLowerCase()+f.slice(1),e=$('fv548'+f);v[k]=f==='Confirmed'?e.checked:e.value;}return v;}
 async function save(){sync();const b=scope;if(!b||saving||loading||(!records&&!pending))return;saving=true;buttons();try{
  if(!pending){const v=input(),bird=records.find(r=>r.record_type==='bird'&&String(r.id)===v.bird);const payload=buildHealth(v,bird,today(),b.me.id);const fresh=await findRecord(b,'bird',bird.id);if(!fresh||!actual(fresh.payload))throw Error('Bird no longer available. Refresh and choose a saved bird.');if(!same(b))return;payload.fv434_bird_name=birdName(fresh);pending={id:root.crypto.randomUUID(),farm_id:b.ctx.farm_id,record_type:'hatch',created_by:b.me.id,payload};}
  const entry=pending;
  // Reuse request ID on retry; never create a second health entry when confirmation is uncertain.
  const q=await b.api.from('farm_records').insert(entry).select('id').single();if(!same(b))return;
  let confirmed=!q.error&&q.data?.id===entry.id;
  if(!confirmed){const existing=await findRecord(b,'hatch',entry.id);confirmed=existing?.id===entry.id&&existing.payload?.fv434_user_id===b.me.id&&existing.payload?.fv434_created_at===entry.payload.fv434_created_at&&existing.payload?.fv434_bird_id===entry.payload.fv434_bird_id;if(!confirmed)throw Error(q.error?.message||'Save not confirmed. Retry the same entry or check your records before leaving.');}
  pending=null;formReset();saveStatus('Actual health entry saved and confirmed.');saving=false;await refresh();
 }catch(e){if(same(b))saveStatus((pending?'Save not confirmed; the draft is locked to its original request ID. ':'')+(e.message||e));}finally{if(same(b)){saving=false;buttons();}}}
 $('fv548Refresh').onclick=refresh;$('fv548Save').onclick=save;for(const id of ['Horizon','Filter'])$('fv548'+id).onchange=render;$('fv548Search').oninput=render;
 $('fv548Calendar').onclick=()=>{if(!get())return;root.fv46Navigate?.('fvCommandPanel');$('fv436Refresh')?.click();$('fv436Panel')?.scrollIntoView({block:'start'});};
 $('fv548Supplies').onclick=()=>{if(!get())return;root.fv46Navigate?.('fvCommandPanel');$('fv435Refresh')?.click();$('fv435Panel')?.scrollIntoView({block:'start'});};
 $('fv548CSV').onclick=()=>{if(!report||!scope||!same(scope)||loading)return;const url=URL.createObjectURL(new Blob([csv(report)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='FlockVault-health-'+report.asOf+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 root.fv548HealthRefresh=refresh;sync();return {sync,refresh,save};
}
if(typeof module!=='undefined')module.exports={buildHealth,calculate,csv,init};else {root.fvInitHealthCenter=init;root.fv55HealthModel=calculate;}
})(typeof window==='undefined'?globalThis:window);
