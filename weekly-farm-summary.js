/* Phase 60.7 — manager-only, read-only weekly farm summary. */
(function(root){
'use strict';
const DAY=86400000,IDS=['eggs','hatches','feed','finance','chores'];
const iso=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const shift=(x,n)=>new Date(Date.parse(x+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const diff=(a,b)=>Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/DAY);
const day=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;};
const flag=v=>v===true||v===1||typeof v==='string'&&['true','1'].includes(v.trim().toLowerCase());
function real(r){const p=r?.payload;return !!r?.id&&!!p&&typeof p==='object'&&!Array.isArray(p)&&!p._fv_trashed_at&&!['is_test','test','test_mode','test_record','practice','is_practice','fv414_practice','fv426_practice','fv427_practice','fv431_practice','fv436_practice','voided','is_voided'].some(k=>flag(p[k]));}
function periods(today,offset=0){
 if(!iso(today)||!Number.isInteger(offset)||offset<0||offset>12)throw Error('Choose an available week.');
 const monday=shift(today,-((new Date(today+'T00:00:00Z').getUTCDay()+6)%7));const start=shift(monday,-7*offset),end=offset===0?today:shift(start,6),prevStart=shift(start,-7),prevEnd=shift(end,-7);
 return {current:{start,end,overdueEnd:end===today?shift(end,-1):end},previous:{start:prevStart,end:prevEnd,overdueEnd:end===today?shift(prevEnd,-1):prevEnd},partial:end!==shift(start,6),today,upcomingEnd:shift(today,6)};
}
function chorePeriod(rows,range,source){
 let due=0,completed=0,overdue=0,overdueDue=0,openToday=0;
 for(let i=0;i<=diff(range.end,range.start);i++){const d=shift(range.start,i),v=source.checklistData(rows,d);
  if(!v||!Array.isArray(v.items)||!Array.isArray(v.history?.[0]?.completed))throw Error('Chore rules unavailable.');
  due+=v.items.length;completed+=new Set(v.history[0].completed.map(x=>x.id)).size;
  if(d<=range.overdueEnd){overdueDue+=v.items.length;overdue+=v.items.filter(x=>!x.done).length;}else openToday+=v.items.filter(x=>!x.done).length;
 }
 return {due,completed,overdue,overdueDue,openToday};
}
function calculate(rows,today,offset,production,source){
 if(!Array.isArray(rows)||typeof production!=='function'||typeof source?.checklistData!=='function'||typeof source?.calculate!=='function')throw Error('Saved reporting rules unavailable.');
 const range=periods(today,offset),seen=new Set(),clean=[];let excluded=0,duplicates=0;
 for(const r of rows){if(!real(r)){excluded++;continue;}const id=String(r.id);if(seen.has(id)){duplicates++;continue;}seen.add(id);clean.push(r);}
 const build=p=>{const report=production(clean,p.start,p.end,today);const b=report.chosen;if(!b||!Number.isFinite(b.feedWeightLogs))throw Error('Reporting rules need update.');return {production:b,invalidDates:report.invalidDates,chores:chorePeriod(clean,p,source)};};
 const current=build(range.current),previous=build(range.previous);
 const upcoming=source.calculate(clean,today,7,5,null,false).filter(x=>['Expected hatch','Lockdown'].includes(x.kind)&&iso(x.date)&&x.date>=today&&x.date<=range.upcomingEnd).sort((a,b)=>a.date.localeCompare(b.date)||a.kind.localeCompare(b.kind)||String(a.title).localeCompare(String(b.title)));
 return {range,current,previous,upcoming,excluded,duplicates};
}
const known=(value,count)=>count>0?value:null;
function metrics(result){
 const c=result.current.production,p=result.previous.production,a=result.current.chores,b=result.previous.chores;
 const metric=(id,title,value,previous,detail,unit='count')=>({id,title,value,previous,detail,unit});
 return {
 eggs:[metric('eggs','Eggs collected',known(c.eggs,c.eggLogs),known(p.eggs,p.eggLogs),c.eggLogs+' valid collection log(s)')],
 hatches:[metric('hatched','Chicks hatched',known(c.hatched,c.hatchResults),known(p.hatched,p.hatchResults),c.hatchResults+' finalized outcome(s)')],
 feed:[metric('feed','Feed used',known(c.feedLb,c.feedWeightLogs),known(p.feedLb,p.feedWeightLogs),c.feedWeightLogs+' measured usage log(s)','lb')],
 finance:[metric('sales','Farm sales',known(c.sales,c.salesCount),known(p.sales,p.salesCount),c.salesCount+' sale record(s)','money'),metric('expenses','Recorded farm expenses',known(c.expense,c.expenseCount),known(p.expense,p.expenseCount),c.expenseCount+' recognized expense record(s)','money')],
 chores:[metric('complete','Chores completed',known(a.completed,a.due+a.completed),known(b.completed,b.due+b.completed),a.due+' scheduled occurrences from current records'),metric('overdue','Open overdue chores',known(a.overdue,a.overdueDue),known(b.overdue,b.overdueDue),'Earlier due occurrences still unfinished')]
 };
}

// Phase 60.8: monthly periods and trends use the same saved-production model.
const MONTH_METRICS=Object.freeze([
 {id:'eggs',label:'Eggs collected',unit:'count'},
 {id:'hatched',label:'Chicks hatched',unit:'count'},
 {id:'hatchrate',label:'Hatch success',unit:'percent'},
 {id:'feed',label:'Feed used',unit:'lb'},
 {id:'sales',label:'Farm sales',unit:'money'},
 {id:'expenses',label:'Farm expenses',unit:'money'}
]);
const monthOk=m=>typeof m==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m)&&m.slice(0,4)>='1900'&&m.slice(0,4)<='2099';
function shiftMonth(m,delta){if(!monthOk(m)||!Number.isInteger(delta))throw Error('Invalid month.');
 return new Date(Date.UTC(Number(m.slice(0,4)),Number(m.slice(5,7))-1+delta,1)).toISOString().slice(0,7);}
function monthEnd(m){return shift(shiftMonth(m,1)+'-01',-1);}
function monthlyPeriods(today,selected){
 if(!iso(today)||!monthOk(selected)||selected>today.slice(0,7))throw Error('Choose a saved reporting month.');
 const currentMonth=selected===today.slice(0,7),prev=shiftMonth(selected,-1),end=currentMonth?today:monthEnd(selected),prevFull=monthEnd(prev);
 const prevEnd=currentMonth?prev+'-'+String(Math.min(Number(today.slice(8)),Number(prevFull.slice(8)))).padStart(2,'0'):prevFull;
 return {today,selected,currentMonth,current:{start:selected+'-01',end},previous:{start:prev+'-01',end:prevEnd},previousMonth:prev};
}
function monthlyValue(b,id){
 if(!b)return null;
 if(id==='eggs')return known(b.eggs,b.eggLogs);
 if(id==='hatched')return known(b.hatched,b.hatchResults);
 if(id==='hatchrate')return b.hatchResults>0&&b.set>0?100*b.hatched/b.set:null;
 if(id==='feed')return known(b.feedLb,b.feedWeightLogs);
 if(id==='sales')return known(b.sales,b.salesCount);
 if(id==='expenses')return known(b.expense,b.expenseCount);
 return null;
}
function monthlyCalculate(rows,today,selected,productionMonth,productionRange){
 if(!Array.isArray(rows)||typeof productionMonth!=='function'||typeof productionRange!=='function')throw Error('Reporting rules unavailable.');
 const range=monthlyPeriods(today,selected),seen=new Set(),clean=[];let excluded=0,duplicates=0;
 for(const r of rows){if(!real(r)){excluded++;continue;}const id=String(r.id);if(seen.has(id)){duplicates++;continue;}seen.add(id);clean.push(r);}
 const source=productionMonth(clean,selected,today);
 if(!Array.isArray(source.months)||source.months.length!==6||source.months.at(-1)?.month!==selected||source.months.at(-2)?.month!==range.previousMonth||!Number.isFinite(source.chosen?.feedWeightLogs))throw Error('Reporting rules need update.');
 const previous=range.currentMonth?productionRange(clean,range.previous.start,range.previous.end,today).chosen:source.months.at(-2);
 const current=source.chosen,trend=source.months.map(b=>({month:b.month,partial:b.month===today.slice(0,7),values:Object.fromEntries(MONTH_METRICS.map(m=>[m.id,monthlyValue(b,m.id)]))}));
 return {range,current,previous,trend,metrics:MONTH_METRICS.map(m=>({...m,value:monthlyValue(current,m.id),previous:monthlyValue(previous,m.id)})),invalidDates:source.invalidDates,excluded,duplicates};
}

if(typeof module==='object'&&module.exports)module.exports={periods,real,calculate,chorePeriod,metrics,monthlyPeriods,monthlyCalculate,monthlyValue,shiftMonth,MONTH_METRICS};
if(!root.document)return;
function mount(doc,panel,actions,session,navigate,page,preferences,customize){
 const make=(tag,text,parent)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=String(text);parent?.append(e);return e;};
 const button=(text,parent,fn)=>{const e=make('button',text,parent);e.type='button';e.addEventListener('click',fn);return e;};
 const weeklyButton=button('📊 Weekly summary',actions,()=>show());weeklyButton.hidden=true;
 const mainHost=doc.getElementById('commandCenter')?.querySelector('.fv606-top');
 const mainButton=mainHost?button('Weekly summary',mainHost,()=>show()):null;if(mainButton)mainButton.hidden=true;
 const section=make('section');section.id='fv607WeeklySummary';section.className='card fv607-weekly';section.hidden=true;
 (panel.querySelector('.fv605-pane')||actions).after(section);
 const h=make('div',undefined,section);h.className='fv607-head';make('h3','📊 Weekly Farm Summary · Phase 60.7',h);
 const close=button('Close summary',h,()=>hide());close.className='secondary';
 const controls=make('div',undefined,section);controls.className='fv607-controls';
 const label=make('label','Reporting week',controls),select=make('select',undefined,label);select.setAttribute('aria-label','Reporting week');
 const refresh=button('Refresh summary',controls,()=>load()),custom=button('Customize summary',controls,()=>customize?.());custom.className='secondary';
 const periodLine=make('p','',section);periodLine.className='muted';
 const status=make('p','',section);status.setAttribute('role','status');
 const results=make('div',undefined,section);results.className='fv607-results';
 const style=make('style',`
 .fv607-weekly[hidden],#fvDailyOverviewPanel button[hidden],.fv606-top button[hidden]{display:none!important}
 .fv607-weekly{margin:12px 0;min-width:0;overflow-wrap:anywhere}
 .fv607-head,.fv607-controls{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:10px}
 .fv607-head h3{margin:0;flex:1 1 240px}
 .fv607-controls label{flex:1 1 200px;min-width:0}
 .fv607-controls select{display:block;width:100%;min-width:0}
 .fv607-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:8px}
 .fv607-metric{padding:10px;min-width:0;border:1px solid #d5dfd4;border-radius:9px;background:#f7faf5}
 .fv607-metric strong{display:block;font-size:1.5rem;line-height:1.3;margin:3px 0}
 .fv607-metric p{margin:3px 0}
 .fv607-results h4{margin:14px 0 6px}
 .fv607-list{padding-left:22px}
 body[data-fv605-theme] .fv607-weekly .fv607-metric{background:var(--fv605-surface);border-color:var(--fv605-border)}
 `,doc.head);
 let key='',api=null,epoch=0,busy=false,rows=null,report=null,opened=false,offset=0,loadedDay='',shown=false;
 const active=()=>{const s=session();return s?.manager===true?s:null;};
 const current=(s,t)=>{const v=active();return !!v&&s.key===v.key&&v.key===key&&v.api===api&&s.api===api&&t===epoch&&opened;};
 const pretty=d=>new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'}).format(new Date(d+'T00:00:00Z'));
 const span=x=>pretty(x.start)+' – '+pretty(x.end);
 function setup(){select.replaceChildren();const t=day();for(let i=0;i<=12;i++){const r=periods(t,i).current,o=make('option',(i===0?'This week · ':i===1?'Last week · ':'')+span(r),select);o.value=String(i);}select.value=String(offset);}
 function syncControls(){select.disabled=busy;refresh.disabled=busy;custom.disabled=!active();}
 function hide(){opened=false;epoch++;busy=false;rows=null;report=null;section.hidden=true;results.replaceChildren();status.textContent='';periodLine.textContent='';syncControls();}
 function show(){const s=active();if(!s||s.key!==key||s.api!==api)return;if(!panel.getClientRects().length)navigate('fvDailyOverviewPanel');opened=true;section.hidden=false;setup();if(!rows&&!busy)void load();else render();section.scrollIntoView?.({block:'start'});}
 function sync(s,visible){const a=s?.manager===true?s:null,next=a?.key||'';if(next!==key||a?.api!==api){hide();key=next;api=a?.api||null;offset=0;setup();}
  weeklyButton.hidden=!a;if(mainButton)mainButton.hidden=!a;shown=visible;
  if(opened&&shown&&loadedDay&&loadedDay!==day()&&!busy){setup();void load();}
 }
 const number=(v,max=2)=>Number(v).toLocaleString('en-US',{maximumFractionDigits:max});
 function fmt(v,u){if(v===null)return '—';if(u==='money')return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(v/100);return number(v)+(u==='lb'?' lb':'');}
 function comparison(m){if(m.previous===null)return 'Previous: no valid logs';if(m.value===null)return 'Previous: '+fmt(m.previous,m.unit);const delta=m.value-m.previous;return 'Previous: '+fmt(m.previous,m.unit)+' · '+(delta>0?'+':delta<0?'−':'')+fmt(Math.abs(delta),m.unit);}
 function metricCard(host,m){const c=make('article',undefined,host);c.className='fv607-metric';c.dataset.metric=m.id;make('span',m.title,c);make('strong',fmt(m.value,m.unit),c);make('p',m.value===null?'No valid records':m.detail,c).className='muted';make('p',comparison(m),c).className='muted';}
 function render(){
  results.replaceChildren();const s=active();if(!opened||!s||s.key!==key||s.api!==api||!report)return;
  const r=report.range,c=report.current.production,p=report.previous.production,m=metrics(report),selected=preferences()?.weekly_sections||IDS;
  periodLine.textContent='Selected: '+span(r.current)+' · Compare: '+span(r.previous)+' · '+(r.partial?'Same elapsed weekdays. ':'')+'Central time.';
  if(!selected.length){make('p','All summary sections are hidden. Choose Customize summary to show them.',results);return;}
  const groups={eggs:'Egg collection',hatches:'Hatches & lockdowns',feed:'Feed usage',finance:'Sales & expenses',chores:'Chores'};
  for(const id of IDS.filter(x=>selected.includes(x))){const box=make('section',undefined,results);box.dataset.weeklySection=id;make('h4',groups[id],box);const grid=make('div',undefined,box);grid.className='fv607-metrics';for(const x of m[id])metricCard(grid,x);
   if(id==='eggs'&&(c.ambiguousEgg||p.ambiguousEgg||c.duplicateEgg||p.duplicateEgg))make('p','Legacy/ambiguous egg entries and duplicate collection submissions are excluded.',box).className='muted';
   if(id==='hatches'){if(c.unfinalizedGroups||p.unfinalizedGroups)make('p','Nursery transfers without finalized hatch outcomes are excluded to avoid double counting.',box).className='muted';make('p','Upcoming · '+pretty(r.today)+' – '+pretty(r.upcomingEnd),box).className='muted';if(!report.upcoming.length)make('p','No saved expected hatches or lockdowns in the next seven days.',box);else{const list=make('ul',undefined,box);list.className='fv607-list';for(const item of report.upcoming.slice(0,20))make('li',pretty(item.date)+' · '+item.kind+' · '+item.title,list);if(report.upcoming.length>20)make('p','Showing 20 of '+report.upcoming.length+'. Open Incubators for the full schedule.',box);}}
   if(id==='feed'&&(c.feedUsage>c.feedWeightLogs||p.feedUsage>p.feedWeightLogs))make('p','Some usage logs have missing or invalid weights; totals are known pounds only.',box).className='muted';
   if(id==='finance'){make('p','Gross sales, not profit. Recognized farm expenses exclude personal/mixed/unclassified receipts and duplicate linked acquisitions. Trade receipts are separate.',box).className='muted';if(c.tradeCount||p.tradeCount)make('p','Trade cash received: '+fmt(known(c.tradeIn,c.tradeCount),'money')+' · Previous: '+fmt(known(p.tradeIn,p.tradeCount),'money'),box);if(c.reviewReceipts+c.unknownExpense+c.missingReceipt+p.reviewReceipts+p.unknownExpense+p.missingReceipt)make('p','Some expense records need classification or linked-receipt review; totals may be incomplete.',box).className='muted';}
   if(id==='chores')make('p','Completed occurrences use saved completion logs. Overdue uses current saved schedules; unfinished today and the matching comparison day are excluded when today is included. Historical schedule edits can change results.',box).className='muted';
  }
  if(c.invalid+p.invalid||report.current.invalidDates||report.duplicates)make('p','Data review: '+(c.invalid+p.invalid)+' invalid values in comparison windows; '+report.current.invalidDates+' invalid or future-dated record references across saved history. Only valid amounts/counts are included.',results).className='muted';
 }
 function recalc(){if(!rows||!opened)return;try{loadedDay=day();report=calculate(rows,loadedDay,offset,root.fv607ProductionRange,root.fv54CalendarSource);status.textContent='Saved real farm records only · Read-only. No records are changed.';render();}catch{report=null;results.replaceChildren();periodLine.textContent='';status.textContent='Unable to calculate this summary. Refresh before relying on totals.';}}
 async function load(){const s=active();if(!s||s.key!==key||s.api!==api||busy||!opened)return;const t=++epoch;busy=true;syncControls();rows=null;report=null;results.replaceChildren();periodLine.textContent='';status.textContent='Loading saved farm records…';
 try{const auth=await s.api.auth.getUser();if(!current(s,t))return;if(auth.error||auth.data?.user?.id!==s.uid)throw Error('Account not verified');const guard=()=>current(s,t);const data=await page(s.api,'farm_records','id,farm_id,record_type,payload,created_at','farm_id',s.fid,guard,['hatch','egg','sale','expense']);if(!guard())return;rows=data;recalc();}
 catch{if(current(s,t)){report=null;rows=null;status.textContent='Unable to load complete farm records. Refresh summary to retry.';}}
 finally{if(current(s,t)){busy=false;syncControls();}}
 }
 select.addEventListener('change',()=>{const n=Number(select.value);if(!Number.isInteger(n)||n<0||n>12)return;offset=n;recalc();});
 return {sync,layoutChanged:render};
}
root.fv607WeeklySummary=Object.freeze({mount});

