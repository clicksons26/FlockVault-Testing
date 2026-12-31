/* Phase 60.4 — read-only overview of saved farm and account-private records. */
(function(root){
'use strict';
const DAY=86400000;
const iso=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const shift=(x,n)=>new Date(Date.parse(x+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const centralDay=(now=new Date())=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;};
const order=(a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title);
const text=(x,f='')=>String(x||f).slice(0,160);
const active=r=>r&&!r.archived_at;
const practice=p=>!p||p._fv_trashed_at||p.voided||p.is_voided===true||['is_test','test_mode','test_record','practice','is_practice','fv414_practice','fv431_practice','fv436_practice','fv426_practice','fv427_practice'].some(k=>p[k]===true||p[k]==='true');
function farmCards(rows,today,source){
 if(!source?.calculate||!source?.checklistData||!iso(today))throw Error('Farm calendar rules unavailable.');
 const real=rows.filter(r=>!practice(r.payload));
 const chores=source.checklistData(real,today);
 const alerts=source.calculate(real,today,7,5,null,false);
 const hatches=alerts.filter(a=>['Lockdown','Expected hatch'].includes(a.kind)).map(a=>({title:a.title,date:a.date,detail:a.kind+' · '+a.detail,kind:a.kind})).sort(order);
 const upcoming=chores.items.filter(r=>!r.done).map(r=>({title:r.title,date:r.date,detail:r.area+' · '+({morning:'Morning',evening:'Evening',anytime:'Anytime'}[r.routine]||'Anytime')}));
 return {chores:{total:chores.total,completed:chores.completed,entries:upcoming},hatches};
}
function personalCards(rows,today,source){
 if(!source?.onDate||!source?.datesFor)throw Error('Personal planner rules unavailable.');
 const tasks=[],appointments=[];
 for(const r of rows.filter(active)){
  if(!['appointment','task'].includes(r.kind)||!Array.isArray(r.completed_dates))throw Error('Invalid personal planner record.');
  const dates=[];for(let i=0;i<=7;i++){const d=shift(today,i);if(source.onDate(r,d))dates.push(d);}
  if(r.kind==='task')dates.push(...source.datesFor(r,today,'overdue'));
  for(const date of new Set(dates)){if(!iso(date)||r.completed_dates.includes(date))continue;
   const at=typeof r.start_time==='string'&&/^([01]\d|2[0-3]):[0-5]\d/.test(r.start_time)?r.start_time.slice(0,5):'';
   (r.kind==='task'?tasks:appointments).push({title:text(r.title,'Personal entry'),date,detail:at?at+' CT':'Anytime',time:at});}
 }
 const sort=(a,b)=>a.date.localeCompare(b.date)||(a.time||'24:00').localeCompare(b.time||'24:00')||a.title.localeCompare(b.title);
 return {appointments:appointments.sort(sort),tasks:tasks.sort(sort)};
}
function projectCards(rows,today){
 return rows.filter(r=>active(r)&&r.status!=='completed'&&iso(r.due_date)&&r.due_date<=shift(today,7)).map(r=>({title:text(r.title,'Project'),date:r.due_date,detail:({planned:'Planned',in_progress:'In progress',on_hold:'On hold'}[r.status]||'Review status')+(r.assigned_to?' · '+text(r.assigned_to):'')})).sort(order);
}
function householdCards(rows,today,source){
 if(!source?.occurrences)throw Error('Household planner rules unavailable.');
 const bills=[];let cents=0,unknown=0;
 for(const r of rows.filter(active)){
  if(r.kind!=='bill')continue;
  if(!Array.isArray(r.paid_dates)||(r.amount_cents!==null&&(!Number.isInteger(r.amount_cents)||r.amount_cents<0)))throw Error('Invalid household record.');
  for(const date of source.occurrences(r,today,'due')){if(date>shift(today,7)||r.paid_dates.includes(date))continue;const amount=r.amount_cents;
   if(amount===null)unknown++;else cents+=amount;
   bills.push({title:text(r.title,'Bill'),date,amount,detail:amount===null?'Planned amount not set':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(amount/100)+' planned'});
  }
 }
 return {bills:bills.sort(order),cents,unknown};
}
async function page(api,table,cols,key,value,guard,types=null){
 const out=[],seen=new Set();
 for(let i=0;i<20000;i+=500){
  if(!guard())throw Error('Session changed');
  let q=api.from(table).select(cols).eq(key,value);if(types)q=q.in('record_type',types);
  const {data,error}=await q.order('id').range(i,i+499);
  if(!guard())throw Error('Session changed');
  if(error||!Array.isArray(data))throw Error('Read not confirmed');
  for(const r of data){if(r[key]!==value||!r.id||seen.has(r.id))throw Error('Record scope changed');seen.add(r.id);out.push(r);}
  if(data.length<500)return out;
 }
 throw Error('Read limit reached');
}
if(typeof module==='object'&&module.exports)module.exports={centralDay,shift,farmCards,personalCards,projectCards,householdCards,page};
const doc=root.document;if(!doc)return;
function boot(){
 const panel=doc.getElementById('fvDailyOverviewPanel');if(!panel||panel.dataset?.dailyReady)return;panel.setAttribute('data-daily-ready','true');
 const node=(tag,value,parent=panel)=>{const e=doc.createElement(tag);if(value!==undefined)e.textContent=String(value);parent.append(e);return e;};
 const btn=(value,parent,fn)=>{const e=node('button',value,parent);e.type='button';e.addEventListener('click',fn);return e;};
 const money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
 const dateText=d=>new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'}).format(new Date(d+'T00:00:00Z'));
 node('h2','🌿 Daily Overview · Phase 60.9');
 const dateLine=node('p','');dateLine.className='muted';
 const actions=node('div');actions.className='fv604-actions';const reload=btn('Refresh overview',actions,()=>refresh()),privacy=btn('Hide private details',actions,()=>{showPrivate=!showPrivate;render();});
 const status=node('p','Sign in to load your daily overview.');status.setAttribute('role','status');
 const farmTitle=node('h3','Farm');const farm=node('div');farm.className='fv604-grid';
 const personalTitle=node('h3','Private to your account');const personal=node('div');personal.className='fv604-grid';
 let identity='',client=null,gen=0,busy=false,visible=false,showPrivate=true,today=centralDay(),data=null,appearance=null,weekly=null,monthly=null,goals=null;
 function session(){const b=root.__fvBreedingResultsBridge?.();if(!b?.api||!b?.ctx?.farm_id||!b?.me?.id||doc.getElementById('viewer')?.classList.contains('hidden'))return null;const uid=String(b.me.id),fid=String(b.ctx.farm_id);return {api:b.api,uid,fid,manager:b.manager===true,key:uid+'|'+fid+'|'+(b.manager===true?'manager':'member')};}
 function current(s,t){const now=session();return !!now&&now.key===identity&&s.key===identity&&s.api===client&&now.api===client&&t===gen;}
 function clear(){data=null;farm.replaceChildren();personal.replaceChildren();personal.hidden=true;personalTitle.hidden=true;farmTitle.hidden=true;}
 function controls(){reload.disabled=!identity||busy;privacy.disabled=!identity||busy||!data;}
 function sync(){const s=session(),d=centralDay();if((s?.key||'')!==identity||s?.api!==client){gen++;identity=s?.key||'';client=s?.api||null;busy=false;visible=false;showPrivate=true;clear();status.textContent=s?'Open Daily overview to see saved records.':'Sign in to load your daily overview.';}panel.hidden=!s;const shown=!!s&&panel.getClientRects().length>0;const changed=d!==today;today=d;appearance?.sync(s,shown);weekly?.sync(s,shown);monthly?.sync(s,shown);goals?.sync(s,shown);if(shown&&(!visible||changed)&&!busy)void refresh();visible=shown;controls();}
 function navigate(id){const s=session();if(!s||s.key!==identity||s.api!==client)return;if(typeof root.fv46Navigate==='function'&&doc.getElementById(id))root.fv46Navigate(id);else status.textContent='Open the original section from the farm menu.';}
 function card(parent,title,info,entries,linkLabel,linkId,empty,error=false){
  const p=node('article',undefined,parent);p.className='card fv604-card';node('h3',title,p);if(info)node('p',info,p).className='muted';
  if(error){node('p','Unable to load this section. Refresh or open its original page.',p).className='fv604-error';}
  else if(!entries.length)node('p',empty,p);
  else for(const e of entries.slice(0,8)){const line=node('div',undefined,p);line.className='fv604-entry';node('strong',e.title,line);const d=node('p',(e.date<today?'Overdue · ':e.date===today?'Today · ':'')+dateText(e.date)+' · '+e.detail,line);if(e.date<today)d.className='fv604-overdue';}
  if(!error&&entries.length>8)node('p','Showing 8 of '+entries.length+'. Open original page for all records.',p).className='muted';
  const b=btn(linkLabel,p,()=>navigate(linkId));b.className='secondary';
 }
 function render(){
  weekly?.layoutChanged();
  if(data&&(!session()||session().key!==identity||session().api!==client)){clear();controls();return;}
  farm.replaceChildren();personal.replaceChildren();farmTitle.hidden=!data;personalTitle.hidden=!data||!showPrivate;personal.hidden=!data||!showPrivate;
  dateLine.textContent=dateText(today)+' · Central time · Today through next 7 days, plus overdue items as labelled.';
  privacy.textContent=showPrivate?'Hide private details':'Show private details';privacy.setAttribute('aria-pressed',String(!showPrivate));
  if(!data){controls();return;}
  const f=data.farm,p=data.projects,a=data.personal,h=data.household;
  const layout=appearance?.layout()||{farm_order:['chores','hatches','projects'],private_order:['appointments','tasks','bills'],hidden_cards:[]};
  const cards={
   chores:()=>card(farm,'Today’s farm chores',f?f.chores.completed+' of '+f.chores.total+' complete':'',f?.chores.entries||[],'Open daily chores','fvChoresPanel','No unfinished chores scheduled today.',!f),
   hatches:()=>card(farm,'Hatches & lockdowns',f?f.hatches.length+' due or overdue':'',f?.hatches||[],'Open incubators','fv461Panel','No saved hatch or lockdown dates in this window.',!f),
   projects:()=>card(farm,'Project deadlines',p?p.length+' due or overdue':'',p||[],'Open farm projects','fvFarmProjectsPanel','No active project deadlines in this window.',!p),
   appointments:()=>card(personal,'Appointments',a?a.appointments.length+' upcoming':'',a?.appointments||[],'Open personal planner','fvPersonalPlannerPanel','No appointments in this window.',!a),
   tasks:()=>card(personal,'Personal tasks',a?a.tasks.length+' open · recurring overdue: last 30 days':'',a?.tasks||[],'Open personal planner','fvPersonalPlannerPanel','No unfinished personal tasks in this window.',!a),
   bills:()=>card(personal,'Household bills',h?h.bills.length+' unpaid · '+money(h.cents)+' known planned total'+(h.unknown?' · '+h.unknown+' amount(s) unknown':'')+' · recurring overdue: last 90 days':'',h?.bills||[],'Open household planner','fvHouseholdPlannerPanel','No unpaid bills in this window.',!h)
  };
  const shownFarm=layout.farm_order.filter(id=>!layout.hidden_cards.includes(id));for(const id of shownFarm)cards[id]?.();
  if(!shownFarm.length)node('p','Farm cards hidden. Use Customize dashboard to show them.',farm);
  if(showPrivate){const shownPrivate=layout.private_order.filter(id=>!layout.hidden_cards.includes(id));for(const id of shownPrivate)cards[id]?.();if(!shownPrivate.length)node('p','Private cards hidden. Use Customize dashboard to show them.',personal);}
  controls();
 }
 async function refresh(){
  const s=session();if(!s||s.key!==identity||s.api!==client||busy)return;const t=++gen,day=centralDay();today=day;busy=true;clear();status.textContent='Loading saved farm and private records…';controls();render();
  try{
   const auth=await s.api.auth.getUser();if(!current(s,t))return;if(auth.error||auth.data?.user?.id!==s.uid)throw Error('Account not verified');
   const guard=()=>current(s,t);
   const loads=[
    ['farm',()=>page(s.api,'farm_records','id,farm_id,record_type,payload,created_at','farm_id',s.fid,guard,['hatch','chore']).then(rs=>farmCards(rs,day,root.fv54CalendarSource))],
    ['projects',()=>page(s.api,'fv_farm_projects','id,farm_id,title,status,due_date,assigned_to,archived_at','farm_id',s.fid,guard).then(rs=>projectCards(rs,day))],
    ['personal',()=>page(s.api,'fv_personal_planner','id,user_id,kind,title,start_date,start_time,repeat_rule,end_date,completed_dates,archived_at','user_id',s.uid,guard).then(rs=>personalCards(rs,day,root.fv604PersonalModel))],
    ['household',()=>page(s.api,'fv_household_planner','id,user_id,kind,title,amount_cents,start_date,repeat_rule,end_date,paid_dates,archived_at','user_id',s.uid,guard).then(rs=>householdCards(rs,day,root.fv604HouseholdModel))]
   ];
   const results=await Promise.allSettled(loads.map(([,fn])=>fn()));if(!current(s,t))return;if(centralDay()!==day){visible=false;return;}
   data=Object.fromEntries(loads.map(([k],i)=>[k,results[i].status==='fulfilled'?results[i].value:null]));status.textContent=results.some(x=>x.status==='rejected')?'Some sections could not load. Use Refresh overview before relying on the list.':'Overview loaded. Read-only — changes are made in the original pages.';
  }catch{if(current(s,t))status.textContent='Unable to verify your account or load the overview. Refresh or sign in again.';}
  finally{if(current(s,t)){busy=false;render();}}
 }
 if(root.fv605DashboardPreferences?.mount)appearance=root.fv605DashboardPreferences.mount(doc,panel,actions,session,render,navigate);
 if(root.fv607WeeklySummary?.mount)weekly=root.fv607WeeklySummary.mount(doc,panel,actions,session,navigate,page,()=>appearance?.layout(),()=>appearance?.openWeekly());
 if(root.fv608MonthlyReview?.mount)monthly=root.fv608MonthlyReview.mount(doc,panel,actions,session,navigate,page);
 if(root.fv609FarmGoals?.mount)goals=root.fv609FarmGoals.mount(doc,panel,actions,session,navigate,page);
 root.setInterval(sync,300);sync();
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(typeof window==='undefined'?globalThis:window);


/* Phase 61.0 — page shortcuts and explicit, machine-only status controls. */
(function(root){
'use strict';
const GROUPS=Object.freeze({
 Home:[['Dashboard','commandCenter'],['Daily overview','fvDailyOverviewPanel'],['Notifications','fv593NotificationPanel'],['Quick log','fv551QuickPanel'],['Farm tasks','fv550TaskPanel'],['Farm calendar','fv54CalendarPanel'],['Egg inventory','fv544EggPanel'],['Farm overview','fvCommandPanel'],['Loss records','loss454']],
 Flock:[['Flock & pens','viewer'],['Grow-out planner','fv570Panel'],['Register bird','registrationPanel'],['Edit bird profiles','fvRenameBirdPanel'],['Bulk edit birds','fv615Panel'],['Loss records','loss454'],['Gallery','galleryPanel'],['Add photo','upload']],
 Hatching:[['Egg Collection','fv483EggPage'],['Incubator management','fv461Panel'],['Incubation','incubationPanel'],['Manage batches','incManagePanel'],['History','incHistoryPanel'],['Hatch calendar','hatchCalendarPanel'],['Hatch performance','hatchDashboardPanel'],['Hatch results','hatchResultsPanel'],['Hatch to nursery','incNurseryPanel'],['Nursery','nurseryPanel'],['Group graduation','groupBrooderPanel'],['Register graduated chick','reconcilePanel'],['Individual graduation','graduationPanel'],['Breeding season planner','fv571Panel'],['Breeding & broody hens','fvBreedingPanel'],['Family trees','fvFamilyPanel']],
 Care:[['Farm health','fv548HealthPanel'],['Quarantine & recovery','fv549RecoveryPanel'],['Feed inventory','fv547FeedPanel'],['Brooder care','carePanel'],['Supplies & feed','fvInventoryPanel'],['Pen maintenance','fvMaintenancePanel']],
 Business:[['Production & profitability','fv546ProductionPanel'],['Sales','salesPanel'],['Acquisitions','fv545AcquisitionPanel'],['Receipts','receiptVault'],['Finances & budgets','financePanel']],
 'Farm & Family':[['Dogs, cats & litters','fvFamilyCenterPanel'],['Personal planner','fvPersonalPlannerPanel'],['Farm projects','fvFarmProjectsPanel'],['Household planner','fvHouseholdPlannerPanel']],
 Chores:[['Daily chores','fvChoresPanel'],['Farm calendar','fv54CalendarPanel'],['Hatch calendar','hatchCalendarPanel']],
 Admin:[['Search records','fvSearchPanel'],['Data health check','fv613Panel'],['Activity','fvTimelinePanel'],['Backup','fvBackupPanel'],['Trash & restore','fvTrashPanel'],['Edit records','fv451Panel']]
});
const PRIORITIES=Object.freeze({Home:['Quick log','Daily overview','Notifications','Farm tasks'],Flock:['Flock & pens','Register bird','Edit bird profiles','Bulk edit birds','Grow-out planner'],Hatching:['Incubator management','Incubation','Hatch results','Hatch calendar','Hatch to nursery','Manage batches','Egg Collection'],Care:['Farm health','Feed inventory','Brooder care','Quarantine & recovery'],Business:['Sales','Production & profitability','Receipts','Finances & budgets'],'Farm & Family':['Dogs, cats & litters','Farm projects','Personal planner','Household planner'],Chores:['Daily chores','Farm calendar','Hatch calendar'],Admin:['Data health check','Backup','Search records','Trash & restore','Edit records']});
const LABELS={'Incubator management':'🔒 Incubator status / lockdown','Incubation':'🥚 Set eggs / log readings','Hatch results':'🐣 Record hatch results','Hatch to nursery':'Move hatch to nursery','Flock & pens':'Flock & pens','Quick log':'Quick log'};
const STATES=Object.freeze(['Available','Incubating','Lockdown','Hatching','Cleaning','Maintenance']);
const normalize=s=>String(s||'').trim().replace(/^♻️\s*/,'');
function actions(group,active,available){const allowed=new Set(available.map(normalize));return (PRIORITIES[group]||[]).filter(x=>x!==active&&allowed.has(x)).slice(0,4);}
function scopedMachine(r,s){return !!r?.id&&r.farm_id===s.farm&&r.record_type==='hatch'&&r.payload?.fv_incubator===true&&!r.payload._fv_trashed_at&&typeof r.payload.name==='string'&&!!r.payload.name.trim();}
function machinePatch(r,s,state){if(!s?.manager||!scopedMachine(r,s)||!STATES.includes(state))throw Error('Choose a valid saved incubator and status.');return {...r.payload,state};}
const COLS='id,farm_id,record_type,payload';
async function verify(s,current){if(!current()||!s.manager)throw Error('Manager session changed.');const r=await s.api.auth.getUser();if(!current()||r.error||r.data?.user?.id!==s.uid)throw Error('Account could not be verified.');}
async function readMachines(s,current){
 await verify(s,current);const result=[],ids=new Set();
 for(let offset=0;offset<10000;offset+=500){if(!current())throw Error('Session changed.');const q=await s.api.from('farm_records').select(COLS).eq('farm_id',s.farm).eq('record_type','hatch').contains('payload',{fv_incubator:true}).order('id').range(offset,offset+499);
  if(!current()||q.error||!Array.isArray(q.data))throw Error('Incubator load not confirmed.');
  for(const item of q.data){if(!item?.id||item.farm_id!==s.farm||item.record_type!=='hatch'||item.payload?.fv_incubator!==true||ids.has(item.id))throw Error('Incubator records cannot be verified.');ids.add(item.id);if(!item.payload._fv_trashed_at){if(!scopedMachine(item,s))throw Error('An incubator record needs review.');result.push(item);}}
  if(q.data.length<500)return result.sort((a,b)=>a.payload.name.localeCompare(b.payload.name)||String(a.id).localeCompare(String(b.id)));
 }throw Error('Incubator list exceeds safe load limit.');
}
const canonical=v=>v&&typeof v==='object'?Array.isArray(v)?v.map(canonical):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
async function writeMachine(s,current,r,state){
 const payload=machinePatch(r,s,state);await verify(s,current);if(!current())throw Error('Session changed.');
 const q=await s.api.from('farm_records').update({payload}).eq('farm_id',s.farm).eq('record_type','hatch').eq('id',r.id).eq('payload',JSON.stringify(r.payload)).select(COLS).single();
 if(!current()||q.error||!scopedMachine(q.data,s)||q.data.id!==r.id||JSON.stringify(canonical(q.data.payload))!==JSON.stringify(canonical(payload)))throw Error('Status save not confirmed. Refresh before retrying.');
 return q.data;
}
if(typeof module==='object'&&module.exports)Object.assign(module.exports,{nav610Actions:actions,nav610MachinePatch:machinePatch,nav610ReadMachines:readMachines,nav610WriteMachine:writeMachine,nav610States:STATES});
const doc=root.document;if(!doc)return;
function boot(){
 const $=id=>doc.getElementById(id),groups=$('fv46groups'),sub=$('fv46sub'),machinePanel=$('fv461Panel');if(!groups||!sub||!machinePanel||$('fv610NavStyles'))return;
 const make=(tag,value,parent)=>{const e=doc.createElement(tag);if(value!==undefined)e.textContent=String(value);parent?.append(e);return e;};
 const button=(value,parent,fn)=>{const e=make('button',value,parent);e.type='button';e.addEventListener('click',fn);return e;};
 const style=make('style',String.raw`
 .fv610-shortcuts{border:1px solid var(--fv605-border,#cbd8cc);border-radius:10px;padding:12px;margin:12px 0;background:var(--fv605-surface,#f4f7f1);min-width:0}
 .fv610-shortcuts h3,.fv610-machine h3{margin:0 0 8px;font-size:1rem}.fv610-actions{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:8px}
 .fv610-actions button,.fv610-machine button{margin:0;white-space:normal;min-width:0}.fv610-jump{margin-top:10px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
 .fv610-jump select{width:auto;min-width:0;max-width:100%;flex:1 1 200px;margin:0}.fv610-machine[hidden]{display:none!important}
 .fv610-machine{padding:12px;margin:12px 0;border:1px solid var(--fv605-border,#ccd9ca);border-radius:10px;min-width:0;background:var(--fv605-surface,#f4f7f1)}
 .fv610-machine-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr));gap:10px;margin-top:10px}
 .fv610-machine-card{border:1px solid var(--fv605-border,#cbd8cc);border-radius:8px;padding:12px;min-width:0;overflow-wrap:anywhere;background:var(--fv605-surface,#fff)}
 .fv610-machine-card h4{margin:0 0 4px}.fv610-machine-card .fv610-state{font-weight:700;margin:0 0 10px}.fv610-machine-card select{width:100%;min-width:0}
 .fv610-machine-card .fv610-buttons{display:flex;flex-wrap:wrap;gap:7px;margin-top:8px}.fv610-machine-card .fv610-buttons button{flex:1 1 110px}
 @media(max-width:999px){body.fv46[data-fv610-nav="ready"] #fv46nav{position:static}body.fv46[data-fv610-nav="ready"] #fv46sub{max-height:116px;overflow:auto;align-content:flex-start}.fv610-actions{grid-template-columns:repeat(2,minmax(0,1fr))}}
 `,doc.head);style.id='fv610NavStyles';
 const section=make('section',undefined);section.id='fv610MachineStatus';section.className='fv610-machine';section.hidden=true;section.setAttribute('aria-label','Quick incubator status');
 (machinePanel.querySelector('h2')||machinePanel.firstElementChild)?.after(section);
 make('h3','🔒 Quick incubator status',section);make('p','Record the machine’s status here without editing its registration. Lockdown applies to the machine; verify all batches in it. This does not control the physical incubator or change eggs, dates or hatch results.',section).className='muted';
 const refresh=button('Refresh incubator status',section,()=>load());const status=make('p','',section);status.setAttribute('role','status');const list=make('div',undefined,section);list.className='fv610-machine-list';
 const nav=make('nav',undefined);nav.id='fv610Shortcuts';nav.className='fv610-shortcuts';nav.setAttribute('aria-label','Section shortcuts');
 let navKey='',machineKey='',machineAPI=null,serial=0,busy=false,rows=null,opened=false;
 function session(){const b=root.__fvBreedingResultsBridge?.();if(!b?.api||!b?.me?.id||!b?.ctx?.farm_id||$('viewer')?.classList.contains('hidden'))return null;const farm=String(b.ctx.farm_id),uid=String(b.me.id),manager=b.manager===true;return {api:b.api,farm,uid,manager,key:farm+'|'+uid+'|'+manager};}
 function same(s,t){const a=session();return !!a&&a.manager&&a.key===s.key&&a.key===machineKey&&a.api===s.api&&a.api===machineAPI&&serial===t&&opened;}
 const navButtons=()=>Array.from(sub.querySelectorAll('button')).filter(x=>!x.hidden&&!x.disabled);
 const groupName=()=>normalize(groups.querySelector('button[aria-current="true"]')?.textContent);
 function go(label,key){const s=session();if(!s||s.key!==key)return;navButtons().find(b=>normalize(b.textContent)===label)?.click();}
 function paintNav(s){const group=groupName(),current=navButtons().find(b=>b.getAttribute('aria-current')==='true'),active=normalize(current?.textContent);
  const pair=GROUPS[group]?.find(p=>p[0]===active),target=pair&&$(pair[1]);const buttons=navButtons(),available=buttons.map(b=>normalize(b.textContent));
  if(!s||!target||!target.getClientRects().length||!active){nav.remove();navKey='';delete doc.body.dataset.fv610Nav;return;}
  const key=s.key+'|'+group+'|'+active+'|'+available.join('|');if(key===navKey&&nav.parentElement===target)return;navKey=key;
  nav.replaceChildren();make('h3',group+' shortcuts',nav);
  const grid=make('div',undefined,nav);grid.className='fv610-actions';
  if(group==='Home'&&typeof root.fv46Navigate==='function')button('🔒 Incubator status / lockdown',grid,()=>{if(session()?.key===s.key)root.fv46Navigate('fv461Panel');});
  for(const label of actions(group,active,available))button(LABELS[label]||label,grid,()=>go(label,s.key));
  const jump=make('label',undefined,nav);jump.className='fv610-jump';make('span','Go to another '+group.toLowerCase()+' page',jump);const select=make('select',undefined,jump);select.setAttribute('aria-label','All '+group+' pages');for(const name of available){const o=make('option',name,select);o.value=name;}select.value=active;select.addEventListener('change',()=>go(select.value,s.key));
  const h=Array.from(target.children).find(e=>e.tagName==='H2'||e.tagName==='H3');if(h)h.after(nav);else target.prepend(nav);doc.body.dataset.fv610Nav='ready';
 }
 function clear(){serial++;busy=false;rows=null;opened=false;list.replaceChildren();status.textContent='';section.hidden=true;refresh.disabled=true;}
 function controls(){refresh.disabled=busy||!opened;for(const e of list.querySelectorAll('button,select'))e.disabled=busy||!rows||e.dataset.unavailable==='true';}
 function draw(){list.replaceChildren();if(!opened||!rows)return;const s=session();if(!s?.manager||s.key!==machineKey||s.api!==machineAPI)return;
  if(!rows.length){make('p','No registered incubators. Register a machine below first; a manually named batch alone does not register the incubator.',list);return;}
  for(const r of rows){const p=r.payload,card=make('article',undefined,list);card.className='fv610-machine-card';card.dataset.machineId=r.id;
   make('h4',p.name,card);make('p','Saved status: '+(STATES.includes(p.state)?p.state:'Not recorded'),card).className='fv610-state';
   const label=make('label','Change status',card),select=make('select',undefined,label);select.setAttribute('aria-label',p.name+' status');
   const blank=make('option','Choose status',select);blank.value='';blank.disabled=true;for(const st of STATES){const o=make('option',st,select);o.value=st;}select.value=STATES.includes(p.state)?p.state:'';
   const buttons=make('div',undefined,card);buttons.className='fv610-buttons';const save=button('Save status',buttons,()=>change(r,select.value));save.className='secondary';
   if(p.state!=='Lockdown')button('Mark lockdown',buttons,()=>change(r,'Lockdown'));
  }controls();
 }
 async function load(){const s=session();if(!s?.manager||s.key!==machineKey||s.api!==machineAPI||!opened||busy)return;const t=++serial;busy=true;rows=null;list.replaceChildren();status.textContent='Loading registered incubators…';controls();try{const data=await readMachines(s,()=>same(s,t));if(!same(s,t))return;rows=data;status.textContent=rows.length+' registered incubator(s) loaded.';draw();}catch{if(same(s,t)){rows=null;status.textContent='Could not verify incubators. Refresh to retry.';}}finally{if(same(s,t)){busy=false;controls();}}}
 async function change(r,state){const s=session();if(!s?.manager||s.key!==machineKey||s.api!==machineAPI||!opened||busy||!rows||!rows.some(x=>x.id===r.id)||!STATES.includes(state))return;if(state===r.payload.state){status.textContent='Status already saved.';return;}if(!root.confirm('Record '+r.payload.name+' as '+state+'? Only the saved machine status changes.'))return;
  const t=++serial;busy=true;controls();status.textContent='Saving machine status…';let saved=false;try{await writeMachine(s,()=>same(s,t),r,state);if(!same(s,t))return;saved=true;rows=await readMachines(s,()=>same(s,t));if(!same(s,t))return;status.textContent='Saved: '+r.payload.name+' · '+state+'. Batch records unchanged.';draw();$('fv461Load')?.click();}
  catch{if(same(s,t)){rows=null;list.replaceChildren();status.textContent=saved?'Status saved, but refresh failed. Refresh before continuing.':'Save not confirmed. Refresh before retrying.';}}
  finally{if(same(s,t)){busy=false;controls();}}
 }
 function sync(){const s=session(),k=s?.key||'';paintNav(s);
  if(k!==machineKey||s?.api!==machineAPI){clear();machineKey=k;machineAPI=s?.api||null;}
  const visible=!!s?.manager&&machinePanel.getClientRects().length>0;
  if(!visible&&opened)clear();if(visible&&!opened){opened=true;section.hidden=false;void load();}
 }
 const originalStatus=$('fv461Status');if(originalStatus&&typeof root.MutationObserver==='function')new root.MutationObserver(()=>{if(opened&&!busy&&originalStatus.textContent==='Incubator saved.')void load();}).observe(originalStatus,{childList:true,characterData:true,subtree:true});
 root.setInterval(sync,300);sync();
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(typeof window==='undefined'?globalThis:window);

/* Phase 61.1 — presentation-only dashboard cleanup. Existing nodes and handlers are retained. */
(function(root){
'use strict';
const doc=root.document;
if(!doc||typeof root.HTMLElement!=='function')return;
const STYLE=`
#commandCenter[data-fv611-ready] .fv611-section-title{font-size:1.05rem;margin:0}
#commandCenter[data-fv611-ready] .fv611-snapshot-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:16px 0 10px}
#commandCenter[data-fv611-ready] .fv611-snapshot-head button{margin:0}
#commandCenter[data-fv611-ready] .command-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,135px),1fr));gap:8px}
#commandCenter[data-fv611-ready] .command-tile{min-width:0;padding:10px;background:var(--fv605-selected,#eef3eb);border-color:var(--fv605-border,#d5ded2);overflow-wrap:anywhere}
#commandCenter[data-fv611-ready] .command-tile strong{font-size:1.5rem;color:var(--fv605-nav,#31583a)}
#commandCenter[data-fv611-ready] .command-details{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));align-items:start;gap:8px;margin-top:8px}
#commandCenter[data-fv611-ready] .command-details>div{padding:0;background:var(--fv605-surface,#f8faf6);border-color:var(--fv605-border,#d5ded2);min-width:0;overflow-wrap:anywhere}
#commandCenter .fv611-disclosure{border:1px solid var(--fv605-border,#d5ded2);border-radius:10px;background:var(--fv605-surface,#f8faf6);margin:8px 0;min-width:0;overflow-wrap:anywhere}
#commandCenter .command-details>div>.fv611-disclosure{border:0;margin:0;background:transparent}
#commandCenter .fv611-disclosure>summary,#commandCenter .fv611-reminder-settings>summary,#commandCenter #fv526Assistant>details>summary{cursor:pointer;padding:12px;font-weight:650;min-height:44px;line-height:1.4;color:var(--fv605-nav,#31583a)}
#commandCenter .fv611-disclosure>summary:focus-visible,#commandCenter .fv611-reminder-settings>summary:focus-visible,#commandCenter #fv526Assistant>details>summary:focus-visible{outline:2px solid var(--fv605-accent,#345d43);outline-offset:2px;border-radius:6px}
#commandCenter .fv611-disclosure-body{padding:0 12px 12px}
#commandCenter .fv611-disclosure:not([open])>.fv611-disclosure-body{display:none!important}
#commandCenter .fv611-disclosure-body h3{font-size:1rem;margin:12px 0 6px}
#commandCenter .fv611-assistant-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}
#commandCenter .fv611-assistant-actions button{margin:0;min-height:44px}
#commandCenter .fv611-reminder-settings{border:1px solid var(--fv605-border,#d5ded2);border-radius:8px;margin:8px 0;padding:0 8px 0}
#commandCenter .fv611-reminder-settings[open]{padding-bottom:12px}
#commandCenter .fv611-reminder-heading{margin:16px 0 4px}
#commandCenter .fv611-reminder-list{margin:0 0 12px}
#commandCenter #fv526Assistant,#commandCenter #fv551Dashboard,#commandCenter .fv606-favorites{margin:10px 0;background:var(--fv605-surface,#f8faf7);border-color:var(--fv605-border,#d5ded2);min-width:0}
#commandCenter .fv606-top{gap:6px}
#commandCenter .fv606-top button{margin:0;min-height:40px;padding:8px 10px}
#commandCenter .fv610-actions button,#commandCenter #fv551Dashboard button,#fvDailyOverviewPanel .fv604-actions button{min-height:44px}
#commandCenter[data-fv611-ready] [hidden],#commandCenter[data-fv611-ready] .hidden{display:none!important}
#fvDailyOverviewPanel .fv604-actions button{margin:0;white-space:normal}
#fvDailyOverviewPanel .fv604-entry{overflow-wrap:anywhere}
@media(max-width:999px){
 body.fv46[data-fv610-nav="ready"] #fv46nav{padding:10px}
 body.fv46[data-fv610-nav="ready"] #fv46groups{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin-top:6px}
 body.fv46[data-fv610-nav="ready"] #fv46groups button{margin:0;padding:6px 3px;font-size:.84rem;min-height:44px;min-width:0;overflow-wrap:anywhere}
 body.fv46[data-fv610-nav="ready"] #fv46sub{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;max-height:104px}
 body.fv46[data-fv610-nav="ready"] #fv46sub button{margin:0;padding:7px;min-height:44px;min-width:0;overflow-wrap:anywhere;white-space:normal}
 body.fv46[data-fv610-nav="ready"] #fv551Nav:not([hidden]){width:100%;margin:6px 0;min-height:44px}
 #commandCenter[data-fv611-ready] .command-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
 #commandCenter[data-fv611-ready] .command-details{grid-template-columns:minmax(0,1fr)}
 #commandCenter .fv611-reminder-list{max-height:340px!important}
 #commandCenter .fv611-assistant-actions button{flex:1 1 110px;min-width:0;white-space:normal}
 #commandCenter .fv606-top button{white-space:normal}
 #commandCenter .fv610-shortcuts h3{font-size:.95rem}
}
@media(max-width:350px){body.fv46[data-fv610-nav="ready"] #fv46groups{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;
function boot(){
 const $=id=>doc.getElementById(id),host=$('commandCenter');if(!host||host.dataset.fv611Ready)return;
 const title=host.querySelector('h2'),counts=host.querySelector(':scope > .command-grid'),details=host.querySelector(':scope > .command-details'),refresh=$('ccRefresh');
 if(!title||!counts||!details||!refresh)return;
 const el=(tag,text,cls)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 const style=el('style',STYLE);style.id='fv611DashboardStyle';doc.head.append(style);
 host.dataset.fv611Ready='true';title.textContent='🌿 Farm Dashboard · Phase 61.1';
 const disclosures=[];
 function disclosure(label,id){
  const d=el('details',undefined,'fv611-disclosure');d.id=id;
  d.append(el('summary',label));const body=el('div',undefined,'fv611-disclosure-body');d.append(body);disclosures.push(d);return {d,body};
 }
 // Keep important totals accessible while placing the less-used totals behind one disclosure.
 const extra=disclosure('More flock totals','fv611MoreCounts'),moreGrid=el('div',undefined,'command-grid');
 const low=['ccGroupGraduated','ccSold','ccBrooders','ccPhotos'].map(id=>$(id)?.closest('.command-tile')).filter(tile=>tile?.parentElement===counts);
 if(low.length){extra.body.append(moreGrid);counts.after(extra.d);for(const tile of low)moreGrid.append(tile);}
 // No wrapper ever changes an existing role-dependent hidden flag, especially private finance.
 const groups=[['ccSpecies','Flock, pens & brooder breakdown','fv611FlockDetails'],['ccHatches','Eggs, broody hens & hatches','fv611HatchDetails'],['ccActivity','Recent farm activity','fv611ActivityDetails'],['ccMoney','Private finance snapshot','fv611FinanceDetails']];
 for(const [id,label,sectionId] of groups){
  const box=$(id)?.parentElement;if(!box||box.parentElement!==details)continue;
  const old=Array.from(box.childNodes),group=disclosure(label,sectionId);
  for(const child of old)group.body.append(child);box.append(group.d);
 }
 const head=el('div',undefined,'fv611-snapshot-head'),h=el('h3','Farm at a glance','fv611-section-title');
 head.append(h,refresh);counts.before(head);
 // Keep the existing explanatory note and status with the saved metrics.
 const note=Array.from(host.children).find(x=>x.tagName==='P'&&x.classList.contains('muted')&&x.textContent.startsWith('Live read-only overview'));
 const status=$('ccStatus');
 if(note)head.after(note);if(status)counts.after(status);
 // The existing favorites/buttons are moved, never recreated. This retains their saved settings,
 // manager-only visibility, data, handlers and navigation destinations.
 const after=(anchor,e)=>{if(e&&anchor&&e.parentElement===host&&anchor.parentElement===host&&anchor.nextElementSibling!==e)anchor.after(e);return e&&e.parentElement===host?e:anchor;};
 let scope='';
 function sync(){
  const b=root.__fvBreedingResultsBridge?.(),signed=!!b?.me?.id&&!!b?.ctx?.farm_id&&!$('viewer')?.classList.contains('hidden'),key=signed?String(b.me.id)+'|'+String(b.ctx.farm_id)+'|'+String(b.manager===true):'';
  if(key!==scope){scope=key;for(const d of disclosures)d.open=false;}
  if(!signed||!host.getClientRects().length)return;
  const nav=$('fv610Shortcuts'),fav=host.querySelector(':scope > .fv606-favorites'),quick=$('fv551Dashboard'),assistant=$('fv526Assistant');
  let anchor=title;if(nav?.parentElement===host)anchor=after(anchor,nav);
  anchor=after(anchor,fav);anchor=after(anchor,quick);anchor=after(anchor,assistant);
 }
 root.setInterval(sync,300);sync();
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(typeof window==='undefined'?globalThis:window);
