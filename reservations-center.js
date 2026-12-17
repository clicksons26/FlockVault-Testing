'use strict';
(function(){
  const MAX=99999999999999, OPEN=new Set(['reserved','ready']);
  const integer=(v,min,max)=>((typeof v==='number'||typeof v==='string'&&/^\d+$/.test(v))&&Number.isSafeInteger(Number(v))&&Number(v)>=min&&Number(v)<=max)?Number(v):null;
  function cents(v){const m=/^(\d+)(?:\.(\d{1,2}))?$/.exec(String(v).trim());if(!m)return null;return integer(Number(m[1])*100+Number((m[2]||'').padEnd(2,'0')),1,MAX)}
  function validDay(v){return /^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v}
  function quote(item,packs){const count=integer(packs,1,100000),qty=integer(item?.pack_qty,1,100000),price=integer(item?.price_cents,1,999999999);if(!item||item.archived||!count||!qty||!price||count*qty>100000||!integer(count*price,1,MAX))throw Error('Choose an active product and a valid number of packs.');return {description:item.name,category:item.category,quantity:count*qty,total_cents:count*price}}
  function summarize(orders,payments){
    const byId=new Map();for(const o of orders){if(!integer(o.total_cents,1,MAX))throw Error('Invalid reservation total.');byId.set(o.id,{...o,total_cents:Number(o.total_cents),net:0,events:[]})}
    for(const p of payments){const o=byId.get(p.reservation_id),a=integer(p.amount_cents,1,MAX);if(!o||!a||!['payment','refund'].includes(p.kind))throw Error('Invalid payment record.');o.net+=(p.kind==='payment'?a:-a);o.events.push(p)}
    const result={open:0,ready:0,held:0,due:0,refund:0,orders:[...byId.values()]};
    for(const o of result.orders){if(!Number.isSafeInteger(o.net)||o.net<0||o.net>o.total_cents)throw Error('Payment records need review.');if(OPEN.has(o.status)){result.open++;if(o.status==='ready')result.ready++;result.held+=o.net;result.due+=o.total_cents-o.net}else if(o.status==='voided')result.refund+=o.net;else if(o.status==='completed'&&o.net!==o.total_cents||o.status==='cancelled'&&o.net!==0||!['completed','cancelled','voided'].includes(o.status))throw Error('Reservation status and payments need review.')}
    if(!['held','due','refund'].every(k=>Number.isSafeInteger(result[k])))throw Error('Reservation totals exceed supported amounts.');return result;
  }
  const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100);
  const localDay=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
  const scope=b=>b?.manager===true&&b.api&&b.me?.id&&b.ctx?.farm_id?b.ctx.farm_id+':'+b.me.id:'';
  const pickupDay=v=>v===null||(typeof v==='string'&&validDay(v)&&v>='1900-01-01'&&v<='2099-12-31');
  async function reschedulePickup(getContext,order,day){
    const b=getContext(),key=scope(b);
    if(!key||!order||order.farm_id!==b.ctx.farm_id||!order.id||!OPEN.has(order.status)||typeof order.updated_at!=='string'||!Number.isFinite(Date.parse(order.updated_at)))throw Error('Refresh the open reservation as a farm manager.');
    if(!pickupDay(day))throw Error('Choose a valid pickup date between 1900 and 2099, or set date TBD.');
    const ensure=()=>{const n=getContext();if(scope(n)!==key||n?.api!==b.api)throw Error('Farm or permissions changed. Refresh before trying again.');};
    const auth=await b.api.auth.getUser();ensure();if(auth.error||auth.data?.user?.id!==b.me.id)throw Error('Session could not be verified.');
    const result=await b.api.rpc('fv542b_reschedule_pickup',{p_farm:b.ctx.farm_id,p_order:order.id,p_expected_updated_at:order.updated_at,p_pickup_date:day});ensure();
    if(result.error)throw result.error;
    const d=result.data;if(d?.id!==order.id||!OPEN.has(d.status)||d.pickup_date!==day||typeof d.updated_at!=='string'||!Number.isFinite(Date.parse(d.updated_at))||typeof d.changed!=='boolean')throw Error('Pickup date not confirmed. Refresh before retrying.');
    if(typeof window!=='undefined')window.dispatchEvent(new Event('fv:pickup-rescheduled'));
    return d.changed?(day?'Pickup rescheduled to '+day+'.':'Pickup date set to TBD.'):'Pickup date already saved.';
  }
  function init(getContext,onComplete){
    const $=id=>document.getElementById('fv532'+id),root=document.getElementById('fv532');if(!root)return null;
    let identity='',client=null,generation=0,ready=false,busy=false,customers=[],catalog=[],data=null,editing=null,selected=null,selectedBirds=new Set(),pending=null,pickupEditKey='';
    const current=b=>!!identity&&scope(b)===identity&&scope(getContext())===identity&&b.api===client&&getContext().api===client;
    const say=(s,error=false)=>{$('Status').textContent=s;$('Status').classList.toggle('fv532-error',error)};
    const el=(t,s)=>{const n=document.createElement(t);n.textContent=s;return n};
    function btn(label,fn){const e=el('button',label);e.type='button';e.className='secondary';e.disabled=busy||!ready;e.onclick=fn;return e}
    function options(e,rows,placeholder,label){const old=e.value;e.replaceChildren();let n=el('option',placeholder);n.value='';e.append(n);for(const r of rows){n=el('option',label(r));n.value=r.id;e.append(n)}e.value=rows.some(r=>r.id===old)?old:''}
    function clearCustomer(){editing=null;$('CustomerForm').reset();$('CustomerSave').textContent='Add customer';$('CustomerCancel').hidden=true}
    function closeDetail(){pickupEditKey='';$('RescheduleForm').reset();selected=null;selectedBirds.clear();$('PaymentForm').reset();$('CompleteForm').reset();$('BirdSearch').value='';$('Detail').hidden=true;$('History').replaceChildren();$('Birds').replaceChildren()}
    function renderBirds(o){const b=getContext(),list=$('Birds');list.replaceChildren();$('BirdSection').hidden=o.category!=='bird';if(o.category!=='bird')return;
      const search=$('BirdSearch').value.trim().toLowerCase();const eligible=(b.birds||[]).filter(r=>!r.payload?._fv_trashed_at).map(r=>({id:r.id,label:String(b.birdLabel(r))}));const valid=new Set(eligible.map(r=>r.id));for(const id of selectedBirds)if(!valid.has(id))selectedBirds.delete(id);
      for(const r of eligible.filter(r=>r.label.toLowerCase().includes(search))){const label=el('label',''),check=el('input','');check.type='checkbox';check.checked=selectedBirds.has(r.id);check.disabled=busy;check.onchange=()=>{if(check.checked){if(selectedBirds.size>=Math.min(o.quantity,500)){check.checked=false;say('Selected birds cannot exceed quantity or 500.',true);return}selectedBirds.add(r.id)}else selectedBirds.delete(r.id);$('BirdCount').textContent=selectedBirds.size+' registered bird(s) selected'};label.append(check,el('span',r.label));list.append(label)}
      if(!list.childElementCount)list.append(el('p','No matching active registered birds.'));$('BirdCount').textContent=selectedBirds.size+' registered bird(s) selected';
    }
    function detail(o){if(!o){closeDetail();return}$('Detail').hidden=false;$('DetailTitle').textContent=o.description+' · '+(customers.find(c=>c.id===o.customer_id)?.name||'Customer');$('DetailBalance').textContent='Order '+money(o.total_cents)+' · Net received '+money(o.net)+(o.status==='voided'?' · Refund still due '+money(o.net):' · Remaining '+money(o.total_cents-o.net))+' · '+o.status;
      const history=$('History');history.replaceChildren();for(const p of [...o.events].sort((a,b)=>String(b.payment_date).localeCompare(String(a.payment_date))||String(b.created_at).localeCompare(String(a.created_at))))history.append(el('p',p.payment_date+' · '+(p.kind==='refund'?'Refund':'Payment')+' · '+money(Number(p.amount_cents))+' · '+p.method+(p.notes?' · '+p.notes:'')));if(!o.events.length)history.append(el('p','No payments logged.'));
      const pickupKey=o.id+'|'+o.updated_at;
      $('RescheduleForm').hidden=!OPEN.has(o.status);
      if(pickupEditKey!==pickupKey){pickupEditKey=pickupKey;$('RescheduleDate').value=o.pickup_date||'';}
      $('CurrentPickup').textContent=o.pickup_date?'Current pickup: '+o.pickup_date:'Pickup date: TBD';
      for(const id of ['RescheduleDate','RescheduleSave','RescheduleClear'])$(id).disabled=busy||!ready||!!pending||!OPEN.has(o.status)||!o.updated_at;
      $('PaymentForm').hidden=!(OPEN.has(o.status)||o.status==='voided'&&o.net>0);
      const canPay=OPEN.has(o.status)&&o.net<o.total_cents, canRefund=(OPEN.has(o.status)||o.status==='voided')&&o.net>0;
      $('Kind').options[0].disabled=!canPay;$('Kind').options[1].disabled=!canRefund;if($('Kind').selectedOptions[0]?.disabled)$('Kind').value=canPay?'payment':'refund';
      $('SavePayment').disabled=busy||(!canPay&&!canRefund);$('PaymentDate').value||=localDay();
      $('CompleteForm').hidden=!(OPEN.has(o.status)&&o.net===o.total_cents);$('Complete').disabled=busy||!ready;$('SaleDate').value||=localDay();
      if(!$('CompleteForm').hidden)renderBirds(o);
    }
    function displayOrder(id){if(selected!==id){closeDetail();selected=id;}$('PaymentDate').value||=localDay();$('SaleDate').value||=localDay();render();$('Detail').scrollIntoView?.({block:'start',behavior:'smooth'})}
    function render(){
      for(const id of ['Open','Ready','Held','Due','Refund'])$(id).textContent='—';if(data){$('Open').textContent=data.open;$('Ready').textContent=data.ready;for(const [id,k] of [['Held','held'],['Due','due'],['Refund','refund']])$(id).textContent=money(data[k])}
      for(const id of ['CustomerSave','Create','Quote','Refresh','CustomerCancel','Customer','Catalog'])$(id).disabled=busy||(!ready&&id!=='Refresh');$('Refresh').disabled=busy;
      const sorted=[...customers].sort((a,b)=>a.name.localeCompare(b.name));options($('Customer'),sorted.filter(x=>!x.archived),'Choose customer',x=>x.name);options($('Catalog'),catalog.filter(x=>!x.archived),'Custom reservation',x=>x.name+' · '+money(Number(x.price_cents))+' / '+x.pack_label);
      const list=$('Customers');list.replaceChildren();const search=$('Search').value.trim().toLowerCase();
      for(const c of sorted.filter(x=>($('Archived').checked||!x.archived)&&[x.name,x.email,x.phone].join(' ').toLowerCase().includes(search))){
        const card=el('div','');card.className='fv532-row';card.append(el('h4',c.name+(c.archived?' · Archived':'')));if(c.phone||c.email)card.append(el('p',[c.phone,c.email].filter(Boolean).join(' · ')));if(c.notes)card.append(el('p',c.notes));const actions=el('div','');actions.className='fv532-actions';
        actions.append(btn('Edit',()=>{editing=c;$('Name').value=c.name;$('Phone').value=c.phone;$('Email').value=c.email;$('CustomerNotes').value=c.notes;$('CustomerSave').textContent='Save changes';$('CustomerCancel').hidden=false;$('Name').focus()}),btn(c.archived?'Restore':'Archive',()=>{if(c.archived||window.confirm('Archive customer? Existing reservations remain available.'))void saveCustomer(c,{archived:!c.archived})}));card.append(actions);list.append(card)
      }
      if(ready&&!list.childElementCount)list.append(el('p','No matching customers.'));
      const orders=$('Orders');orders.replaceChildren();const f=$('Filter').value;
      for(const o of [...(data?.orders||[])].filter(o=>f==='all'||(f==='open'?OPEN.has(o.status):o.status===f)).sort((a,b)=>String(a.pickup_date||'9999').localeCompare(String(b.pickup_date||'9999'))||String(b.created_at).localeCompare(String(a.created_at)))){
        const card=el('div','');card.className='fv532-row';card.append(el('h4',o.description+' · '+o.quantity+' · '+o.status),el('p',(customers.find(c=>c.id===o.customer_id)?.name||'Customer')+' · '+(o.pickup_date?'Pickup '+o.pickup_date:'No pickup date')),el('p',money(o.total_cents)+' agreed · '+money(o.net)+' net received'+(o.status==='voided'?' · '+money(o.net)+' refund due':' · '+money(o.total_cents-o.net)+' balance')));if(o.notes)card.append(el('p',o.notes));const a=el('div','');a.className='fv532-actions';a.append(btn('View / manage',()=>displayOrder(o.id)));
        if(OPEN.has(o.status)){a.append(btn(o.status==='ready'?'Back to reserved':'Mark ready',()=>void action(o.id,o.status==='ready'?'reserved':'ready',{})));a.append(btn('Cancel reservation',()=>{if(o.net){say('Refund the money received before cancelling.',true);displayOrder(o.id);return}if(window.confirm('Cancel this reservation?'))void action(o.id,'cancelled',{})}))}
        card.append(a);orders.append(card);
      }
      if(ready&&!orders.childElementCount)orders.append(el('p','No matching reservations.'));
      if(selected)detail(data?.orders.find(o=>o.id===selected));
    }
    async function page(b,table){const rows=[];for(let offset=0;offset<=10000;offset+=500){const {data,error}=await b.api.from(table).select('*').eq('farm_id',b.ctx.farm_id).order('id',{ascending:true}).range(offset,offset+499);if(error)throw error;if(!current(b))throw Error('Farm session changed.');if(!Array.isArray(data))throw Error('Unexpected server response.');rows.push(...data);if(rows.length>10000)throw Error('Record limit exceeded. Contact support.');if(data.length<500)return rows}throw Error('Record limit exceeded.')}
    async function refresh(){const b=getContext();if(!current(b))return false;const gen=++generation;ready=false;render();say('Loading customers and reservations…');try{const [c,o,p,cat]=await Promise.all(['fv_sales_customers','fv_sales_reservations','fv_sales_payment_events','fv_sales_catalog'].map(t=>page(b,t)));if(!current(b)||gen!==generation)return false;const d=summarize(o,p);customers=c;catalog=cat;data=d;ready=true;render();say('Customers and reservations up to date.');return true}catch(e){if(current(b)&&gen===generation){customers=[];catalog=[];data=null;ready=false;closeDetail();render();say('Reservations unavailable. Refresh or contact support; the database setup may not be installed.',true)}return false}}
    function sync(){const b=getContext(),key=scope(b);if(identity===key&&client===b?.api){root.hidden=!key;return}identity=key;client=b?.api;generation++;ready=false;busy=false;customers=[];catalog=[];data=null;pending=null;$('Resolve').hidden=true;clearCustomer();closeDetail();$('OrderForm').reset();$('Filter').value='open';$('Search').value='';$('Archived').checked=false;say('');root.hidden=!key;render();if(key)void refresh()}
    async function saveCustomer(row,values){const b=getContext();if(!current(b)||busy||!ready)return;busy=true;render();try{let q=b.api.from('fv_sales_customers');q=row?q.update(values).eq('farm_id',b.ctx.farm_id).eq('id',row.id).eq('updated_at',row.updated_at):q.insert({...values,farm_id:b.ctx.farm_id});const {data,error}=await q.select('id').maybeSingle();if(error)throw error;if(!data)throw Error('Customer changed. Refresh and try again.');if(!current(b))return;clearCustomer();if(await refresh()&&current(b))say('Customer saved.')}catch(e){if(current(b))say('Customer could not be saved: '+(e.message||'Refresh and try again.'),true)}finally{if(current(b)){busy=false;render()}}}
    async function action(id,kind,payload,after){const b=getContext();if(!current(b)||busy||!ready)return;if(pending&&!['create','payment','refund'].includes(kind)){say('Review the unconfirmed transaction before changing this reservation.',true);return}busy=true;render();try{const {error}=await b.api.rpc('fv532_order_action',{p_farm:b.ctx.farm_id,p_action:kind,p_order:id,p_data:payload});if(error)throw error;if(!current(b))return;pending=null;$('Resolve').hidden=true;after?.();const ok=await refresh();if(!current(b))return;if(kind==='complete'&&onComplete){try{await onComplete(b)}catch(e){if(current(b))say('Sale saved. Refresh flock and finance screens to see the change.',true);return}}if(ok&&current(b))say(kind==='complete'?'Pickup completed. One actual sale recorded.':'Reservation updated.')}catch(e){if(current(b))say('Not confirmed: '+(e.message||'Check your connection.')+' Refresh and review the saved record before retrying.',true)}finally{if(current(b)){busy=false;render()}}}
    function request(kind,id,values){const signature=JSON.stringify([kind,id,values]);if(pending&&pending.signature!==signature)throw Error('A previous payment or reservation is unconfirmed. Refresh and review it before entering a different transaction.');if(!pending){pending={signature,id:crypto.randomUUID()};$('Resolve').hidden=true;}return pending.id}
    $('Refresh').onclick=()=>{if(!busy){void refresh().then(ok=>{if(ok&&pending){say('Refreshed. Review the reservation list and payment history. Retrying the same unconfirmed request cannot duplicate it.');$('Resolve').hidden=false;}})}};
    $('Resolve').onclick=()=>{if(ready&&!busy&&pending&&window.confirm('Have you checked the refreshed reservation and payment history? Clear the unconfirmed request only if you have verified its outcome. This does not change any saved records.')){pending=null;$('Resolve').hidden=true;say('Unconfirmed request cleared. You can enter another transaction.')}};
    $('Search').oninput=render;$('Archived').onchange=render;$('Filter').onchange=render;$('CustomerCancel').onclick=clearCustomer;$('CloseDetail').onclick=closeDetail;
    $('CustomerForm').onsubmit=e=>{e.preventDefault();const name=$('Name').value.trim();if(!name)return say('Enter a customer name.',true);void saveCustomer(editing,{name,phone:$('Phone').value.trim(),email:$('Email').value.trim(),notes:$('CustomerNotes').value.trim()})};
    $('Quote').onclick=()=>{try{const q=quote(catalog.find(x=>x.id===$('Catalog').value),$('Packs').value);$('Description').value=q.description;$('Category').value=q.category;$('Quantity').value=q.quantity;$('Total').value=(q.total_cents/100).toFixed(2);say('Catalog price filled. Review the agreed total before saving.')}catch(e){say(e.message,true)}};
    $('OrderForm').onsubmit=e=>{e.preventDefault();try{const values={customer_id:$('Customer').value,description:$('Description').value.trim(),category:$('Category').value,quantity:integer($('Quantity').value,1,100000),total_cents:cents($('Total').value),pickup_date:$('Pickup').value||null,notes:$('Notes').value.trim()};if(!customers.some(c=>c.id===values.customer_id&&!c.archived)||!values.description||!values.quantity||!values.total_cents||values.pickup_date&&!validDay(values.pickup_date))throw Error('Choose a customer and enter a valid description, quantity, total and pickup date.');const id=request('create',null,values);void action(id,'create',values,()=>{$('OrderForm').reset();selected=id})}catch(e){say(e.message,true)}};
    $('PaymentForm').onsubmit=e=>{e.preventDefault();try{const o=data?.orders.find(o=>o.id===selected),kind=$('Kind').value,amount=cents($('Amount').value),date=$('PaymentDate').value;if(!o||!amount||!validDay(date))throw Error('Enter a positive amount and valid date.');const v={amount_cents:amount,payment_date:date,method:$('Method').value,notes:$('PaymentNotes').value.trim()};v.request_id=request(kind,o.id,v);void action(o.id,kind,v,()=>{$('Amount').value='';$('PaymentNotes').value=''})}catch(e){say(e.message,true)}};
    async function changePickup(day){
      const o=data?.orders.find(o=>o.id===selected),b=getContext();
      if(!current(b)||busy||!ready||!o||!OPEN.has(o.status))return;
      if(pending){say('Review the unconfirmed transaction before rescheduling.',true);return;}
      if(!pickupDay(day)||(day===null&&!window.confirm('Set this order’s pickup date to TBD? The reservation and payments will remain unchanged.'))){if(!pickupDay(day))say('Choose a valid pickup date.',true);return;}
      busy=true;render();let msg='',err=false;
      try{msg=await reschedulePickup(()=>current(b)?getContext():null,o,day);}
      catch(e){msg='Pickup not confirmed: '+(e.message||'Refresh and review before retrying.');err=true;}
      finally{if(current(b)){const ok=await refresh();if(current(b)){busy=false;render();if(ok)say(msg,err);}}}
    }
    $('RescheduleForm').onsubmit=e=>{e.preventDefault();const day=$('RescheduleDate').value;if(!day)return say('Choose a date, or use Date TBD.',true);void changePickup(day)};
    $('RescheduleClear').onclick=()=>void changePickup(null);
    window.addEventListener('fv:pickup-rescheduled',()=>{const b=getContext();if(current(b)&&!busy)void refresh()});
    $('BirdSearch').oninput=()=>{const o=data?.orders.find(o=>o.id===selected);if(o)renderBirds(o)};
    $('CompleteForm').onsubmit=e=>{e.preventDefault();const o=data?.orders.find(o=>o.id===selected);if(!o||!OPEN.has(o.status)||o.net!==o.total_cents||!validDay($('SaleDate').value))return say('Full payment and actual pickup date are required.',true);const ids=[...selectedBirds];if(window.confirm('Complete actual pickup for '+money(o.total_cents)+'? '+ids.length+' registered bird(s) will move to Sold. No second payment will be created.'))void action(o.id,'complete',{sale_date:$('SaleDate').value,bird_ids:ids},()=>{selectedBirds.clear()})};
    sync();return {sync,refresh:()=>{if(!busy)void refresh()}};
  }
  if(typeof module!=='undefined'&&module.exports)module.exports={cents,validDay,quote,summarize,scope,pickupDay,reschedulePickup};
  if(typeof window!=='undefined'){window.fvInitReservations=init;window.fv542bPickup=Object.freeze({reschedulePickup,pickupDay});}
})();
