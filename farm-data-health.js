/* Phase 61.3 - read-only, manager-scoped review of saved flock and hatch records. */
(function(root){
'use strict';
const text=v=>typeof v==='string'||typeof v==='number'?String(v).trim():'';
const norm=v=>text(v).normalize('NFKC').toLowerCase();
const first=(p,...keys)=>keys.map(k=>text(p[k])).find(Boolean)||'';
const yes=v=>v===true||v===1||['true','1'].includes(norm(v));
const placeholder=v=>!text(v)||['unknown','not recorded','not specified','n/a','unspecified','unassigned'].includes(norm(v));
const inactive=new Set(['sold','deceased','dead','rehomed','transferred','inactive','archived','lost','disposed','void','voided']);
const present=p=>!p._fv_trashed_at&&!p.trashed_at&&!p.archived_at&&!p._fv_archived_at&&!['archived','is_archived','voided','is_voided','sold'].some(k=>yes(p[k]))&&![p.status,p.bird_status].some(x=>inactive.has(norm(x)));
const testLabel=v=>/^(?:fv[ _-]*)?(?:test|practice|demo|qa)(?:[ _-]|$)/i.test(text(v));
const practice=p=>Object.keys(p).some(k=>(/^(?:is_test|test|test_mode|test_record|practice|is_practice)$/.test(k)||/^fv\d+_practice$/.test(k))&&yes(p[k]))||[first(p,'name','bird_name','birdName'),first(p,'id','bird_id','birdId')].some(testLabel)||['test','practice','demo','qa'].includes(norm(p.status));
const validDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(text(v))&&v>='1900-01-01'&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const count=v=>text(v)!==''&&Number.isSafeInteger(Number(v))&&Number(v)>=0?Number(v):null;
const addDays=(date,days)=>new Date(Date.parse(date+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
const centralDay=()=>{const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return parts.year+'-'+parts.month+'-'+parts.day;};
const categories={duplicate:'Possible duplicates',housing:'Housing & counts',details:'Missing details',incubation:'Incubation follow-up',nursery:'Nursery & hatch links'};
const types=['bird','pen','hatch'];
const title=(r)=>first(r.payload,'name','birdName','bird_name','pen_name','penName','label','title')||'Unnamed '+(r.record_type==='bird'?'bird':r.record_type==='pen'?'housing record':'hatch record');
const ref=(r,route)=>({id:text(r.id),title:title(r),route:route||(r.record_type==='bird'||r.record_type==='pen'?'viewer':r.payload.nursery_group===true?'nurseryPanel':'incubationPanel')});
const sorted=(a,b)=>text(a.created_at).localeCompare(text(b.created_at))||text(a.id).localeCompare(text(b.id));
function groupBy(rows,key){const m=new Map();for(const r of rows){const k=key(r);if(!k)continue;if(!m.has(k))m.set(k,[]);m.get(k).push(r);}return m;}
function scan(rows,farm,today){
 if(!validDate(today)||!farm||!Array.isArray(rows))throw Error('Invalid review scope.');
 const seen=new Set();
 for(const r of rows){if(r?.farm_id!==farm||!r.id||seen.has(r.id)||!types.includes(r.record_type)||!r.payload||typeof r.payload!=='object'||Array.isArray(r.payload))throw Error('Invalid or incomplete farm snapshot.');seen.add(r.id);}
 const real=rows.filter(r=>present(r.payload)&&!practice(r.payload)),issues=[];
 function issue(category,severity,headline,detail,records,extra={}){issues.push({category,severity,headline,detail,records,...extra});}
 const birds=real.filter(r=>r.record_type==='bird'),pens=real.filter(r=>r.record_type==='pen'),hatches=real.filter(r=>r.record_type==='hatch');
 const penIds=new Map(pens.map(r=>[text(r.id),r])),aliases=new Map(),strong=new Map(),occupancy=new Map(pens.map(r=>[text(r.id),0]));
 function alias(map,k,id){if(!k)return;const s=map.get(k)||new Set();s.add(id);map.set(k,s);}
 for(const r of pens){const p=r.payload,id=text(r.id);
  for(const v of [r.id,p.id,p.pen_id,p.penId,p.uuid])alias(strong,norm(v),id);
  for(const v of [r.id,p.id,p.pen_id,p.penId,p.uuid,p.name,p.pen_name,p.penName,p.label,p.pen_label,p.title])alias(aliases,norm(v),id);
 }
 function resolve(raw){const n=norm(raw);if(placeholder(raw))return {kind:'unassigned'};if(penIds.has(text(raw)))return {kind:'assigned',id:text(raw)};const s=strong.get(n)||aliases.get(n);return s?.size===1?{kind:'assigned',id:[...s][0]}:{kind:s?.size?'ambiguous':'unresolved'};}
 let assigned=0,unassigned=0,unresolved=0;
 for(const r of birds){const p=r.payload,raw=first(p,'pen','pen_id','penId','pen_name'),a=resolve(raw);
  if(a.kind==='assigned'){assigned++;occupancy.set(a.id,occupancy.get(a.id)+1);}
  else if(a.kind==='unassigned'){unassigned++;issue('housing','review','No pen assigned: '+title(r),'This active bird is not assigned to saved housing. It may be intentional.',[ref(r)]);}
  else {unresolved++;issue('housing','attention','Housing link needs review: '+title(r),(a.kind==='ambiguous'?'Multiple saved pens match ':'No active saved pen matches ')+'“'+raw+'”. This bird is not included in a named pen count.',[ref(r)]);}
  const missing=[],fields=[];
  const field=(key,label,value,unknownAllowed=false)=>{missing.push(label);fields.push({key,label,value,unknownAllowed});};
  if(placeholder(first(p,'id','bird_id','birdId')))field('id','bird ID',first(p,'id','bird_id','birdId'));
  if(placeholder(first(p,'name','birdName','bird_name')))field('name','name',first(p,'name','birdName','bird_name'));
  if(placeholder(first(p,'breed')))field('breed','breed',first(p,'breed'));
  if(placeholder(first(p,'sex')))field('sex','sex (may be too young to know)',first(p,'sex'),true);
  const hatchDate=first(p,'hatch_date','hatchDate');
  if(!validDate(hatchDate)||hatchDate>today)field('hatch_date','known/valid hatch date',hatchDate,placeholder(hatchDate));
  if(missing.length)issue('details','review','Profile details: '+title(r),'Review when known: '+missing.join(', ')+'. Do not guess.',[ref(r)],{missingFields:fields});
 }
 for(const [key,rs] of groupBy(birds,r=>norm(first(r.payload,'id','bird_id','birdId'))).entries())if(rs.length>1&&!placeholder(key))issue('duplicate','attention','Repeated bird ID: '+key,rs.length+' active profiles use the same recorded registration ID. Verify before editing or merging anything.',rs.map(r=>ref(r)));
 const birdFingerprint=r=>{const p=r.payload,n=first(p,'name','birdName','bird_name'),b=first(p,'breed'),s=first(p,'sex'),d=first(p,'hatch_date','hatchDate'),a=resolve(first(p,'pen','pen_id','penId','pen_name'));return ![n,b,s].some(placeholder)&&validDate(d)&&d<=today&&a.kind==='assigned'?JSON.stringify([norm(n),norm(b),norm(s),d,a.id]):'';};
 for(const rs of groupBy(birds,birdFingerprint).values())if(rs.length>1&&new Set(rs.map(r=>norm(first(r.payload,'id','bird_id','birdId')))).size>1)issue('duplicate','review','Similar bird profiles: '+title(rs[0]),'Same name, breed, sex, hatch date and resolved housing. These may be different birds; check their IDs.',rs.map(r=>ref(r)));
 for(const [key,ids] of aliases)if(ids.size>1&&[...ids].every(id=>norm(title(penIds.get(id)))===key))issue('housing','attention','Shared housing name: '+title(penIds.get([...ids][0])),'Multiple active housing records have this name. Assignments using only the name may be ambiguous.',[...ids].map(id=>ref(penIds.get(id))));
 const rawBatches=hatches.filter(r=>r.payload.incubation_batch===true),events=groupBy(hatches.filter(r=>r.payload.incubation_management_event===true),r=>text(r.payload.batch_id)),results=groupBy(hatches.filter(r=>r.payload.incubation_hatch_result===true),r=>text(r.payload.batch_id));
 const allBatchIds=new Set(rawBatches.map(r=>text(r.id))),batchRows=[],closed=new Map();
 for(const raw of rawBatches){let archived=false,p={...raw.payload};for(const e of (events.get(text(raw.id))||[]).slice().sort(sorted)){
  if(e.payload.action==='archive_batch')archived=true;else if(e.payload.action==='restore_batch')archived=false;
  else if(e.payload.action==='batch_correction'&&e.payload.changes&&typeof e.payload.changes==='object'&&!Array.isArray(e.payload.changes))p={...p,...e.payload.changes};
 }
 if(archived||!present(p)||practice(p))continue;
 const r={...raw,payload:p},rs=(results.get(text(r.id))||[]).slice().sort(sorted),latest=rs.at(-1);
 batchRows.push(r);
 if(latest){closed.set(text(r.id),latest.payload);
  if(rs.length>1)issue('duplicate','review','Multiple hatch results: '+title(r),'Saved results may be revisions. Review the latest outcome; do not delete prior history automatically.',[ref(r,'hatchResultsPanel')]);
  const set=count(p.eggs_set),hatched=count(latest.payload.hatched),unhatched=count(latest.payload.unhatched);
  if(hatched===null||!validDate(latest.payload.outcome_date)||latest.payload.outcome_date>today||set!==null&&hatched!==null&&(hatched>set||unhatched!==null&&hatched+unhatched>set))issue('incubation','attention','Hatch outcome needs review: '+title(r),'The latest saved result has missing/invalid dates or counts, or counts exceed eggs set.',[ref(r,'hatchResultsPanel')]);
 }else{
  const days=count(p.days),set=text(p.set_date),eggs=count(p.eggs_set),missing=[];
  if(placeholder(p.name))missing.push('batch name');if(placeholder(p.incubator))missing.push('incubator');if(placeholder(p.species)&&placeholder(p.breed))missing.push('species/breed');if(!validDate(set)||set>today)missing.push('valid set date');if(days===null||days<1||days>120)missing.push('incubation length');if(eggs===null||eggs<1)missing.push('egg count');
  if(missing.length)issue('details','review','Batch details: '+title(r),'Review: '+missing.join(', ')+'.',[ref(r)]);
  if(validDate(set)&&set<=today&&days!==null&&days>=1&&days<=120){const due=addDays(set,days);if(due<today)issue('incubation','attention','Expected hatch date passed: '+title(r),'Expected '+due+'; no active saved hatch result. Verify what happened before closing the batch.',[ref(r)]);}
 }
 }
 const dupBatch=r=>{const p=r.payload;return ![p.name,p.incubator].some(placeholder)&&validDate(p.set_date)&&count(p.eggs_set)>0?JSON.stringify([norm(p.name),norm(p.incubator),p.set_date,count(p.eggs_set),norm(p.species),norm(p.breed)]):'';};
 for(const rs of groupBy(batchRows,dupBatch).values())if(rs.length>1)issue('duplicate','review','Possible duplicate batch: '+title(rs[0]),'Same recorded name, incubator, set date, egg count, species and breed. Confirm whether these were separate sets.',rs.map(r=>ref(r)));
 const nursery=hatches.filter(r=>r.payload.nursery_group===true),gids=new Set(nursery.map(r=>text(r.id)));
 const groupEvents=hatches.filter(r=>r.payload.brooder_group_event===true),grouped=groupBy(groupEvents,r=>text(r.payload.group_id)),linked=groupBy(nursery,r=>text(r.payload.incubation_batch_id)),transfers=new Map();
 const nurseryFingerprint=r=>{const p=r.payload,raw=first(p,'brooder_pen_id','brooder_name');return ![p.name,raw].some(placeholder)&&validDate(p.hatch_date)&&count(p.hatched_count)>0?JSON.stringify([norm(p.name),p.hatch_date,norm(raw),count(p.hatched_count),norm(p.species),norm(p.breed),text(p.incubation_batch_id)]):'';};
 for(const rs of groupBy(nursery,nurseryFingerprint).values())if(rs.length>1)issue('duplicate','review','Possible duplicate nursery hatch: '+title(rs[0]),'Same recorded hatch name, date, housing, count and breed/species. Check whether they are distinct groups.',rs.map(r=>ref(r)));
 for(const r of nursery){const p=r.payload,ev=grouped.get(text(r.id))||[],initial=count(p.hatched_count),date=text(p.hatch_date),valid=validDate(date)&&date<=today,lossTransfer=ev.filter(e=>['loss','transfer'].includes(e.payload.action)),byId=new Map(lossTransfer.map(e=>[text(e.id),e])),voided=new Set(),notes=[];
  for(const e of ev.filter(e=>e.payload.action==='void')){const id=text(e.payload.voids_event_id);if(byId.has(id))voided.add(id);else notes.push('A correction points to a missing event.');}
  let used=0;
  for(const e of lossTransfer){if(voided.has(text(e.id)))continue;const n=count(e.payload.count);if(n===null||n<=0){notes.push('A loss or transfer count is missing/invalid.');continue;}used+=n;if(e.payload.action==='transfer')transfers.set(text(e.id),{group:r,event:e,n});}
  if(initial===null||!valid)notes.push('Original hatch count or hatch date is missing/invalid.');
  if(initial!==null&&used>initial)notes.push('Recorded losses and transfers ('+used+') exceed original hatch count ('+initial+').');
  if(notes.length)issue('nursery','attention','Nursery ledger: '+title(r),[...new Set(notes)].join(' '),[ref(r)]);
  if((initial===null||used<initial)&&resolve(first(p,'brooder_pen_id','brooder_name')).kind!=='assigned')issue('housing','review','Nursery housing: '+title(r),'The remaining group has no uniquely resolved saved brooder assignment. Group counts are separate from individual birds.',[ref(r)]);
  if(p.incubation_batch_id&&!allBatchIds.has(text(p.incubation_batch_id)))issue('nursery','review','Missing active/source batch link: '+title(r),'The explicitly linked source batch was not found among non-test, non-trashed saved batches. It may have been archived or removed.',[ref(r)]);
 }
 const reconciled=groupBy(groupEvents.filter(e=>e.payload.action==='reconcile'),e=>text(e.payload.transfer_event_id));
 for(const [id,t] of transfers){const rr=reconciled.get(id)||[],ns=rr.map(e=>count(e.payload.count??1)),sameGroup=rr.every(e=>!e.payload.group_id||text(e.payload.group_id)===text(t.group.id));
  if(ns.some(n=>n===null||n<=0)||!sameGroup||ns.reduce((s,n)=>s+(n??0),0)>t.n)issue('nursery','attention','Transfer reconciliation: '+title(t.group),'Recorded registrations/reconciliations do not match this transfer count or group. Review the ledger.',[ref(t.group)]);
  else if(t.n>ns.reduce((s,n)=>s+n,0)&&resolve(first(t.event.payload,'destination_pen_id','destination_name')).kind!=='assigned')issue('housing','attention','Graduated group housing: '+title(t.group),'A transfer has unreconciled group chicks but its destination is missing or ambiguous. Review before counting them in a pen.',[ref(t.group)]);
 }
 for(const [id,rs] of linked){const result=closed.get(id);if(!result)continue;const n=count(result.hatched),counts=rs.map(r=>count(r.payload.hatched_count));if(n!==null&&counts.every(x=>x!==null)&&counts.reduce((a,b)=>a+b,0)>n)issue('nursery','attention','Linked nursery counts exceed recorded result','Explicitly linked nursery groups total '+counts.reduce((a,b)=>a+b,0)+' vs '+n+' hatched in the latest saved outcome.',[...rs.map(r=>ref(r)),ref(batchRows.find(r=>text(r.id)===id),'hatchResultsPanel')]);}
 for(const r of birds){const id=text(r.payload.nursery_group_id);if(id&&!gids.has(id))issue('nursery','review','Bird nursery link: '+title(r),'The linked nursery group is not in the active saved snapshot. It may be historical or archived.',[ref(r)]);}
 issues.sort((a,b)=>(a.severity==='attention'?0:1)-(b.severity==='attention'?0:1)||a.category.localeCompare(b.category)||a.headline.localeCompare(b.headline));
 return {today,issues,counts:{birds:birds.length,pens:pens.length,assigned,unassigned,unresolved,batches:batchRows.length,openBatches:batchRows.length-closed.size,nursery:nursery.length,excluded:rows.length-real.length},penCounts:pens.map(r=>({name:title(r),count:occupancy.get(text(r.id)),id:text(r.id)})).sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))};
}
async function read(scope,guard){
 if(!scope?.manager||!scope?.api||!scope.uid||!scope.farm)throw Error('Manager access required.');
 const verify=async()=>{const {data,error}=await scope.api.auth.getUser();if(error||data?.user?.id!==scope.uid||!guard())throw Error('Account changed.');};
 await verify();const rows=[],seen=new Set();
 for(let offset=0;offset<30000;offset+=500){
  if(!guard())throw Error('Account changed.');
  const {data,error}=await scope.api.from('farm_records').select('id,farm_id,record_type,payload,created_at').eq('farm_id',scope.farm).in('record_type',types).order('id',{ascending:true}).range(offset,offset+499);
  if(error||!Array.isArray(data)||!guard()||data.length>500)throw Error('Farm records unavailable.');
  for(const r of data){if(r?.farm_id!==scope.farm||!r.id||seen.has(r.id)||!types.includes(r.record_type))throw Error('Farm scope changed.');seen.add(r.id);rows.push(r);}
  if(data.length<500){await verify();return rows;}
 }
 throw Error('Review limit reached. No partial result displayed.');
}
function sample(today){
 const farm='phase613-local-example',row=(id,record_type,payload)=>({id,farm_id:farm,record_type,payload,created_at:today}),day=addDays(today,-30);
 return {farm,rows:[row('pen1','pen',{name:'North Yard'}),row('pen2','pen',{name:'Copper Yard'}),row('bird1','bird',{name:'Copper hen',id:'C-01',breed:'Marans',sex:'Hen/Female',hatch_date:day,pen:'pen2'}),row('bird2','bird',{name:'Copper hen duplicate',id:'C-01',breed:'Marans',sex:'Unknown',pen:'missing-pen'}),row('bird3','bird',{name:'Young pullet',id:'C-02',breed:'Silkie',sex:'Unknown'}),row('batch1','hatch',{incubation_batch:true,name:'Copper batch',species:'Chicken',breed:'Marans',incubator:'Hatch House',eggs_set:12,set_date:day,days:21}),row('batch2','hatch',{incubation_batch:true,name:'Copper batch',species:'Chicken',breed:'Marans',incubator:'Hatch House',eggs_set:12,set_date:day,days:21}),row('group1','hatch',{nursery_group:true,name:'Silkie nursery',hatch_date:day,hatched_count:4,brooder_pen_id:'pen1'}),row('loss1','hatch',{brooder_group_event:true,action:'loss',group_id:'group1',count:5})]};
}
/* Phase 61.4: deterministic review tasks and separate manager-only status metadata. */
const reviewTable='fv_cleanup_reviews',reviewCols='farm_id,finding_key,review_state,version,updated_by,updated_at';
const reviewStates=new Set(['pending','reviewed','intentional_unknown']);
const keyValid=k=>typeof k==='string'&&/^[a-f0-9]{64}$/.test(k);
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
async function hash(value){
 const bytes=new TextEncoder().encode(JSON.stringify(canonical(value)));
 const digest=await root.crypto.subtle.digest('SHA-256',bytes);
 return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function cleanupTasks(report,rows){
 const byId=new Map(rows.map(r=>[text(r.id),r])),links=new Map(),items=[];
 for(const r of rows){if(!present(r.payload)||practice(r.payload))continue;for(const id of new Set(['batch_id','group_id','incubation_batch_id','nursery_group_id'].map(k=>text(r.payload[k])).filter(Boolean))){const arr=links.get(id)||[];arr.push(r);links.set(id,arr);}}
 for(const x of report.issues){
  const refs=x.records.slice().sort((a,b)=>a.id.localeCompare(b.id));
  if(!x.missingFields?.length){
   const related=new Map();for(const r of refs){for(const source of [byId.get(r.id),...(links.get(r.id)||[])])if(source)related.set(text(source.id),source);}
   const src=[...related.values()].sort((a,b)=>String(a.id).localeCompare(String(b.id))).map(r=>[r.id,r.record_type,r.payload]);
   items.push({category:x.category,severity:x.severity,headline:x.headline,detail:x.detail,records:refs,unknownAllowed:false,signature:['fv614/general',x.category,x.severity,norm(x.headline),norm(x.detail),refs.map(r=>r.id),src]});
  }else for(const f of x.missingFields){
   items.push({category:x.category,severity:x.severity,headline:refs[0].title+' · '+f.label,detail:f.unknownAllowed?'Leave this field unknown until you have reliable information.':'Review the missing or invalid field in the original profile. Do not guess.',records:refs,unknownAllowed:f.unknownAllowed===true,signature:['fv614/bird-field',refs[0].id,f.key,f.value,f.unknownAllowed]});
  }
 }
 const out=[],seen=new Set();
 for(let i=0;i<items.length;i+=100){const group=await Promise.all(items.slice(i,i+100).map(async item=>{const {signature,...task}=item;return {...task,key:await hash(signature)};}));for(const task of group)if(!seen.has(task.key)){seen.add(task.key);out.push(task);}}
 return out;
}
function validReview(row,farm){return row?.farm_id===farm&&keyValid(row.finding_key)&&reviewStates.has(row.review_state)&&Number.isSafeInteger(row.version)&&row.version>=1&&typeof row.updated_by==='string'&&row.updated_by.length>0&&typeof row.updated_at==='string';}
async function verifyReview(s,guard){if(!s?.manager||!s.api||!s.uid||!s.farm||!guard())throw Error('Manager session changed.');const result=await s.api.auth.getUser();if(result.error||result.data?.user?.id!==s.uid||!guard())throw Error('Account changed.');}
async function readReviews(s,guard){
 await verifyReview(s,guard);const marks=new Map();
 for(let i=0;i<30000;i+=500){if(!guard())throw Error('Session changed.');
  const {data,error}=await s.api.from(reviewTable).select(reviewCols).eq('farm_id',s.farm).order('finding_key',{ascending:true}).range(i,i+499);
  if(error||!Array.isArray(data)||data.length>500||!guard())throw Error('Review states unavailable.');
  for(const row of data){if(!validReview(row,s.farm)||marks.has(row.finding_key))throw Error('Review state scope changed.');marks.set(row.finding_key,row);}
  if(data.length<500){await verifyReview(s,guard);return marks;}
 }
 throw Error('Review state limit reached. No partial list displayed.');
}
function stateFor(task,marks){const state=marks.get(task.key)?.review_state||'pending';return state==='intentional_unknown'&&!task.unknownAllowed?'pending':state;}
function reviewSummary(tasks,marks){const total=tasks.length,pending=tasks.filter(t=>stateFor(t,marks)==='pending').length,unknown=tasks.filter(t=>stateFor(t,marks)==='intentional_unknown').length;return {total,pending,unknown,reviewed:total-pending-unknown};}
async function saveReview(s,guard,task,state,prior){
 if(!keyValid(task?.key)||!reviewStates.has(state)||state==='intentional_unknown'&&!task.unknownAllowed||prior&&(!validReview(prior,s.farm)||prior.finding_key!==task.key))throw Error('Invalid review action.');
 await verifyReview(s,guard);
 const next=prior?prior.version+1:1;
 let q=s.api.from(reviewTable);
 const patch={review_state:state,updated_by:s.uid,version:next,updated_at:new Date().toISOString()};
 if(prior)q=q.update(patch).eq('farm_id',s.farm).eq('finding_key',task.key).eq('version',prior.version);
 else q=q.insert({farm_id:s.farm,finding_key:task.key,...patch});
 const {data,error}=await q.select(reviewCols).maybeSingle();
 if(error||!guard()||!validReview(data,s.farm)||data.finding_key!==task.key||data.review_state!==state||data.version!==next||data.updated_by!==s.uid)throw Error('Review save not confirmed. Refresh status to resolve conflicts.');
 await verifyReview(s,guard);return data;
}

/* Phase 61.4.1: scoped bird corrections using the existing profile history format. */
const profileFields=['name','breed','sex','hatch_date','pen'];
function birdDetails(r){const p=r.payload;return {name:first(p,'name','birdName','bird_name'),breed:first(p,'breed'),sex:first(p,'sex'),hatch_date:first(p,'hatch_date','hatchDate'),pen:first(p,'pen','pen_id','penId','pen_name')};}
function editableBird(r){return r?.record_type==='bird'&&r.payload&&present(r.payload)&&!practice(r.payload);}
function editablePens(rows){return rows.filter(r=>r.record_type==='pen'&&present(r.payload)&&!practice(r.payload));}
function correctionPayload(r,changes,rows,today,uid){
 if(!editableBird(r)||!uid||!validDate(today)||!changes||Array.isArray(changes)||!Object.keys(changes).length)throw Error('No valid correction selected.');
 const old=r.payload,next={...old};
 for(const [key,value] of Object.entries(changes)){
  if(!profileFields.includes(key)||typeof value!=='string')throw Error('This field is protected.');
  const v=value.trim();
  if(['name','breed'].includes(key)&&(!v||v.length>120))throw Error('Enter a name or breed of up to 120 characters.');
  if(key==='sex'&&!['Hen/Female','Roo/Male','Unknown',''].includes(v))throw Error('Select a valid sex or leave it unknown.');
  if(key==='hatch_date'&&v&&(!validDate(v)||v>today))throw Error('Choose a valid hatch date that is not in the future.');
  if(key==='pen'){
   const p=v?editablePens(rows).find(x=>x.id===v&&x.farm_id===r.farm_id):null;
   if(v&&!p)throw Error('Selected housing is no longer available. Run a fresh check.');
   // Existing housing readers accept both the saved record ID and the app's pen ID.
   const all=editablePens(rows),preferred=p?String(p.payload.id||p.id):'';
   const matches=p?all.filter(x=>[x.id,x.payload.id,x.payload.pen_id,x.payload.penId,x.payload.uuid].some(y=>norm(y)===norm(preferred))):[];
   const dest=p?(matches.length===1?preferred:String(p.id)):null;
   next.pen=dest;
   for(const alias of ['pen_id','penId','pen_name'])if(Object.hasOwn(old,alias))next[alias]=alias==='pen_name'?(p?title(p):null):dest;
  }else{
   next[key]=key==='hatch_date'&&!v?null:v;
   const aliases=key==='name'?['birdName','bird_name']:key==='hatch_date'?['hatchDate']:[];
   for(const a of aliases)if(Object.hasOwn(old,a))next[a]=next[key];
  }
 }
 const now=new Date().toISOString(),prior={...old};delete prior._fv_451_history;
 next._fv_451_history=[...(Array.isArray(old._fv_451_history)?old._fv_451_history.slice(-14):[]),{at:now,action:'edit bird profile',previous:prior}];
 next._fv_451_modified_at=now;next._fv_451_modified_by=uid;next._fv_profile_edited_at=now;next._fv_profile_edited_by=uid;
 return next;
}
async function saveCorrection(s,guard,r,changes,today){
 await verifyReview(s,guard);
 if(r.farm_id!==s.farm||!editableBird(r))throw Error('Record scope changed.');
 const rows=await read(s,guard),fresh=rows.find(x=>x.id===r.id);
 if(!editableBird(fresh)||JSON.stringify(canonical(fresh.payload))!==JSON.stringify(canonical(r.payload)))throw Error('This bird changed since the check. Cancel and run a new check.');
 const payload=correctionPayload(fresh,changes,rows,today,s.uid);
 await verifyReview(s,guard);
 const {data,error}=await s.api.from('farm_records').update({payload}).eq('farm_id',s.farm).eq('record_type','bird').eq('id',r.id).eq('payload',JSON.stringify(fresh.payload)).select('id,farm_id,record_type,payload').single();
 if(error||!data||data.id!==r.id||data.farm_id!==s.farm||data.record_type!=='bird'||JSON.stringify(canonical(payload))!==JSON.stringify(canonical(data.payload)))throw Error('Edit not confirmed. Cancel and run a fresh check before retrying.');
 return data;
}

function boot(doc){
 const $=id=>doc.getElementById(id),panel=$('fv613Panel');if(!panel)return;
 const run=$('fv613Run'),example=$('fv613Sample'),filter=$('fv613Filter'),status=$('fv613Status'),stats=$('fv613Stats'),list=$('fv613Issues'),summary=$('fv613Housing'),more=$('fv613More');
 const el=(parent,tag,value,cls)=>{const e=doc.createElement(tag);if(value!==null)e.textContent=value;if(cls)e.className=cls;parent.append(e);return e;};
 const scope=()=>{const b=root.__fvBreedingResultsBridge?.();return b?.manager===true&&b.api&&b.me?.id&&b.ctx?.farm_id&&!$('viewer')?.classList.contains('hidden')?{api:b.api,uid:String(b.me.id),farm:String(b.ctx.farm_id),manager:true}:null;};
 const same=(a,b)=>!!a&&!!b&&a.uid===b.uid&&a.farm===b.farm&&a.api===b.api;
 const visible=()=>!panel.hidden&&!panel.classList.contains('fv46off')&&panel.getClientRects().length>0;
 let current=null,version=0,data=null,sampleMode=false,busy=false,open=false,limit=60,editor=null;
 function clear(){if(editor){const d=editor;editor=null;d.close();d.remove();}version++;data=null;busy=false;sampleMode=false;resetCleanup();limit=60;filter.value='all';stats.replaceChildren();list.replaceChildren();summary.replaceChildren();more.hidden=true;}
 function sync(){const s=scope(),show=!!s&&visible();if(!(same(s,current)||!s&&!current)||open&&!show){clear();current=s;status.textContent=s?'Run a fresh check of saved records.':'Sign in as an owner / manager to review farm records.';}open=show;run.disabled=!s||busy||reviewBusy;example.disabled=!s||busy||reviewBusy;filter.disabled=!s||busy||reviewBusy||!data;cleanupControlsSync();}
 const valid=(s,v)=>same(scope(),s)&&same(current,s)&&version===v&&visible();
 function button(host,label,action){const b=el(host,'button',label,'secondary');b.type='button';b.onclick=action;return b;}
 // The original report remains read-only; review status and explicit profile corrections are separate.
 const cleanupBar=el(status.parentElement,'section',null,'card');cleanupBar.id='fv614Bar';cleanupBar.hidden=true;status.after(cleanupBar);
 el(cleanupBar,'h3','Farm Cleanup Center');
 const cleanupControls=el(cleanupBar,'div',null,'fv613-actions');
 const cleanupToggle=button(cleanupControls,'Open cleanup checklist',()=>toggleCleanup());
 const stateLabel=el(cleanupControls,'label','Cleanup status');const stateFilter=el(stateLabel,'select',null);stateFilter.id='fv614State';
 for(const [v,label] of [['pending','Pending'],['reviewed','Reviewed'],['intentional_unknown','Intentionally unknown'],['all','All cleanup tasks']]){const o=el(stateFilter,'option',label);o.value=v;}
 const reviewReload=button(cleanupControls,'Refresh review status',()=>loadCleanup());
 const exportButton=button(cleanupControls,'Export review statuses',()=>exportReviews());
 const reviewStats=el(cleanupBar,'p',null);reviewStats.id='fv614Stats';
 const reviewNotice=el(cleanupBar,'p',null,'muted');reviewNotice.id='fv614Notice';reviewNotice.setAttribute('role','status');
 let cleanupMode=false,reviewBusy=false,reviewReady=false,reviewNoticeText='',tasks=[],marks=new Map(),sourceRows=null;
 function resetCleanup(){cleanupMode=false;reviewBusy=false;reviewReady=false;reviewNoticeText='';sourceRows=null;tasks=[];marks=new Map();stateFilter.value='pending';reviewStats.textContent='';reviewNotice.textContent='';cleanupBar.hidden=true;}
 function cleanupControlsSync(){cleanupBar.hidden=!data||!current;cleanupToggle.textContent=cleanupMode?'Back to health report':'Open cleanup checklist';cleanupToggle.disabled=busy||reviewBusy;
  stateLabel.hidden=!cleanupMode;reviewReload.hidden=!cleanupMode;exportButton.hidden=!cleanupMode||sampleMode;reviewStats.hidden=!cleanupMode;reviewNotice.hidden=!cleanupMode;
  stateFilter.disabled=!reviewReady||reviewBusy;reviewReload.disabled=reviewBusy||!data;exportButton.disabled=!reviewReady||reviewBusy;
 }
 function exportReviews(){if(sampleMode||!reviewReady||reviewBusy||!valid(current,version))return;const value={format:'flockvault-cleanup-reviews-v1',farm_id:current.farm,exported_at:new Date().toISOString(),reviews:[...marks.values()]};const href=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'})),a=doc.createElement('a');a.href=href;a.download='FlockVault-Cleanup-Reviews-'+data.today+'.json';a.click();root.setTimeout(()=>URL.revokeObjectURL(href),1000);}
 function toggleCleanup(){if(!data||busy||reviewBusy||editor||!valid(current,version))return;cleanupMode=!cleanupMode;limit=60;filter.value='all';stateFilter.value='pending';if(cleanupMode){void loadCleanup();}else draw();}
 async function loadCleanup(){const s=current,v=version;if(!cleanupMode||!data||!sourceRows||reviewBusy||editor||!valid(s,v))return;
  reviewBusy=true;reviewReady=false;reviewNoticeText=sampleMode?'Preparing fictional checklist…':'Loading saved cleanup statuses…';draw();sync();
  try{const next=await cleanupTasks(data,sourceRows),loaded=sampleMode?marks:await readReviews(s,()=>valid(s,v)&&cleanupMode);if(!valid(s,v)||!cleanupMode)return;tasks=next;marks=loaded;reviewReady=true;reviewNoticeText=sampleMode?'Sample only: review decisions are temporary and never saved to the cloud.':'Saved review statuses sync across this farm’s owners and managers. Reviewed means acknowledged, not corrected.';
  }catch{if(valid(s,v)&&cleanupMode){tasks=[];marks=new Map();reviewReady=false;reviewNoticeText='Could not verify saved review statuses. Refresh review status or return to the health report; no unsaved decisions are assumed.';}}
  finally{if(valid(s,v)&&cleanupMode){reviewBusy=false;draw();sync();}}
 }
 async function markTask(task,state){const s=current,v=version;if(!reviewReady||reviewBusy||editor||!cleanupMode||!tasks.includes(task)||!valid(s,v)||state==='intentional_unknown'&&!task.unknownAllowed)return;
  reviewBusy=true;reviewNoticeText=sampleMode?'Recording temporary sample decision…':'Saving review status…';draw();sync();
  try{let row;if(sampleMode){row={finding_key:task.key,review_state:state,version:(marks.get(task.key)?.version||0)+1};}
   else row=await saveReview(s,()=>valid(s,v)&&cleanupMode,task,state,marks.get(task.key));if(!valid(s,v)||!cleanupMode)return;marks.set(task.key,row);reviewNoticeText=sampleMode?'Sample decision recorded. No cloud write.':'Review status saved. Original farm record unchanged.';
  }catch{if(valid(s,v)&&cleanupMode){reviewReady=false;reviewNoticeText='Save not confirmed. Refresh review status before making another decision.';}}
  finally{if(valid(s,v)&&cleanupMode){reviewBusy=false;draw();sync();}}
 }
  function recordActions(line,r){
  const saved=sourceRows?.find(x=>x.id===r.id);
  if(editableBird(saved))button(line,'✏️ Edit bird details',()=>openCorrection(saved)).disabled=reviewBusy||!!editor;
  if(!sampleMode)button(line,'Review saved record',()=>jump(r,current,version)).disabled=reviewBusy||!!editor;
 }
 function openCorrection(r){
  const s=current,v=version,demo=sampleMode;if(!cleanupMode||!reviewReady||reviewBusy||editor||!valid(s,v)||!editableBird(r))return;
  const d=el(doc.body,'dialog',null);editor=d;d.id='fv6141Edit';d.style.cssText='width:440px;max-width:calc(100vw - 28px);max-height:88vh;overflow:auto;box-sizing:border-box;padding:16px';
  const form=el(d,'form',null),info=birdDetails(r),fields={};
  el(form,'h3','Edit bird · '+title(r));el(form,'p',demo?'SAMPLE ONLY · changes are temporary.':'Only explicitly changed fields will be saved. The previous profile is preserved in edit history.');
  el(form,'p','Registration ID: '+(first(r.payload,'id','bird_id','birdId')||'not recorded')+' · linked IDs and hatch/nursery ledgers are protected.','muted');
  function field(key,label,options){
   const l=el(form,'label',label);l.style.cssText='display:block;margin:8px 0';const input=el(l,options?'select':'input',null);input.name=key;input.style.cssText='display:block;width:100%;box-sizing:border-box';
   if(options){for(const [val,name] of options){const o=el(input,'option',name);o.value=val;}if(key==='sex'&&!options.some(x=>x[0]===info.sex)){const o=el(input,'option',info.sex+' (saved)');o.value=info.sex;}input.value=key==='pen'?'__keep':info[key];}
   else{input.value=info[key];input.maxLength=120;if(key==='hatch_date'){input.placeholder='YYYY-MM-DD';input.maxLength=10;}}
   fields[key]=input;
  }
  field('name','Bird name');field('breed','Breed');field('sex','Sex',[['','Not recorded'],['Hen/Female','Hen / female'],['Roo/Male','Roo / male'],['Unknown','Unknown']]);field('hatch_date','Hatch date (YYYY-MM-DD, blank if unknown)');
  field('pen','Assigned pen',[['__keep','Keep current: '+(info.pen||'Unassigned')],['','Unassigned'],...editablePens(sourceRows).map(p=>[p.id,title(p)+' · '+p.id.slice(0,8)])]);
  const msg=el(form,'p',null);msg.setAttribute('role','status');const save=el(form,'button','Save corrections');save.type='submit';const cancel=button(form,'Cancel',()=>d.close());
  const initial=Object.fromEntries(Object.entries(fields).map(([k,e])=>[k,e.value]));
  const guard=()=>editor===d&&valid(s,v)&&cleanupMode&&sampleMode===demo;
  let saving=false;
  d.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
  d.addEventListener('close',()=>{if(editor===d)editor=null;d.remove();if(valid(s,v))sync();});
  form.onsubmit=async e=>{
   e.preventDefault();if(saving||!guard())return;
   const changes=Object.fromEntries(Object.entries(fields).filter(([k,e])=>e.value!==initial[k]).map(([k,e])=>[k,e.value]));
   if(!Object.keys(changes).length){msg.textContent='No changes to save.';return;}
   saving=true;save.disabled=true;cancel.disabled=true;msg.textContent='Verifying correction…';
   try{
    correctionPayload(r,changes,sourceRows,centralDay(),demo?'sample':s.uid);
    if(demo){const patch=correctionPayload(r,changes,sourceRows,centralDay(),'sample');sourceRows=sourceRows.map(x=>x.id===r.id?{...x,payload:patch}:x);}
    else await saveCorrection(s,guard,r,changes,centralDay());
    if(!guard())return;
    editor=null;d.close();d.remove();reviewBusy=true;reviewReady=false;reviewNoticeText='Correction saved. Rechecking findings…';draw();sync();
    try{
     if(!demo){try{await root.__fvRefreshBirdViews?.();}catch{/* Recheck from the server even if another dashboard failed to refresh. */}
      const rows=await read(s,()=>valid(s,v)&&cleanupMode);if(!valid(s,v))return;sourceRows=rows;}
     data=scan(sourceRows,demo?r.farm_id:s.farm,centralDay());
     reviewBusy=false;await loadCleanup();
     if(valid(s,v)&&reviewReady){reviewNoticeText=demo?'Sample corrected. Nothing saved to the cloud.':'Correction saved and verified. Checklist refreshed; fixed findings disappear automatically.';draw();sync();}
    }catch{if(valid(s,v)){clear();status.textContent='Correction saved, but recheck failed. Run a new health check before further edits.';sync();}}
   }catch(e){if(guard()){msg.textContent=e.message||'Correction not confirmed. Run a fresh check.';saving=false;save.disabled=false;cancel.disabled=false;}}
  };
  d.showModal();sync();
 }

 function drawCleanup(){
  list.replaceChildren();reviewNotice.textContent=reviewNoticeText;reviewStats.textContent='';
  if(!reviewReady){more.hidden=true;return;}
  const counts=reviewSummary(tasks,marks);reviewStats.textContent=counts.pending+' pending · '+counts.reviewed+' reviewed · '+counts.unknown+' intentionally unknown · '+counts.total+' current tasks';
  const found=tasks.filter(t=>(filter.value==='all'||filter.value===t.category)&&(stateFilter.value==='all'||stateFor(t,marks)===stateFilter.value));
  if(!found.length)el(list,'p','No cleanup tasks match this filter. Resolved findings disappear on a new health check.');
  for(const t of found.slice(0,limit)){const item=el(list,'article',null,'card fv613-item');item.dataset.fv614Key=t.key;const state=stateFor(t,marks);el(item,'span',(state==='pending'?'Pending':state==='reviewed'?'Reviewed':'Intentionally unknown')+' · '+categories[t.category],'fv613-tag');el(item,'h3',t.headline);el(item,'p',t.detail);
   for(const r of t.records.slice(0,12)){const line=el(item,'div',null,'fv613-link');el(line,'span',r.title+' · Record ID: '+r.id);recordActions(line,r);}
   if(t.records.length>12)el(item,'p','Plus '+(t.records.length-12)+' additional matches.');
   const actions=el(item,'div',null,'fv613-actions');
   if(state==='pending'){button(actions,'Mark reviewed',()=>markTask(t,'reviewed')).disabled=reviewBusy;if(t.unknownAllowed)button(actions,'Mark intentionally unknown',()=>markTask(t,'intentional_unknown')).disabled=reviewBusy;}
   else button(actions,'Reopen task',()=>markTask(t,'pending')).disabled=reviewBusy;
  }
  more.hidden=found.length<=limit;more.disabled=reviewBusy;more.textContent='Show more ('+Math.max(0,found.length-limit)+' remaining)';
 }
 stateFilter.onchange=()=>{limit=60;draw();};

 async function jump(r,s,v){if(sampleMode||!valid(s,v))return;const {data,error}=await s.api.auth.getUser().catch(()=>({error:true}));if(error||data?.user?.id!==s.uid||!valid(s,v))return;root.fv46Navigate?.(r.route);const target=$(r.route);if(!target)return;
  const still=()=>same(scope(),s)&&!target.hidden&&!target.classList.contains('fv46off')&&target.getClientRects().length>0;
  if(r.route==='incubationPanel')$('incReload')?.click();
  if(r.route==='hatchResultsPanel'){const select=$('hrBatch');if(select&&[...select.options].some(o=>o.value===r.id)){select.value=r.id;select.dispatchEvent(new Event('change'));}}
  for(let i=0;i<20&&still();i++){const match=[...target.querySelectorAll('[data-fv612-record]')].find(e=>e.dataset.fv612Record===r.id);if(match){for(let p=match.parentElement;p&&p!==target;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;if(match.getClientRects().length){match.classList.add('fv613-focus');match.tabIndex=-1;match.focus({preventScroll:true});match.scrollIntoView({block:'center'});root.setTimeout(()=>match.classList.remove('fv613-focus'),2500);return;}}await new Promise(resolve=>root.setTimeout(resolve,150));}
  if(still()){const h=target.querySelector('h2');if(h){h.tabIndex=-1;h.focus({preventScroll:true});h.scrollIntoView({block:'start'});}}
 }
 function draw(){if(!data||!same(current,scope()))return;stats.replaceChildren();list.replaceChildren();summary.replaceChildren();const c=data.counts,attention=data.issues.filter(x=>x.severity==='attention').length;
  for(const [name,value] of [['Needs attention',attention],['Suggestions',data.issues.length-attention],['Active bird profiles',c.birds],['Open incubation batches',c.openBatches]]){const card=el(stats,'div',null,'fv613-stat');el(card,'strong',String(value));el(card,'span',name);}
  el(summary,'p',c.assigned+' assigned · '+c.unassigned+' unassigned · '+c.unresolved+' unresolved / ambiguous · '+c.birds+' individual bird profiles total.');
  el(summary,'p','Saved housing counts only. Nursery group counts are separate and are not added to individual profiles. This is not a physical headcount.','muted');
  const details=el(summary,'details',null);el(details,'summary','View '+c.pens+' housing counts');for(const p of data.penCounts)el(details,'p',p.name+' — '+p.count+' registered bird(s)');
  const selected=filter.value,found=data.issues.filter(x=>selected==='all'||x.category===selected);status.textContent=(sampleMode?'SAMPLE ONLY · fictional data · no cloud records read. ':'Saved snapshot · '+data.today+' CT · ')+data.issues.length+' finding(s). '+c.excluded+' archived / inactive / test rows omitted. '+(data.issues.length===0?'No issues found by these checks.':'Review findings before making changes.');
  cleanupControlsSync();if(cleanupMode){drawCleanup();return;}more.disabled=false;
  if(!found.length)el(list,'p',selected==='all'?'No findings in this checked snapshot.':'No findings in this category.');
  for(const x of found.slice(0,limit)){const item=el(list,'article',null,'card fv613-item');el(item,'span',(x.severity==='attention'?'Needs attention':'Optional review')+' · '+categories[x.category],'fv613-tag');el(item,'h3',x.headline);el(item,'p',x.detail);for(const r of x.records.slice(0,12)){const line=el(item,'div',null,'fv613-link');el(line,'span',r.title+' · Record ID: '+r.id);if(!sampleMode)button(line,'Review saved record',()=>jump(r,current,version));}if(x.records.length>12)el(item,'p','Plus '+(x.records.length-12)+' additional matches. Narrow the source view using Smart Search.');}
  more.hidden=found.length<=limit;more.textContent='Show more ('+Math.max(0,found.length-limit)+' remaining)';
 }
 async function refresh(demo){sync();const s=current;if(!s||busy||reviewBusy||editor||!visible())return;clear();const v=version;busy=true;status.textContent=demo?'Preparing local sample…':'Checking authorized farm records…';sync();try{const day=centralDay();if(demo){const x=sample(day);data=scan(x.rows,x.farm,day);sourceRows=x.rows;sampleMode=true;}else{const rows=await read(s,()=>valid(s,v));if(!valid(s,v))return;data=scan(rows,s.farm,day);sourceRows=rows;}if(valid(s,v))draw();}catch{if(valid(s,v)){data=null;sampleMode=false;resetCleanup();stats.replaceChildren();list.replaceChildren();summary.replaceChildren();more.hidden=true;status.textContent='Could not complete a verified check. No partial results shown. Sign in again or retry.';}}finally{if(version===v&&same(scope(),s)&&same(current,s)){busy=false;sync();}}}
 run.onclick=()=>refresh(false);example.onclick=()=>refresh(true);filter.onchange=()=>{limit=60;draw();};more.onclick=()=>{limit+=60;draw();};
 root.fv613Sync=sync;root.setInterval(sync,250);sync();
}
if(typeof module!=='undefined')module.exports={scan,read,sample,categories,cleanupTasks,readReviews,saveReview,stateFor,reviewSummary,editableBird,birdDetails,correctionPayload,saveCorrection};else if(root.document)boot(root.document);
})(typeof window==='undefined'?globalThis:window);
