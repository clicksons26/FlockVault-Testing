'use strict';
const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const {TABLES,canonical,makeBackup,verify,compare,integrity,scope,init}=require('../backup-center.js');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const farm=id(1),project='https://testproject.supabase.co',day='2026-12-17T18:00:00Z';
const row=(n,props={})=>({id:id(n),farm_id:farm,...props});
function fixture(){return {farm_id:farm,snapshot_at:day,tables:{
 farm_records:[row(10,{record_type:'bird',payload:{status:'sold'}}),row(11,{record_type:'sale',payload:{fv_reservation_id:id(30),sales_vault:true,is_test:false,amount_cents:5000,quantity:1,sale_type:'single',bird_record_ids:[id(10)]}})],
 fv_sales_catalog:[row(20,{name:'Marans',category:'bird',pack_qty:1,pack_label:'each',price_cents:5000})],
 fv_sales_customers:[row(21,{name:'Private customer',email:'private@example.invalid'})],
 fv_sales_reservations:[row(30,{customer_id:id(21),description:'Marans',category:'bird',quantity:1,total_cents:5000,status:'completed',sale_record_id:id(11)})],
 fv_sales_payment_events:[row(40,{reservation_id:id(30),kind:'payment',amount_cents:2000}),row(41,{reservation_id:id(30),kind:'payment',amount_cents:3000})]
}}}
(async()=>{
 const input=fixture(),{backup,issues}=await makeBackup(input,project,webcrypto);
 assert.deepEqual(issues,[]);const verified=await verify(backup,webcrypto);assert.equal(verified.verified,true);assert.equal(verified.counts.farm_records,2);assert.equal(verified.counts.fv_sales_payment_events,2);
 assert.equal(canonical({z:1,a:{y:2,x:3}}),canonical({a:{x:3,y:2},z:1}));
 const altered=structuredClone(backup);altered.tables.fv_sales_customers[0].name='Changed';await assert.rejects(verify(altered,webcrypto),/Checksum mismatch/);
 const badCount=structuredClone(backup);badCount.counts.farm_records=3;await assert.rejects(verify(badCount,webcrypto),/counts/);
 const badFarm=fixture();badFarm.tables.fv_sales_customers[0].farm_id=id(2);await assert.rejects(makeBackup(badFarm,project,webcrypto),/cross-farm/);
 const duplicate=fixture();duplicate.tables.fv_sales_catalog.push(duplicate.tables.fv_sales_catalog[0]);await assert.rejects(makeBackup(duplicate,project,webcrypto),/duplicate/);
 const missingTable=fixture();delete missingTable.tables.fv_sales_payment_events;await assert.rejects(makeBackup(missingTable,project,webcrypto),/tables/);
 const missing=fixture();missing.tables.fv_sales_customers=[];missing.tables.fv_sales_payment_events.pop();missing.tables.farm_records.pop();
 const incomplete=await makeBackup(missing,project,webcrypto);assert.ok(incomplete.issues.some(i=>i.code==='missing_customer'));assert.ok(incomplete.issues.some(i=>i.code==='linked_sale_mismatch'));assert.ok(incomplete.issues.some(i=>i.code==='invalid_payment_balance'));assert.ok((await verify(incomplete.backup,webcrypto)).issues.length>0);
 const current=fixture();current.tables.fv_sales_customers[0].name='Newer name';current.tables.fv_sales_catalog=[];current.tables.farm_records.push(row(12,{record_type:'egg',payload:{count:4}}));
 const r=compare(backup,current,project);assert.deepEqual(r.tables.fv_sales_customers.changed,[id(21)]);assert.deepEqual(r.tables.fv_sales_catalog.missing,[id(20)]);assert.deepEqual(r.tables.farm_records.current_only,[id(12)]);assert.equal(r.tables.fv_sales_payment_events.identical,2);assert.equal(JSON.stringify(r).includes('private@example.invalid'),false);
 assert.throws(()=>compare(backup,current,'https://wrong.supabase.co'),/current farm and project/);assert.throws(()=>compare(backup,{...current,farm_id:id(2)},project),/current farm and project/);
 const voided=fixture();voided.tables.fv_sales_reservations[0].status='voided';voided.tables.farm_records[1].payload.voided=true;voided.tables.fv_sales_payment_events.push(row(42,{reservation_id:id(30),kind:'refund',amount_cents:5000}));assert.deepEqual(integrity(voided),[]);
 const voidMismatch=fixture();voidMismatch.tables.fv_sales_reservations[0].status='voided';assert.ok(integrity(voidMismatch).some(i=>i.code==='linked_sale_mismatch'));
 const forged=fixture();forged.tables.farm_records.push(row(13,{record_type:'sale',payload:forged.tables.farm_records[1].payload}));assert.ok(integrity(forged).some(i=>i.code==='duplicate_linked_sale'));
 const legacy={format:'flockvault-farm-records-export',version:1,farm_id:farm,record_count:2,records:input.tables.farm_records};assert.equal((await verify(legacy,webcrypto)).verified,false);
 for(const t of TABLES)assert.equal(compare(backup,input,project).tables[t].identical,input.tables[t].length);
 assert.equal(scope({api:{},ctx:{farm_id:farm},me:{id:id(70)},manager:false,projectUrl:project}),'');assert.ok(scope({api:{},ctx:{farm_id:farm},me:{id:id(70)},manager:true,projectUrl:project}));
 // Mock DOM: file verification, account scope, read-only RPC, stale-response rejection.
 if(!globalThis.crypto)Object.defineProperty(globalThis,"crypto",{value:webcrypto});
 class Element{
  constructor(tag){this.tag=tag;this.children=[];this.value='';this.files=[];this.textContent='';this.disabled=false;this.hidden=false}
  append(c){this.children.push(c)}
  replaceChildren(){this.children=[]}
  click(){if(this.tag==='a')downloads.push(this.download)}
  remove(){}
 }
 const downloads=[],nodes=new Map(),doc={getElementById(x){if(!nodes.has(x))nodes.set(x,new Element(x));return nodes.get(x)},createElement(t){return new Element(t)},body:new Element('body')};
 let resolveRpc,hold=false,calls=[];
 const api={rpc:async(name,args)=>{calls.push({name,args});if(hold)return new Promise(r=>resolveRpc=r);return {data:fixture(),error:null}}};
 let ctx={api,ctx:{farm_id:farm},me:{id:id(70)},manager:true,projectUrl:project};
 const ui=init(()=>ctx,doc),get=x=>doc.getElementById(x);
 await get('fv533Export').onclick();assert.equal(downloads.length,1);assert.equal(calls[0].name,'fv533_backup_snapshot');
 const raw=JSON.stringify(backup);get('fvVerifyFile').files=[{size:raw.length,text:async()=>raw}];await get('fvVerifyFile').onchange();assert.equal(get('fv533Compare').disabled,false);await get('fv533Compare').onclick();assert.ok(get('fv533ReviewStatus').textContent.includes('No records changed'));assert.equal(get('fv533ReviewExport').disabled,false);
 hold=true;const old=get('fv533Export').onclick();ctx={...ctx,ctx:{farm_id:id(2)}};ui.sync();resolveRpc({data:fixture(),error:null});await old;assert.equal(downloads.length,1);assert.equal(get('fv533Compare').disabled,true);assert.equal(get('fv533ReviewExport').disabled,true);assert.equal(get('fvVerifyDetails').textContent,'');
 ctx={...ctx,manager:false};ui.sync();assert.equal(get('fv533OwnerBackup').hidden,true);
 console.log('PASS: v2 checksums, counts, all five tables, legacy backup, private review, linked financial/deposit consistency, cross-farm isolation, mock export and stale account protection.');
})().catch(e=>{console.error(e);process.exitCode=1});
