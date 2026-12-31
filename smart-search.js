/* Phase 61.2 — read-only, account-scoped farm quick find. */
(function(root){
'use strict';
const categories={bird:'Birds & breeds',pen:'Pens & brooders',machine:'Incubators',batch:'Hatch batches',nursery:'Nursery groups',pet:'Pets & litters',breeding:'Breeding plans',project:'Farm projects',task:'Tasks & reminders',sale:'Sales'};
const clean=v=>typeof v==='string'||typeof v==='number'?String(v).trim().slice(0,220):'';
const truth=v=>v===true||v===1||v==='1'||v==='true';
const inactive=p=>!!(p._fv_trashed_at||p.trashed_at||p.archived_at||p._fv_archived_at||truth(p.archived)||truth(p.is_archived)||truth(p.voided)||truth(p.is_voided));
const practice=p=>Object.keys(p).some(k=>(/^(is_test|test|test_mode|test_record|practice|is_practice)$/.test(k)||/^fv\d+_practice$/.test(k))&&truth(p[k]));
const norm=v=>String(v??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function index(farm,family,projects,scope){
 const entries=[],seen=new Set(),actual=(farm||[]).filter(r=>r.farm_id===scope.farm&&r.id&&r.payload&&!inactive(r.payload)&&!practice(r.payload));
 const birds=new Map(actual.filter(r=>r.record_type==='bird').map(r=>[String(r.id),r.payload]));
 const pens=new Map(actual.filter(r=>r.record_type==='pen').flatMap(r=>[[String(r.id),r.payload],[String(r.payload.id||r.id),r.payload]]));
 const birdName=id=>{const p=birds.get(String(id));return p&&clean(p.name||p.bird_name||p.birdName)||'';};
 const penName=id=>{const p=pens.get(String(id));return p?clean(p.name||p.pen_name||p.penName||p.label):clean(id);};
 const events=new Map();
 for(const r of actual.filter(r=>r.record_type==='hatch'&&r.payload.incubation_management_event).sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||''))||String(a.id).localeCompare(String(b.id)))){
  const p=r.payload,id=String(p.batch_id||'');const e=events.get(id)||{};
  if(p.action==='batch_correction'&&p.changes)e.changes={...(e.changes||{}),...p.changes};
  if(['archive_batch','restore_batch'].includes(p.action))e.archived=p.action==='archive_batch';
  events.set(id,e);
 }
 function add(category,r,title,parts,route,extra={}){
  const id=String(r.id),key=category+':'+id;
  if(seen.has(key)||!clean(title))return;seen.add(key);
  const detail=parts.map(clean).filter(Boolean).join(' · ').slice(0,380);
  entries.push({category,id,title:clean(title),detail,route,search:norm([title,detail,id,categories[category]].join(' ')),...extra});
 }
 for(const r of actual){
  let p=r.payload;
  if(r.record_type==='bird'){
   if(truth(p.sold)||['sold','deceased','rehomed','transferred','inactive','archived'].some(s=>[norm(p.status),norm(p.bird_status)].includes(s)))continue;
   add('bird',r,p.name||p.birdName||p.bird_name||p.bird_id||'Unnamed bird',[p.breed,p.species||p.type,p.sex,p.bloodline,penName(p.pen),p.bird_id],'viewer');
  }else if(r.record_type==='pen')add('pen',r,p.name||p.pen_name||p.penName||p.label||'Unnamed pen',[p.type,p.id],'viewer');
  else if(r.record_type==='sale'&&scope.manager&&p.transaction_kind!=='trade')add('sale',r,p.description||p.product||'Sale',[p.sale_date||p.date,p.sale_type,p.quantity],'salesPanel');
  else if(r.record_type==='hatch'||r.record_type==='chore'){
   if(p.fv_incubator===true)add('machine',r,p.name,[p.model,p.state],'fv461Panel');
   else if(p.incubation_batch===true){const e=events.get(String(r.id));if(e?.archived)continue;p={...p,...e?.changes};add('batch',r,p.name||'Unnamed incubation batch',[p.incubator,p.breed,p.species,p.set_date],'incubationPanel');}
   else if(p.nursery_group===true)add('nursery',r,p.name||'Unnamed nursery group',[p.breed,p.species,p.hatch_date,p.brooder_name],'nurseryPanel');
   else if(p.fv426_pair_plan===true&&scope.manager)add('breeding',r,p.fv571_season||'Existing pairing plan',[birdName(p.fv426_male),birdName(p.fv426_female),p.fv571_line_goal,p.fv426_status,p.fv426_date],'fv571Panel');
   else if(p.fv_breeding_pair===true)add('breeding',r,p.name||p.pair_name||'Breeding pair',[p.breed,p.bloodline,p.line,p.male,p.female],'fvBreedingPanel');
   else if(p.fv_chore_definition===true)add('task',r,p.title||'Chore',[p.area,p.frequency,p.start_date,p.fv529_routine],'fvChoresPanel');
   else if(p.fv431_task===true)add('task',r,p.fv431_title||'Task',[p.fv431_pen,p.fv431_repeat,p.fv431_start],'fvCommandPanel');
  }
 }
 const privateRows=(family||[]).filter(r=>r.user_id===scope.uid&&r.id&&!r.archived_at);
 const byId=new Map(privateRows.map(r=>[String(r.id),r]));
 for(const r of privateRows){
  const d=r.detail||{},parent=byId.get(String(r.parent_id));
  if(r.kind==='pet')add('pet',r,r.label,[d.species,d.breed,d.sex],'fvFamilyCenterPanel');
  else if(r.kind==='litter'||r.kind==='puppy')add('pet',r,r.label,[d.name,parent?.label,r.kind,d.placement],'fvFamilyCenterPanel');
  if(r.kind==='pet'&&d.vet_date)add('task',{id:r.id},'Vet visit: '+r.label,[d.vet_date],'fvFamilyCenterPanel',{focusId:String(r.id)});
  if(r.kind==='event'&&parent&&parent.detail?.placement!=='Deceased'&&((d.status==='Planned'&&r.entry_date)||(d.status!=='Canceled'&&d.due_status!=='Done'&&d.next_due_date)))add('task',r,r.label||d.event_type||'Care reminder',[parent.label,r.entry_date,d.next_due_date,d.event_type],'fvFamilyCenterPanel',{focusId:String(r.id)});
 }
 for(const r of projects||[])if(r.farm_id===scope.farm&&r.id&&!r.archived_at)add('project',r,r.title,[r.category,r.status,r.due_date],'fvFarmProjectsPanel');
 return entries;
}
function match(entries,query,category='all'){
 const q=norm(query),tokens=q.split(/\s+/).filter(Boolean);
 if(!tokens.length)return [];
 return entries.filter(e=>(category==='all'||e.category===category)&&tokens.every(t=>e.search.includes(t))).sort((a,b)=>{
  const rank=x=>norm(x.title)===q?0:norm(x.title).startsWith(q)?1:norm(x.title).includes(q)?2:3;
  return rank(a)-rank(b)||a.title.localeCompare(b.title)||a.category.localeCompare(b.category)||a.id.localeCompare(b.id);
 });
}
async function read(scope,valid){
 const verify=async()=>{const {data,error}=await scope.api.auth.getUser();if(error||data?.user?.id!==scope.uid||!valid())throw Error('Account changed.');};
 await verify();
 async function page(table,fields,field,value,filter){
  const out=[],seen=new Set();
  for(let offset=0;offset<30000;offset+=500){
   if(!valid())throw Error('Account changed.');
   let q=scope.api.from(table).select(fields).eq(field,value);if(filter)q=filter(q);
   const {data,error}=await q.order('id',{ascending:true}).range(offset,offset+499);
   if(!valid()||error||!Array.isArray(data))throw Error('Records unavailable.');
   for(const r of data){if(r[field]!==value||!r.id||seen.has(r.id))throw Error('Record scope changed.');seen.add(r.id);out.push(r);}
   if(data.length<500)return out;
  }
  throw Error('Search record limit reached.');
 }
 const types=['bird','pen','hatch','chore',...(scope.manager?['sale']:[])];
 const settled=await Promise.allSettled([
  page('farm_records','id,farm_id,record_type,payload,created_at','farm_id',scope.farm,q=>q.in('record_type',types)),
  page('fv_family_records','id,user_id,kind,label,parent_id,detail,entry_date,archived_at','user_id',scope.uid),
  page('fv_farm_projects','id,farm_id,title,category,status,due_date,archived_at','farm_id',scope.farm)
 ]);
 await verify();const names=['Farm records','Private family','Farm projects'];
 const unavailable=settled.flatMap((r,i)=>r.status==='rejected'?[names[i]]:[]);
 return {entries:index(...settled.map(r=>r.status==='fulfilled'?r.value:[]),scope),unavailable};
}
function boot(doc){
 const panel=doc.getElementById('fvSearchPanel'),host=doc.getElementById('fv612Smart'),nav=doc.getElementById('fv46nav');if(!panel||!host||!nav)return;
 const $=id=>doc.getElementById(id),make=(tag,text,parent)=>{const e=doc.createElement(tag);if(text!==null)e.textContent=text;if(parent)parent.append(e);return e;};
 const open=make('button','🔎 Smart search');open.type='button';open.id='fv612Nav';open.hidden=true;nav.insertBefore(open,$('fv46groups'));
 const query=$('fv612Query'),category=$('fv612Category'),status=$('fv612Status'),list=$('fv612Results'),reload=$('fv612Refresh'),clear=$('fv612Clear');
 const style=make('style',`#fv612Nav[hidden],#fv612Smart [hidden]{display:none!important}#fv612Nav{min-height:44px;width:calc(100% - 6px);font-weight:700}#fv612Smart .fv612-controls{display:grid;gap:8px;grid-template-columns:minmax(0,2fr) minmax(0,1fr)}#fv612Smart .fv612-actions{display:flex;gap:8px;flex-wrap:wrap}#fv612Smart .fv612-actions button{flex:1;min-height:44px}#fv612Smart .fv612-result{overflow-wrap:anywhere;min-width:0;display:grid;gap:4px;padding:10px 0;border-bottom:1px solid var(--fv605-border,#ccd8cc)}#fv612Smart .fv612-result button{min-height:44px;width:100%;text-align:left;white-space:normal}#fv612Smart .fv612-result p{margin:0} .fv612-focus{outline:3px solid var(--fv605-accent,#8c9a40)!important;outline-offset:3px;scroll-margin-top:100px} @media(max-width:540px){#fv612Smart .fv612-controls{grid-template-columns:1fr}}`,doc.head);
 let current=null,version=0,entries=[],failures=[],loaded=false,busy=false,wasVisible=false;
 const scope=()=>{const b=root.__fvBreedingResultsBridge?.();return b?.api&&b.me?.id&&b.ctx?.farm_id&&!$('viewer')?.classList.contains('hidden')?{api:b.api,uid:String(b.me.id),farm:String(b.ctx.farm_id),manager:b.manager===true}:null;};
 const same=(a,b)=>!!a&&!!b&&a.api===b.api&&a.uid===b.uid&&a.farm===b.farm&&a.manager===b.manager;
 const visible=()=>!panel.classList.contains('fv46off')&&!panel.hidden&&panel.getClientRects().length>0;
 const valid=(s,v)=>version===v&&same(scope(),s)&&same(current,s);
 function controls(){const on=!!scope();open.hidden=!on;query.disabled=!on;category.disabled=!on;reload.disabled=!on||busy;clear.disabled=!on;}
 function reset(){version++;entries=[];failures=[];loaded=busy=false;query.value='';category.value='all';list.replaceChildren();status.textContent='Sign in to search your farm.';wasVisible=false;}
 function sync(){const next=scope();if(!(same(next,current)||(!next&&!current))){reset();current=next;status.textContent=next?'Type a name, breed, or record title to search.':'Sign in to search your farm.';}if(!visible()&&wasVisible){reset();current=next;}wasVisible=visible();controls();}
 function draw(){list.replaceChildren();if(!same(current,scope()))return;if(busy){status.textContent='Loading authorized records…';return;}if(!loaded){status.textContent='Type a name or choose Refresh records.';return;}
  const result=match(entries,query.value,category.value),warning=failures.length?' Some sources unavailable: '+failures.join(', ')+'.':'';
  status.textContent=(query.value.trim()?result.length+' matching record(s).'+(result.length>100?' First 100 shown; narrow the search.':''):'Type a name, breed or record title.')+warning;
  for(const r of result.slice(0,100)){const item=make('article',null,list);item.className='fv612-result';make('small',categories[r.category],item);const b=make('button',r.title,item);b.type='button';b.className='secondary';b.setAttribute('aria-label','Open '+r.title+' · '+categories[r.category]);b.onclick=()=>jump(r,current,version);if(r.detail)make('p',r.detail,item).className='muted';}
 }
 async function refresh(){sync();const s=current;if(!s||busy)return;const v=++version;busy=true;loaded=false;entries=[];failures=[];draw();controls();try{const result=await read(s,()=>valid(s,v));if(!valid(s,v))return;entries=result.entries;failures=result.unavailable;loaded=true;}catch{if(valid(s,v)){failures=['Search could not verify this account. Refresh to retry'];loaded=true;}}finally{if(valid(s,v)){busy=false;draw();controls();}}}
 function focus(element){element.classList.add('fv612-focus');element.setAttribute('tabindex','-1');element.focus({preventScroll:true});element.scrollIntoView({block:'center'});root.setTimeout(()=>element.classList.remove('fv612-focus'),2500);}
 async function jump(r,s,v){
  if(!valid(s,v)||!entries.includes(r))return;const managerOnly=['salesPanel','fv571Panel'];if(managerOnly.includes(r.route)&&!s.manager)return;
  const {data,error}=await s.api.auth.getUser().catch(()=>({error:true}));if(error||data?.user?.id!==s.uid||!valid(s,v))return;
  root.fv46Navigate?.(r.route);const target=$(r.route);if(!target||target.classList.contains('fv46off')||target.hidden||target.classList.contains('hidden'))return;
  const still=()=>same(scope(),s)&&target.getClientRects().length>0&&!target.classList.contains('fv46off');
  if(r.route==='fvFamilyCenterPanel'&&typeof root.fv612FamilyFocus==='function'){await root.fv612FamilyFocus(r.focusId||r.id);return;}
  if(r.route==='fv571Panel'){$('fv580Tab-planning')?.click();target.querySelector('[data-fv580-choose="fv580PlansTool"]')?.click();if($('fv571Search')){$('fv571Search').value='';$('fv571Search').dispatchEvent(new Event('input'));}}
  if(r.route==='fv461Panel')$('fv461Load')?.click();
  if(r.route==='incubationPanel')$('incReload')?.click();
  if(r.route==='fvChoresPanel'){const all=$('fchShowAll');if(all){all.checked=true;all.dispatchEvent(new Event('change'));}$('fchRefresh')?.click();}
  if(r.route==='fvBreedingPanel'){const filter=$('fbpFilter');if(filter){filter.value='';filter.dispatchEvent(new Event('input'));}$('fbpRefresh')?.click();}
  if(r.route==='salesPanel')$('sRefresh')?.click();
  if(r.route==='fvCommandPanel'){$('fv431Refresh')?.click();const all=$('fv431View');if(all){all.value='all';all.dispatchEvent(new Event('change'));}}
  // Inspect only the authorized destination, using exact IDs rather than name matching.
  for(let tries=0;tries<22&&still();tries++){
   const hit=Array.from(target.querySelectorAll('[data-fv612-record]')).find(e=>e.dataset.fv612Record===r.id&&e.getClientRects().length>0);
   if(hit){focus(hit);return;}
   await new Promise(resolve=>root.setTimeout(resolve,150));
  }
  if(still()){const h=target.querySelector('h2');if(h)focus(h);}
 }
 for(const [k,label] of Object.entries(categories)){const o=make('option',label,category);o.value=k;}
 open.onclick=()=>{sync();if(!scope())return;root.fv46Navigate?.('fvSearchPanel');query.focus();};
 reload.onclick=refresh;clear.onclick=()=>{query.value='';category.value='all';draw();query.focus();};
 query.addEventListener('input',()=>{sync();if(!loaded&&!busy&&query.value.trim())void refresh();else draw();});category.addEventListener('change',draw);
 root.fv612SearchSync=sync;root.setInterval(sync,250);sync();
}
if(typeof module!=='undefined')module.exports={index,match,read};else if(root.document)boot(root.document);
})(typeof window==='undefined'?globalThis:window);
