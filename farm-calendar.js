/* FlockVault Phase 54.2B — interactive farm calendar and pickup scheduling. */
(function(root){
'use strict';
const DAY=86400000, LIMIT=20000, PAGE=500, TYPES=['hatch','health','chore','feed','bird'];
const categories=['all','chore','hatch','reminder','pickup'];
const iso=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const monthValid=x=>typeof x==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x)&&Number(x.slice(0,4))>=1900&&Number(x.slice(0,4))<=2099;
const shift=(x,n)=>new Date(Date.parse(x+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const daysFrom=(x,today)=>Math.round((Date.parse(x+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/DAY);
const localDay=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
function monthBounds(month){if(!monthValid(month))throw Error('Choose a valid month between 1900 and 2099.');const [y,m]=month.split('-').map(Number),start=month+'-01',last=new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);return {start,last,count:Number(last.slice(-2)),offset:new Date(start+'T00:00:00Z').getUTCDay()}}
function moveMonth(month,n){const {start}=monthBounds(month),d=new Date(start+'T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);const result=d.toISOString().slice(0,7);return monthValid(result)?result:month}
const labelDate=date=>new Intl.DateTimeFormat('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
const short=x=>String(x||'').slice(0,200), ltitle=(x,f)=>short(x||f);
const cat=kind=>kind==='Pickup'?'pickup':['Lockdown','Expected hatch'].includes(kind)?'hatch':kind==='Chore'?'chore':'reminder';
const normalize=(a,today)=>({...a,title:short(a.title),detail:short(a.detail),category:cat(a.kind),days:daysFrom(a.date,today)});
function sourcePanel(a){
 if(a.breedingHub)return ['fv571Panel','Open Breeding Hub'];
 if(a.kind==='Pickup')return ['salesPanel','Open Sales'];
 if(a.source==='daily-chore')return ['fvChoresPanel','Open chores'];
 if(a.source==='legacy-task')return ['fvCommandPanel','Open task manager'];
 if(['Lockdown','Expected hatch'].includes(a.kind))return ['fv461Panel','Open incubators'];
 const panels={'Brooder review':['groupBrooderPanel','Open nursery / graduation'],'Breeding review':['fvBreedingPanel','Open breeding plans'],'Backup reminder':['fvBackupPanel','Open backup'],Maintenance:['fvMaintenancePanel','Open maintenance'],'Feed stock':['fvInventoryPanel','Open supplies'],'Feed ledger':['financePanel','Open feed ledger'],'Treatment reminder':['fvCommandPanel','Open farm overview']};
 return panels[a.kind]||null;
}
function calendarModel(rows,orders,month,today,settings,source){
 if(!Array.isArray(rows)||!Array.isArray(orders)||!iso(today)||typeof source?.calculate!=='function')throw Error('Calendar source unavailable.');
 const {start,last,count,offset}=monthBounds(month),pref=source.prefs(settings||{}),raw=new Map(),overdue=new Map();
 const byId=new Map(rows.map(r=>[String(r.id),r]));
 const add=(map,a)=>{if(!iso(a.date))return;const v=normalize(a,today);const row=byId.get(String(v.id).slice(0,-(v.date.length+1)));if(row&&v.id===row.id+':'+v.date){if(row.payload?.fv_chore_definition===true)v.source='daily-chore';else if(row.payload?.fv431_task===true)v.source='legacy-task'}map.set(v.category+'|'+v.kind+'|'+v.id+'|'+v.date,v)};
 const main=source.calculate(rows,start,Math.max(1,count-1),pref.threshold,pref.reviewDays);
 const fresh=source.calculate(rows,today,30,pref.threshold,pref.reviewDays);
 const stock=a=>a.kind==='Feed stock'||a.kind==='Feed ledger';
 const hatchDue=new Map([...main,...fresh].filter(a=>a.kind==='Expected hatch').map(a=>[String(a.id).replace(/:hatch$/,''),a.date]));
 for(const a of main)if(a.date>=start&&a.date<=last&&!stock(a)&&!(a.kind==='Lockdown'&&hatchDue.get(String(a.id).replace(/:lock$/,''))<today))add(raw,a);
 // Real-today-only stock reminders; include recent hatch groups that were not
 // present at the opening of this month but now have a saved review deadline.
 for(const a of fresh){if(a.date>=start&&a.date<=last&&(!stock(a)||a.date===today))add(raw,a);if(a.date<today&&!stock(a))add(overdue,a)}
 // Smart assistant intentionally limits recurring overdue occurrences to 14
 // days. A genuinely open one-time chore may still be older than that.
 const ordered=rows.filter(r=>source.good(r.payload)).slice().sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||''))||String(a.id).localeCompare(String(b.id)));
 const done=new Set(),legacy=new Map();
 for(const r of ordered){const p=r.payload;if(p.fv_chore_completion===true&&p.chore_id&&iso(p.completed_date))done.add(p.chore_id+'|'+p.completed_date);if(p.fv431_completion===true&&p.fv431_task_id&&iso(p.fv431_occurrence))legacy.set(p.fv431_task_id+'|'+p.fv431_occurrence,p.fv431_done===true)}
 for(const r of ordered){const p=r.payload;let d='',finished=false,t;
  if(p.fv_chore_definition===true&&p.frequency==='once'&&iso(p.start_date)){d=p.start_date;finished=done.has(r.id+'|'+d);t=source.taskInfo(p.title,ltitle(p.area,'General farm'))}
  else if(p.fv431_task===true&&p.fv431_repeat==='once'&&iso(p.fv431_start)){d=p.fv431_start;finished=legacy.get(r.id+'|'+d)===true;t=source.taskInfo(p.fv431_title,ltitle(p.fv431_pen,'General farm'))}
  if(d&&d<today&&!finished)add(overdue,{...t,date:d,id:r.id+':'+d});
 }
 const undated=[];
 for(const o of orders){if(!['ready','reserved'].includes(o.status))continue;
  const a={kind:'Pickup',category:'pickup',title:ltitle(o.description,'Reservation'),detail:(Number.isSafeInteger(Number(o.quantity))&&Number(o.quantity)>0?Number(o.quantity)+' item(s) · ':'')+(o.status==='ready'?'Ready for pickup':'Reserved'),id:String(o.id),status:o.status};
  if(!iso(o.pickup_date)){undated.push({...a,date:null,days:null});continue}
  a.date=o.pickup_date;if(a.date>=start&&a.date<=last)add(raw,a);if(a.date<today)add(overdue,a);
 }
 const sort=(a,b)=>String(a.date||'').localeCompare(String(b.date||''))||a.category.localeCompare(b.category)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id);
 return {start,last,count,offset,events:[...raw.values()].sort(sort),overdue:[...overdue.values()].sort(sort),undated:undated.sort(sort)};
}
const scope=b=>b?.api&&b?.ctx?.farm_id&&b?.me?.id?String(b.ctx.farm_id)+'|'+String(b.me.id)+'|'+(b.manager===true?'manager':'member'):'';
async function pageAll(b,table,cols,filter,current){
 const out=[],ids=new Set();
 for(let start=0;start<LIMIT;start+=PAGE){
  if(!current())throw Error('Farm session changed.');
  let q=b.api.from(table).select(cols).eq('farm_id',b.ctx.farm_id);q=filter(q);
  const {data,error}=await q.order('id',{ascending:true}).range(start,start+PAGE-1);
  if(!current())throw Error('Farm session changed.');
  if(error)throw error;if(!Array.isArray(data))throw Error('Unexpected database response.');
  for(const r of data){if(r.farm_id!==b.ctx.farm_id||!r.id||ids.has(r.id))throw Error('Calendar rows changed during reading. Refresh again.');ids.add(r.id);out.push(r)}
  if(data.length<PAGE)return out;
 }
 throw Error('Calendar scan limit reached. Contact support for a larger farm.');
}
function init(get,source,doc=root.document){
 const $=id=>doc.getElementById('fv54'+id),panel=$('CalendarPanel');if(!panel)return null;
 let identity='',client=null,epoch=0,busy=false,rows=null,orders=[],orderError=false,wasVisible=false,selected=localDay(),today=selected,month=selected.slice(0,7),settingsKey='',model=null,modelKey='';
 const current=(b,g)=>!!identity&&g===epoch&&scope(b)===identity&&scope(get())===identity&&b.api===client&&get().api===client;
 const el=(t,s)=>{const e=doc.createElement(t);if(s!==undefined)e.textContent=String(s);return e};
 const say=s=>$('Status').textContent=s;
 const manager=()=>get()?.manager===true&&!!identity;
 let pendingCreate=null;
 const actionSay=t=>$('ActionStatus').textContent=t;
 function resetForm(){pendingCreate=null;$('NewForm').reset();$('NewDate').value=selected;$('NewBox').open=false;}
 async function uuidFor(input){const bytes=new Uint8Array(await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(input)));bytes[6]=(bytes[6]&15)|128;bytes[8]=(bytes[8]&63)|128;const h=Array.from(bytes.slice(0,16),x=>x.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);}
 function readPrefs(){try{const b=get(),id=String(b.ctx.farm_id)+'|'+String(b.me.id);return source.prefs(JSON.parse(root.localStorage.getItem('flockvault.528.'+String(root.location.pathname||'')+'.'+id)))}
 catch{return source.prefs({})}}
 function clearData(){rows=null;orders=[];orderError=false;model=null;modelKey='';$('Grid').replaceChildren();$('Agenda').replaceChildren();$('Overdue').replaceChildren();$('Undated').replaceChildren();$('AgendaTitle').textContent='Select a day';$('OverdueTitle').textContent='Overdue items';$('UndatedTitle').textContent='Pickups without a scheduled date';$('UndatedBox').hidden=true;$('OverdueBox').open=false;$('UndatedBox').open=false}
 function buttons(){
  $('Month').value=month;$('Refresh').disabled=busy||!identity;
  $('Prev').disabled=!identity||moveMonth(month,-1)===month;$('Next').disabled=!identity||moveMonth(month,1)===month;$('Today').disabled=!identity;
  $('NewBox').hidden=!manager();$('NewFields').disabled=busy||!manager()||!rows;for(const button of panel.querySelectorAll('.fv54-write'))button.disabled=busy||!manager();
  $('PickupOption').hidden=!manager();$('PickupOption').disabled=!manager();$('PickupLegend').hidden=!manager();
  if(!manager()&&$('Filter').value==='pickup')$('Filter').value='all';
 }
 const filtered=a=>($('Filter').value==='all'||a.category===$('Filter').value)&&(manager()||a.category!=='pickup');
 function card(a,host){const box=el('article');box.className='fv54-event';
  box.append(el('strong',a.kind+' · '+a.title));const when=a.date?(a.days<0?labelDate(a.date)+' · '+Math.abs(a.days)+' day(s) overdue':a.days===0?'Today':labelDate(a.date)):'Pickup date not set';
  const p=el('p',when);if(a.days<0)p.className='fv54-overdue';box.append(p,el('p',a.detail));
  if(a.status==='ready')p.classList.add('fv54-ready');
  const link=sourcePanel(a);if(link&&(link[0]!=='financePanel'||manager())&&(link[0]!=='salesPanel'||manager())){const b=el('button',link[1]);b.type='button';b.className='secondary';b.onclick=()=>{if(scope(get())!==identity||get()?.api!==client)return;if(typeof root.fv46Navigate==='function'){root.fv46Navigate(link[0]);if(a.source==='legacy-task')doc.getElementById('fv431Panel')?.scrollIntoView?.({block:'start'});}};box.append(b)}
  if(manager()&&a.category==='pickup'&&root.fv542bPickup){
   const order=orders.find(o=>String(o.id)===a.id);
   if(order?.updated_at){
    const edit=el('details'),summary=el('summary','Change pickup date'),form=el('form'),label=el('label','Pickup date'),input=el('input');
    input.type='date';input.min='1900-01-01';input.max='2099-12-31';input.value=a.date||'';label.append(input);form.append(label);
    const save=el('button','Save pickup date'),clear=el('button','Date TBD');save.type='submit';clear.type='button';save.className=clear.className='fv54-write';save.disabled=clear.disabled=busy;
    const change=day=>{
     if(busy||!manager()||!root.fv542bPickup.pickupDay(day)){actionSay('Choose a valid date or Date TBD.');return;}
     if(day===null&&!root.confirm('Set pickup date to TBD? The order and payments remain unchanged.'))return;
     void mutate(guard=>root.fv542bPickup.reschedulePickup(guard,order,day),()=>{if(day){month=day.slice(0,7);selected=day;modelKey='';$('Filter').value='pickup';$('View').value='day';}});
    };
    form.onsubmit=e=>{e.preventDefault();if(!input.value){actionSay('Choose a date or Date TBD.');return;}change(input.value)};
    clear.onclick=()=>change(null);form.append(save,clear,el('p','Confirm the new date with your customer.'));edit.append(summary,form);box.append(edit);
   }
  }
  // A saved daily or legacy chore occurrence can be completed, never an automatically derived hatch, maintenance or inventory event.
  if(manager()&&a.date&&a.date<=today&&['daily-chore','legacy-task'].includes(a.source)){
   const b=el('button','Mark complete');b.className='fv54-write';b.type='button';b.disabled=busy;const id=String(a.id).slice(0,-(a.date.length+1));
   b.onclick=()=>{if(busy||!manager()||!root.confirm('Mark '+a.title+' complete for '+a.date+'?'))return;void mutate((guard,key)=>source.completeChore(guard,key,id,a.date,uuidFor,localDay(),a.source==='legacy-task'));};box.append(b);
  }
  host.append(box);
 }
 function renderList(host,items,empty){host.replaceChildren();if(!items.length){host.append(el('p',empty));return}for(const a of items.slice(0,150))card(a,host);if(items.length>150)host.append(el('p','Showing 150 of '+items.length+' items. Change the month or activity filter.'))}
 function draw(){
  if(scope(get())!==identity||get()?.api!==client){clearData();return}
  buttons();if(!rows)return;
  try{
   const pref=readPrefs(),key=JSON.stringify([month,today,pref]);settingsKey=JSON.stringify(pref);
   if(modelKey!==key){model=calendarModel(rows,orders,month,today,pref,source);modelKey=key}
   const grid=$('Grid');grid.replaceChildren();for(const d of ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']){const e=el('span',d);e.className='fv54-weekday';grid.append(e)}
   for(let i=0;i<model.offset;i++){const e=el('span');e.setAttribute('aria-hidden','true');grid.append(e)}
   const events=model.events.filter(filtered),byDay=new Map();for(const a of events){if(!byDay.has(a.date))byDay.set(a.date,[]);byDay.get(a.date).push(a)}
   for(let i=1;i<=model.count;i++){const date=month+'-'+String(i).padStart(2,'0'),items=byDay.get(date)||[],b=el('button');b.type='button';b.className='fv54-day';b.setAttribute('aria-label',labelDate(date)+', '+items.length+' open item'+(items.length===1?'':'s'));b.setAttribute('aria-pressed',String(date===selected));if(date===today)b.setAttribute('aria-current','date');b.append(el('strong',i));if(items.length){const dots=el('span');dots.className='fv54-dots';for(const kind of [...new Set(items.map(x=>x.category))]){const dot=el('i');dot.className='fv54-dot '+kind;dot.setAttribute('aria-hidden','true');dots.append(dot)}b.append(dots);const count=el('span',items.length+' item'+(items.length===1?'':'s'));count.className='fv54-count';b.append(count)}b.onclick=()=>{selected=date;$('View').value='day';draw()};grid.append(b)}
   const whole=$('View').value==='month',shown=whole?events:events.filter(a=>a.date===selected);
   $('AgendaTitle').textContent=whole?new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(model.start+'T00:00:00Z'))+' agenda':labelDate(selected);
   renderList($('Agenda'),shown,'No open items '+(whole?'this month.':'for this day.'));
   const late=model.overdue.filter(filtered);$('OverdueTitle').textContent='Overdue items ('+late.length+')';renderList($('Overdue'),late,'No overdue items in this view.');
   const undated=model.undated.filter(filtered);$('UndatedBox').hidden=!manager()||orderError||!['all','pickup'].includes($('Filter').value);$('UndatedTitle').textContent='Pickups without a scheduled date ('+undated.length+')';renderList($('Undated'),undated,'All open pickups have a date.');
   say(events.length+' open item(s) this month · '+(manager()?(orderError?'Pickup information unavailable. Refresh to retry.':'Includes saved pickups. '):'Pickup details are private to managers. ')+'Last refreshed '+new Date(loadedAt).toLocaleTimeString()+'.');
  }catch(e){say('Calendar could not be displayed: '+(e.message||String(e)));$('Grid').replaceChildren();$('Agenda').replaceChildren();$('Overdue').replaceChildren();$('Undated').replaceChildren();model=null;modelKey='';$('OverdueTitle').textContent='Overdue items';$('UndatedTitle').textContent='Pickups without a scheduled date';$('UndatedBox').hidden=true}
 }
 // Existing Assistant helpers re-read the source, verify the user and manager role,
 // and use a stable completion ID. No direct calendar writes or alternate ledger.
 async function mutate(fn,onSuccess){
  const b=get();if(busy||!rows||!manager()||scope(b)!==identity||b.api!==client)return;
  const g=++epoch,key=String(b.ctx.farm_id)+'|'+String(b.me.id),guard=()=>current(b,g)?get():null;busy=true;buttons();actionSay('Saving…');
  try{const message=await fn(guard,key);if(!current(b,g))return;if(onSuccess)onSuccess();actionSay(message||'Saved.');}
  catch(e){if(current(b,g))actionSay((e.message||String(e))+' Refresh before retrying if the result is uncertain.');}
  finally{if(current(b,g)){busy=false;buttons();void refresh();}}
 }
 $('NewForm').addEventListener('submit',e=>{
  e.preventDefault();if(busy||!rows||!manager())return;
  let p,signature,id;try{
   p=source.reminderPayload($('NewKind').value,$('NewTitle').value,$('NewArea').value,$('NewDate').value,$('NewRepeat').value,$('NewRoutine').value);
   if(!monthValid(p.start_date.slice(0,7)))throw Error('Choose a reminder date between 1900 and 2099.');
   signature=JSON.stringify(p);if(!pendingCreate||pendingCreate.signature!==signature)pendingCreate={signature,id:root.crypto.randomUUID()};
   id=pendingCreate.id;
  }catch(error){actionSay(error.message||String(error));return;}
  void mutate((guard,key)=>source.saveReminder(guard,key,p,id),()=>{month=p.start_date.slice(0,7);selected=p.start_date;modelKey='';$('Filter').value='all';$('View').value='day';resetForm();});
 });
 $('NewBox').addEventListener('toggle',()=>{if($('NewBox').open&&!$('NewTitle').value&&!pendingCreate)$('NewDate').value=selected;});
 let loadedAt=0;
 async function refresh(){
  const b=get();if(scope(b)!==identity||!identity||b.api!==client||busy)return;
  const g=++epoch;busy=true;clearData();buttons();say('Loading your saved farm calendar…');
  try{
   const auth=await b.api.auth.getUser();if(!current(b,g))return;if(auth.error||auth.data?.user?.id!==b.me.id)throw Error('Session could not be verified. Sign in again.');
   const jobs=[pageAll(b,'farm_records','id,farm_id,record_type,payload,created_at',q=>q.in('record_type',TYPES),()=>current(b,g)),
    b.manager===true?pageAll(b,'fv_sales_reservations','id,farm_id,description,quantity,status,pickup_date,updated_at',q=>q.in('status',['reserved','ready']),()=>current(b,g)):Promise.resolve([])];
   const [r,o]=await Promise.allSettled(jobs);if(!current(b,g))return;if(r.status!=='fulfilled')throw r.reason;
   rows=r.value;orders=o.status==='fulfilled'?o.value:[];orderError=o.status==='rejected';loadedAt=Date.now();draw();
  }catch(e){if(current(b,g)){clearData();say('Unable to load saved calendar: '+(e.message||String(e)))}}
  finally{if(current(b,g)){busy=false;buttons()}}
 }
 function go(m,day){if(!monthValid(m)){$('Month').value=month;return}month=m;selected=day||m+'-01';modelKey='';draw()}
 $('Month').onchange=()=>go($('Month').value);$('Prev').onclick=()=>go(moveMonth(month,-1));$('Next').onclick=()=>go(moveMonth(month,1));
 $('Today').onclick=()=>{today=localDay();go(today.slice(0,7),today)};$('Refresh').onclick=()=>{void refresh()};
 $('Filter').onchange=draw;$('View').onchange=draw;
 function sync(){
  const b=get(),id=scope(b),now=localDay(),priorIdentity=identity,priorClient=client;
  if(id!==identity||b?.api!==client){identity=id;client=b?.api;epoch++;busy=false;wasVisible=false;clearData();today=now;selected=today;month=today.slice(0,7);$('Filter').value='all';$('View').value='day';resetForm();actionSay('');say(id?'Open Farm Calendar to load your saved activity.':'Sign in to view your calendar.')}
  panel.hidden=!identity;if(id!==priorIdentity||b?.api!==priorClient)buttons();
  const visible=!!id&&panel.getClientRects().length>0;
  if(now!==today){today=now;modelKey='';if(visible&&rows)draw()}
  if(visible&&!wasVisible&&!busy)void refresh();
  else if(visible&&rows&&!busy&&JSON.stringify(readPrefs())!==settingsKey){modelKey='';draw()}
  wasVisible=visible;
 }
 root.addEventListener?.('fv:pickup-rescheduled',()=>{if(wasVisible&&!busy&&manager())void refresh()});
 sync();return {sync,refresh};
}
if(typeof module==='object'&&module.exports)module.exports={monthBounds,moveMonth,calendarModel,scope,pageAll,sourcePanel,init};
if(root.document){
 root.fv55CalendarModel=calendarModel;
 const boot=()=>{if(!root.fv54CalendarSource||root.fv54CalendarSync)return;const app=init(()=>root.__fvBreedingResultsBridge?.(),root.fv54CalendarSource,root.document);if(app){root.fv54CalendarSync=app.sync;root.setInterval(app.sync,600)}};
 if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
}
})(typeof window==='undefined'?globalThis:window);
