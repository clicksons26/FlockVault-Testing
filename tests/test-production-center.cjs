const assert=require('node:assert/strict'),{calculate,allocation,day,saleCents}=require('../production-center.js');
const d='2026-12-17',prev='2026-11-20',asOf='2026-12-18',m='2026-12';let i=0;
const r=(record_type,payload,id,created_at)=>({id:id||'r'+(++i),record_type,payload,created_at:created_at||d+'T12:00:00Z'});
const sale=(p,id)=>r('sale',{sale_date:d,sale_type:'eggs',description:'QA eggs',quantity:12,amount_cents:1000,...p},id);
const expense=(p,id)=>r('expense',{purchase_date:d,amount_cents:500,...p},id);
const h=(p,id,created_at)=>r('hatch',p,id,created_at);
const rows=[
 sale({},'s1'),sale({sale_type:'group',description:'QA birds',quantity:2,amount_cents:2000}),sale({transaction_kind:'trade',amount_cents:300}),sale({is_test:true,amount_cents:99999}),sale({voided:true,amount_cents:99999}),sale({_fv_trashed_at:d,amount_cents:99999}),sale({sale_date:'invalid'}),sale({sale_date:'2026-12-30'}),sale({amount_cents:'bad'}),sale({sale_date:prev,amount_cents:900}),
 expense({receipt_vault:true,use_classification:'business',category:'Feed'},'receipt'),
 expense({receipt_vault:true,use_classification:'mixed',amount_cents:700}),
 expense({receipt_vault:true,use_classification:'personal',amount_cents:800}),
 expense({fv545_acquisition:true,acquisition_kind:'purchase',receipt_id:'receipt',amount_cents:200}),
 expense({fv545_acquisition:true,acquisition_kind:'purchase',amount_cents:300}),
 expense({fv545_acquisition:true,acquisition_kind:'purchase',receipt_id:'missing',amount_cents:400}),
 expense({fv545_acquisition:true,acquisition_kind:'gift',amount_cents:0}),
 expense({fv_trade_cash_out_id:'trade',amount_cents:100}),
 expense({amount_cents:999}),expense({receipt_vault:true,use_classification:'business',voided:true,amount_cents:999}),
 h({fv_egg_collection:true,date:d,eggs:12,fv438_queue_id:'q1'},'collection'),
 h({fv_egg_collection:true,date:d,eggs:12,fv438_queue_id:'q1'},'dup',d+'T13:00:00Z'),
 h({fv_egg_collection:true,date:d,eggs:6}),
 h({fv_egg_collection:true,date:d,eggs:null}),
 h({fv_egg_collection:true,date:prev,eggs:4}),
 h({fv545_acquired_eggs:'purchase',date:d,eggs:90}),
 h({fv544_egg_inventory:true,date:d,quantity:100}),
 h({fv427_kind:'eggs',date:d,eggs:100}),
 r('egg',{date:d,quantity:100}),
 h({incubation_batch:true,set_date:prev,eggs_set:10},'batch'),
 h({incubation_management_event:true,action:'batch_correction',batch_id:'batch',changes:{eggs_set:8}},'correct'),
 h({incubation_hatch_result:true,batch_id:'batch',outcome_date:d,hatched:4},'out_old',d+'T10:00:00Z'),
 h({incubation_hatch_result:true,batch_id:'batch',outcome_date:d,hatched:6},'out_new',d+'T11:00:00Z'),
 h({nursery_group:true,incubation_batch_id:'batch',hatched_count:6,hatch_date:d}),
 h({incubation_batch:true,eggs_set:10,set_date:prev},'pending'),
 h({nursery_group:true,incubation_batch_id:'pending',hatched_count:3,hatch_date:d}),
 h({fv_broody_nest:true,fv418_outcome:true,fv418_date:d,eggs:5,hatched:4}),
 h({fv_feed_purchase:true,date:prev,weight_lb:50,bags:2,cost_cents:2000},'purchase'),
 h({fv_feed_usage:true,date:prev,pounds:20,purchase_id:'purchase'}),
 h({fv_feed_usage:true,date:d,pounds:30,purchase_id:'purchase'}),
 h({fv_feed_purchase:true,date:d,weight_lb:10,bags:1,cost_cents:500},'overbuy'),
 h({fv_feed_usage:true,date:d,pounds:12,purchase_id:'overbuy'},'overuse'),
 h({fv_feed_usage:true,date:d,pounds:5,purchase_id:'missing'},'missinguse')
];
rows.push(rows[0]);const report=calculate(rows,m,asOf),b=report.chosen;
assert.equal(b.sales,3000);assert.equal(b.tradeIn,300);assert.equal(b.expense,900);assert.equal(b.net,2400);assert.equal(b.reviewSpend,700);assert.equal(b.personalSpend,800);assert.equal(b.unknownExpense,1);assert.equal(b.missingReceipt,1);
assert.equal(b.products.length,2);assert.equal(b.eggLogs,2);assert.equal(b.eggs,18);assert.equal(b.duplicateEgg,1);assert.equal(b.ambiguousEgg,2);
assert.equal(b.incHatched,6);assert.equal(b.broodyHatched,4);assert.equal(b.hatched,10);assert.equal(b.set,13);assert.equal(b.unfinalizedTransfers,3);assert.equal(b.hatchResults,2);
assert.equal(b.feedCost,600);assert.equal(b.feedPurchaseCents,500);assert.equal(b.pricedLb,30);assert.equal(b.feedLb,47);assert.equal(b.unpriced,2);assert.equal(b.unpricedLb,17);assert.equal(b.invalid,2);assert.equal(report.invalidDates,2);assert.equal(report.duplicateRecords,1);assert.equal(report.months.length,6);
assert.equal(report.months.at(-2).sales,900);assert.equal(report.months.at(-2).eggs,4);assert.equal(report.months.at(-2).feedCost,400);
assert.equal(allocation(b,'50'),null);const clean=calculate(rows.filter(x=>!['overuse','missinguse'].includes(x.id)),m,asOf).chosen;
assert.equal(allocation(clean,''),null);assert.equal(allocation(clean,'101'),null);const est=allocation(clean,'50');assert.equal(est.eggCost,300);assert.equal(est.chickCost,300);assert.equal(est.eggUnit,300/18);assert.equal(est.chickUnit,30);assert.equal(allocation(clean,'0').eggCost,0);
assert.equal(day('2026-02-30'),null);assert.equal(saleCents({amount_cents:null,total_amount:'$25.00'}),2500);
const empty=calculate([],m,asOf).chosen;assert.equal(empty.eggLogs,0);assert.equal(empty.hatchResults,0);assert.equal(allocation(empty,'50'),null);
console.log('PASS: actual sales, cash expenses, receipt linkage, production deduplication, finalized hatches, feed allocation, exclusions, scenario assumptions, and no invented values.');
