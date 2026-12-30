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
if(typeof module==='object'&&module.exports)module.exports={periods,real,calculate,chorePeriod,metrics};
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
})(typeof window==='undefined'?globalThis:window);
