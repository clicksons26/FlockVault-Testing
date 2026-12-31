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
 function issue(category,severity,headline,detail,records){issues.push({category,severity,headline,detail,records});}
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
  const missing=[];
  if(placeholder(first(p,'id','bird_id','birdId')))missing.push('bird ID');
  if(placeholder(first(p,'name','birdName','bird_name')))missing.push('name');
  if(placeholder(first(p,'breed')))missing.push('breed');
  if(placeholder(first(p,'sex')))missing.push('sex (may be too young to know)');
  if(!validDate(first(p,'hatch_date','hatchDate'))||first(p,'hatch_date','hatchDate')>today)missing.push('known/valid hatch date');
  if(missing.length)issue('details','review','Profile details: '+title(r),'Review when known: '+missing.join(', ')+'. Do not guess.',[ref(r)]);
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
function boot(doc){
 const $=id=>doc.getElementById(id),panel=$('fv613Panel');if(!panel)return;
 const run=$('fv613Run'),example=$('fv613Sample'),filter=$('fv613Filter'),status=$('fv613Status'),stats=$('fv613Stats'),list=$('fv613Issues'),summary=$('fv613Housing'),more=$('fv613More');
 const el=(parent,tag,value,cls)=>{const e=doc.createElement(tag);if(value!==null)e.textContent=value;if(cls)e.className=cls;parent.append(e);return e;};
 const scope=()=>{const b=root.__fvBreedingResultsBridge?.();return b?.manager===true&&b.api&&b.me?.id&&b.ctx?.farm_id&&!$('viewer')?.classList.contains('hidden')?{api:b.api,uid:String(b.me.id),farm:String(b.ctx.farm_id),manager:true}:null;};
 const same=(a,b)=>!!a&&!!b&&a.uid===b.uid&&a.farm===b.farm&&a.api===b.api;
 const visible=()=>!panel.hidden&&!panel.classList.contains('fv46off')&&panel.getClientRects().length>0;
 let current=null,version=0,data=null,sampleMode=false,busy=false,open=false,limit=60;
 function clear(){version++;data=null;busy=false;sampleMode=false;limit=60;filter.value='all';stats.replaceChildren();list.replaceChildren();summary.replaceChildren();more.hidden=true;}
 function sync(){const s=scope(),show=!!s&&visible();if(!(same(s,current)||!s&&!current)||open&&!show){clear();current=s;status.textContent=s?'Run a fresh check of saved records.':'Sign in as an owner / manager to review farm records.';}open=show;run.disabled=!s||busy;example.disabled=!s||busy;filter.disabled=!s||busy||!data;}
 const valid=(s,v)=>same(scope(),s)&&same(current,s)&&version===v&&visible();
 function button(host,label,action){const b=el(host,'button',label,'secondary');b.type='button';b.onclick=action;return b;}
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
  if(!found.length)el(list,'p',selected==='all'?'No findings in this checked snapshot.':'No findings in this category.');
  for(const x of found.slice(0,limit)){const item=el(list,'article',null,'card fv613-item');el(item,'span',(x.severity==='attention'?'Needs attention':'Optional review')+' · '+categories[x.category],'fv613-tag');el(item,'h3',x.headline);el(item,'p',x.detail);for(const r of x.records.slice(0,12)){const line=el(item,'div',null,'fv613-link');el(line,'span',r.title+' · Record ID: '+r.id);if(!sampleMode)button(line,'Review saved record',()=>jump(r,current,version));}if(x.records.length>12)el(item,'p','Plus '+(x.records.length-12)+' additional matches. Narrow the source view using Smart Search.');}
  more.hidden=found.length<=limit;more.textContent='Show more ('+Math.max(0,found.length-limit)+' remaining)';
 }
 async function refresh(demo){sync();const s=current;if(!s||busy||!visible())return;clear();const v=version;busy=true;status.textContent=demo?'Preparing local sample…':'Checking authorized farm records…';sync();try{const day=centralDay();if(demo){const x=sample(day);data=scan(x.rows,x.farm,day);sampleMode=true;}else{const rows=await read(s,()=>valid(s,v));if(!valid(s,v))return;data=scan(rows,s.farm,day);}if(valid(s,v))draw();}catch{if(valid(s,v)){data=null;sampleMode=false;stats.replaceChildren();list.replaceChildren();summary.replaceChildren();more.hidden=true;status.textContent='Could not complete a verified check. No partial results shown. Sign in again or retry.';}}finally{if(version===v&&same(scope(),s)&&same(current,s)){busy=false;sync();}}}
 run.onclick=()=>refresh(false);example.onclick=()=>refresh(true);filter.onchange=()=>{limit=60;draw();};more.onclick=()=>{limit+=60;draw();};
 root.fv613Sync=sync;root.setInterval(sync,250);sync();
}
if(typeof module!=='undefined')module.exports={scan,read,sample,categories};else if(root.document)boot(root.document);
})(typeof window==='undefined'?globalThis:window);
