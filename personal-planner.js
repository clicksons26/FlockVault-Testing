/* FlockVault Phase 60.1 — private daily planner. No shared farm records or notifications. */
(function(root){
'use strict';
const TABLE='fv_personal_planner';
const DAY=86400000, MIN='1900-01-01', MAX='2100-12-31';
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>=MIN&&d<=MAX&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const clock=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const iso=d=>new Date(d).toISOString().slice(0,10);
const shift=(d,n)=>iso(Date.parse(d+'T00:00:00Z')+n*DAY);
const days=(a,b)=>Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/DAY);
const centralDay=(now=new Date())=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;};
const RULES={once:'One time',daily:'Daily',weekly:'Weekly',monthly:'Monthly'};
const KINDS={task:'Task',appointment:'Appointment'};
function onDate(r,d){
 if(!validDate(d)||!validDate(r?.start_date)||d<r.start_date||(r.end_date&&d>r.end_date))return false;
 if(r.repeat_rule==='once')return d===r.start_date;
 if(r.repeat_rule==='daily')return true;
 if(r.repeat_rule==='weekly')return days(d,r.start_date)%7===0;
 if(r.repeat_rule==='monthly'){
  const [y,m,day]=d.split('-').map(Number), anchor=Number(r.start_date.slice(-2));
  return day===Math.min(anchor,new Date(Date.UTC(y,m,0)).getUTCDate());
 }
 return false;
}
function validate(v,old){
 const title=String(v.title||'').trim(),notes=String(v.notes||'').trim(),kind=v.kind,start_date=v.start_date,start_time=v.start_time||null,repeat_rule=v.repeat_rule,end_date=repeat_rule==='once'?null:v.end_date||null;
 if(!Object.hasOwn(KINDS,kind)||!Object.hasOwn(RULES,repeat_rule))throw Error('Choose a valid entry type and repeat schedule.');
 if(!title||title.length>120)throw Error('Enter a name up to 120 characters.');
 if(!validDate(start_date))throw Error('Choose a valid date.');
 if(start_time&&!clock(start_time))throw Error('Choose a valid Central time.');
 if(end_date&&(!validDate(end_date)||end_date<start_date))throw Error('Repeat end date must be on or after the start date.');
 if(notes.length>2000)throw Error('Notes must be 2,000 characters or fewer.');
 if(old?.completed_dates?.length&&(kind!==old.kind||start_date!==old.start_date||repeat_rule!==old.repeat_rule||end_date!==(old.end_date||null)))throw Error('This schedule has completion history. Archive it and add a new schedule to change dates or repeat rules.');
 return {kind,title,start_date,start_time,repeat_rule,end_date,notes};
}
function completed(r,d){return Array.isArray(r.completed_dates)&&r.completed_dates.includes(d);}
function datesFor(r,today,view,selected=today){
 if(r.archived_at||!validDate(today))return [];
 if(view==='day')return onDate(r,selected)?[selected]:[];
 if(view==='today')return onDate(r,today)?[today]:[];
 if(view==='upcoming'){const result=[];for(let i=1;i<=30;i++){const d=shift(today,i);if(onDate(r,d))result.push(d);}return result;}
 if(view==='overdue'){
  if(r.repeat_rule==='once')return r.start_date<today&&onDate(r,r.start_date)?[r.start_date]:[];
  const result=[];for(let i=1;i<=30;i++){const d=shift(today,-i);if(onDate(r,d))result.push(d);}return result;
 }
 return [];
}
function listItems(records,{today,view,selected=today,showDone=false,search='',kind='all'}){
 const q=search.trim().toLowerCase(),schedule=view==='all'||view==='archive';
 const filtered=records.filter(r=>r&&Object.hasOwn(KINDS,r.kind)&&(view==='archive'?!!r.archived_at:!r.archived_at)&&(kind==='all'||r.kind===kind)&&(!q||[r.title,r.notes].join(' ').toLowerCase().includes(q)));
 if(schedule)return filtered.sort((a,b)=>a.start_date.localeCompare(b.start_date)||a.title.localeCompare(b.title)).map(row=>({row,date:null,done:false}));
 return filtered.flatMap(row=>datesFor(row,today,view,selected).map(date=>({row,date,done:completed(row,date)}))).filter(x=>showDone||!x.done).sort((a,b)=> (view==='overdue'?b.date.localeCompare(a.date):a.date.localeCompare(b.date))||(a.row.start_time||'24:00').localeCompare(b.row.start_time||'24:00')||a.row.title.localeCompare(b.row.title));
}
function changedCompletion(r,date,today){
 if(r.archived_at||!onDate(r,date)||date>today)throw Error('Only a current or past occurrence can be marked done.');
 const dates=new Set(Array.isArray(r.completed_dates)?r.completed_dates:[]);
 if(dates.has(date))dates.delete(date);else dates.add(date);
 if(dates.size>10000)throw Error('Completion limit reached. Archive this schedule and create another.');
 return [...dates].sort();
}
if(typeof module!=='undefined'&&module.exports)module.exports={validDate,clock,centralDay,onDate,validate,datesFor,listItems,changedCompletion};
const doc=root.document;if(!doc)return;
root.fv604PersonalModel=Object.freeze({onDate,datesFor});
function boot(){
 const panel=doc.getElementById('fvPersonalPlannerPanel');if(!panel||panel.dataset?.plannerReady)return;
 panel.setAttribute('data-planner-ready','true');
 const node=(tag,text,parent=panel)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;parent.append(e);return e;};
 const button=(label,parent,fn,secondary=false)=>{const e=node('button',label,parent);e.type='button';if(secondary)e.className='secondary';e.addEventListener('click',fn);return e;};
 const field=(label,tag,parent,type)=>{const wrap=node('label',label,parent),e=node(tag,undefined,wrap);if(type)e.type=type;return e;};
 const opts=(e,values)=>{for(const [v,l] of values){const o=node('option',l,e);o.value=v;}};
 const flex=parent=>{const box=node('div',undefined,parent);box.className='fv601-actions';return box;};
 const grid=parent=>{const box=node('div',undefined,parent);box.className='fv601-grid';return box;};
 const dayText=d=>new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric',year:'numeric'}).format(new Date(d+'T00:00:00Z'));
 const timeText=t=>{const v=t?.slice(0,5);if(!clock(v))return 'Anytime';const [h,m]=v.split(':').map(Number);return (h%12||12)+':'+String(m).padStart(2,'0')+' '+(h<12?'AM':'PM')+' CT';};
 node('h2','📅 Personal Daily Planner · Phase 60.1');
 node('p','Your private appointments and to-do lists. Only your signed-in account can access them through the app. No automatic notifications yet.').className='muted';
 const actions=flex(panel),addTask=button('+ Add task',actions,()=>openForm('task')),addAppt=button('+ Add appointment',actions,()=>openForm('appointment')),reloadBtn=button('Refresh',actions,()=>refresh(),true),exportBtn=button('Export private planner',actions,()=>exportRows(),true);
 const status=node('p','Sign in to load your planner.');status.setAttribute('role','status');
 const form=node('form');form.className='card';form.hidden=true;const heading=node('h3','',form),fields=grid(form);
 const kindField=field('Type','select',fields);opts(kindField,Object.entries(KINDS));
 const title=field('Name','input',fields,'text');title.required=true;title.maxLength=120;title.placeholder='e.g. Dentist or pick up supplies';
 const date=field('Date','input',fields,'date');date.required=true;date.min=MIN;date.max=MAX;
 const time=field('Time (Central, optional)','input',fields,'time');time.step='60';
 const rule=field('Repeats','select',fields);opts(rule,Object.entries(RULES));
 const end=field('Repeat until (optional)','input',fields,'date');end.min=MIN;end.max=MAX;
 const notes=field('Notes (optional)','textarea',form);notes.maxLength=2000;notes.rows=3;
 const formTip=node('p','',form);formTip.className='muted';
 const formButtons=flex(form),save=node('button','Save',formButtons);save.type='submit';const cancel=button('Cancel',formButtons,()=>closeForm(),true);const formStatus=node('p','',form);formStatus.setAttribute('role','status');
 const tabs=flex(panel);tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Planner view');
 const filters=grid(panel),dateFilter=field('View specific date','input',filters,'date');dateFilter.min=MIN;dateFilter.max=MAX;
 const search=field('Search planner','input',filters,'search');search.placeholder='Search names or notes';
 const kindFilter=field('Show','select',filters);opts(kindFilter,[['all','Tasks & appointments'],...Object.entries(KINDS)]);
 const checkLabel=node('label',undefined,panel);checkLabel.className='fv601-check';const showDone=node('input',undefined,checkLabel);showDone.type='checkbox';node('span','Show completed',checkLabel);
 const summary=node('p','');summary.className='muted';const list=node('div');list.className='fv601-list';
 let rows=[],scope='',generation=0,busy=false,loaded=false,visible=false,view='today',editing=null,pending=null;
 const views=[['today','Today'],['upcoming','Next 30 days'],['overdue','Overdue'],['all','All schedules'],['archive','Archived']];
 const tabButtons={};for(const [val,label] of views){tabButtons[val]=button(label,tabs,()=>{view=val;render();});}
 function session(){
  const b=root.__fvBreedingResultsBridge?.();
  if(!b?.api||!b?.me?.id||!b?.ctx?.farm_id||doc.getElementById('viewer')?.classList.contains('hidden'))return null;
  return {api:b.api,uid:String(b.me.id),scope:String(b.me.id)+':'+String(b.ctx.farm_id)};
 }
 function current(s,t){return t===generation&&s.scope===scope&&session()?.scope===s.scope;}
 function reset(s){
  generation++;scope=s?.scope||'';busy=false;loaded=false;rows=[];visible=false;view='today';pending=null;search.value='';kindFilter.value='all';showDone.checked=false;dateFilter.value=centralDay();closeForm();list.replaceChildren();summary.textContent='';status.textContent=s?'Open the planner to load your private records.':'Sign in to load your planner.';controls();
 }
 function sync(){
  const s=session();if((s?.scope||'')!==scope)reset(s);
  panel.hidden=!s;
  const shown=!!s&&panel.getClientRects().length>0;
  if(shown&&!visible&&!busy)void refresh();
  visible=shown;return s;
 }
 function controls(){
  const active=!!scope&&loaded&&!busy;
  for(const e of [addTask,addAppt,exportBtn,kindFilter,search,dateFilter,showDone,...Object.values(tabButtons)])e.disabled=!active;
  reloadBtn.disabled=!scope||busy;
  for(const e of [title,time,notes,save,cancel])e.disabled=!active;
  const history=!!editing?.completed_dates?.length;
  for(const e of [date,kindField,rule])e.disabled=!active||history;
  end.disabled=!active||history||rule.value==='once';end.parentElement.hidden=rule.value==='once';
  for(const e of list.querySelectorAll('button'))e.disabled=!active;
 }
 function closeForm(){editing=null;form.hidden=true;formStatus.textContent='';title.value='';notes.value='';time.value='';end.value='';date.value=centralDay();kindField.value='task';rule.value='once';formTip.textContent='';pending=null;controlsIfReady();}
 function controlsIfReady(){if(typeof tabButtons!=='undefined')controls();}
 function openForm(k,r=null){
  if(!loaded||busy||!session()||r?.archived_at)return;
  editing=r;pending=null;heading.textContent=r?'Edit schedule':k==='task'?'New personal task':'New appointment';kindField.value=r?.kind||k;title.value=r?.title||'';date.value=r?.start_date||centralDay();time.value=r?.start_time?.slice(0,5)||'';rule.value=r?.repeat_rule||'once';end.value=r?.end_date||'';notes.value=r?.notes||'';formStatus.textContent='';
  formTip.textContent=r?.completed_dates?.length?'Completed dates are preserved. To change recurrence or dates, archive this schedule and create another.':'Monthly repeats use the original day, or the last day of a shorter month.';
  form.hidden=false;controls();form.scrollIntoView?.({block:'nearest'});title.focus?.();
 }
 rule.addEventListener('change',()=>{if(rule.value==='once')end.value='';controls();});
 function render(){
  list.replaceChildren();summary.textContent='';
  for(const [v,b] of Object.entries(tabButtons)){b.className=v===view?'':'secondary';b.setAttribute('aria-pressed',String(v===view));}
  if(!loaded){controls();return;}
  const today=centralDay(),selected=validDate(dateFilter.value)?dateFilter.value:today;
  const results=listItems(rows,{today,view,selected,showDone:showDone.checked,search:search.value,kind:kindFilter.value});
  const schedules=view==='all'||view==='archive';
  summary.textContent=(view==='day'?dayText(selected)+' · ':'')+results.length+' '+(schedules?'saved schedule(s)':'matching occurrence(s)')+(view==='overdue'?' · Recurring entries: last 30 days. Use a specific date for older history.':'')+(results.length>200?' · Showing first 200; use search or a specific date to narrow results.':'');
  let previous='';
  for(const {row:r,date:d,done} of results.slice(0,200)){
   if(d&&d!==previous){node('h3',dayText(d),list);previous=d;}
   const card=node('article',undefined,list);card.className='card fv601-entry';
   node('strong',r.title,card);
   node('p',KINDS[r.kind]+' · '+timeText(r.start_time)+(d?'': ' · Starts '+dayText(r.start_date))+' · '+RULES[r.repeat_rule]+(r.end_date?' until '+r.end_date:'')+(done?' · Completed':!d&&r.repeat_rule==='once'&&completed(r,r.start_date)?' · Completed':''),card).className='muted';
   if(r.notes)node('p',r.notes,card).className='fv601-notes';
   const buttons=flex(card);
   if(view==='archive')button('Restore schedule',buttons,()=>archive(r,false));
   else{
    if(d&&d<=today)button(done?'Mark not done':'Mark done',buttons,()=>toggleDone(r,d),done);
    button('Edit schedule',buttons,()=>openForm(r.kind,r),true);
    if(view==='all')button('Archive schedule',buttons,()=>archive(r,true),true);
   }
  }
  if(!results.length)node('p',view==='archive'?'No archived schedules.':view==='all'?'No matching schedules. Add a task or appointment above.':'Nothing matching this view. Add an entry or switch views.',list);
  controls();
 }
 async function auth(s,t){
  const {data,error}=await s.api.auth.getUser();
  if(!current(s,t)||error||data?.user?.id!==s.uid)throw Error('Account could not be verified. Sign in again.');
 }
 async function read(s,t){
  await auth(s,t);const result=[],ids=new Set();
  for(let start=0;start<20000;start+=500){
   if(!current(s,t))return null;
   const {data,error}=await s.api.from(TABLE).select('id,user_id,kind,title,start_date,start_time,repeat_rule,end_date,notes,completed_dates,archived_at,version,created_at,updated_at').eq('user_id',s.uid).order('id').range(start,start+499);
   if(!current(s,t))return null;
   if(error||!Array.isArray(data))throw Error('Could not load planner.');
   for(const r of data){if(r.user_id!==s.uid||!r.id||ids.has(r.id)||!Number.isInteger(r.version))throw Error('Planner scope or record changed. Refresh.');ids.add(r.id);result.push(r);}
   if(data.length<500)return result;
  }
  throw Error('Too many records to load safely.');
 }
 async function refresh(){
  const s=session();if(!s||s.scope!==scope||busy)return;const t=++generation;busy=true;loaded=false;rows=[];list.replaceChildren();summary.textContent='';status.textContent='Loading your private planner…';controls();
  try{const data=await read(s,t);if(current(s,t)&&data){rows=data;loaded=true;status.textContent='Planner loaded.';}}
  catch{if(current(s,t))status.textContent='Unable to load planner. Check your connection and Refresh.';}
  finally{if(current(s,t)){busy=false;render();}}
 }
 async function updateRow(s,t,r,patch){
  await auth(s,t);if(!current(s,t))return;
  const {data,error}=await s.api.from(TABLE).update({...patch,updated_at:new Date().toISOString(),version:r.version+1}).eq('id',r.id).eq('user_id',s.uid).eq('version',r.version).select('id,user_id,version').single();
  if(error||data?.id!==r.id||data?.user_id!==s.uid||data?.version!==r.version+1)throw Error('Save could not be confirmed. Refresh before retrying.');
 }
 async function mutation(operation,success,after){
  const s=session();if(!s||s.scope!==scope||busy||!loaded)return;
  const t=++generation;busy=true;let confirmed=false;status.textContent='Saving…';formStatus.textContent='';controls();
  try{await operation(s,t);if(!current(s,t))return;confirmed=true;const data=await read(s,t);if(!current(s,t)||!data)return;rows=data;loaded=true;if(after)after();status.textContent=success;}
  catch{if(current(s,t)){loaded=false;rows=[];status.textContent=confirmed?'Saved, but the latest planner could not be loaded. Refresh before continuing.':'Save not confirmed. Refresh before retrying.';formStatus.textContent=status.textContent;}}
  finally{if(current(s,t)){busy=false;render();}}
 }
 form.addEventListener('submit',e=>{
  e.preventDefault();if(!loaded||busy)return;const old=editing;let v;
  try{v=validate({kind:kindField.value,title:title.value,start_date:date.value,start_time:time.value,repeat_rule:rule.value,end_date:end.value,notes:notes.value},old);}
  catch(e){formStatus.textContent=e.message;return;}
  // Reuse the UUID after uncertain network failure; do not silently duplicate.
  const signature=JSON.stringify(v);if(!old&&(!pending||pending.signature!==signature))pending={id:root.crypto.randomUUID(),signature};
  const id=old?.id||pending.id;
  return mutation(async(s,t)=>{
   if(old)return updateRow(s,t,old,v);
   await auth(s,t);if(!current(s,t))return;
   const prior=rows.find(r=>r.id===id);
   if(prior){if(Object.keys(v).every(k=>(k==='start_time'?prior[k]?.slice(0,5)||null:prior[k])===v[k]))return;throw Error('Entry changed; refresh.');}
   const {data,error}=await s.api.from(TABLE).insert({...v,id,user_id:s.uid}).select('id,user_id').single();
   if(error||data?.id!==id||data?.user_id!==s.uid)throw Error('Create not confirmed.');
  },old?'Schedule updated.':'Private entry saved.',()=>{closeForm();const d=centralDay();view=old?'all':v.start_date===d?'today':v.start_date<d?'overdue':v.start_date<=shift(d,30)?'upcoming':'all';});
 });
 async function toggleDone(r,d){
  let patch;try{patch=changedCompletion(r,d,centralDay());}catch(e){status.textContent=e.message;return;}
  return mutation((s,t)=>updateRow(s,t,r,{completed_dates:patch}),completed(r,d)?'Marked not done.':'Marked done.');
 }
 async function archive(r,hide){
  if(hide&&!root.confirm('Archive this schedule? Its history will be kept and you can restore it.'))return;
  return mutation((s,t)=>updateRow(s,t,r,{archived_at:hide?new Date().toISOString():null}),hide?'Schedule archived.':'Schedule restored.',()=>{if(editing?.id===r.id)closeForm();});
 }
 async function exportRows(){
  const s=session();if(!s||busy||!loaded||s.scope!==scope)return;const t=++generation;busy=true;controls();status.textContent='Preparing private export…';
  try{const records=await read(s,t);if(!current(s,t)||!records)return;rows=records;const url=root.URL.createObjectURL(new Blob([JSON.stringify({format:'flockvault-private-planner-v1',exported_at:new Date().toISOString(),records},null,2)],{type:'application/json'}));const a=doc.createElement('a');a.href=url;a.download='FlockVault-Private-Planner-'+centralDay()+'.json';a.click();root.setTimeout(()=>root.URL.revokeObjectURL(url),1000);status.textContent='Private export downloaded. Keep it secure; it is separate from the farm backup.';}
  catch{if(current(s,t))status.textContent='Export failed. Try Refresh.';}
  finally{if(current(s,t)){busy=false;render();}}
 }
 dateFilter.addEventListener('change',()=>{if(validDate(dateFilter.value)){view='day';render();}});
 for(const [e,event] of [[search,'input'],[kindFilter,'change'],[showDone,'change']])e.addEventListener(event,render);
 root.setInterval(sync,300);sync();
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(typeof window==='undefined'?globalThis:window);
