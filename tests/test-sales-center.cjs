const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const path=require('node:path'),source=fs.readFileSync(path.join(__dirname,'..','sales-center.js'),'utf8');
const {validateItem,quote,summarize,cents}=require('../sales-center.js');
const egg={id:'egg',name:'Silkie hatching eggs',category:'eggs',pack_qty:12,pack_label:'dozen',price_cents:2500,notes:'',archived:false,updated_at:'t1',farm_id:'farm-a'};
const bird={id:'bird',name:'Copper Marans chicks',category:'bird',pack_qty:1,pack_label:'each',price_cents:'800',notes:'',archived:false,updated_at:'t1',farm_id:'farm-b'};
assert.deepEqual(validateItem({name:' Silkie eggs ',category:'eggs',pack_qty:'12',pack_label:'dozen',price:'25.01',notes:' '}),{name:'Silkie eggs',category:'eggs',pack_qty:12,pack_label:'dozen',price_cents:2501,notes:''});
assert.throws(()=>validateItem({name:'eggs',category:'eggs',pack_qty:'12.5',pack_label:'dozen',price:'25'}));
assert.throws(()=>validateItem({name:'eggs',category:'eggs',pack_qty:'12',pack_label:'dozen',price:'25.001'}));
assert.equal(cents('1,2',true),null);assert.equal(cents('$1,250.05',true),125005);
assert.deepEqual(quote(egg,'2'),{quantity:24,amount_cents:5000,sale_type:'eggs',description:'Silkie hatching eggs',pack_count:2});
assert.equal(quote(bird,1).sale_type,'single');assert.equal(quote(bird,10).sale_type,'group');assert.throws(()=>quote({...egg,archived:true},1));assert.throws(()=>quote(egg,100000));assert.throws(()=>quote(egg,'2.1'));
const rec=p=>({payload:p});
const d={sale_date:'2026-12-17',sale_type:'group',quantity:10,amount_cents:8000};
const sum=summarize([rec(d),rec({sale_date:'2026-12-18',sale_type:'eggs',quantity:'24',total_amount:'$50.00'}),rec({...d,is_test:true}),rec({...d,is_test:'TRUE'}),rec({...d,voided:true}),rec({...d,is_voided:'true'}),rec({...d,_fv_trashed_at:'date'}),rec({...d,sale_date:'2026-11-30'}),rec({...d,sale_date:'2026-12-32'}),rec({...d,amount_cents:'bad',quantity:'abc'}),rec({date:'2026-12-07',amount:'1.25'})],'2026-12');
assert.deepEqual(sum,{amount_cents:13125,count:4,birds:10,eggs:24,invalidAmount:1,invalidDate:1,invalidQty:1,unclassified:1});
function node(tag='div',id=''){
 const n={tag,id,value:'',textContent:'',children:[],hidden:false,disabled:false,checked:false,selectedIndex:-1,selectedOptions:[],events:{},classList:{toggle(){}},append(...children){this.children.push(...children)},replaceChildren(...c){this.children=c;this.value=''},addEventListener(type,fn){this.events[type]=fn},focus(){},scrollIntoView(){},dispatchEvent(){},reset(){if(id==='fv53CatalogForm')for(const k of ['fv53Name','fv53Price','fv53Notes'])nodes[k].value=''}};
 return n;
}
const ids=[...source.matchAll(/\$\('([^']+)'\)/g)].map(m=>m[1]);const nodes=Object.fromEntries(ids.map(id=>[id,node('div',id)]));
for(const id of ['fv53SalesStatus','fv53CatalogStatus','fv53Quote','fv53Income','fv53Count','fv53BirdQty','fv53EggQty','sDescription','sBuyer','sNotes','sAmount','sBirdIds','sQuantity','sType','sDate'])if(!nodes[id])nodes[id]=node('div',id);
const calls=[],store={fv_sales_catalog:[{...egg},{...bird}],farm_records:[{id:'sale-a',farm_id:'farm-a',record_type:'sale',payload:d},{id:'sale-b',farm_id:'farm-b',record_type:'sale',payload:{...d,amount_cents:9999}}]};
let session=null, seq=0, blockFarm=null, releaseBlock;
function apiFor(currentFarm){
 return {from(table){
  let filters=[],action='read',payload=null,range=null,single=false;
  const q={select(){return q},eq(k,v){filters.push([k,v]);return q},order(){return q},range(a,b){range=[a,b];return q},insert(v){action='insert';payload=v;return q},update(v){action='update';payload=v;return q},maybeSingle(){single=true;return q},then(resolve,reject){return Promise.resolve().then(async()=>{
   calls.push({table,action,payload,filters:filters.slice()});
   assert(table==='fv_sales_catalog'||table==='farm_records');
   if(action==='read'&&blockFarm===currentFarm){blockFarm=null;await new Promise(r=>releaseBlock=r)}
   const rows=store[table].filter(row=>row.farm_id===currentFarm&&filters.every(([k,v])=>row[k]===v));
   if(action==='insert'){assert.equal(table,'fv_sales_catalog');assert.equal(payload.farm_id,currentFarm);const r={id:'new'+(++seq),...payload,archived:false,updated_at:'t'+seq};store[table].push(r);return {data:r,error:null}}
   if(action==='update'){assert.equal(table,'fv_sales_catalog');assert(filters.some(x=>x[0]==='updated_at'));if(rows.length!==1)return{data:null,error:null};Object.assign(rows[0],payload,{updated_at:'v'+(++seq)});return {data:rows[0],error:null}}
   return {data:range?rows.slice(range[0],range[1]+1):rows,error:null};
  }).then(resolve,reject)}};return q;
 }};
}
const doc={getElementById:id=>nodes[id],createElement:tag=>node(tag)};
const env={window:{confirm:()=>true},document:doc,Event:class{},Intl,Date,console};
vm.runInNewContext(source,env);
const app=env.window.fvInitSalesCenter(()=>session);
const tick=()=>new Promise(r=>setImmediate(r));
function sessionFor(farm,user){return {api:apiFor(farm),ctx:{farm_id:farm},me:{id:user},manager:true}}
function button(root,label){if(root.textContent===label&&root.tag==='button')return root;for(const c of root.children){const b=button(c,label);if(b)return b}}
(async()=>{
 assert.equal(nodes.fv53SalesCenter.hidden,true);
 session=sessionFor('farm-a','u-a');app.sync();await tick();await tick();
 nodes.fv53Month.value='2026-12';nodes.fv53Month.events.change();
 assert.equal(nodes.fv53Income.textContent,'$80.00');assert.equal(nodes.fv53Count.textContent,'1');
 assert(nodes.fv53QuoteItem.children.some(c=>c.value==='egg'));assert(!nodes.fv53QuoteItem.children.some(c=>c.value==='bird'));
 nodes.fv53QuoteItem.value='egg';nodes.fv53QuotePacks.value='2';nodes.fv53QuotePacks.events.input();
 assert.equal(nodes.fv53Fill.disabled,false);
 const before=calls.length;nodes.fv53Fill.onclick();assert.equal(calls.length,before);assert.equal(nodes.sQuantity.value,'24');assert.equal(nodes.sAmount.value,'50.00');assert.equal(nodes.sType.value,'eggs');
 nodes.fv53Name.value='Feeders';nodes.fv53Category.value='other';nodes.fv53PackQty.value='1';nodes.fv53PackLabel.value='each';nodes.fv53Price.value='10.25';nodes.fv53Notes.value='new';
 await nodes.fv53CatalogForm.events.submit({preventDefault(){}});assert(store.fv_sales_catalog.some(r=>r.name==='Feeders'&&r.price_cents===1025));assert(calls.find(c=>c.action==='insert'&&c.table==='fv_sales_catalog'));
 await button(nodes.fv53CatalogRows,'Archive').onclick();assert.equal(store.fv_sales_catalog.find(r=>r.name==='Feeders').archived,true);
 nodes.fv53ShowArchived.checked=true;nodes.fv53ShowArchived.events.change();await button(nodes.fv53CatalogRows,'Restore').onclick();assert.equal(store.fv_sales_catalog.find(r=>r.name==='Feeders').archived,false);
 // Race: a late farm-A sales response cannot display after switching to farm B.
 blockFarm='farm-a';const late=app.refreshSales();await tick();session=sessionFor('farm-b','u-b');app.sync();await tick();await tick();nodes.fv53Month.value='2026-12';nodes.fv53Month.events.change();assert.equal(nodes.fv53Income.textContent,'$99.99');assert.equal(nodes.sDescription.value,'');assert(!nodes.fv53QuoteItem.children.some(c=>c.value==='egg'));assert(nodes.fv53QuoteItem.children.some(c=>c.value==='bird'));
 releaseBlock();await late;assert.equal(nodes.fv53Income.textContent,'$99.99');
 session=null;app.sync();assert.equal(nodes.fv53SalesCenter.hidden,true);assert.equal(nodes.fv53Income.textContent,'—');assert.equal(nodes.fv53QuoteItem.children.length,1);
 assert(calls.filter(c=>c.action!=='read').every(c=>c.table==='fv_sales_catalog'));
 console.log('PASS: money/pack arithmetic, sales exclusions, catalog save/archive/restore, quote fills existing form without a sales write, farm scoping, stale-response rejection, and logout data clearing (mock database).');
})().catch(e=>{console.error(e);process.exit(1)});
