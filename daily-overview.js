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
