'use strict';
// Browser UI test with a deterministic, synthetic API. Database semantics are
// independently checked against PostgreSQL by the SQL integration suite.
(async()=>{
 const $=id=>document.getElementById(id),result=$('qa-result'),assert=(ok,msg)=>{if(!ok)throw Error(msg)},equal=(a,b,msg)=>assert(a===b,msg+': got '+a+', expected '+b),pause=()=>new Promise(r=>setTimeout(r,0));
 const wait=async(fn,msg)=>{for(let i=0;i<120;i++){if(fn())return;await pause()}throw Error('Timed out: '+msg)};
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),farm=id(1),other=id(2),user=id(11),project='https://synthetic-qa.supabase.co';
 let seq=100;const now=()=>new Date().toISOString(),row=(n,f,fields)=>({id:id(n),farm_id:f,created_at:now(),updated_at:now(),...fields});
 const db={farm_records:[row(30,farm,{record_type:'bird',payload:{name:'Synthetic Marans',status:'active',pen:'QA Pen'}}),row(31,other,{record_type:'bird',payload:{name:'Other farm bird',status:'active'}})],fv_sales_catalog:[row(20,other,{name:'Private other farm product',category:'eggs',pack_qty:12,pack_label:'dozen',price_cents:1234,archived:false,notes:''})],fv_sales_customers:[row(21,other,{name:'Private other farm customer',archived:false,email:'other@example.invalid',phone:'',notes:''})],fv_sales_reservations:[],fv_sales_payment_events:[]};
 const calls=[];let loseNextPayment=false;
 function client(currentFarm){
  return {supabaseUrl:project,auth:{async getUser(){return {data:{user:{id:session.me.id}}}}},
   from(table){let op='select',filters=[],payload=null,range=null,single=false;
    const q={select(){return q},eq(k,v){filters.push([k,v]);return q},order(){return q},range(a,b){range=[a,b];return q},insert(v){op='insert';payload=v;return q},update(v){op='update';payload=v;return q},maybeSingle(){single=true;return q},then(resolve,reject){return Promise.resolve().then(()=>{
     assert(Object.hasOwn(db,table),'Unknown table');calls.push({table,op,farm:currentFarm});
     const rows=db[table].filter(r=>r.farm_id===currentFarm&&filters.every(([k,v])=>r[k]===v));
     if(op==='insert'){assert(payload.farm_id===currentFarm,'Cross farm write');assert(['fv_sales_catalog','fv_sales_customers'].includes(table),'Unexpected write');const r=row(++seq,currentFarm,{archived:false,...payload});db[table].push(r);return {data:structuredClone(r),error:null}}
     if(op==='update'){assert(rows.length===1,'Missing update record');Object.assign(rows[0],payload,{updated_at:now()});return {data:structuredClone(rows[0]),error:null}}
     return {data:structuredClone(single?rows[0]||null:range?rows.slice(range[0],range[1]+1):rows),error:null};
    }).then(resolve,reject)}};return q;
   },
   async rpc(name,args){
    calls.push({rpc:name,args:structuredClone(args)});
    assert(args.p_farm===currentFarm,'Cross farm RPC');
    if(name==='fv533_backup_snapshot')return {data:{farm_id:currentFarm,snapshot_at:now(),tables:Object.fromEntries(Object.entries(db).map(([t,rs])=>[t,structuredClone(rs.filter(r=>r.farm_id===currentFarm))]))},error:null};
    if(name==='flockvault_void_sale'){
     const s=db.farm_records.find(r=>r.id===args.p_sale_id&&r.farm_id===currentFarm);s.payload.voided=true;
     db.fv_sales_reservations.find(o=>o.sale_record_id===s.id).status='voided';
     for(const b of db.farm_records.filter(r=>s.payload.bird_record_ids.includes(r.id)))Object.assign(b.payload,{status:'active',sold:false,pen:b.payload.sale_history.at(-1).previous_pen});
     return {data:s.id,error:null};
    }
    if(name==='fv542b_reschedule_pickup'){
     const o=db.fv_sales_reservations.find(r=>r.id===args.p_order&&r.farm_id===currentFarm);assert(o&&['reserved','ready'].includes(o.status),'Closed pickup');
     if(o.pickup_date===args.p_pickup_date)return {data:{id:o.id,status:o.status,pickup_date:o.pickup_date,updated_at:o.updated_at,changed:false}};
     if(o.updated_at!==args.p_expected_updated_at)return {error:{message:'Reservation changed. Refresh.'}};
     o.pickup_date=args.p_pickup_date;o.updated_at=now();return {data:{id:o.id,status:o.status,pickup_date:o.pickup_date,updated_at:o.updated_at,changed:true}};
    }
    assert(name==='fv532_order_action','Unexpected RPC');
    const k=args.p_action,p=args.p_data,i=args.p_order,o=db.fv_sales_reservations.find(r=>r.id===i&&r.farm_id===currentFarm);
    if(k==='create'){if(!o)db.fv_sales_reservations.push(row(++seq,currentFarm,{...p,id:i,status:'reserved',sale_record_id:null}));return {data:{id:i},error:null}}
    assert(o,'Order missing');
    const events=db.fv_sales_payment_events.filter(x=>x.reservation_id===i),net=events.reduce((n,x)=>n+(x.kind==='payment'?x.amount_cents:-x.amount_cents),0);
    if(k==='payment'||k==='refund'){
     if(!events.some(x=>x.id===p.request_id)){if(net+(k==='payment'?p.amount_cents:-p.amount_cents)>o.total_cents||net+(k==='payment'?p.amount_cents:-p.amount_cents)<0)return {data:null,error:{message:'Payment outside balance'}};
     db.fv_sales_payment_events.push(row(++seq,currentFarm,{id:p.request_id,reservation_id:i,kind:k,...p}));}
     if(loseNextPayment){loseNextPayment=false;return {data:null,error:{message:'Synthetic lost response after commit'}}}
    }else if(k==='complete'){
     assert(net===o.total_cents,'Unpaid completion attempted');
     if(o.status!=='completed'){const s=row(++seq,currentFarm,{record_type:'sale',payload:{fv_reservation_id:o.id,sales_vault:true,is_test:false,description:o.description,amount_cents:o.total_cents,quantity:o.quantity,sale_date:p.sale_date,sale_type:o.quantity===1?'single':'group',bird_record_ids:p.bird_ids}});
      db.farm_records.push(s);
      for(const bird of db.farm_records.filter(r=>p.bird_ids.includes(r.id))){bird.payload.sale_history=[{sale_record_id:s.id,previous_pen:bird.payload.pen}];Object.assign(bird.payload,{status:'sold',sold:true,pen:null})}
      o.status='completed';o.sale_record_id=s.id;
     }
    }else o.status=k;
    return {data:{id:o.id,status:o.status,sale_record_id:o.sale_record_id},error:null};
   }
  };
 }
 const downloadBlobs=[],createURL=URL.createObjectURL.bind(URL);
 URL.createObjectURL=b=>{downloadBlobs.push(b);return createURL(b)};
 document.addEventListener('click',e=>{if(e.target.closest('a[download]'))e.preventDefault()});
 window.confirm=()=>true;
 let session={api:client(farm),ctx:{farm_id:farm},me:{id:user},manager:true};
 function context(){return {...session,projectUrl:project,birds:db.farm_records.filter(r=>r.farm_id===session.ctx?.farm_id&&r.record_type==='bird'&&r.payload.status==='active'),birdLabel:r=>r.payload.name}}
 const sales=window.fvInitSalesCenter(context);
 const reservations=window.fvInitReservations(context,async()=>sales.refreshSales());
 const backup=window.fvInitBackupCenter(context);
 const set=(node,value)=>{const e=$(node);e.value=String(value);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))};
 const submit=node=>$(node).dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
 const click=node=>{assert(!$(node).disabled,node+' disabled');$(node).click()};
 const action=(root,label)=>{const e=[...$(root).querySelectorAll('button')].find(x=>x.textContent===label);assert(e&&!e.disabled,'Missing enabled '+label);e.click()};
 try{
  await wait(()=>!$('fv53Save').disabled&&!$('fv532CustomerSave').disabled,'initial modules');
  set('fv53Month','2026-12');
  set('fv53Name','Synthetic Marans');set('fv53Category','bird');set('fv53PackQty','1');set('fv53PackLabel','each');set('fv53Price','40.00');submit('fv53CatalogForm');
  await wait(()=>db.fv_sales_catalog.some(r=>r.farm_id===farm)&&!$('fv53Save').disabled,'catalog saved');const product=db.fv_sales_catalog.find(r=>r.farm_id===farm);
  click('fv532Refresh');await wait(()=>$('fv532Catalog').querySelector('option[value="'+product.id+'"]'),'catalog shared');
  set('fv532Name','Synthetic Customer');set('fv532Email','customer@example.invalid');submit('fv532CustomerForm');
  await wait(()=>db.fv_sales_customers.some(r=>r.farm_id===farm)&&!$('fv532CustomerSave').disabled,'customer saved');const customer=db.fv_sales_customers.find(r=>r.farm_id===farm);
  assert(!$('fv532Customers').textContent.includes('Private other farm'),'Other farm customer displayed');
  set('fv532Customer',customer.id);set('fv532Catalog',product.id);set('fv532Packs','1');click('fv532Quote');equal($('fv532Total').value,'40.00','Catalog price');submit('fv532OrderForm');
  await wait(()=>db.fv_sales_reservations.length===1&&!$('fv532Create').disabled,'reservation created');
  const order=db.fv_sales_reservations[0];equal($('fv532Due').textContent,'$40.00','Initial balance');equal($('fv53Income').textContent,'$0.00','No sale revenue');
  action('fv532Orders','View / manage');set('fv532Amount','10.00');set('fv532PaymentDate','2026-12-17');
  loseNextPayment=true;submit('fv532PaymentForm');
  await wait(()=>$('fv532Status').textContent.includes('Not confirmed')&&!$('fv532Refresh').disabled,'network failure received');
  // Same request and same id: retry after ambiguous response.
  submit('fv532PaymentForm');await wait(()=>!$('fv532Create').disabled&&$('fv532Held').textContent==='$10.00','deposit retry');
  equal(db.fv_sales_payment_events.length,1,'No duplicated deposit');equal($('fv532Due').textContent,'$30.00','Remaining balance');assert($('fv532CompleteForm').hidden,'Partial payment allows pickup');equal(db.farm_records[0].payload.status,'active','Deposit changed inventory');equal($('fv53Income').textContent,'$0.00','Deposit counted as sale');
  assert(!$('fv532RescheduleForm').hidden,'Reservation date editor missing');
  set('fv532RescheduleDate','2026-12-23');submit('fv532RescheduleForm');
  await wait(()=>order.pickup_date==='2026-12-23'&&!$('fv532RescheduleSave').disabled&&$('fv532Status').textContent.includes('rescheduled'),'sales reschedule saved');
  equal(db.fv_sales_payment_events.length,1,'Reschedule created payment');equal($('fv532Due').textContent,'$30.00','Balance changed by reschedule');equal(db.farm_records[0].payload.status,'active','Reschedule changed inventory');
  click('fv532RescheduleClear');await wait(()=>order.pickup_date===null&&!$('fv532RescheduleSave').disabled&&$('fv532Status').textContent.includes('TBD'),'sales date TBD');
  action('fv532Orders','Mark ready');await wait(()=>order.status==='ready'&&!$('fv532Create').disabled,'ready status');
  set('fv532Amount','30.00');set('fv532PaymentDate','2026-12-17');submit('fv532PaymentForm');
  await wait(()=>$('fv532Due').textContent==='$0.00'&&!$('fv532Complete').disabled,'full payment');
  assert(!$('fv532CompleteForm').hidden,'Completion form hidden');
  const check=$('fv532Birds').querySelector('input');assert(check,'Active bird not selectable');check.click();equal($('fv532BirdCount').textContent,'1 registered bird(s) selected','Bird selection');
  set('fv532SaleDate','2026-12-17');submit('fv532CompleteForm');
  await wait(()=>order.status==='completed'&&$('fv53Income').textContent==='$40.00'&&!$('fv532Create').disabled,'sale completed and income refreshed');
  equal(db.farm_records[0].payload.status,'sold','Registered bird inventory');equal(db.farm_records.filter(r=>r.record_type==='sale').length,1,'One sale');assert($('fv532RescheduleForm').hidden,'Closed reservation has editor');
  await $('fv533Export').onclick();await wait(()=>downloadBlobs.length===1&&!$('fv533Export').disabled,'backup download');
  const fileBlob=downloadBlobs[0],f=new File([fileBlob],'fixture.json',{type:'application/json'}),transfer=new DataTransfer();transfer.items.add(f);$('fvVerifyFile').files=transfer.files;await $('fvVerifyFile').onchange(new Event('change'));
  await wait(()=>$('fvVerifyStatus').textContent.includes('checks passed'),'verified exported backup');
  await $('fv533Compare').onclick();await wait(()=>$('fv533ReviewStatus').textContent.includes('All backup rows match'),'local recovery compare');
  await session.api.rpc('flockvault_void_sale',{p_farm:farm,p_sale_id:order.sale_record_id});
  await sales.refreshSales();reservations.refresh();
  await wait(()=>$('fv532Refund').textContent==='$40.00'&&$('fv53Income').textContent==='$0.00','void reflected in balances');
  set('fv532Filter','voided');action('fv532Orders','View / manage');set('fv532Kind','refund');set('fv532Amount','40.00');set('fv532PaymentDate','2026-12-17');submit('fv532PaymentForm');
  await wait(()=>$('fv532Refund').textContent==='$0.00'&&!$('fv532Create').disabled,'full refund');
  equal(db.farm_records[0].payload.status,'active','Bird not restored');
  await $('fv533Compare').onclick();await wait(()=>$('fv533ReviewStatus').textContent.includes('Manual review required'),'post-void comparison detects changes');
  session={api:client(other),ctx:{farm_id:other},me:{id:id(12)},manager:true};sales.sync();reservations.sync();backup.sync();
  await wait(()=>!$('fv532CustomerSave').disabled,'other farm loaded');
  assert(!$('fv532Customers').textContent.includes('Synthetic Customer'),'Old customer leaked');
  assert($('fv533Compare').disabled&&$('fv533ReviewExport').disabled,'Old backup leaked');
  session={api:null,ctx:null,me:null,manager:false};sales.sync();reservations.sync();backup.sync();
  assert($('fv532').hidden&&$('fv53SalesCenter').hidden&&$('fv533OwnerBackup').hidden,'Manager screen visible after logout');
  assert(calls.every(x=>!x.rpc||['fv532_order_action','fv533_backup_snapshot','flockvault_void_sale','fv542b_reschedule_pickup'].includes(x.rpc)),'Unexpected API request');
  result.textContent='PASS: real DOM catalog, customer, reservation, idempotent lost deposit response, date-only rescheduling/TBD, final payment, bird pickup, gross income, download/checksum/recovery review, void/refund, account isolation.';
  document.body.dataset.qaResult='pass';
 }catch(e){result.textContent='FAIL: '+(e.stack||e);document.body.dataset.qaResult='fail'}
})().catch(e=>{document.body.dataset.qaResult='fail';document.getElementById('qa-result').textContent='FAIL: '+(e.stack||e)});
