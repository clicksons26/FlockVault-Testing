/* Phase 60.3 — private household planner. Planning and manual status only. */
(function(root){
'use strict';
const TABLE='fv_household_planner', DAY=86400000,MIN='1900-01-01',MAX='2100-12-31';
const RULES={once:'One time',weekly:'Weekly',monthly:'Monthly'};
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>=MIN&&d<=MAX&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const todayCT=(now=new Date())=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;};
function onDate(r,d){
 if(r.kind!=='bill'||!validDate(d)||!validDate(r.start_date)||d<r.start_date||(r.end_date&&d>r.end_date))return false;
 if(r.repeat_rule==='once')return d===r.start_date;
 if(r.repeat_rule==='weekly')return (Date.parse(d+'T00:00:00Z')-Date.parse(r.start_date+'T00:00:00Z'))/DAY%7===0;
 if(r.repeat_rule==='monthly'){const [y,m,day]=d.split('-').map(Number);return day===Math.min(Number(r.start_date.slice(-2)),new Date(Date.UTC(y,m,0)).getUTCDate());}
 return false;
}
function amountCents(raw){const s=String(raw??'').trim();if(!s)return null;if(!/^\d{1,8}(?:\.\d{1,2})?$/.test(s))throw Error('Enter a nonnegative planned amount with up to two decimals.');const [w,c='']=s.split('.'),n=Number(w)*100+Number(c.padEnd(2,'0'));if(n>1000000000)throw Error('Planned amount is too large.');return n;}
function validate(v,old){
 const kind=v.kind,title=String(v.title||'').trim(),notes=String(v.notes||'').trim();
 if(!['bill','shopping'].includes(kind)||old&&old.kind!==kind)throw Error('Choose a valid record type.');
 if(!title||title.length>120||notes.length>2000)throw Error('Enter a name (up to 120 characters) and notes up to 2,000 characters.');
 if(kind==='shopping'){const quantity=String(v.quantity||'').trim();if(quantity.length>80)throw Error('Quantity must be 80 characters or fewer.');return {kind,title,notes,quantity,amount_cents:null,start_date:null,repeat_rule:'once',end_date:null};}
 const start_date=v.start_date,repeat_rule=v.repeat_rule,end_date=repeat_rule==='once'?null:v.end_date||null;
 if(!validDate(start_date)||!Object.hasOwn(RULES,repeat_rule))throw Error('Choose a valid first due date and repeat schedule.');
 if(end_date&&(!validDate(end_date)||end_date<start_date))throw Error('Repeat end date must be on or after the first due date.');
 if(old?.paid_dates?.length&&(start_date!==old.start_date||repeat_rule!==old.repeat_rule||end_date!==(old.end_date||null)))throw Error('This bill has payment history. Archive it and create a new schedule to change dates or repeats.');
 return {kind,title,notes,quantity:'',amount_cents:amountCents(v.amount),start_date,repeat_rule,end_date};
}
function paid(r,d){return r.paid_dates.includes(d);}
function togglePaid(r,date){if(r.archived_at||!onDate(r,date))throw Error('This bill occurrence cannot be changed.');const s=new Set(r.paid_dates);if(s.has(date))s.delete(date);else s.add(date);if(s.size>10000)throw Error('Payment history limit reached. Archive the schedule.');return [...s].sort();}
function occurrences(r,today,view,selected=today){
 if(r.kind!=='bill'||r.archived_at)return [];
 if(view==='date')return onDate(r,selected)?[selected]:[];
 if(view==='due'){
  if(r.repeat_rule==='once')return r.start_date<=shift(today,30)?[r.start_date]:[];
  const out=[];for(let i=-90;i<=30;i++){const d=shift(today,i);if(onDate(r,d))out.push(d);}return out;
 }
 return [];
}
function items(rows,{today,view,selected=today,showDone=false,search=''}){
 const q=search.trim().toLowerCase(),filtered=rows.filter(r=>(view==='archive'?!!r.archived_at:!r.archived_at)&&(!q||[r.title,r.notes,r.quantity].join(' ').toLowerCase().includes(q)));
 if(view==='archive'||view==='all'||view==='shopping')return filtered.filter(r=>view==='archive'||r.kind===(view==='all'?'bill':'shopping')).filter(r=>view!=='shopping'||showDone||!r.purchased).sort((a,b)=>a.title.localeCompare(b.title)).map(row=>({row,date:null,done:row.kind==='shopping'&&row.purchased}));
 return filtered.flatMap(row=>occurrences(row,today,view,selected).map(date=>({row,date,done:paid(row,date)}))).filter(x=>showDone||!x.done).sort((a,b)=>a.date.localeCompare(b.date)||a.row.title.localeCompare(b.row.title));
}
function plannedTotal(rows,today){let cents=0,unknown=0,count=0;for(const r of rows)for(const d of occurrences(r,today,'due'))if(d>=today&&d<=shift(today,30)&&!paid(r,d)){count++;if(r.amount_cents===null)unknown++;else cents+=r.amount_cents;}return {cents,unknown,count};}
function recordValid(r){return r&&['bill','shopping'].includes(r.kind)&&typeof r.title==='string'&&typeof r.notes==='string'&&typeof r.quantity==='string'&&typeof r.purchased==='boolean'&&Array.isArray(r.paid_dates)&&r.paid_dates.every(d=>onDate(r,d))&&new Set(r.paid_dates).size===r.paid_dates.length&&(r.kind==='shopping'?!r.start_date&&!r.end_date&&r.repeat_rule==='once'&&r.amount_cents===null&&!r.paid_dates.length:validDate(r.start_date)&&Object.hasOwn(RULES,r.repeat_rule)&&(r.amount_cents===null||Number.isInteger(r.amount_cents)&&r.amount_cents>=0&&r.amount_cents<=1000000000));}
if(typeof module!=='undefined'&&module.exports)module.exports={validDate,todayCT,onDate,amountCents,validate,togglePaid,occurrences,items,plannedTotal,recordValid};
const doc=root.document;if(!doc)return;
root.fv604HouseholdModel=Object.freeze({occurrences});
function boot(){
 const panel=doc.getElementById('fvHouseholdPlannerPanel');if(!panel||panel.dataset?.householdReady)return;panel.setAttribute('data-household-ready','true');
 const node=(tag,text,parent=panel)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;parent.append(e);return e;};
 const btn=(label,parent,fn,secondary=false)=>{const e=node('button',label,parent);e.type='button';if(secondary)e.className='secondary';e.addEventListener('click',fn);return e;};
 const field=(label,tag,parent,type)=>{const w=node('label',label,parent),e=node(tag,undefined,w);if(type)e.type=type;return e;};
 const opts=(e,values)=>{for(const [v,l] of values){const o=node('option',l,e);o.value=v;}};
 const flex=p=>{const e=node('div',undefined,p);e.className='fv603-actions';return e;};
 const grid=p=>{const e=node('div',undefined,p);e.className='fv603-grid';return e;};
 const money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
 node('h2','🏠 Household Planner · Phase 60.3');
 node('p','Private to your account. Plan bills and shopping, and manually mark them paid or purchased. No payments are sent, no bank accounts are connected, and farm finances stay separate. Use Personal planner for appointments.').className='muted';
 const actions=flex(panel),addBill=btn('+ Add bill',actions,()=>openForm('bill')),addShop=btn('+ Add shopping item',actions,()=>openForm('shopping')),reload=btn('Refresh',actions,()=>refresh(),true),exportBtn=btn('Export household records',actions,()=>exportRows(),true);
 const status=node('p','Sign in to load your household planner.');status.setAttribute('role','status');
 const totals=node('p','');totals.className='card';totals.hidden=true;
 const form=node('form');form.className='card';form.hidden=true;const heading=node('h3','',form),fields=grid(form);
 const title=field('Name','input',fields,'text');title.required=true;title.maxLength=120;
 const amount=field('Planned amount ($, optional)','input',fields,'number');amount.min='0';amount.max='10000000';amount.step='.01';
 const date=field('First due date','input',fields,'date');date.min=MIN;date.max=MAX;
 const rule=field('Repeats','select',fields);opts(rule,Object.entries(RULES));
 const end=field('Repeat until (optional)','input',fields,'date');end.min=MIN;end.max=MAX;
 const qty=field('Quantity / size (optional)','input',fields,'text');qty.maxLength=80;
 const notes=field('Notes (optional)','textarea',form);notes.rows=3;notes.maxLength=2000;
 const tip=node('p','',form);tip.className='muted';const buttons=flex(form),save=node('button','Save',buttons);save.type='submit';const cancel=btn('Cancel',buttons,()=>closeForm(),true),formStatus=node('p','',form);formStatus.setAttribute('role','status');
 const filters=grid(panel),viewField=field('View','select',filters);opts(viewField,[['due','Bills due / next 30 days'],['all','All bill schedules'],['date','Bills for specific date'],['shopping','Shopping list'],['archive','Archived']]);
 const dateFilter=field('Specific due date','input',filters,'date');dateFilter.min=MIN;dateFilter.max=MAX;
 const search=field('Search','input',filters,'search');search.placeholder='Names or notes';
 const check=node('label',undefined,panel);check.className='fv603-check';const showDone=node('input',undefined,check);showDone.type='checkbox';node('span','Show paid / purchased',check);
 const summary=node('p','');summary.className='muted';const list=node('div');list.className='fv603-list';
 let rows=[],scope='',generation=0,busy=false,loaded=false,visible=false,editing=null,pending=null,kind='bill';
 function session(){const b=root.__fvBreedingResultsBridge?.();if(!b?.api||!b?.me?.id||!b?.ctx?.farm_id||doc.getElementById('viewer')?.classList.contains('hidden'))return null;return {api:b.api,uid:String(b.me.id),scope:String(b.me.id)+':'+String(b.ctx.farm_id)};}
 function current(s,t){return t===generation&&s.scope===scope&&session()?.scope===scope;}
 function controls(){
  const active=!!scope&&loaded&&!busy,history=!!editing?.paid_dates?.length,bill=kind==='bill';
  for(const e of [addBill,addShop,exportBtn,viewField,dateFilter,search,showDone,title,notes,save,qty,amount])e.disabled=!active;
  reload.disabled=!scope||busy;cancel.disabled=busy;
  for(const e of [date,rule,end])e.disabled=!active||!bill||history||(e===end&&rule.value==='once');
  date.required=bill;amount.parentElement.hidden=!bill;date.parentElement.hidden=!bill;rule.parentElement.hidden=!bill;end.parentElement.hidden=!bill||rule.value==='once';qty.parentElement.hidden=bill;
  dateFilter.parentElement.hidden=viewField.value!=='date';check.hidden=!['due','date','shopping'].includes(viewField.value);
  for(const e of list.querySelectorAll('button'))e.disabled=!active;
 }
 function closeForm(){editing=null;pending=null;form.hidden=true;kind='bill';title.value='';notes.value='';qty.value='';amount.value='';date.value=todayCT();rule.value='once';end.value='';formStatus.textContent='';controls();}
 function reset(s){generation++;scope=s?.scope||'';busy=false;loaded=false;rows=[];visible=false;viewField.value='due';dateFilter.value=todayCT();search.value='';showDone.checked=false;closeForm();list.replaceChildren();summary.textContent='';totals.hidden=true;status.textContent=s?'Open Household Planner to load your private records.':'Sign in to load your household planner.';controls();}
 function sync(){const s=session();if((s?.scope||'')!==scope)reset(s);panel.hidden=!s;const shown=!!s&&panel.getClientRects().length>0;if(shown&&!visible&&!busy)void refresh();visible=shown;}
 function openForm(k,r=null){if(!loaded||busy||!session()||r?.archived_at)return;kind=k;editing=r;pending=null;heading.textContent=r?'Edit '+(k==='bill'?'bill':'shopping item'):k==='bill'?'New bill':'New shopping item';title.value=r?.title||'';amount.value=r?.amount_cents==null?'':(r.amount_cents/100).toFixed(2);date.value=r?.start_date||todayCT();rule.value=r?.repeat_rule||'once';end.value=r?.end_date||'';qty.value=r?.quantity||'';notes.value=r?.notes||'';formStatus.textContent='';tip.textContent=k==='shopping'?'Mark purchased after buying the item.':r?.paid_dates?.length?'Payment markers are preserved. Archive and create a new bill to change the schedule.':'Monthly bills use the original due day or the last day of shorter months. Amounts are planned, not actual payment records.';form.hidden=false;controls();form.scrollIntoView?.({block:'nearest'});title.focus?.();}
 function render(){
  list.replaceChildren();summary.textContent='';totals.hidden=!loaded;if(!loaded){controls();return;}
  const today=todayCT(),view=viewField.value,selected=validDate(dateFilter.value)?dateFilter.value:today;
  const t=plannedTotal(rows,today);totals.textContent='Unpaid planned bills · today through next 30 days: '+money(t.cents)+' · '+t.count+' occurrence(s)'+(t.unknown?' · '+t.unknown+' without amounts':'')+' · excludes overdue and archived bills.';
  const results=items(rows,{today,view,selected,showDone:showDone.checked,search:search.value});
  summary.textContent=results.length+' matching '+(view==='due'||view==='date'?'bill occurrence(s)':'record(s)')+(view==='due'?' · Recurring overdue shown for previous 90 days; use specific date for earlier bills.':'')+(results.length>200?' · First 200 shown; narrow with search/date.':'');
  for(const {row:r,date:d,done} of results.slice(0,200)){
   const card=node('article',undefined,list);card.className='card fv603-entry';node('strong',r.title,card);
   if(r.kind==='bill'){node('p',(d?'Due '+d:'First due '+r.start_date)+' · '+RULES[r.repeat_rule]+(r.end_date?' until '+r.end_date:'')+' · '+(r.amount_cents===null?'Amount not set':money(r.amount_cents)+' planned')+(d?(done?' · Paid (marked)':d<today?' · OVERDUE':d===today?' · DUE TODAY':''):' · '+r.paid_dates.length+' paid occurrence(s)'),card).className='muted';}
   else node('p','Shopping'+(r.quantity?' · '+r.quantity:'')+(r.purchased?' · Purchased':''),card).className='muted';
   if(r.notes)node('p',r.notes,card).className='fv603-notes';
   const a=flex(card);
   if(view==='archive')btn('Restore',a,()=>archive(r,false));
   else{
    if(d)btn(done?'Undo paid':'Mark paid',a,()=>markPaid(r,d),done);
    if(r.kind==='shopping')btn(r.purchased?'Undo purchased':'Mark purchased',a,()=>mutation((s,t)=>update(s,t,r,{purchased:!r.purchased}),r.purchased?'Shopping item reopened.':'Shopping item marked purchased.'),r.purchased);
    btn('Edit',a,()=>openForm(r.kind,r),true);if(view==='all'||view==='shopping')btn('Archive',a,()=>archive(r,true),true);
   }
  }
  if(!results.length)node('p',view==='shopping'?'No matching shopping items.':view==='archive'?'No archived records.':'No matching bills.',list);controls();
 }
 async function auth(s,t){const {data,error}=await s.api.auth.getUser();if(!current(s,t)||error||data?.user?.id!==s.uid)throw Error('Account could not be verified.');}
 async function read(s,t){await auth(s,t);const out=[],ids=new Set();for(let start=0;start<10000;start+=500){if(!current(s,t))return null;const {data,error}=await s.api.from(TABLE).select('id,user_id,kind,title,amount_cents,start_date,repeat_rule,end_date,paid_dates,quantity,purchased,notes,archived_at,version,created_at,updated_at').eq('user_id',s.uid).order('id').range(start,start+499);if(!current(s,t))return null;if(error||!Array.isArray(data))throw Error('Load not confirmed.');for(const r of data){if(r.user_id!==s.uid||!r.id||ids.has(r.id)||!Number.isInteger(r.version)||!recordValid(r))throw Error('Household record or scope invalid.');ids.add(r.id);out.push(r);}if(data.length<500)return out;}throw Error('Too many household records to load safely.');}
 async function refresh(){const s=session();if(!s||s.scope!==scope||busy)return;const t=++generation;busy=true;loaded=false;rows=[];list.replaceChildren();summary.textContent='';totals.hidden=true;status.textContent='Loading private household records…';controls();try{const data=await read(s,t);if(current(s,t)&&data){rows=data;loaded=true;status.textContent='Household records loaded.';}}catch{if(current(s,t))status.textContent='Unable to load household records. Refresh to try again.';}finally{if(current(s,t)){busy=false;render();}}}
 async function update(s,t,r,patch){await auth(s,t);if(!current(s,t))return;const {data,error}=await s.api.from(TABLE).update({...patch,updated_at:new Date().toISOString(),version:r.version+1}).eq('id',r.id).eq('user_id',s.uid).eq('version',r.version).select('id,user_id,version').single();if(error||data?.id!==r.id||data?.user_id!==s.uid||data?.version!==r.version+1)throw Error('Save not confirmed.');}
 async function mutation(operation,msg,after){const s=session();if(!s||s.scope!==scope||busy||!loaded)return;const t=++generation;busy=true;let saved=false;status.textContent='Saving…';formStatus.textContent='';controls();try{await operation(s,t);if(!current(s,t))return;saved=true;const data=await read(s,t);if(!current(s,t)||!data)return;rows=data;loaded=true;if(after)after();status.textContent=msg;}catch{if(current(s,t)){loaded=false;rows=[];status.textContent=saved?'Saved, but refresh failed. Refresh before continuing.':'Save not confirmed. Refresh before retrying.';formStatus.textContent=status.textContent;}}finally{if(current(s,t)){busy=false;render();}}}
 form.addEventListener('submit',e=>{e.preventDefault();if(!loaded||busy)return;const old=editing;let v;try{v=validate({kind,title:title.value,notes:notes.value,quantity:qty.value,amount:amount.value,start_date:date.value,repeat_rule:rule.value,end_date:end.value},old);}catch(e){formStatus.textContent=e.message;return;}
  const sig=JSON.stringify(v);if(!old&&(!pending||pending.sig!==sig))pending={id:root.crypto.randomUUID(),sig};const id=old?.id||pending.id;
  return mutation(async(s,t)=>{if(old){const {kind:_,...patch}=v;return update(s,t,old,patch);}await auth(s,t);if(!current(s,t))return;const prior=rows.find(r=>r.id===id);if(prior){if(Object.keys(v).every(k=>prior[k]===v[k]))return;throw Error('Prior entry changed.');}const {data,error}=await s.api.from(TABLE).insert({...v,id,user_id:s.uid}).select('id,user_id').single();if(error||data?.id!==id||data?.user_id!==s.uid)throw Error('Create not confirmed.');},old?'Record updated.':'Private record saved.',()=>{closeForm();viewField.value=v.kind==='shopping'?'shopping':'all';search.value='';showDone.checked=false;});
 });
 function markPaid(r,d){let dates;try{dates=togglePaid(r,d);}catch(e){status.textContent=e.message;return;}return mutation((s,t)=>update(s,t,r,{paid_dates:dates}),paid(r,d)?'Payment marker removed.':'Bill marked paid. No money moved.');}
 function archive(r,hide){if(hide&&!root.confirm('Archive this private record? You can restore it later.'))return;return mutation((s,t)=>update(s,t,r,{archived_at:hide?new Date().toISOString():null}),hide?'Archived.':'Restored.',()=>{if(editing?.id===r.id)closeForm();});}
 async function exportRows(){const s=session();if(!s||busy||!loaded||s.scope!==scope)return;const t=++generation;busy=true;controls();status.textContent='Preparing private export…';try{const records=await read(s,t);if(!current(s,t)||!records)return;rows=records;const url=root.URL.createObjectURL(new Blob([JSON.stringify({format:'flockvault-private-household-v1',exported_at:new Date().toISOString(),records},null,2)],{type:'application/json'})),a=doc.createElement('a');a.href=url;a.download='FlockVault-Private-Household-'+todayCT()+'.json';a.click();root.setTimeout(()=>root.URL.revokeObjectURL(url),1000);status.textContent='Private export downloaded. Keep it secure; separate from farm backup.';}catch{if(current(s,t))status.textContent='Export failed. Try Refresh.';}finally{if(current(s,t)){busy=false;render();}}}
 rule.addEventListener('change',()=>{if(rule.value==='once')end.value='';controls();});for(const [el,event] of [[viewField,'change'],[dateFilter,'change'],[search,'input'],[showDone,'change']])el.addEventListener(event,render);root.setInterval(sync,300);sync();
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(typeof window==='undefined'?globalThis:window);
