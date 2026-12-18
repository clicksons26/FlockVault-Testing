(async()=>{
 const $=id=>document.getElementById(id),assert=(a,m)=>{if(!a)throw Error(m)};let manager=true,reads=0;
 const dt=new Date(),d=[dt.getFullYear(),String(dt.getMonth()+1).padStart(2,'0'),String(dt.getDate()).padStart(2,'0')].join('-');
 const rows=[{id:'s',record_type:'sale',payload:{sale_date:d,sale_type:'eggs',description:'QA eggs',quantity:12,amount_cents:1000}},
 {id:'e',record_type:'expense',payload:{receipt_vault:true,use_classification:'business',purchase_date:d,amount_cents:500,category:'Feed'}},
 {id:'q',record_type:'hatch',payload:{fv_egg_collection:true,date:d,eggs:12}},
 {id:'h',record_type:'hatch',payload:{fv_broody_nest:true,fv418_outcome:true,fv418_date:d,eggs:5,hatched:4}},
 {id:'p',record_type:'hatch',payload:{fv_feed_purchase:true,date:d,weight_lb:10,bags:1,cost_cents:1000}},
 {id:'u',record_type:'hatch',payload:{fv_feed_usage:true,date:d,purchase_id:'p',pounds:6}}];
 const api={from(table){assert(table==='farm_records','Unexpected table');let type;return {select(){return this},eq(key,val){if(key==='farm_id')assert(val==='farm','Cross-farm query');if(key==='record_type')type=val;return this},order(){return this},range:async()=>{reads++;return {data:rows.filter(r=>r.record_type===type)}}};}};
 try {const app=window.fvInitProduction(()=>({api,ctx:{farm_id:'farm'},me:{id:'user'},manager}));await app.refresh();
  assert(reads===4,'Expected read-only source queries');assert(!$('fv546Report').hidden,'Report did not display');assert($('fv546Cash').textContent.includes('$5.00'),'Cash difference missing');assert($('fv546Production').textContent.includes('12'),'Egg production missing');assert($('fv546Products').textContent.includes('QA eggs'),'Product row missing');
  assert($('fv546Estimate').textContent.includes('Enter your own'),'Unexpected assumed allocation');$('fv546Alloc').value='50';$('fv546Alloc').oninput();assert($('fv546Estimate').textContent.includes('$0.25')&&$('fv546Estimate').textContent.includes('$0.75'),'Scenario calculation incorrect');
  assert($('fv546Months').children.length===6,'Monthly trend missing');manager=false;app.sync();assert($('fv546ProductionPanel').hidden,'Member panel exposed');assert($('fv546Report').hidden,'Prior farm data left exposed');
  $('qa-result').textContent='PASS: read-only scoped production, cash totals, allocation scenario, trend, role sign-out clearing';document.body.dataset.qaResult='pass';
 }catch(e){$('qa-result').textContent='FAIL: '+e.stack;document.body.dataset.qaResult='fail';}
})();
