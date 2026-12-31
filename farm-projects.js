/* Phase 60.2 — shared farm project plans. No inventory, financial ledger, or notification writes. */
(function(root){
'use strict';
const TABLE='fv_farm_projects',CATEGORIES={pens:'Pen / building',fencing:'Fencing',brooder:'Brooder / incubator',repair:'Repair / maintenance',equipment:'Equipment',other:'Other'},STATES={planned:'Planned',in_progress:'In progress',on_hold:'On hold',completed:'Completed'};
const own=(obj,k)=>Object.hasOwn(obj,k);
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>='1900-01-01'&&d<='2100-12-31'&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const todayCT=(now=new Date())=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;};
function safeChecklist(v){
 if(!Array.isArray(v)||v.length>100)throw Error('Checklist is not valid. Refresh and try again.');
 const seen=new Set();return v.map(x=>{if(!x||typeof x.label!=='string'||!x.label.trim()||x.label!==x.label.trim()||x.label.length>140||typeof x.done!=='boolean'||seen.has(x.label.toLowerCase()))throw Error('Checklist is not valid. Refresh and try again.');seen.add(x.label.toLowerCase());return {label:x.label,done:x.done};});
}
function checklist(text,prior=[]){
 const labels=String(text||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 if(labels.length>100||labels.some(s=>s.length>140))throw Error('Use up to 100 checklist lines, each up to 140 characters.');
 const seen=new Set(),previous=new Map(safeChecklist(prior).map(x=>[x.label.toLowerCase(),x.done]));
 return labels.map(label=>{const key=label.toLowerCase();if(seen.has(key))throw Error('Use unique names for checklist items.');seen.add(key);return {label,done:previous.get(key)===true};});
}
function validate(v,old){
 const title=String(v.title||'').trim(),category=v.category,status=v.status,due_date=v.due_date||null,assigned_to=String(v.assigned_to||'').trim(),notes=String(v.notes||'').trim(),raw=String(v.budget_estimate??'').trim();
 if(!title||title.length>120)throw Error('Enter a project name up to 120 characters.');
 if(!own(CATEGORIES,category)||!own(STATES,status))throw Error('Choose a valid category and status.');
 if(due_date&&!validDate(due_date))throw Error('Choose a valid target date.');
 if(assigned_to.length>80||notes.length>2000)throw Error('Assigned to must be 80 characters or fewer; notes 2,000 or fewer.');
 if(raw&&!/^\d{1,10}(?:\.\d{1,2})?$/.test(raw))throw Error('Enter an estimated budget of zero or more, with up to two decimals.');
 const completion=Object.hasOwn(v,'completed_on')?(v.completed_on||null):(old?.status==='completed'?old.completed_on||null:null);
 if(status==='completed'&&completion&&(!validDate(completion)||completion>todayCT()))throw Error('Choose a completion date through today.');
 return {title,category,status,due_date,...(Object.hasOwn(v,'completed_on')?{completed_on:status==='completed'?completion:null}:{}),assigned_to,budget_estimate:raw===''?null:Number(raw),notes,steps:checklist(v.steps,old?.steps||[]),materials:checklist(v.materials,old?.materials||[])};
}
function progress(row){
 const s=safeChecklist(row.steps),m=safeChecklist(row.materials),stepsDone=s.filter(x=>x.done).length,materialsDone=m.filter(x=>x.done).length;
 return {stepsDone,stepsTotal:s.length,materialsDone,materialsTotal:m.length,percent:s.length?Math.round(100*stepsDone/s.length):null};
}
function toggleItem(row,key,index){
 if(!['steps','materials'].includes(key)||row.archived_at)throw Error('That item is unavailable.');
 const entries=safeChecklist(row[key]);if(!Number.isInteger(index)||!entries[index])throw Error('Checklist item not found.');
 entries[index]={...entries[index],done:!entries[index].done};return {[key]:entries};
}
const overdue=(r,today)=>!r.archived_at&&r.status!=='completed'&&!!r.due_date&&r.due_date<today;
function filterProjects(rows,{view='active',query='',category='all',today=todayCT()}={}){
 const q=query.trim().toLowerCase();return rows.filter(r=>(view==='archive'?!!r.archived_at:!r.archived_at)&&(view==='active'||view==='archive'||(view==='overdue'?overdue(r,today):r.status===view))&&(category==='all'||r.category===category)&&(!q||[r.title,r.assigned_to,r.notes,...r.steps.map(x=>x.label),...r.materials.map(x=>x.label)].join(' ').toLowerCase().includes(q)))
 .sort((a,b)=>Number(overdue(b,today))-Number(overdue(a,today))||(a.due_date||'9999-12-31').localeCompare(b.due_date||'9999-12-31')||a.title.localeCompare(b.title));
}
if(typeof module!=='undefined'&&module.exports)module.exports={validDate,todayCT,checklist,validate,progress,toggleItem,overdue,filterProjects};
const doc=root.document;if(!doc)return;
function boot(){
 const panel=doc.getElementById('fvFarmProjectsPanel');if(!panel||panel.dataset?.projectsReady)return;panel.setAttribute('data-projects-ready','true');
 const node=(tag,text,parent=panel)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;parent.append(el);return el;};
 const btn=(label,parent,fn,secondary=false)=>{const e=node('button',label,parent);e.type='button';if(secondary)e.className='secondary';e.addEventListener('click',fn);return e;};
 const field=(label,tag,parent,type)=>{const w=node('label',label,parent),e=node(tag,undefined,w);if(type)e.type=type;return e;};
 const opts=(el,a)=>{for(const [v,l] of a){const o=node('option',l,el);o.value=v;}};
 const flex=parent=>{const el=node('div',undefined,parent);el.className='fv602-actions';return el;};
 const grid=parent=>{const el=node('div',undefined,parent);el.className='fv602-grid';return el;};
 const dollars=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(n));
 node('h2','🛠️ Farm Projects · Phase 60.2');
 node('p','Shared with authorized members of this farm. Owners and managers can edit. Estimated budgets and material checklists are for planning only; no inventory or expense records change.').className='muted';
 const actions=flex(panel),add=btn('+ New project',actions,()=>openForm()),refreshBtn=btn('Refresh projects',actions,()=>refresh(),true),exportBtn=btn('Export projects',actions,()=>exportRows(),true);
 const status=node('p','Sign in to load projects.');status.setAttribute('role','status');
 const form=node('form');form.className='card';form.hidden=true;
 const formTitle=node('h3','New project',form),fields=grid(form);
 const title=field('Project name','input',fields,'text');title.maxLength=120;title.required=true;title.placeholder='e.g. New Marans breeding pen';
 const category=field('Category','select',fields);opts(category,Object.entries(CATEGORIES));
 const state=field('Status','select',fields);opts(state,Object.entries(STATES));
 const due=field('Target date (optional)','input',fields,'date');due.min='1900-01-01';due.max='2100-12-31';
 const completed=field('Actual completion date (optional for older projects)','input',fields,'date');completed.min='1900-01-01';completed.max=todayCT();completed.disabled=true;
 state.addEventListener('change',()=>{if(state.value==='completed'&&editing?.status!=='completed'&&!completed.value)completed.value=todayCT();if(state.value!=='completed')completed.value='';controls();});
 const assign=field('Assigned to (optional)','input',fields,'text');assign.maxLength=80;
 const budget=field('Estimated budget ($, optional)','input',fields,'number');budget.min='0';budget.max='9999999999.99';budget.step='0.01';
 const steps=field('Project steps (one per line)','textarea',form);steps.rows=4;steps.maxLength=14100;steps.placeholder='Set posts\nAttach fencing\nInstall gate';
 const materials=field('Materials / supplies (one per line)','textarea',form);materials.rows=4;materials.maxLength=14100;materials.placeholder='4 fence posts\n2 rolls hardware cloth';
 const notes=field('Notes (optional)','textarea',form);notes.maxLength=2000;notes.rows=3;
 const formActions=flex(form),save=node('button','Save project',formActions);save.type='submit';
 const cancel=btn('Cancel',formActions,()=>closeForm(),true),formStatus=node('p','',form);formStatus.setAttribute('role','status');
 const filters=grid(panel),filter=field('Show projects','select',filters);opts(filter,[['active','All saved projects'],['overdue','Overdue'],...Object.entries(STATES),['archive','Archived']]);
 const categoryFilter=field('Category','select',filters);opts(categoryFilter,[['all','All categories'],...Object.entries(CATEGORIES)]);
 const search=field('Search projects','input',filters,'search');search.placeholder='Project, material or assigned person';
 const summary=node('p','');summary.className='muted';const list=node('div');list.className='fv602-list';
 let rows=[],key='',token=0,busy=false,loaded=false,wasVisible=false,editing=null,pending=null,expanded=new Set();
 function session(){
  const b=root.__fvBreedingResultsBridge?.();if(!b?.api||!b?.me?.id||!b?.ctx?.farm_id||doc.getElementById('viewer')?.classList.contains('hidden'))return null;
  const manager=b.manager===true;return {api:b.api,uid:String(b.me.id),farm:String(b.ctx.farm_id),manager,key:String(b.me.id)+':'+String(b.ctx.farm_id)+':'+manager};
 }
 function current(s,t){return t===token&&key===s.key&&session()?.key===s.key;}
 function controls(){
  const s=session(),ready=!!s&&s.key===key&&loaded&&!busy,edit=ready&&s.manager;
  add.disabled=!edit;refreshBtn.disabled=!s||s.key!==key||busy;exportBtn.disabled=!ready;
  for(const e of [filter,categoryFilter,search])e.disabled=!ready;
  for(const e of [title,category,state,due,assign,budget,steps,materials,notes,save])e.disabled=!edit;completed.disabled=!edit||state.value!=='completed';completed.max=todayCT();cancel.disabled=busy;
  for(const e of list.querySelectorAll('button, input'))e.disabled=!edit||e.dataset?.projectArchived==='true';
 }
 function closeForm(){editing=null;pending=null;form.hidden=true;formStatus.textContent='';title.value='';category.value='pens';state.value='planned';due.value='';completed.value='';assign.value='';budget.value='';steps.value='';materials.value='';notes.value='';controls();}
 function reset(s){token++;key=s?.key||'';busy=false;loaded=false;rows=[];wasVisible=false;expanded.clear();filter.value='active';categoryFilter.value='all';search.value='';closeForm();list.replaceChildren();summary.textContent='';status.textContent=s?'Open Farm Projects to load your farm’s records.':'Sign in to load projects.';controls();}
 function sync(){const s=session();if((s?.key||'')!==key)reset(s);panel.hidden=!s;const visible=!!s&&panel.getClientRects().length>0;if(visible&&!wasVisible&&!busy)void refresh();wasVisible=visible;}
 function openForm(r=null){
  const s=session();if(!s?.manager||s.key!==key||busy||!loaded||r?.archived_at)return;
  editing=r;pending=null;form.hidden=false;formTitle.textContent=r?'Edit project':'New project';formStatus.textContent='';
  title.value=r?.title||'';category.value=r?.category||'pens';state.value=r?.status||'planned';due.value=r?.due_date||'';completed.value=r?.completed_on||'';assign.value=r?.assigned_to||'';budget.value=r?.budget_estimate??'';steps.value=(r?.steps||[]).map(x=>x.label).join('\n');materials.value=(r?.materials||[]).map(x=>x.label).join('\n');notes.value=r?.notes||'';controls();form.scrollIntoView?.({block:'nearest'});title.focus?.();
 }
 function render(){
  list.replaceChildren();summary.textContent='';if(!loaded){controls();return;}const s=session();if(!s||s.key!==key){controls();return;}
  const t=todayCT(),result=filterProjects(rows,{view:filter.value,query:search.value,category:categoryFilter.value,today:t});
  const active=rows.filter(r=>!r.archived_at),late=active.filter(r=>overdue(r,t)).length;
  summary.textContent=result.length+' matching project(s) · '+active.filter(r=>r.status==='in_progress').length+' in progress · '+late+' overdue'+(!s.manager?' · Read-only access':'')+(result.length>150?' · First 150 shown; use filters to narrow.':'');
  for(const r of result.slice(0,150)){
   const card=node('article',undefined,list);card.className='card fv602-entry';card.dataset.fv612Record=String(r.id);
   const p=progress(r);node('strong',r.title,card);node('p',CATEGORIES[r.category]+' · '+STATES[r.status]+(r.due_date?' · Due '+r.due_date:'')+(r.status==='completed'?(r.completed_on?' · Completed '+r.completed_on:' · Completion date unknown'):'')+(overdue(r,t)?' · OVERDUE':'')+(r.assigned_to?' · '+r.assigned_to:''),card).className='muted';
   node('p',p.stepsDone+'/'+p.stepsTotal+' steps done · '+p.materialsDone+'/'+p.materialsTotal+' materials ready'+(r.budget_estimate!==null?' · Estimate '+dollars(r.budget_estimate):''),card);
   if(p.percent!==null){const bar=node('progress',undefined,card);bar.max=100;bar.value=p.percent;bar.setAttribute('aria-label','Project steps completed '+p.percent+'%');bar.style.cssText='width:100%;height:10px';}
   const details=node('details',undefined,card);details.open=expanded.has(r.id);node('summary','View checklists & notes',details);details.addEventListener('toggle',()=>{if(details.open)expanded.add(r.id);else expanded.delete(r.id);});
   for(const [label,k] of [['Project steps','steps'],['Materials / supplies','materials']]){
    node('h4',label,details);if(!r[k].length)node('p','None yet.',details).className='muted';
    r[k].forEach((x,i)=>{const l=node('label',undefined,details);l.className='fv602-check';const c=node('input',undefined,l);c.type='checkbox';c.checked=x.done;c.dataset.projectArchived=String(!!r.archived_at);c.disabled=!s.manager||!!r.archived_at;c.setAttribute('aria-label',x.label);node('span',x.label,l);c.addEventListener('change',()=>{expanded.add(r.id);check(r,k,i);});});
   }
   if(r.notes)node('p',r.notes,details).className='fv602-notes';
   if(s.manager){const a=flex(card);if(r.archived_at)btn('Restore project',a,()=>archive(r,false));else{btn('Edit project',a,()=>openForm(r),true);if(r.status!=='completed')btn('Mark completed',a,()=>changeStatus(r,'completed'));else btn('Reopen project',a,()=>changeStatus(r,'in_progress'),true);btn('Archive project',a,()=>archive(r,true),true);}}
  }
  if(!result.length)node('p',filter.value==='archive'?'No archived projects.':s.manager?'No matching projects. Add a project above.':'No matching projects.',list);
  controls();
 }
 async function auth(s,t){const {data,error}=await s.api.auth.getUser();if(!current(s,t)||error||data?.user?.id!==s.uid)throw Error('Account could not be verified.');}
 async function read(s,t){
  await auth(s,t);let out=[],ids=new Set();
  for(let start=0;start<10000;start+=500){
   if(!current(s,t))return null;
   const {data,error}=await s.api.from(TABLE).select('id,farm_id,created_by,title,category,status,due_date,completed_on,assigned_to,budget_estimate,notes,steps,materials,archived_at,version,created_at,updated_at').eq('farm_id',s.farm).order('id').range(start,start+499);
   if(!current(s,t))return null;if(error||!Array.isArray(data))throw Error('Project load not confirmed.');
   for(const r of data){if(r.farm_id!==s.farm||!r.id||ids.has(r.id)||!Number.isInteger(r.version)||!own(CATEGORIES,r.category)||!own(STATES,r.status))throw Error('Project scope or record invalid.');ids.add(r.id);out.push({...r,steps:safeChecklist(r.steps),materials:safeChecklist(r.materials)});}
   if(data.length<500)return out;
  }throw Error('Too many projects to load safely.');
 }
 async function refresh(){const s=session();if(!s||s.key!==key||busy)return;const t=++token;busy=true;loaded=false;rows=[];list.replaceChildren();summary.textContent='';status.textContent='Loading farm projects…';controls();
  try{const data=await read(s,t);if(current(s,t)&&data){rows=data;loaded=true;status.textContent='Projects loaded.';}}
  catch{if(current(s,t))status.textContent='Unable to load projects. Refresh to try again.';}
  finally{if(current(s,t)){busy=false;render();}}
 }
 async function update(s,t,r,patch){
  await auth(s,t);if(!current(s,t)||!s.manager)return;
  const {data,error}=await s.api.from(TABLE).update({...patch,version:r.version+1,updated_at:new Date().toISOString()}).eq('id',r.id).eq('farm_id',s.farm).eq('version',r.version).select('id,farm_id,version').single();
  if(error||data?.id!==r.id||data?.farm_id!==s.farm||data?.version!==r.version+1)throw Error('Save unconfirmed.');
 }
 async function mutation(operation,msg,after){
  const s=session();if(!s?.manager||s.key!==key||!loaded||busy)return;const t=++token;busy=true;let saved=false;status.textContent='Saving…';formStatus.textContent='';controls();
  try{await operation(s,t);if(!current(s,t))return;saved=true;const data=await read(s,t);if(!current(s,t)||!data)return;rows=data;loaded=true;if(after)after();status.textContent=msg;}
  catch{if(current(s,t)){loaded=false;rows=[];status.textContent=saved?'Saved, but refresh failed. Refresh before continuing.':'Save not confirmed. Refresh before retrying.';formStatus.textContent=status.textContent;}}
  finally{if(current(s,t)){busy=false;render();}}
 }
 form.addEventListener('submit',e=>{
  e.preventDefault();if(!loaded||busy||!session()?.manager)return;const old=editing;let v;try{v=validate({title:title.value,category:category.value,status:state.value,due_date:due.value,completed_on:state.value==='completed'?(completed.value||(old?.status==='completed'?'':todayCT())):null,assigned_to:assign.value,budget_estimate:budget.value,steps:steps.value,materials:materials.value,notes:notes.value},old);}catch(e){formStatus.textContent=e.message;return;}
  const signature=JSON.stringify(v);if(!old&&(!pending||pending.signature!==signature))pending={id:root.crypto.randomUUID(),signature};const id=old?.id||pending.id;
  return mutation(async(s,t)=>{
   if(old)return update(s,t,old,v);await auth(s,t);if(!current(s,t))return;
   const prior=rows.find(r=>r.id===id);
   if(prior){const same=Object.keys(v).every(k=>k==='budget_estimate'?(prior[k]===null?null:Number(prior[k]))===v[k]:JSON.stringify(prior[k])===JSON.stringify(v[k]));if(same)return;throw Error('Prior record changed.');}
   const {data,error}=await s.api.from(TABLE).insert({...v,id,farm_id:s.farm,created_by:s.uid}).select('id,farm_id').single();if(error||data?.id!==id||data?.farm_id!==s.farm)throw Error('Create unconfirmed.');
  },old?'Project updated.':'Project saved.',()=>{closeForm();filter.value='active';categoryFilter.value='all';search.value='';});
 });
 function check(r,k,i){if(r.archived_at)return render();let patch;try{patch=toggleItem(r,k,i);}catch(e){status.textContent=e.message;return;}return mutation((s,t)=>update(s,t,r,patch),'Checklist saved.');}
 function changeStatus(r,status){if(r.archived_at)return;return mutation((s,t)=>update(s,t,r,{status,completed_on:status==='completed'?todayCT():null}),status==='completed'?'Project marked completed.':'Project reopened.');}
 function archive(r,hide){if(hide&&!root.confirm('Archive this project and keep its checklist history?'))return;return mutation((s,t)=>update(s,t,r,{archived_at:hide?new Date().toISOString():null}),hide?'Project archived.':'Project restored.',()=>{if(editing?.id===r.id)closeForm();});}
 async function exportRows(){const s=session();if(!s||s.key!==key||busy||!loaded)return;const t=++token;busy=true;controls();status.textContent='Preparing project export…';
  try{const records=await read(s,t);if(!current(s,t)||!records)return;rows=records;const url=root.URL.createObjectURL(new Blob([JSON.stringify({format:'flockvault-farm-projects-v1',exported_at:new Date().toISOString(),records},null,2)],{type:'application/json'})),a=doc.createElement('a');a.href=url;a.download='FlockVault-Farm-Projects-'+todayCT()+'.json';a.click();root.setTimeout(()=>root.URL.revokeObjectURL(url),1000);status.textContent='Project export downloaded separately from the farm backup.';}
  catch{if(current(s,t))status.textContent='Export failed. Try Refresh.';}
  finally{if(current(s,t)){busy=false;render();}}
 }
 for(const [e,event] of [[filter,'change'],[categoryFilter,'change'],[search,'input']])e.addEventListener(event,render);root.setInterval(sync,300);sync();
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(typeof window==='undefined'?globalThis:window);
