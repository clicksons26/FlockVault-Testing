'use strict';
(()=>{
const date=n=>{const d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const today=date(0),farm='fixture-a',farmB='fixture-b';
const row=(id,payload,record_type='chore',farm_id=farm)=>({id,farm_id,record_type,payload,created_at:'2026-01-01T00:00:00Z'});
const rows=[row('open',{fv_chore_definition:true,title:'Fixture feed flock',start_date:today,frequency:'daily'}),row('closed',{fv_chore_definition:true,title:'Fixture completed chore',start_date:today,frequency:'once'}),row('completion',{fv_chore_completion:true,chore_id:'closed',completed_date:today}),row('late',{fv_chore_definition:true,title:'Fixture overdue latch',start_date:date(-40),frequency:'once'}),row('incubator',{incubation_batch:true,name:'Fixture incubation',set_date:date(-21),days:21,lockdown_day:18},'hatch'),row('foreign',{fv_chore_definition:true,title:'Fixture other farm',start_date:today,frequency:'once'},'chore',farmB)];
const order=(id,status,pickup_date,description,farm_id=farm)=>({id,farm_id,status,pickup_date,description,quantity:2});
const orders=[order('a','ready',today,'Fixture private pickup'),order('b','reserved',null,'Fixture missing date'),order('c','completed',today,'Fixture paid and collected'),order('d','ready',today,'Fixture other pickup',farmB)];
const fixture={date,today,farm,farmB,calls:[],user:'manager',manager:true,failPickup:false,activeFarm:farm,delay:false,navigated:''};
const api={auth:{async getUser(){return {data:{user:{id:fixture.user}}}}},from(table){fixture.calls.push({table,user:fixture.user,farm:fixture.activeFarm});let data=(table==='farm_records'?rows:orders).slice(),fields='';
const q={select(s){fields=s;return q},eq(k,v){data=data.filter(r=>r[k]===v);return q},in(k,values){data=data.filter(r=>values.includes(r[k]));return q},order(){data.sort((a,b)=>a.id.localeCompare(b.id));return q},async range(start,end){const fail=table==='fv_sales_reservations'&&fixture.failPickup;if(fixture.delay)await new Promise(r=>setTimeout(r,150));if(fail)return {error:new Error('Fixture unavailable')};return {data:data.slice(start,end+1).map(r=>Object.fromEntries(fields.split(',').map(k=>[k,r[k]]))),error:null}}};return q}};
window.__fvBreedingResultsBridge=()=>fixture.user?{api,ctx:{farm_id:fixture.activeFarm},me:{id:fixture.user},manager:fixture.manager}:null;
window.fv46Navigate=id=>{fixture.navigated=id};
window.fixture=fixture;
})();
