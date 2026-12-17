'use strict';
(()=>{
const date=n=>{const d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const today=date(0),farm='fixture-a',farmB='fixture-b';
const row=(id,payload,record_type='hatch',farm_id=farm)=>({id,farm_id,record_type,payload,created_at:'2026-01-01T00:00:00Z'});
const rows=[row('open',{fv_chore_definition:true,title:'Fixture feed flock',start_date:today,frequency:'daily'}),row('closed',{fv_chore_definition:true,title:'Fixture completed chore',start_date:today,frequency:'once'}),row('completion',{fv_chore_completion:true,chore_id:'closed',completed_date:today}),row('late',{fv_chore_definition:true,title:'Fixture overdue latch',start_date:date(-40),frequency:'once'}),row('incubator',{incubation_batch:true,name:'Fixture incubation',set_date:date(-21),days:21,lockdown_day:18}),row('foreign',{fv_chore_definition:true,title:'Fixture other farm',start_date:today,frequency:'once'},'hatch',farmB)];
const order=(id,status,pickup_date,description,farm_id=farm)=>({id,farm_id,status,pickup_date,description,quantity:2,updated_at:"2026-12-17T18:00:00Z"});
const orders=[order('a','ready',today,'Fixture private pickup'),order('b','reserved',null,'Fixture missing date'),order('c','completed',today,'Fixture paid and collected'),order('d','ready',today,'Fixture other pickup',farmB)];
const fixture={date,today,farm,farmB,calls:[],writes:[],user:'manager',manager:true,failPickup:false,activeFarm:farm,delay:false,navigated:'',failWrite:false,pickupWrites:0};
const wait=async()=>{if(fixture.delay)await new Promise(r=>setTimeout(r,150))};
const api={async rpc(name,args){await wait();if(name!=='fv542b_reschedule_pickup'||fixture.manager!==true||args.p_farm!==fixture.activeFarm)return {error:Error('Unexpected RPC')};const o=orders.find(x=>x.id===args.p_order&&x.farm_id===fixture.activeFarm);if(!o||!['ready','reserved'].includes(o.status))return {error:Error('Closed order')};if(o.pickup_date===args.p_pickup_date)return {data:{id:o.id,status:o.status,pickup_date:o.pickup_date,updated_at:o.updated_at,changed:false}};if(o.updated_at!==args.p_expected_updated_at)return {error:Error('Reservation changed. Refresh.')};o.pickup_date=args.p_pickup_date;o.updated_at=new Date().toISOString();fixture.pickupWrites++;return {data:{id:o.id,status:o.status,pickup_date:o.pickup_date,updated_at:o.updated_at,changed:true}}},auth:{async getUser(){await wait();return {data:{user:{id:fixture.user}}}}},from(table){fixture.calls.push({table,user:fixture.user,farm:fixture.activeFarm});let data=(table==='farm_records'?rows:orders).slice(),fields='',write=null;
const project=r=>Object.fromEntries(fields.split(',').map(k=>[k,structuredClone(r[k])]));
const q={select(s){fields=s;return q},eq(k,v){data=data.filter(r=>k==='payload'?JSON.stringify(r[k])===v:r[k]===v);return q},in(k,values){data=data.filter(r=>values.includes(r[k]));return q},contains(k,v){data=data.filter(r=>Object.entries(v).every(([key,val])=>r[k]?.[key]===val));return q},order(){data.sort((a,b)=>a.id.localeCompare(b.id));return q},
async range(start,end){await wait();if(table==='fv_sales_reservations'&&fixture.failPickup)return {error:new Error('Fixture unavailable')};return {data:data.slice(start,end+1).map(project),error:null}},
async limit(max){await wait();return {data:data.slice(0,max).map(project),error:null}},
async maybeSingle(){await wait();if(data.length>1)return {data:null,error:Error('Multiple rows')};return {data:data.length?project(data[0]):null,error:null}},
insert(r){write=r;return q},async single(){await wait();if(!write||table!=='farm_records'||fixture.manager!==true||write.farm_id!==fixture.activeFarm||write.created_by!==fixture.user)return {error:Error('Unexpected write')};
if(fixture.failWrite)return {error:Error('Fixture save rejected')};
if(rows.some(r=>r.id===write.id))return {error:{code:'23505',message:'Duplicate ID'}};
rows.push({...structuredClone(write),created_at:new Date().toISOString()});fixture.writes.push(structuredClone(write));return {data:{id:write.id},error:null}}};return q}};
window.__fvBreedingResultsBridge=()=>fixture.user?{api,ctx:{farm_id:fixture.activeFarm},me:{id:fixture.user},manager:fixture.manager}:null;
window.fv46Navigate=id=>{fixture.navigated=id};
window.confirm=()=>true;
window.fixture=fixture;
})();
