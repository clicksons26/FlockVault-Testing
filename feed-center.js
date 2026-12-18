(function(root){
'use strict';
const clean=v=>String(v??'').trim().replace(/\s+/g,' '), key=v=>clean(v).toLocaleLowerCase('en-US');
const trueish=v=>v===true||v===1||v==='true'||v==='1';
const active=p=>!['is_test','test','practice','fv414_practice','voided','is_voided'].some(k=>trueish(p[k]))&&!p._fv_trashed_at;
const n=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=1e12?Number(v):null;
const date=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const t=new Date(v+'T12:00:00Z');return Number.isFinite(+t)&&t.toISOString().slice(0,10)===v?v:null;};
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
const earlier=(d,days)=>new Date(Date.parse(d+'T12:00:00Z')-days*86400000).toISOString().slice(0,10);
const sum=(a,b)=>{const r=a+b;if(!Number.isFinite(r)||r>Number.MAX_SAFE_INTEGER)throw Error('Feed totals exceed safe numerical limits.');return r;};
const eps=1e-6;
function calculate(records,asOf,days=30,lowLb=10,lowDays=3){
 if(!date(asOf)||![7,14,30,60].includes(days)||n(lowLb)===null||n(lowDays)===null)throw Error('Choose a valid usage period and nonnegative warning thresholds.');
 const start=earlier(asOf,days-1),recent=earlier(asOf,6),seen=new Set(),buys=new Map(),uses=[],groups=new Map(),pens=new Map();
 const quality={excluded:0,duplicate:0,badPurchase:0,badUsage:0,future:0,unlinked:0,overallocated:0,unpriced:0};
 let unknownStock=false,windowLb=0,priced=0,pricedLb=0,windowCount=0,unpricedLb=0,windowUnknown=0;
 const group=name=>{const k=key(name);if(!groups.has(k))groups.set(k,{key:k,name:clean(name),purchased:0,used:0,remaining:0,unknown:false,windowLb:0,windowCount:0,daysUsed:new Set(),latest:'',first:'',lots:0});return groups.get(k);};
 for(const r of records||[]){
  const p=r?.payload;if(r?.record_type!=='hatch'||!p||!r.id||(!trueish(p.fv_feed_purchase)&&!trueish(p.fv_feed_usage)))continue;
  const id=String(r.id);if(seen.has(id)){quality.duplicate++;continue;}seen.add(id);
  if(!active(p)){quality.excluded++;continue;}
  if(trueish(p.fv_feed_purchase)&&trueish(p.fv_feed_usage)){quality.badPurchase++;quality.badUsage++;unknownStock=true;continue;}
  const d=date(p.date);if(d&&d>asOf){quality.future++;continue;}
  if(trueish(p.fv_feed_purchase)){
   const name=clean(p.feed_name),weight=n(p.weight_lb),bags=n(p.bags),price=n(p.cost_cents),total=weight!==null&&bags!==null&&Number.isSafeInteger(bags)?weight*bags:0;
   if(!d||!name||!Number.isFinite(total)||total<=0||total>1e12){quality.badPurchase++;if(name)group(name).unknown=true;else unknownStock=true;continue;}
   const g=group(name),b={id,date:d,name,g,total,price:price!==null&&Number.isSafeInteger(price)?price:null,allocated:0,bad:false,over:false};
   g.purchased=sum(g.purchased,total);g.lots++;if(!g.first||d<g.first)g.first=d;buys.set(id,b);
  }else uses.push({p,date:d,lb:n(p.pounds)});
 }
 for(const u of uses){
  const b=buys.get(String(u.p.purchase_id||''));u.buy=b;
  const validWeight=u.lb!==null&&u.lb>0;
  if(!u.date||!validWeight){quality.badUsage++;if(b)b.bad=true;else unknownStock=true;continue;}
  if(!b){quality.unlinked++;unknownStock=true;continue;}
  if(u.date<b.date){quality.badUsage++;b.bad=true;continue;}
  b.allocated=sum(b.allocated,u.lb);u.valid=true;
 }
 for(const b of buys.values()){
  b.over=b.allocated>b.total+eps;if(b.over)quality.overallocated++;
  if(b.over||b.bad)b.g.unknown=true;
  b.g.used=sum(b.g.used,b.allocated);
  if(!b.over&&!b.bad)b.g.remaining=sum(b.g.remaining,Math.max(0,b.total-b.allocated));
 }
 for(const u of uses){
  if(!u.date||u.date<start||u.date>asOf)continue;
  windowCount++;const hasWeight=u.lb!==null&&u.lb>0;const name=clean(u.p.pen)||'Unassigned',k=key(name);
  const pen=pens.get(k)||{name,lb:0,pricedLb:0,cost:0,unpriced:0,unpricedLb:0,count:0};pen.count++;pens.set(k,pen);
  if(hasWeight){windowLb=sum(windowLb,u.lb);pen.lb=sum(pen.lb,u.lb);}else windowUnknown++;
  const b=u.buy;
  if(u.valid){const g=b.g;g.windowLb=sum(g.windowLb,u.lb);g.windowCount++;g.daysUsed.add(u.date);if(u.date>g.latest)g.latest=u.date;}
  if(!u.valid||b.bad||b.over||b.price===null){quality.unpriced++;pen.unpriced++;if(hasWeight){pen.unpricedLb=sum(pen.unpricedLb,u.lb);unpricedLb=sum(unpricedLb,u.lb);}continue;}
  const cost=b.price*u.lb/b.total;pen.pricedLb=sum(pen.pricedLb,u.lb);pen.cost=sum(pen.cost,cost);pricedLb=sum(pricedLb,u.lb);priced=sum(priced,cost);
 }
 const inventory=[...groups.values()].sort((a,b)=>a.name.localeCompare(b.name)).map(g=>{
  const remaining=g.unknown||unknownStock||!g.lots?null:g.remaining;
  const average=g.windowCount?g.windowLb/days:null;
  // Avoid forecasting with sparse/stale allocations or less than a complete selected window of purchase history.
  const forecast=remaining!==null&&average>0&&g.daysUsed.size>=2&&g.latest>=recent&&g.first&&g.first<=start?remaining/average:null;
  const warning=remaining===null?'Review ledger':remaining<=eps?'Out in ledger':remaining<=lowLb||forecast!==null&&forecast<=lowDays?'Low stock estimate':forecast===null?'Forecast unavailable':'No low-stock warning';
  return {...g,remaining,average,forecast,warning,usageDays:g.daysUsed.size,daysUsed:undefined};
 });
 const complete=inventory.length>0&&inventory.every(g=>g.remaining!==null);
 const remaining=complete?inventory.reduce((a,g)=>sum(a,g.remaining),0):null;
 const history=[...buys.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.name.localeCompare(b.name)).map(b=>({id:b.id,date:b.date,name:b.name,total:b.total,allocated:b.allocated,remaining:b.bad||b.over||unknownStock?null:Math.max(0,b.total-b.allocated),price:b.price,unit:b.price===null?null:b.price/b.total,issue:b.over?'Overallocated':b.bad?'Invalid linked usage':unknownStock?'Unresolved farm usage':b.price===null?'Price unknown':'Recorded'}));
 return {asOf,start,days,lowLb,lowDays,remaining,windowLb,windowCount,windowUnknown,average:windowCount&&windowUnknown===0?windowLb/days:null,priced,pricedLb,unpricedLb,quality,unknownStock,inventory,history,pens:[...pens.values()].sort((a,b)=>b.lb-a.lb||a.name.localeCompare(b.name))};
}
const lb=v=>v==null?'—':Number(v).toLocaleString('en-US',{maximumFractionDigits:2})+' lb';
const money=c=>c==null?'—':(c/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
const duration=v=>v==null?'—':v.toFixed(1)+' days';
const csvCell=v=>{let s=String(v??'');if(typeof v!=='number'&&/^\s*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
function csv(r){
 const rows=[['FlockVault feed inventory — saved ledger estimates',r.asOf],['Usage start',r.start],['Usage end',r.asOf],['Low stock pounds',r.lowLb],['Low stock days',r.lowDays],['Ledger remaining pounds',r.remaining],['Logged period pounds',r.windowLb],['Logged daily average pounds',r.average],['Known usage cost ($), memo only',r.pricedLb?r.priced/100:''],['Unpriced pounds',r.unpricedLb],[],['Feed','Purchased pounds','Allocated pounds','Estimated remaining','Logged daily avg','Estimated days left','Usage days','Status'],...r.inventory.map(g=>[g.name,g.purchased,g.used,g.remaining,g.average,g.forecast,g.usageDays,g.warning]),[],['Pen','Logged pounds','Priced pounds','Known usage cost ($)','Unpriced entries'],...r.pens.map(p=>[p.name,p.lb,p.pricedLb,p.pricedLb?p.cost/100:'',p.unpriced]),[],['Purchase date','Feed','Pounds','Allocated','Estimated remaining','Recorded price ($)','Status'],...r.history.map(b=>[b.date,b.name,b.total,b.allocated,b.remaining,b.price===null?'':b.price/100,b.issue]),[],['Quality flags','Count'],...Object.entries(r.quality)];
 return '\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n');
}
function init(getBridge){
 const $=id=>document.getElementById(id),panel=$('fv547FeedPanel');if(!panel)return;
 let scope=null,serial=0,rows=null,report=null,loading=false;
 const get=()=>{const b=getBridge();return b?.api&&b?.ctx?.farm_id&&b?.me?.id&&b.manager===true?b:null;};
 const same=b=>{const x=get();return !!x&&x.api===b.api&&x.ctx.farm_id===b.ctx.farm_id&&x.me.id===b.me.id;};
 const status=s=>{$('fv547Status').textContent=s;};
 const el=(p,t,v)=>{const e=document.createElement(t);e.textContent=String(v);p.append(e);return e;};
 function table(id,values,empty){const body=$(id);body.replaceChildren();if(!values.length){const tr=el(body,'tr','');const td=el(tr,'td',empty);td.colSpan=8;}for(const a of values){const tr=el(body,'tr','');for(const v of a)el(tr,'td',v);}}
 function clear(){rows=null;report=null;loading=false;$('fv547Report').hidden=true;$('fv547CSV').disabled=true;for(const id of ['fv547Metrics','fv547Stocks','fv547Pens','fv547History','fv547Quality','fv547PhysicalResult','fv547PhysicalFeed'])$(id).replaceChildren();}
 function reset(){serial++;scope=null;clear();$('fv547Days').value='30';$('fv547LowLb').value='10';$('fv547LowDays').value='3';$('fv547Physical').value='';$('fv547Refresh').disabled=false;status('Refresh to load feed records.');}
 function sync(){const b=get();if(!b){panel.hidden=true;if(scope)reset();return;}panel.hidden=false;if(!scope||!same(scope)){reset();scope=b;}}
 function physical(){const g=report?.inventory.find(x=>x.key===$('fv547PhysicalFeed').value),raw=$('fv547Physical').value,v=n(raw);$('fv547PhysicalResult').textContent=!g||v===null?'Enter an optional measured count to compare with the ledger.':g.remaining===null?'Ledger balance is uncertain; physical count '+lb(v)+' is only a temporary reference.':'Physical count '+lb(v)+' · ledger '+lb(g.remaining)+' · difference '+(v>=g.remaining?'+':'−')+lb(Math.abs(v-g.remaining))+'. Not saved.';}
 function render(){
  if(!scope||!same(scope)||!rows){clear();return;}
  const days=Number($('fv547Days').value),lowLb=n($('fv547LowLb').value),lowDays=n($('fv547LowDays').value);
  if(lowLb===null||lowDays===null){report=null;$('fv547Report').hidden=true;$('fv547CSV').disabled=true;status('Enter valid nonnegative low-stock thresholds.');return;}
  try{report=calculate(rows,today(),days,lowLb,lowDays);}catch(e){report=null;$('fv547Report').hidden=true;$('fv547CSV').disabled=true;status(e.message);return;}
  const r=report;$('fv547Report').hidden=false;$('fv547CSV').disabled=false;const cards=$('fv547Metrics');cards.replaceChildren();
  for(const [title,val,detail] of [['Estimated feed on hand',lb(r.remaining),'Saved purchases minus logged usage; not weighed'],['Logged feed used',r.windowCount?lb(r.windowLb):'—',r.windowCount+' allocation(s); '+r.windowUnknown+' missing valid pounds'],['Logged average per day',lb(r.average),r.days+' calendar days; missing logs may understate use'],['Priced feed usage',r.pricedLb?money(r.priced):'—',lb(r.pricedLb)+' priced; '+lb(r.unpricedLb)+' unpriced (memo only)']]){const c=el(cards,'div','');c.className='fv547-metric';el(c,'span',title);el(c,'strong',val);el(c,'small',detail);}
  $('fv547Period').textContent=r.start+' through '+r.asOf+' · '+r.days+' calendar days';
  table('fv547Stocks',r.inventory.map(g=>[g.name,lb(g.purchased),lb(g.used),lb(g.remaining),lb(g.average),duration(g.forecast),g.usageDays+' logged day(s)',g.warning]),'No actual feed purchases logged.');
  table('fv547Pens',r.pens.map(p=>[p.name,lb(p.lb),lb(p.pricedLb),p.pricedLb?money(p.cost):'—',p.unpriced+' unpriced']), 'No pen feed allocations in this period.');
  table('fv547History',r.history.map(b=>[b.date,b.name,lb(b.total),lb(b.allocated),lb(b.remaining),money(b.price),money(b.unit),b.issue]),'No valid feed purchases logged.');
  $('fv547Quality').textContent=Object.entries(r.quality).map(([k,v])=>({excluded:'test / void / trash excluded',duplicate:'duplicate fetched rows',badPurchase:'invalid purchases',badUsage:'invalid usage',future:'future-dated records excluded',unlinked:'usage without valid purchase',overallocated:'overallocated purchases',unpriced:'unpriced period allocations'}[k])+': '+v).join(' · ');
  const select=$('fv547PhysicalFeed'),prev=select.value;select.replaceChildren();const blank=el(select,'option','Choose a feed');blank.value='';for(const g of r.inventory){const opt=el(select,'option',g.name);opt.value=g.key;}if(r.inventory.some(g=>g.key===prev))select.value=prev;else $('fv547Physical').value='';physical();status('Read-only feed report refreshed. No records changed.');
 }
 async function refresh(){sync();const b=scope;if(!b)return;const run=++serial;clear();loading=true;$('fv547Refresh').disabled=true;status('Loading saved feed records…');try{const data=[];let complete=false;for(let i=0;i<30000;i+=500){const reply=await b.api.from('farm_records').select('id,record_type,payload,created_at').eq('farm_id',b.ctx.farm_id).eq('record_type','hatch').order('id',{ascending:true}).range(i,i+499);if(!same(b)||run!==serial)return;if(reply.error)throw reply.error;const batch=reply.data||[];data.push(...batch);if(batch.length<500){complete=true;break;}}if(!complete)throw Error('Record limit reached. No partial report shown.');if(!same(b)||run!==serial)return;rows=data;render();}catch(e){if(same(b)&&run===serial){clear();status('Unable to load complete feed records: '+(e.message||e));}}finally{if(same(b)&&run===serial){loading=false;$('fv547Refresh').disabled=false;}}}
 $('fv547Refresh').onclick=refresh;for(const id of ['fv547Days','fv547LowLb','fv547LowDays'])$(id).onchange=render;
 $('fv547PhysicalFeed').onchange=()=>{$('fv547Physical').value='';physical();};$('fv547Physical').oninput=physical;
 $('fv547CSV').onclick=()=>{if(!report||loading||!scope||!same(scope))return;const url=URL.createObjectURL(new Blob([csv(report)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='FlockVault-feed-'+report.asOf+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 $('fv547Log').onclick=()=>{if(!get())return;root.fv46Navigate?.('financePanel');$('fv444Refresh')?.click();$('fv444Panel')?.scrollIntoView({block:'start'});};
 root.fv547FeedRefresh=refresh;sync();return {sync,refresh};
}
if(typeof module!=='undefined')module.exports={calculate,csv,init};else {root.fvInitFeedCenter=init;root.fv55FeedModel=calculate;}
})(typeof window==='undefined'?globalThis:window);
