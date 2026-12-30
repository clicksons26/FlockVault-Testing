(function(root){
'use strict';
const day=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const t=new Date(v+'T12:00:00Z');return Number.isFinite(t.getTime())&&t.toISOString().slice(0,10)===v?v:null;};
const month=v=>typeof v==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(v)&&v.slice(0,4)>='1900'&&v.slice(0,4)<='2099';
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const isTrue=v=>v===true||v==='true'||v===1||v==='1';
const good=p=>!['is_test','test','practice','fv414_practice','voided','is_voided','_fv_trashed_at'].some(k=>k==='_fv_trashed_at'?!!p[k]:isTrue(p[k]));
const num=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
const whole=v=>{const n=num(v);return n!==null&&Number.isSafeInteger(n)&&n<=100000000?n:null};
const moneyCents=v=>{const n=num(v);return n!==null&&Number.isSafeInteger(n)&&n<=1000000000000?n:null;};
const dollars=v=>{if(typeof v==='number'&&Number.isFinite(v)&&v>=0){const x=Math.round(v*100);return moneyCents(x);}if(typeof v!=='string'||!/^\s*\$?\s*(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?\s*$/.test(v))return null;return moneyCents(Math.round(Number(v.replace(/[$,\s]/g,''))*100));};
const saleCents=p=>p.amount_cents!=null?moneyCents(p.amount_cents):dollars(p.total_amount??p.total??p.sale_amount??p.amount??p.price);
const money=n=>n==null?'—':(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
const count=n=>n==null?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
const pct=n=>n==null?'—':(n*100).toFixed(1)+'%';
const names={bird:'Birds',single:'Birds',group:'Birds',eggs:'Eggs',other:'Other farm products'};
const compare=(a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||''))||String(a.id).localeCompare(String(b.id));
function plus(a,b){const n=a+b;if(!Number.isFinite(n)||Math.abs(n)>Number.MAX_SAFE_INTEGER)throw Error('Recorded totals exceed safe numerical limits.');return n;}
function shift(m,i){const y=Number(m.slice(0,4)),n=Number(m.slice(5,7)),d=new Date(Date.UTC(y,n-1+i,1));return d.toISOString().slice(0,7)}
function calculate(records,selected,asOf=today(),period=null){
 if(!month(selected)||!day(asOf))throw Error('Choose a valid reporting month.');
 if(period&&(!day(period.start)||!day(period.end)||period.start>period.end||period.end>asOf||period.end.slice(0,7)!==selected))throw Error('Choose a valid reporting period.');
 const months=period?[selected]:Array.from({length:6},(_,i)=>shift(selected,i-5)),buckets=new Map(months.map(k=>[k,{month:k,sales:0,tradeIn:0,expense:0,reviewSpend:0,personalSpend:0,reviewReceipts:0,personalReceipts:0,salesCount:0,tradeCount:0,expenseCount:0,products:new Map(),categories:new Map(),eggLogs:0,eggs:0,incResults:0,incSet:0,incHatched:0,broodyResults:0,broodySet:0,broodyHatched:0,unfinalizedTransfers:0,unfinalizedGroups:0,feedPurchaseCents:0,feedPurchases:0,feedLb:0,pricedLb:0,feedCost:0,feedUsage:0,feedWeightLogs:0,unpriced:0,unpricedLb:0,invalid:0,unknownExpense:0,ambiguousEgg:0,duplicateEgg:0,missingReceipt:0}]));
 let invalidDates=0,excluded=0,duplicateRecords=0;const seen=new Set(),all=[];
 for(const r of records||[]){if(!r?.id||!r.payload||typeof r.payload!=='object')continue;const id=String(r.id);if(seen.has(id)){duplicateRecords++;continue;}seen.add(id);if(!good(r.payload)){excluded++;continue;}all.push(r);}
 const bucket=(v,report=true)=>{const d=day(v);if(!d||d>asOf){if(report)invalidDates++;return null;}return period?(d>=period.start&&d<=period.end?buckets.get(selected):null):buckets.get(d.slice(0,7))||null;};
 const expenseById=new Map(all.filter(r=>r.record_type==='expense').map(r=>[String(r.id),r.payload]));
 const hatch=all.filter(r=>r.record_type==='hatch').sort(compare),eggQueue=new Set(),outcomes=new Map(),corrections=new Map(),batches=new Map(),purchases=new Map(),allocated=new Map();
 for(const r of hatch){const p=r.payload;if(isTrue(p.incubation_batch))batches.set(String(r.id),p);if(isTrue(p.incubation_hatch_result)&&p.batch_id)outcomes.set(String(p.batch_id),r);if(isTrue(p.incubation_management_event)&&p.action==='batch_correction'&&p.batch_id&&p.changes&&typeof p.changes==='object')corrections.set(String(p.batch_id),p.changes);
  if(isTrue(p.fv_feed_purchase))purchases.set(String(r.id),p);
  if(isTrue(p.fv_feed_usage)){const lb=num(p.pounds);if(lb!==null&&lb>0&&p.purchase_id){const key=String(p.purchase_id);allocated.set(key,plus(allocated.get(key)||0,lb));}}
 }
 const addCat=(b,k,n)=>b.categories.set(k,plus(b.categories.get(k)||0,n));
 for(const r of all){const p=r.payload;
  if(r.record_type==='sale'){
   const b=bucket(p.sale_date||p.date||p.sold_date||p.transaction_date);if(!b)continue;const n=saleCents(p);if(n===null){b.invalid++;continue;}
   if(p.transaction_kind==='trade'){b.tradeIn=plus(b.tradeIn,n);b.tradeCount++;continue;}
   b.sales=plus(b.sales,n);b.salesCount++;
   const cat=names[String(p.sale_type||'other')]||'Other farm products',description=String(p.description||p.product||cat).trim().slice(0,160)||cat,key=JSON.stringify([cat,description]),q=whole(p.quantity),v=b.products.get(key)||{category:cat,description,cents:0,quantity:0,unknownQty:0,sales:0};
   v.cents=plus(v.cents,n);v.sales++;if(q!==null&&q>0)v.quantity=plus(v.quantity,q);else v.unknownQty++;b.products.set(key,v);
  }else if(r.record_type==='expense'){
   const b=bucket(p.purchase_date||p.expense_date||p.date);if(!b)continue;
   const acq=isTrue(p.fv545_acquisition),trade=!!p.fv_trade_cash_out_id,receipt=isTrue(p.receipt_vault);
   if(acq&&p.acquisition_kind!=='purchase')continue;
   if(acq&&p.receipt_id){const linked=expenseById.get(String(p.receipt_id));if(!linked||!isTrue(linked.receipt_vault)||moneyCents(linked.amount_cents)===null||linked.purchase_date!==p.purchase_date)b.missingReceipt++;continue;}
   if(!acq&&!trade&&!receipt){b.unknownExpense++;continue;}
   const n=moneyCents(p.amount_cents);if(n===null){b.invalid++;continue;}
   // Personal and mixed/unclassified receipts remain visible separately, never guessed as farm costs.
   const usage=String(p.use_classification||'').toLowerCase();
   if(receipt&&!acq&&!trade&&usage!=='business'){
    if(usage==='personal'){b.personalSpend=plus(b.personalSpend,n);b.personalReceipts++;}
    else{b.reviewSpend=plus(b.reviewSpend,n);b.reviewReceipts++;}
    continue;
   }
   b.expense=plus(b.expense,n);b.expenseCount++;addCat(b,String(p.category||(trade?'Trade cash paid':acq?'Acquisition':'Other')).slice(0,120),n);
  }else if(r.record_type==='egg'){const b=bucket(p.date||p.collection_date,false);if(b)b.ambiguousEgg++;}
 }
 for(const r of hatch){const p=r.payload;
  if(isTrue(p.fv_egg_collection)){
   const qid=p.fv438_queue_id?String(p.fv438_queue_id):null,dup=qid&&eggQueue.has(qid);if(qid)eggQueue.add(qid);
   const b=bucket(p.date);if(!b)continue;if(dup){b.duplicateEgg++;continue;}const q=whole(p.eggs);if(q===null){b.invalid++;continue;}b.eggLogs++;b.eggs=plus(b.eggs,q);
  }else if(isTrue(p.fv414_egg_collection)||p.fv427_kind==='eggs'){const b=bucket(p.date||p.collection_date,false);if(b)b.ambiguousEgg++;}
  if(isTrue(p.fv_broody_nest)&&isTrue(p.fv418_outcome)){
   const b=bucket(p.fv418_date);if(!b)continue;const q=whole(p.hatched),e=whole(p.eggs);if(q===null||e===null||e<=0||q>e){b.invalid++;continue;}b.broodyResults++;b.broodyHatched=plus(b.broodyHatched,q);b.broodySet=plus(b.broodySet,e);
  }
  if(isTrue(p.nursery_group)&&p.incubation_batch_id&&!outcomes.has(String(p.incubation_batch_id))){
   const b=bucket(p.hatch_date);if(b){const q=whole(p.hatched_count);if(q===null||q===0)b.invalid++;else{b.unfinalizedGroups++;b.unfinalizedTransfers=plus(b.unfinalizedTransfers,q);}}
  }
  if(isTrue(p.fv_feed_purchase)){
   const b=bucket(p.date);if(!b)continue;const price=moneyCents(p.cost_cents);if(price===null){b.invalid++;continue;}b.feedPurchaseCents=plus(b.feedPurchaseCents,price);b.feedPurchases++;
  }
  if(isTrue(p.fv_feed_usage)){
   const b=bucket(p.date);if(!b)continue;b.feedUsage++;const lb=num(p.pounds),key=String(p.purchase_id||''),buy=purchases.get(key),w=num(buy?.weight_lb),bags=whole(buy?.bags),price=moneyCents(buy?.cost_cents),total=w!==null&&bags!==null?w*bags:0;
   if(lb!==null&&lb>0){b.feedLb=plus(b.feedLb,lb);b.feedWeightLogs++;}
   if(lb===null||lb<=0||!buy||!day(buy.date)||buy.date>p.date||!total||price===null||(allocated.get(key)||0)>total+0.000001){b.unpriced++;if(lb!==null&&lb>0)b.unpricedLb=plus(b.unpricedLb,lb);continue;}
   b.pricedLb=plus(b.pricedLb,lb);b.feedCost=plus(b.feedCost,lb*price/total);
  }
 }
 for(const [id,r] of outcomes){const p=r.payload,b=bucket(p.outcome_date);if(!b)continue;const base=batches.get(id),batch=base?{...base,...(corrections.get(id)||{})}:null,q=whole(p.hatched),e=whole(batch?.eggs_set);
  if(!batch||q===null||e===null||e<=0||q>e||!day(batch.set_date)||batch.set_date>p.outcome_date){b.invalid++;continue;}b.incResults++;b.incHatched=plus(b.incHatched,q);b.incSet=plus(b.incSet,e);
 }
 const out=[...buckets.values()].map(b=>({...b,products:[...b.products.values()].sort((a,z)=>z.cents-a.cents||a.description.localeCompare(z.description)),categories:[...b.categories].sort((a,z)=>z[1]-a[1]),income:plus(b.sales,b.tradeIn),net:plus(plus(b.sales,b.tradeIn),-b.expense),hatched:plus(b.incHatched,b.broodyHatched),set:plus(b.incSet,b.broodySet),hatchResults:b.incResults+b.broodyResults}));
 const chosen=out.at(-1);return {selected,months:out,chosen,invalidDates,excluded,duplicateRecords};
}
function calculateRange(records,start,end,asOf){if(!day(start)||!day(end)||!day(asOf))throw Error('Invalid period.');return calculate(records,end.slice(0,7),asOf,{start,end});}
function allocation(b,v){
 if(v===''||v==null||typeof v==='string'&&!/^\d{1,3}(?:\.\d{1,2})?$/.test(v))return null;const percent=Number(v);
 if(!Number.isFinite(percent)||percent<0||percent>100||!b.feedUsage||b.unpriced>0||b.pricedLb<=0)return null;
 const eggCost=b.feedCost*percent/100,chickCost=b.feedCost-eggCost;
 return {percent,eggCost,chickCost,eggUnit:b.eggLogs&&b.eggs>0?eggCost/b.eggs:null,chickUnit:b.hatchResults&&b.hatched>0?chickCost/b.hatched:null};
}
function init(getBridge){
 const $=id=>document.getElementById(id),panel=$('fv546ProductionPanel');if(!panel)return;
 let scope=null,serial=0,rows=null,report=null,loading=false;
 const get=()=>{const b=getBridge();return b?.api&&b?.ctx?.farm_id&&b?.me?.id&&b.manager===true?b:null};
 const same=b=>{const x=get();return !!x&&x.api===b.api&&x.ctx.farm_id===b.ctx.farm_id&&x.me.id===b.me.id};
 const status=s=>{$('fv546Status').textContent=s};
 const el=(p,t,v)=>{const n=document.createElement(t);n.textContent=String(v);p.append(n);return n;};
 const row=(p,vs)=>{const t=el(p,'tr','');for(const v of vs)el(t,'td',v);};
 const cards=(p,vs)=>{p.replaceChildren();for(const [title,value,detail] of vs){const c=el(p,'div','');c.className='fv546-metric';el(c,'span',title);el(c,'strong',value);if(detail)el(c,'small',detail);}};
 function reset(){serial++;scope=null;rows=null;report=null;loading=false;$('fv546Report').hidden=true;$('fv546Month').value=today().slice(0,7);$('fv546Month').max=today().slice(0,7);$('fv546Alloc').value='';$('fv546CSV').disabled=true;$('fv546Refresh').disabled=false;status('Refresh farm records.');}
 function sync(){const b=get();if(!b){panel.hidden=true;if(scope)reset();return;}panel.hidden=false;if(!scope||!same(scope)){reset();scope=b;}}
 function showAllocation(){const area=$('fv546Estimate');area.replaceChildren();if(!report)return;const b=report.chosen,v=$('fv546Alloc').value,p=allocation(b,v);
  if(!p){el(area,'p',b.unpriced?'Cost per unit unavailable until unpriced feed allocations are corrected.':!b.feedUsage||!b.pricedLb?'No priced feed usage for this period.':'Enter your own feed allocation percentage to calculate an illustrative feed-only unit cost.');return;}
  cards(area,[['Egg production allocated feed',money(p.eggCost),'Your selected '+p.percent+'%'],['Hatch production allocated feed',money(p.chickCost),'Remaining '+(100-p.percent).toFixed(2).replace(/\.?0+$/,'')+'%'],['Feed cost per collected egg',money(p.eggUnit),'Based on logged eggs only'],['Feed cost per hatched chick',money(p.chickUnit),'Based on finalized outcomes only']]);
 }
 function render(){if(!rows){$('fv546Report').hidden=true;report=null;$('fv546CSV').disabled=true;return;}const m=$('fv546Month').value;try{report=calculate(rows,m);}catch(e){status(e.message);$('fv546Report').hidden=true;report=null;return;}const b=report.chosen;$('fv546Report').hidden=false;$('fv546CSV').disabled=false;
  cards($('fv546Cash'),[['Actual sales',money(b.sales),b.salesCount+' sale record(s)'],['Trade cash received',money(b.tradeIn),b.tradeCount+' trade record(s)'],['Recorded farm spending',money(b.expense),b.expenseCount+' recognized expense(s)'],['Recorded cash difference',money(b.net),'Cash in minus recognized farm spending'],['Recorded cash margin',pct(b.income>0?b.net/b.income:null),'Partial cash flow; not product profit']]);
  $('fv546CashNote').textContent='Mixed/unclassified receipts awaiting review: '+money(b.reviewSpend)+' ('+b.reviewReceipts+'). Personal receipts excluded: '+money(b.personalSpend)+' ('+b.personalReceipts+'). These are not included in farm spending; linked purchases count only through their receipt. Other unrecognized expense records are excluded.';
  cards($('fv546Production'),[['Eggs collected',b.eggLogs?count(b.eggs):'—',b.eggLogs+' logged collections'],['Incubator chicks hatched',b.incResults?count(b.incHatched):'—',b.incResults+' finalized outcomes'],['Broody chicks hatched',b.broodyResults?count(b.broodyHatched):'—',b.broodyResults+' finalized outcomes'],['Recorded hatch success',b.set?pct(b.hatched/b.set):'—',b.hatchResults?b.hatched+' hatched / '+b.set+' eggs in finalized batches & nests':'No finalized outcomes']]);
  $('fv546ProductionNote').textContent=b.unfinalizedGroups?count(b.unfinalizedTransfers)+' chicks in '+b.unfinalizedGroups+' linked nursery transfer(s) without finalized incubation outcome. Not added to hatch results.':'Purchased/traded eggs, nursery transfers and breeding-plan reference logs are not counted as production.';
  cards($('fv546Feed'),[['Logged feed purchases',b.feedPurchases?money(b.feedPurchaseCents):'—','Memo only; may overlap receipts'],['Feed usage logged',b.feedUsage?count(b.feedLb)+' lb':'—',b.feedUsage+' allocation(s)'],['Priced feed used',b.pricedLb?money(b.feedCost):'—',count(b.pricedLb)+' lb priced'],['Unpriced allocations',count(b.unpriced),count(b.unpricedLb)+' lb excluded from feed cost']]);
  const prod=$('fv546Products');prod.replaceChildren();for(const p of b.products)row(prod,[p.category,p.description,p.unknownQty?count(p.quantity)+' known; '+p.unknownQty+' missing':count(p.quantity),money(p.cents)]);
  if(!prod.children.length)row(prod,['No recorded product sales','—','—','—']);
  const exp=$('fv546Expenses');exp.replaceChildren();for(const [k,n] of b.categories)row(exp,[k,money(n)]);if(!exp.children.length)row(exp,['No recognized farm expenses','—']);
  const hist=$('fv546Months');hist.replaceChildren();for(const x of report.months)row(hist,[x.month,money(x.income),money(x.expense),money(x.net),x.eggLogs?count(x.eggs):'—',x.hatchResults?count(x.hatched):'—',x.pricedLb?money(x.feedCost):'—']);
  $('fv546Quality').textContent=[b.invalid+' selected-month record(s) with invalid amounts/counts excluded',b.unknownExpense+' unrecognized expense(s)',b.missingReceipt+' purchase(s) with missing/invalid linked receipt',b.ambiguousEgg+' reference/legacy egg log(s) excluded',b.duplicateEgg+' duplicate queue collection(s) excluded',report.invalidDates+' financial/production/feed record(s) with missing, invalid or future dates across loaded history',report.excluded+' test/voided/trashed record(s) excluded across history',report.duplicateRecords+' duplicate fetched row(s) ignored'].join(' · ');
  showAllocation();
 }
 async function read(b,type){const out=[];for(let i=0;i<30000;i+=500){const res=await b.api.from('farm_records').select('id,record_type,payload,created_at').eq('farm_id',b.ctx.farm_id).eq('record_type',type).order('id',{ascending:true}).range(i,i+499);if(!same(b))throw Error('Farm changed.');if(res.error)throw res.error;const batch=res.data||[];out.push(...batch);if(batch.length<500)return out;}throw Error('Record limit reached; partial report not shown.');}
 async function refresh(){sync();const b=scope;if(!b)return;const n=++serial;loading=true;rows=null;render();$('fv546Refresh').disabled=true;status('Loading actual farm records…');try{const groups=await Promise.all(['sale','expense','hatch','egg'].map(t=>read(b,t)));if(!same(b)||n!==serial)return;rows=groups.flat();render();status('Read-only report refreshed. No records changed.');}catch(e){if(same(b)&&n===serial){rows=null;render();status('Unable to load complete report: '+(e.message||e));}}finally{if(same(b)&&n===serial){loading=false;$('fv546Refresh').disabled=false;}}}
 function exportCsv(){if(!report||loading)return;const b=report.chosen,p=allocation(b,$('fv546Alloc').value),safe=v=>{let x=String(v??'');if(/^[=+@\-\t\r]/.test(x)&&typeof v!=='number')x="'"+x;return '"'+x.replace(/"/g,'""')+'"';},usd=n=>n==null?'':Number((n/100).toFixed(2));
  const table=[['FlockVault production & financial overview',report.selected],['Partial recorded cash flow, not profit or tax statement'],['Actual sales',usd(b.sales)],['Trade cash in',usd(b.tradeIn)],['Recognized farm expenses',usd(b.expense)],['Recorded cash difference',usd(b.net)],['Mixed or unclassified receipt dollars excluded',usd(b.reviewSpend)],['Personal receipt dollars excluded',usd(b.personalSpend)],['Eggs collected',b.eggLogs?b.eggs:'Not recorded'],['Finalized incubator chicks',b.incResults?b.incHatched:'Not recorded'],['Finalized broody chicks',b.broodyResults?b.broodyHatched:'Not recorded'],['Unfinalized nursery transfers (not added)',b.unfinalizedTransfers],['Feed purchase memo only',b.feedPurchases?usd(b.feedPurchaseCents):'Not recorded'],['Priced feed use (memo only)',b.pricedLb?usd(b.feedCost):'Not recorded'],['Unpriced usage count',b.unpriced],['Unrecognized expenses',b.unknownExpense],['Missing receipt links',b.missingReceipt],['Invalid selected-month records',b.invalid],['Uncertain egg logs excluded',b.ambiguousEgg],['Missing/invalid/future dates in loaded history',report.invalidDates],[],['Product category','Product','Known quantity','Sales with missing quantity','Recorded sales dollars'],...b.products.map(x=>[x.category,x.description,x.quantity,x.unknownQty,usd(x.cents)]),[],['Expense category','Recognized dollars'],...b.categories.map(([k,n])=>[k,usd(n)]),[],['Month','Cash in','Farm spending','Recorded difference','Eggs collected','Chicks hatched','Priced feed used (memo)'],...report.months.map(x=>[x.month,usd(x.income),usd(x.expense),usd(x.net),x.eggLogs?x.eggs:'',x.hatchResults?x.hatched:'',x.pricedLb?usd(x.feedCost):''])];
  if(p)table.push([],['ILLUSTRATIVE FEED ONLY — USER ALLOCATION, NOT TOTAL COST'],['Egg share (%)',p.percent],['Feed cost per collected egg',usd(p.eggUnit)],['Feed cost per hatched chick',usd(p.chickUnit)]);
  const blob=new Blob(['\ufeff'+table.map(r=>r.map(safe).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='FlockVault-production-'+report.selected+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 $('fv546Refresh').onclick=()=>void refresh();$('fv546Month').onchange=render;$('fv546Alloc').oninput=showAllocation;$('fv546CSV').onclick=exportCsv;root.fv546ProductionRefresh=refresh;sync();return {sync,refresh};
}
if(typeof module!=='undefined')module.exports={calculate,calculateRange,allocation,day,month,good,saleCents,init};else {root.fvInitProduction=init;root.fv607ProductionRange=calculateRange;root.fv608ProductionMonth=calculate;}
})(typeof window==='undefined'?globalThis:window);
