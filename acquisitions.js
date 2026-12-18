(function(root){
'use strict';
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const cents=v=>/^\d{1,10}(?:\.\d{1,2})?$/.test(String(v))&&Number.isSafeInteger(Math.round(Number(v)*100))?Math.round(Number(v)*100):null;
const quantity=(v,cat)=>/^\d{1,7}(?:\.\d{1,2})?$/.test(String(v))&&Number(v)>0&&Number(v)<=1000000&&(cat==='supplies'||Number.isInteger(Number(v)))?Number(v):null;
const money=n=>(Number(n||0)/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
const categoryNames={bird:'Birds',eggs:'Eggs',equipment:'Equipment',supplies:'Supplies',other:'Other'};
const modeNames={none:'Log only',stock:'Add eggs to available inventory',register:'Register new birds',new_supply:'Create new supply / equipment item',existing_supply:'Add quantity to existing supply / equipment item'};
function init(getBridge,afterChange){
 const $=id=>document.getElementById(id);const panel=$('fv545AcquisitionPanel');if(!panel)return;
 let scope=null,serial=0,data=null,busy=false,request=null;
 const get=()=>{const b=getBridge();return b?.api&&b?.ctx?.farm_id&&b?.me?.id&&b.manager===true?b:null};
 const same=b=>{const x=get();return !!x&&x.api===b.api&&x.ctx.farm_id===b.ctx.farm_id&&x.me.id===b.me.id};
 const status=s=>{$('fv545Status').textContent=s};
 const field=id=>$(id).value.trim();
 function el(parent,tag,t){const x=document.createElement(tag);x.textContent=t;parent.append(x);return x;}
 function options(select,items,first){const old=select.value;select.replaceChildren();if(first!==null){const x=el(select,'option',first);x.value='';}for(const [v,t] of items){const x=el(select,'option',t);x.value=v;}if([...select.options].some(o=>o.value===old))select.value=old;}
 function receiptOpts(day,amount){return (data?.receipts||[]).filter(x=>x.date===day&&Number(x.remaining)>0&&(amount==null||Number(x.remaining)>=amount)).map(x=>[x.id,x.date+' · '+(x.vendor||'Receipt')+' · '+money(x.remaining)+' remaining']);}
 function effect(){
  const cat=field('fv545Category'),mode=field('fv545Mode'),gift=field('fv545Kind')==='gift';
  $('fv545CostBox').hidden=gift;if(gift){$('fv545Cost').value='';$('fv545Receipt').value='';}
  $('fv545BirdBox').hidden=mode!=='register';$('fv545NewSupplyBox').hidden=mode!=='new_supply';$('fv545ExistingSupplyBox').hidden=mode!=='existing_supply';
  $('fv545SupplyCategory').disabled=cat==='equipment';if(cat==='equipment')$('fv545SupplyCategory').value='Equipment';
  $('fv545Quantity').step=cat==='supplies'?'0.01':'1';$('fv545Quantity').min=cat==='supplies'?'0.01':'1';
  const qty=quantity(field('fv545Quantity'),cat),tag=field('fv545Tag');
  $('fv545TagPreview').textContent=qty&&qty<=50&&tag?'IDs: '+(qty===1?tag:tag+'-001 through '+tag+'-'+String(qty).padStart(3,'0')):'Enter quantity (up to 50) and an unused tag or prefix.';
  $('fv545BirdName').disabled=qty!==1;
  $('fv545Effect').textContent=({none:'Saves history and any cash cost only; existing stock will not change.',stock:'Adds received eggs once after your physical count. Backdated records need review. Do not select if already included in stock or set directly.',register:'Creates new active, unassigned individual bird records. No pen or nursery assignment is inferred.',new_supply:'Creates a new item in Supplies & Equipment; incubator equipment still needs a separate machine profile if not already registered.',existing_supply:'Adds to current quantity, using the chosen item’s unit.'})[mode]||'';
  options($('fv545Receipt'),receiptOpts(field('fv545Date'),null),'No — count payment as an acquisition expense');
  options($('fv545Supply'),(data?.supplies||[]).filter(x=>cat!=='equipment'||x.category==='Equipment').map(x=>[x.id,(x.name||'Item')+' · '+x.quantity+' '+(x.unit||'units')]),'Select inventory item');
  $('fv545Save').disabled=busy||!data;
 }
 function category(){const cat=field('fv545Category');const modes=['none',...(cat==='bird'?['register']:cat==='eggs'?['stock']:['equipment','supplies'].includes(cat)?['new_supply','existing_supply']:[])];options($('fv545Mode'),modes.map(m=>[m,modeNames[m]]),null);effect();}
 function clear(){for(const id of ['fv545Source','fv545Description','fv545Quantity','fv545Cost','fv545Tag','fv545Breed','fv545BirdName','fv545Unit','fv545Location','fv545Notes'])$(id).value='';$('fv545Kind').value='purchase';$('fv545Category').value='bird';$('fv545Date').value=today();$('fv545Sex').value='Unknown';$('fv545Receipt').value='';$('fv545Mode').value='none';category();}
 function reset(){serial++;scope=null;data=null;busy=false;request=null;$('fv545Rows').replaceChildren();$('fv545Trades').replaceChildren();clear();status('Refresh acquisitions.');}
 function sync(){const b=get();if(!b){panel.hidden=true;if(scope)reset();return;}panel.hidden=false;if(!scope||!same(scope)){reset();scope=b;}}
 function render(){effect();const list=$('fv545Rows'),trades=$('fv545Trades');list.replaceChildren();trades.replaceChildren();if(!data)return;
  for(const a of data.acquisitions||[]){const p=a.payload||{},card=el(list,'div','');card.className='card';el(card,'strong',(p.description||'Acquisition')+' · '+p.quantity+' '+(categoryNames[p.acquisition_category]||p.acquisition_category));el(card,'p',[p.purchase_date,p.acquisition_kind==='gift'?'Gift':'Purchase',p.vendor,money(p.amount_cents),p.voided?'VOIDED':p.receipt_id?'Receipt linked — counted there':'Acquisition ledger'].join(' · '));
   el(card,'p',modeNames[p.inventory_mode]||'Log only');if(p.notes)el(card,'p',p.notes);
   if(!p.voided&&p.acquisition_kind==='purchase'&&!p.receipt_id){const choices=receiptOpts(p.purchase_date,Number(p.amount_cents));if(choices.length){const label=el(card,'label','Link matching receipt');const select=el(label,'select','');options(select,choices,'Choose a saved receipt');const btn=el(card,'button','Link receipt (avoid duplicate expense)');btn.type='button';btn.disabled=busy;btn.onclick=()=>{if(!select.value){status('Choose a receipt.');return;}if(confirm('Link this purchase to its saved receipt? Cash will be counted only through that receipt.'))void run('link_receipt',a.id,{receipt_id:select.value});};}}
   if(!p.voided){if((p.bird_ids||[]).length||p.supply_id)el(card,'p','Inventory-linked: request reviewed correction rather than automatically reversing stock.');else{const b=el(card,'button','Void incorrect acquisition');b.type='button';b.disabled=busy;b.onclick=()=>{const reason=prompt('Reason for voiding this acquisition? Check the physical egg count if stock has already moved.');if(reason?.trim())void run('void',a.id,{reason:reason.trim()});};}}
  }
  if(!list.children.length)el(list,'p','No purchases or gifts recorded yet.');
  for(const t of data.trades||[]){const c=el(trades,'div','');c.className='card';el(c,'strong',(t.date||'Unknown date')+' · '+(t.source||'Trade')+(t.voided?' · VOIDED':''));for(const i of t.incoming||[])el(c,'p',i.quantity+' '+i.description+' · '+(categoryNames[i.category]||i.category));el(c,'p','Trade cash paid: '+money(t.cash_out)+' (already recorded in Trade Center)');}
  if(!trades.children.length)el(trades,'p','No incoming trades recorded.');
 }
 async function refresh(){sync();const b=scope;if(!b)return;const n=++serial;status('Loading acquisitions…');try{const res=await b.api.rpc('fv545_acq_snapshot',{p_farm:b.ctx.farm_id});if(!same(b)||n!==serial)return;if(res.error)throw res.error;data=res.data;render();status('Acquisitions up to date.');}catch(e){if(same(b)&&n===serial){data=null;render();status('Could not load acquisitions: '+(e.message||e));}}}
 async function run(action,id,payload){sync();const b=scope;if(!b||!data||busy)return;const key=JSON.stringify([action,id,payload]);if(!request||request.key!==key)request={key,id:id||crypto.randomUUID()};const reqId=request.id;busy=true;render();status('Saving acquisition…');
  try{const auth=await b.api.auth.getUser();if(!same(b))return;if(auth.error||auth.data?.user?.id!==b.me.id)throw Error('Sign in again before saving.');const res=await b.api.rpc('fv545_acq_action',{p_farm:b.ctx.farm_id,p_action:action,p_id:reqId,p_data:payload});if(!same(b))return;if(res.error)throw res.error;if(!res.data?.id)throw Error('No confirmation returned; refresh before retrying.');request=null;if(action==='create')clear();await refresh();if(same(b)){try{await afterChange?.(b);status('Acquisition saved. Inventory and finance refreshed.');}catch(e){status('Acquisition saved. Refresh other sections to see changes.');}}}
  catch(e){if(same(b))status('Save not confirmed: '+(e.message||e)+'. Refresh before entering a different request.');}finally{if(same(b)){busy=false;render();}}
 }
 $('fv545Refresh').onclick=()=>void refresh();$('fv545Category').onchange=category;
 for(const id of ['fv545Kind','fv545Mode','fv545Date','fv545Quantity','fv545Tag','fv545Cost'])$(id).oninput=effect;
 $('fv545Save').onclick=()=>{
  const kind=field('fv545Kind'),cat=field('fv545Category'),mode=field('fv545Mode'),qty=quantity(field('fv545Quantity'),cat),paid=kind==='gift'?0:cents(field('fv545Cost')),date=field('fv545Date'),source=field('fv545Source'),description=field('fv545Description');
  if(!qty||paid==null||kind==='purchase'&&paid<=0||!date||date>today()||!source||!description){status('Enter actual date, source, description, positive quantity and paid amount (zero only for gifts).');return;}
  const d={kind,category:cat,date,source,description,quantity:qty,amount_cents:paid,receipt_id:kind==='purchase'?field('fv545Receipt')||null:null,inventory_mode:mode,notes:field('fv545Notes')};
  if(mode==='register'){Object.assign(d,{tag:field('fv545Tag'),breed:field('fv545Breed'),species:field('fv545Species'),sex:field('fv545Sex'),bird_name:qty===1?field('fv545BirdName'):''});if(qty>50||!d.tag||!d.breed){status('For new registrations enter up to 50 birds, a unique tag/prefix, and breed.');return;}}
  if(mode==='new_supply'){Object.assign(d,{unit:field('fv545Unit'),location:field('fv545Location'),supply_category:field('fv545SupplyCategory')});if(!d.unit){status('Enter a unit for this supply item.');return;}}
  if(mode==='existing_supply'){const item=(data.supplies||[]).find(x=>x.id===field('fv545Supply'));if(!item){status('Choose an existing supply item.');return;}d.supply_id=item.id;d.unit=item.unit;}
  if(confirm('Record '+qty+' '+description+' from '+source+'? '+modeNames[mode]+'. '+(d.receipt_id?'Linked receipt will count payment once.':kind==='gift'?'No cash expense.':'Actual cash cost '+money(paid)+'.')+' Only save a completed, real acquisition.'))void run('create',null,d);
 };
 root.fv545AcqRefresh=refresh;sync();return {sync,refresh};
}
if(typeof module!=='undefined')module.exports={cents,quantity,today,init};else root.fvInitAcquisitions=init;
})(typeof window==='undefined'?globalThis:window);
