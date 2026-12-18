(function(root){
'use strict';
const text=(v,n=200)=>String(v??'').trim().slice(0,n),truth=v=>v===true||v===1||v==='true'||v==='1';
const actual=p=>!!p&&!p._fv_trashed_at&&!p.trashed_at&&!['is_test','test','test_mode','test_record','practice','is_practice','fv414_practice','fv431_practice','fv434_practice','fv435_practice','fv436_practice','fv426_practice','fv427_practice','fv549_practice','voided','is_voided'].some(k=>truth(p[k]));
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v?v:null;
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
const plus=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const count=v=>Number(v).toLocaleString('en-US',{maximumFractionDigits:2});
const validNum=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=100000?Number(v):null;
const destination={
 chore:['fvChoresPanel','Open chores'],legacy:['fvCommandPanel','Open task manager','fv431Panel'],hatch:['fv461Panel','Open incubators'],
 pickup:['salesPanel','Open sales & reservations'],health:['fv548HealthPanel','Open farm health'],recovery:['fv549RecoveryPanel','Open quarantine & recovery'],
 feed:['fv547FeedPanel','Open feed inventory'],supplies:['fvInventoryPanel','Open supplies'],maintenance:['fvMaintenancePanel','Open maintenance'],
 brooder:['groupBrooderPanel','Open nursery / graduation'],breeding:['fvBreedingPanel','Open breeding plans'],backup:['fvBackupPanel','Open backup']
};
function calculate(records,orders,current,settings,sources){
 if(!date(current)||![7,14,30].includes(settings?.horizon)||validNum(settings.lowLb)===null||validNum(settings.lowDays)===null)throw Error('Choose valid reminder settings.');
 if(settings.brooderDays!==null&&(!Number.isInteger(settings.brooderDays)||settings.brooderDays<1||settings.brooderDays>365))throw Error('Choose a brooder review age of 1–365 days or leave blank.');
 if(!sources?.smart?.calculate||!sources.calendar||!sources.health||!sources.recovery||!sources.feed)throw Error('Task source unavailable. Reload the app.');
 const end=plus(current,settings.horizon),ids=new Set(),rows=[],byId=new Map(),items=new Map();let excluded=0,duplicates=0;
 for(const r of records||[]){if(!r?.id||!r.payload)continue;const id=String(r.id);if(ids.has(id)){duplicates++;continue;}ids.add(id);if(!actual(r.payload)){excluded++;continue;}rows.push(r);byId.set(id,r);}
 const state=d=>d<current?'overdue':d===current?'today':'upcoming';
 const add=(id,category,title,detail,d,link,opts={})=>{
  const valid=date(d);if(valid&&valid>end&&!opts.always)return;
  const key=category+'|'+id;if(items.has(key))return;
  items.set(key,{id:key,category,title:text(title,180),detail:text(detail,400),date:valid,status:opts.review?'review':valid?state(valid):'undated',link,kind:opts.kind||'',routine:opts.routine||'',review:!!opts.review});
 };
 const smart=sources.smart,prefs={horizon:settings.horizon,threshold:settings.lowLb,reviewDays:settings.brooderDays};
 // The existing calendar supplies old one-time overdue chores; the assistant supplies the current horizon.
 const daily=smart.calculate(rows,current,settings.horizon,settings.lowLb,settings.brooderDays);
 const older=sources.calendar(rows,[],current.slice(0,7),current,prefs,smart).overdue;
 for(const a of [...daily,...older]){
  if(!date(a.date)||['Treatment reminder','Feed ledger'].includes(a.kind))continue;
  let category='farm',link='legacy',routine='';const rawId=String(a.id),schedule=rawId.endsWith(':'+a.date)?byId.get(rawId.slice(0,-(a.date.length+1))):null;
  if(schedule){const p=schedule.payload;routine=['morning','evening','anytime'].includes(p.fv529_routine)?p.fv529_routine:'anytime';link=p.fv431_task===true?'legacy':'chore';}
  if(a.kind==='Chore')category='chores';
  else if(['Lockdown','Expected hatch'].includes(a.kind)){category='hatching';link='hatch';}
  else if(a.kind==='Maintenance')link='maintenance';
  else if(a.kind==='Brooder review')link='brooder';
  else if(a.kind==='Breeding review')link='breeding';
  else if(a.kind==='Backup reminder')link='backup';
  else if(a.kind==='Feed stock'){category='feed';link='supplies';}
  add(rawId+'|'+a.kind,category,a.title,a.detail,a.date,link,{kind:a.kind,routine});
 }
 const orderIds=new Set();
 for(const o of orders||[]){if(!o?.id||!['reserved','ready'].includes(o.status))continue;const id=String(o.id);if(orderIds.has(id)){duplicates++;continue;}orderIds.add(id);
  const d=date(o.pickup_date),q=Number(o.quantity);add(id,'pickups',text(o.description,160)||'Reservation',(Number.isSafeInteger(q)&&q>0?q+' item(s) · ':'')+(o.status==='ready'?'Ready for pickup':'Reserved')+(d?'':' · Pickup date not set'),d,'pickup',{kind:'Customer pickup'});
 }
 const health=sources.health(rows,current,settings.horizon);
 for(const s of health.reminders){
  if(s.status==='Recorded completed')continue;
  const review=!s.date||s.badLink;add('schedule:'+s.id,'health',s.task,s.bird+(s.notes?' · '+s.notes:'')+(review?' · Check original schedule':''),s.date,'health',{review,kind:'Treatment reminder'});
 }
 for(const h of health.followups){
  // A matching linked schedule already represents this follow-up; do not count it twice.
  if(h.linked)continue;
  add('followup:'+h.id,'health',h.task,h.bird+' · recorded follow-up date',h.date,'health',{kind:'Health follow-up'});
 }
 for(const w of health.withdrawals){
  const review=w.status==='Verify recorded information'||!w.date;
  add('withdrawal:'+w.id+':'+w.product,'health',w.product+' withdrawal review',w.bird+' · verify recorded instructions; never automatic clearance',w.date,'health',{review,kind:'Withdrawal review'});
 }
 for(const [i,e] of health.expirations.entries())add('expiry:'+i+':'+e.name+':'+e.date,'health',e.name,e.status,e.date,'health',{kind:'Recorded supply expiry'});
 const recovery=sources.recovery(rows,current,settings.horizon);
 for(const c of recovery.cases){if(c.status!=='Open')continue;
  if(c.problem||!c.linkedBird)add('case:'+c.id,'recovery',c.bird,'Review conflicting or missing case records',null,'recovery',{review:true,kind:'Case review'});
  else if(c.followup)add('case:'+c.id,'recovery',c.bird,c.kind+' · '+c.location,c.followup,'recovery',{kind:'Recovery follow-up'});
  else add('case:'+c.id,'recovery',c.bird,c.kind+' · no review date recorded',null,'recovery',{kind:'Open recovery case'});
 }
 const feed=sources.feed(rows,current,30,settings.lowLb,settings.lowDays);
 for(const g of feed.inventory){
  if(g.warning==='Out in ledger'||g.warning==='Low stock estimate')add('stock:'+g.key,'feed',g.name,g.warning+' · '+count(g.remaining)+' lb estimated remaining'+(g.forecast!==null?' · '+g.forecast.toFixed(1)+' estimated days':'')+' · verify physical stock',current,'feed',{kind:'Feed warning'});
  else if(g.remaining===null)add('stock:'+g.key,'feed',g.name,'Stock estimate unavailable; review feed ledger',null,'feed',{kind:'Feed data review',review:true});
 }
 if(feed.unknownStock&&!feed.inventory.length)add('stock:unlinked','feed','Review unmatched feed usage','Feed stock cannot be reliably estimated from incomplete records',null,'feed',{kind:'Feed data review',review:true});
 // Older calendar logic limits recurring overdue occurrences to 14 days; disclose this in the UI.
 const rank={overdue:0,today:1,upcoming:2,review:3,undated:4};
 const tasks=[...items.values()].sort((a,b)=>rank[a.status]-rank[b.status]||String(a.date||'9999').localeCompare(String(b.date||'9999'))||a.category.localeCompare(b.category)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
 const counts={overdue:0,today:0,upcoming:0,review:0,undated:0};for(const a of tasks)counts[a.status]++;
 return {current,end,tasks,counts,excluded,duplicates,feedQuality:feed.quality,healthQuality:health.quality,recoveryQuality:recovery.quality};
}
const statusLabel={overdue:'Overdue',today:'Today',upcoming:'Upcoming',review:'Review records',undated:'Date not set'};
const categoryLabel={chores:'Chores',hatching:'Hatching',pickups:'Customer pickups',health:'Health & treatments',recovery:'Quarantine & recovery',feed:'Feed & supplies',farm:'Other farm reminders'};
const csvCell=v=>{let s=String(v??'');if(/^\s*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
function csv(r){return '\ufeff'+[['FlockVault Farm Task Center',r.current,'Through '+r.end],['Read-only task view. Complete or edit activities in their source modules.'],[],['Status','Date','Category','Type','Routine','Task','Details'],...r.tasks.map(a=>[statusLabel[a.status],a.date,categoryLabel[a.category],a.kind,a.routine,a.title,a.detail])].map(row=>row.map(csvCell).join(',')).join('\r\n');}
function init(getBridge,getSources){
 const $=id=>document.getElementById(id),panel=$('fv550TaskPanel');if(!panel)return;
 let scope=null,serial=0,records=null,orders=null,report=null,loading=false;
 const get=()=>{const b=getBridge();return b?.api&&b?.ctx?.farm_id&&b?.me?.id&&b.manager===true?b:null;};
 const same=b=>{const x=get();return !!x&&x.api===b.api&&x.ctx.farm_id===b.ctx.farm_id&&x.me.id===b.me.id;};
 const say=s=>{$('fv550Status').textContent=s;};
 const el=(p,t,v)=>{const e=document.createElement(t);e.textContent=String(v);p.append(e);return e;};
 function clear(){records=null;orders=null;report=null;$('fv550Report').hidden=true;$('fv550CSV').disabled=true;for(const id of ['Metrics','Overdue','Today','Upcoming','Review','Undated','Quality'])$('fv550'+id).replaceChildren();}
 function buttons(){$('fv550Refresh').disabled=loading||!scope;$('fv550CSV').disabled=loading||!report;}
 function reset(){serial++;scope=null;loading=false;clear();$('fv550Horizon').value='14';$('fv550LowLb').value='10';$('fv550LowDays').value='3';$('fv550Brooder').value='';$('fv550Category').value='all';$('fv550State').value='all';say('Refresh to load actual farm tasks.');buttons();}
 function sync(){const b=get();if(!b){panel.hidden=true;if(scope)reset();return;}panel.hidden=false;if(!scope||!same(scope)){reset();scope=b;buttons();}}
 function list(id,items,empty){
  const host=$('fv550'+id);host.replaceChildren();
  if(!items.length){el(host,'p',empty);return;}
  for(const a of items.slice(0,150)){const card=el(host,'article','');card.className='fv550-task '+a.status;const info=el(card,'div','');el(info,'strong',a.title);el(info,'small',categoryLabel[a.category]+' · '+a.kind+(a.routine?' · '+a.routine:''));el(info,'p',(a.date?a.date+' · ':'')+statusLabel[a.status]+(a.detail?' · '+a.detail:''));const link=destination[a.link];if(link){const b=el(card,'button',link[1]);b.type='button';b.className='secondary';b.onclick=()=>{if(!scope||!same(scope))return;root.fv46Navigate?.(link[0]);if(link[2])$(link[2])?.scrollIntoView({block:'start'});};}}
  if(items.length>150)el(host,'p','Showing 150 of '+items.length+' items. Use filters or export CSV.');
 }
 function draw(){
  if(!scope||!same(scope)||!records||!orders){clear();buttons();return;}
  const raw=$('fv550Brooder').value,settings={horizon:Number($('fv550Horizon').value),lowLb:validNum($('fv550LowLb').value),lowDays:validNum($('fv550LowDays').value),brooderDays:raw===''?null:Number(raw)};
  if(settings.lowLb===null||settings.lowDays===null){report=null;$('fv550Report').hidden=true;say('Enter valid nonnegative feed thresholds.');buttons();return;}
  try{report=calculate(records,orders,today(),settings,getSources());}catch(e){report=null;$('fv550Report').hidden=true;say('Unable to build complete task list: '+(e.message||e));buttons();return;}
  $('fv550Report').hidden=false;$('fv550Period').textContent='Today '+report.current+' · upcoming through '+report.end;
  const metrics=$('fv550Metrics');metrics.replaceChildren();for(const [key,label] of [['overdue','Overdue'],['today','Today'],['upcoming','Upcoming'],['review','Needs review'],['undated','Date not set']]){const c=el(metrics,'div','');c.className='fv550-metric';el(c,'span',label);el(c,'strong',report.counts[key]);}
  const cat=$('fv550Category').value,st=$('fv550State').value,tasks=report.tasks.filter(x=>(cat==='all'||x.category===cat)&&(st==='all'||x.status===st));
  for(const [key,id] of [['overdue','Overdue'],['today','Today'],['upcoming','Upcoming'],['review','Review'],['undated','Undated']]){
   $('fv550'+id+'Box').hidden=st!=='all'&&st!==key;list(id,tasks.filter(x=>x.status===key),'No matching items.');
  }
  $('fv550Quality').textContent=report.excluded+' test / void / trash records excluded · '+report.duplicates+' duplicate fetched records ignored. Review items may identify incomplete source data. Open the original module for details.';
  buttons();say('Read-only task center refreshed from actual farm records.');
 }
 async function page(b,table,cols,filter,run){const data=[],ids=new Set();for(let i=0;i<30000;i+=500){if(!same(b)||run!==serial)throw Error('Farm changed.');let q=b.api.from(table).select(cols).eq('farm_id',b.ctx.farm_id);q=filter(q);const r=await q.order('id',{ascending:true}).range(i,i+499);if(!same(b)||run!==serial)throw Error('Farm changed.');if(r.error)throw r.error;if(!Array.isArray(r.data))throw Error('Incomplete task source.');for(const row of r.data){if(row.farm_id!==b.ctx.farm_id||!row.id||ids.has(row.id))throw Error('Farm records changed during refresh; retry.');ids.add(row.id);data.push(row);}if(r.data.length<500)return data;}throw Error('Record limit reached; partial task lists are not shown.');}
 async function refresh(){sync();const b=scope;if(!b||loading)return;const run=++serial;clear();loading=true;buttons();say('Loading chores, hatches, pickups, health, recovery and feed records…');try{const result=await Promise.all([page(b,'farm_records','id,farm_id,record_type,payload,created_at',q=>q.in('record_type',['hatch','health','chore','feed','bird']),run),page(b,'fv_sales_reservations','id,farm_id,description,quantity,status,pickup_date',q=>q.in('status',['reserved','ready']),run)]);if(!same(b)||run!==serial)return;[records,orders]=result;draw();}catch(e){if(same(b)&&run===serial){clear();say('Unable to load complete tasks: '+(e.message||e));}}finally{if(same(b)&&run===serial){loading=false;buttons();}}}
 $('fv550Refresh').onclick=refresh;for(const f of ['Horizon','LowLb','LowDays','Brooder','Category','State'])$('fv550'+f).onchange=draw;
 $('fv550CSV').onclick=()=>{if(!report||loading||!scope||!same(scope))return;const url=URL.createObjectURL(new Blob([csv(report)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='FlockVault-tasks-'+report.current+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 root.fv550TaskRefresh=refresh;sync();return {sync,refresh};
}
if(typeof module!=='undefined')module.exports={calculate,csv,init};else root.fvInitTaskCenter=init;
})(typeof window==='undefined'?globalThis:window);