function mountMonthly(doc,panel,actions,session,navigate,page){
 const make=(tag,value,parent)=>{const e=doc.createElement(tag);if(value!==undefined)e.textContent=String(value);parent?.append(e);return e;};
 const button=(value,parent,fn)=>{const e=make('button',value,parent);e.type='button';e.addEventListener('click',fn);return e;};
 const dailyButton=button('📈 Monthly review',actions,()=>show());dailyButton.hidden=true;
 const mainHost=doc.getElementById('commandCenter')?.querySelector('.fv606-top');
 const mainButton=mainHost?button('Monthly review',mainHost,()=>show()):null;if(mainButton)mainButton.hidden=true;
 const section=make('section');section.id='fv608MonthlyReview';section.className='card fv608-monthly';section.hidden=true;
 (panel.querySelector('#fv607WeeklySummary')||panel.querySelector('.fv605-pane')||actions).after(section);
 const header=make('div',undefined,section);header.className='fv607-head';make('h3','📈 Monthly Farm Review · Phase 60.8',header);
 const close=button('Close review',header,()=>hide());close.className='secondary';
 const controls=make('div',undefined,section);controls.className='fv607-controls';
 const label=make('label','Reporting month',controls),select=make('select',undefined,label);select.setAttribute('aria-label','Reporting month');
 const refresh=button('Refresh review',controls,()=>load()),detail=button('Production details',controls,()=>{if(active())navigate('fv546ProductionPanel');});detail.className='secondary';
 const periodLine=make('p','',section);periodLine.className='muted';
 const status=make('p','',section);status.setAttribute('role','status');
 const content=make('div',undefined,section);
 const trends=make('section',undefined,section);trends.hidden=true;trends.className='fv608-trends';make('h4','Six-month production & financial trends',trends);
 const metricLabel=make('label','Trend metric',trends),pick=make('select',undefined,metricLabel);pick.setAttribute('aria-label','Trend metric');
 for(const m of MONTH_METRICS){const o=make('option',m.label,pick);o.value=m.id;}
 const hint=make('p','',trends);hint.className='muted';
 const chart=make('div',undefined,trends);chart.className='fv608-chart';chart.setAttribute('aria-label','Six month trend values');
 const breakdown=make('div',undefined,section);breakdown.className='fv608-breakdowns';
 make('style',`
 .fv608-monthly[hidden],.fv608-trends[hidden]{display:none!important}
 .fv608-monthly{margin:12px 0;min-width:0;overflow-wrap:anywhere}
 .fv608-monthly .fv607-metric{min-width:0}
 .fv608-trends{margin-top:18px;padding-top:12px;border-top:1px solid #d5dfd4}
 .fv608-trends label{display:block;max-width:350px}
 .fv608-trends select{display:block;width:100%;min-width:0}
 .fv608-chart{display:grid;gap:8px}
 .fv608-trendrow{display:grid;grid-template-columns:minmax(78px,100px) minmax(40px,1fr) minmax(65px,110px);align-items:center;gap:8px}
 .fv608-trendrow span{font-size:.92em}
 .fv608-trendrow strong{text-align:right;overflow-wrap:anywhere}
 .fv608-track{height:15px;border-radius:4px;background:#e4e9e1;overflow:hidden;border:1px solid #d5dfd4}
 .fv608-fill{height:100%;min-width:0;background:#345d43;border-radius:3px}
 .fv608-trendrow[data-missing=true] .fv608-track{background:transparent;border-style:dashed}
 .fv608-breakdowns{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:12px;margin-top:14px}
 .fv608-breakdown{border:1px solid #d5dfd4;border-radius:8px;padding:10px;min-width:0}
 .fv608-breakdown h4{margin:0 0 8px}
 .fv608-moneyrow{display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:5px 0;border-bottom:1px solid #e4e9e1}
 .fv608-moneyrow span{min-width:0;overflow-wrap:anywhere}
 .fv608-moneyrow strong{flex-shrink:0}
 body[data-fv605-theme] .fv608-monthly .fv607-metric,body[data-fv605-theme] .fv608-breakdown{background:var(--fv605-surface);border-color:var(--fv605-border)}
 body[data-fv605-theme] .fv608-fill{background:var(--fv605-accent)}
 @media(max-width:420px){.fv608-trendrow{grid-template-columns:75px minmax(35px,1fr) minmax(65px,95px);gap:5px}}
 `,doc.head);
 let key='',api=null,epoch=0,busy=false,opened=false,rows=null,report=null,selected='',loadedDay='';
 const active=()=>{const s=session();return s?.manager===true?s:null;};
 const current=(s,t)=>{const v=active();return !!v&&s.key===v.key&&v.key===key&&v.api===api&&s.api===api&&t===epoch&&opened;};
 const monthLabel=m=>new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',year:'numeric'}).format(new Date(m+'-01T00:00:00Z'));
 const pretty=d=>new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'}).format(new Date(d+'T00:00:00Z'));
 const span=x=>pretty(x.start)+' – '+pretty(x.end);
 const number=v=>Number(v).toLocaleString('en-US',{maximumFractionDigits:1});
 const fmt=(v,u)=>v===null?'—':u==='money'?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(v/100):number(v)+(u==='lb'?' lb':u==='percent'?'%':'');
 function setup(){const now=day().slice(0,7),months=Array.from({length:24},(_,i)=>shiftMonth(now,-i));if(!months.includes(selected))selected=now;select.replaceChildren();for(const m of months){const o=make('option',monthLabel(m)+(m===now?' · month to date':''),select);o.value=m;}select.value=selected;}
 function syncControls(){select.disabled=busy;refresh.disabled=busy;pick.disabled=busy||!report;detail.disabled=!active();}
 function wipe(){content.replaceChildren();chart.replaceChildren();breakdown.replaceChildren();trends.hidden=true;periodLine.textContent='';}
 function hide(){opened=false;epoch++;busy=false;rows=null;report=null;loadedDay='';section.hidden=true;wipe();status.textContent='';syncControls();}
 function show(){const s=active();if(!s||s.key!==key||s.api!==api)return;if(!panel.getClientRects().length)navigate('fvDailyOverviewPanel');opened=true;section.hidden=false;setup();if(!rows&&!busy)void load();else render();section.scrollIntoView?.({block:'start'});}
 function sync(s,visible){const a=s?.manager===true?s:null,next=a?.key||'';if(next!==key||a?.api!==api){hide();key=next;api=a?.api||null;selected=day().slice(0,7);pick.value='eggs';setup();}
  dailyButton.hidden=!a;if(mainButton)mainButton.hidden=!a;
  if(opened&&visible&&loadedDay&&loadedDay!==day()&&!busy){if(selected===loadedDay.slice(0,7))selected=day().slice(0,7);setup();void load();}
 }
 function delta(m){if(m.previous===null)return 'Previous: no valid logs';if(m.value===null)return 'Previous: '+fmt(m.previous,m.unit);let n=m.value-m.previous;if(Math.abs(n)<0.000001)n=0;const val=m.unit==='percent'?number(Math.abs(n))+' pp':fmt(Math.abs(n),m.unit);return 'Previous: '+fmt(m.previous,m.unit)+' · '+(n>0?'+':n<0?'−':'')+val;}
 function metricCard(host,m,b){const e=make('article',undefined,host);e.className='fv607-metric';e.dataset.monthMetric=m.id;make('span',m.label,e);make('strong',fmt(m.value,m.unit),e);
 const descriptions={eggs:b.eggLogs+' valid collection log(s)',hatched:b.hatchResults+' finalized outcomes',hatchrate:b.hatched+' hatched / '+b.set+' eggs set in finalized outcomes',feed:b.feedWeightLogs+' measured usage log(s)',sales:b.salesCount+' valid sale record(s)',expenses:b.expenseCount+' recognized expense record(s)'};
 make('p',m.value===null?'No valid records':descriptions[m.id],e).className='muted';make('p',delta(m),e).className='muted';}
 function paintTrend(){
  chart.replaceChildren();const s=active();if(!report||!opened||!s||s.key!==key||s.api!==api)return;
  const m=MONTH_METRICS.find(x=>x.id===pick.value)||MONTH_METRICS[0],values=report.trend.map(t=>t.values[m.id]),max=m.unit==='percent'?100:Math.max(0,...values.filter(v=>v!==null));
  hint.textContent='Full calendar months; the current month, when included, is month to date. A dash means no valid saved records.';
  for(const t of report.trend){const value=t.values[m.id],r=make('div',undefined,chart);r.className='fv608-trendrow';r.dataset.month=t.month;r.dataset.missing=String(value===null);make('span',monthLabel(t.month)+(t.partial?' MTD':''),r);const track=make('div',undefined,r);track.className='fv608-track';track.setAttribute('aria-hidden','true');if(value!==null){const fill=make('div',undefined,track);fill.className='fv608-fill';fill.style.width=(max>0?Math.max(0,Math.min(100,value/max*100)):0)+'%';}const v=make('strong',fmt(value,m.unit),r);v.className='fv608-trendvalue';}
 }
 function moneyList(title,items,empty){const e=make('section',undefined,breakdown);e.className='fv608-breakdown';make('h4',title,e);if(!items.length)make('p',empty,e);else{for(const [label,cents] of items.slice(0,8)){const row=make('div',undefined,e);row.className='fv608-moneyrow';make('span',label,row);make('strong',fmt(cents,'money'),row);}if(items.length>8)make('p','Showing 8 of '+items.length+' categories. Open Production details for all.',e).className='muted';}}
 function render(){wipe();const s=active();if(!opened||!s||s.key!==key||s.api!==api||!report)return;
  const r=report.range,b=report.current,p=report.previous;periodLine.textContent='Selected: '+span(r.current)+' · Compare: '+span(r.previous)+' · '+(r.currentMonth?'Month-to-date comparison (previous month through the matching day, or its last day if shorter). ':'Full calendar months. ')+'Central time.';
  const grid=make('div',undefined,content);grid.className='fv607-metrics';for(const m of report.metrics)metricCard(grid,m,b);
  make('p','Hatch success = hatched ÷ eggs set for finalized incubation and broody outcomes; not fertility. Nursery transfers are not counted again.',content).className='muted';
  if(b.hatchResults){make('p','Incubator: '+b.incHatched+'/'+b.incSet+' · Broody: '+b.broodyHatched+'/'+b.broodySet+' recorded hatched/set.',content).className='muted';}
  if(b.unfinalizedGroups||p.unfinalizedGroups)make('p','Some nursery transfers lack finalized hatch results; those transfers are excluded.',content).className='muted';
  if(b.feedUsage>b.feedWeightLogs||p.feedUsage>p.feedWeightLogs)make('p','Some feed logs lack valid weights. Feed totals show known pounds only.',content).className='muted';
  if(b.ambiguousEgg||p.ambiguousEgg||b.duplicateEgg||p.duplicateEgg)make('p','Legacy/ambiguous egg entries and duplicate collection submissions are excluded.',content).className='muted';
  make('p','Gross sales, not profit. Recognized farm expenses exclude personal, mixed and unclassified receipts; linked acquisitions are counted only once. Trade cash is separate.',content).className='muted';
  if(b.tradeCount||p.tradeCount)make('p','Trade cash received: '+fmt(known(b.tradeIn,b.tradeCount),'money')+' · Previous: '+fmt(known(p.tradeIn,p.tradeCount),'money'),content);
  if(b.reviewReceipts+b.unknownExpense+b.missingReceipt+p.reviewReceipts+p.unknownExpense+p.missingReceipt)make('p','Some expense records need classification or linked-receipt review; totals may be incomplete.',content).className='muted';
  if(b.invalid+p.invalid||report.invalidDates||report.duplicates)make('p','Data review: '+(b.invalid+p.invalid)+' invalid values in comparison windows; '+report.invalidDates+' invalid or future-dated references in saved history. Only valid amounts and counts are included.',content).className='muted';
  trends.hidden=false;paintTrend();
  moneyList('Sales by product',b.products.map(x=>[x.description,x.cents]),'No valid sales in this month.');
  moneyList('Farm spending by category',b.categories,'No recognized farm expenses in this month.');
  syncControls();
 }
 function recalc(){if(!rows||!opened)return;try{loadedDay=day();report=monthlyCalculate(rows,loadedDay,selected,root.fv608ProductionMonth,root.fv607ProductionRange);status.textContent='Saved real farm records only · Read-only.';render();}catch{report=null;wipe();status.textContent='Unable to calculate the review. Refresh before relying on totals.';}}
 async function load(){const s=active();if(!s||s.key!==key||s.api!==api||busy||!opened)return;const t=++epoch;busy=true;rows=null;report=null;wipe();syncControls();status.textContent='Loading saved farm records…';
 try{const auth=await s.api.auth.getUser();if(!current(s,t))return;if(auth.error||auth.data?.user?.id!==s.uid)throw Error('Account not verified');const data=await page(s.api,'farm_records','id,farm_id,record_type,payload,created_at','farm_id',s.fid,()=>current(s,t),['hatch','egg','sale','expense']);if(!current(s,t))return;rows=data;recalc();}
 catch{if(current(s,t)){report=null;rows=null;wipe();status.textContent='Unable to load complete farm records. Refresh review to retry.';}}
 finally{if(current(s,t)){busy=false;syncControls();}}
 }
 select.addEventListener('change',()=>{if(!monthOk(select.value)||select.value>day().slice(0,7))return;selected=select.value;recalc();});pick.addEventListener('change',paintTrend);
 return {sync};
}
root.fv608MonthlyReview=Object.freeze({mount:mountMonthly});
})(typeof window==='undefined'?globalThis:window);
