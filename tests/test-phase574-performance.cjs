const a=require('node:assert/strict'),{model,performance,groupEvent,hatchInputs}=require('../breeding-planner.js');
const row=(id,record_type,payload)=>({id,record_type,payload});
const plan=(id,practice,type,goal)=>row(id,'hatch',{fv426_pair_plan:true,fv426_practice:practice,fv571_type:type,fv571_season:id,fv571_male_breed:'BCM',fv571_female_breed:'BlueCM',fv571_male_bloodline:'Heritage',fv571_line_goal:goal,fv573_group:{state:'Active',name:id,started:'2026-01-01',breed:'BCM × BlueCM',bloodline:'Heritage × Unknown'}});
const event=(id,plan,extra)=>row(id,'hatch',{fv427_plan_event:true,fv427_plan_id:plan,fv427_date:'2026-12-01',fv427_kind:'hatch',...extra});
const real=plan('Copper',false,'Crossbreeding','Retain copper tone'),pure=plan('Pure',false,'Purebred / line preservation','Preserve line'),practice=plan('Practice',true,'Crossbreeding','Practice only');
const rows=[real,pure,practice,
 event('egg','Copper',{fv427_kind:'eggs',fv427_eggs:100}),
 event('h1','Copper',{fv427_hatched:8,fv427_survived:7,fv574_eggs_set:10,fv574_eggs_checked:10,fv574_fertile:8}),
 event('h2','Copper',{fv427_hatched:12,fv427_survived:10,fv574_eggs_set:20,fv574_eggs_checked:10,fv574_fertile:6}),
 event('missing','Pure',{fv427_hatched:4,fv427_survived:3}),
 event('bad','Pure',{fv427_hatched:20,fv427_survived:21,fv574_eggs_set:5,fv574_eggs_checked:6,fv574_fertile:7}),
 event('prev','Pure',{fv427_date:'2025-12-01',fv427_hatched:1,fv427_survived:1}),
 event('test','Practice',{fv427_practice:true,fv427_hatched:1,fv427_survived:1,fv574_eggs_set:1,fv574_eggs_checked:1,fv574_fertile:1}),
 event('mismatch','Practice',{fv427_hatched:99}),event('orphan','missing pair',{fv427_hatched:100}),
 event('bad date','Copper',{fv427_date:'2026-02-30',fv427_hatched:10}),event('trash','Copper',{_fv_trashed_at:'x',fv427_hatched:100}),
 row('legacy','hatch',{fv_breeding_pair:true,name:'Manual pair',breed:'Marans',bloodline:'Legacy'}),row('legacy result','hatch',{fv_breeding_result:true,pair_id:'legacy',date:'2026-12-01',eggs_set:10,eggs_checked:10,fertile:9,hatched:8,survived:6}),
 row('legacy test','hatch',{fv_breeding_pair:true,name:'QA pair'}),row('legacy test result','hatch',{fv_breeding_result:true,pair_id:'legacy test',date:'2026-12-01',eggs_set:1,eggs_checked:1,fertile:1,hatched:1,survived:1})];
const before=JSON.stringify(rows),m=model(rows),r=performance(m,{year:'2026'});
a.deepEqual(r.totals.fertility,{numerator:14,denominator:20,entries:2});a.deepEqual(r.totals.hatchRate,{numerator:20,denominator:30,entries:2});a.deepEqual(r.totals.survivalRate,{numerator:20,denominator:24,entries:3});a.equal(r.totals.eggs,100);a.equal(r.totals.hatched,24);a.equal(r.totals.survived,20);a.ok(r.totals.invalid>=3);a.equal(r.quality.unlinked,1);a.equal(r.quality.mismatched,1);a.equal(r.quality.invalidDate,1);a.equal(r.pairs.find(x=>x.id==='Copper').goal,'Retain copper tone');a.equal(r.type.length,2);a.equal(r.month[0].name,'2026-12');a.equal(r.years.join(','),'2026,2025');
const filtered=performance(m,{year:'2026',type:'Purebred / line preservation'});a.equal(filtered.totals.hatchRate.denominator,0);a.equal(filtered.totals.survivalRate.denominator,4);
a.equal(performance(m,{pair:'Copper',year:'2026'}).totals.survivalRate.numerator,17);
a.equal(performance(m,{practice:true}).totals.hatchRate.numerator,1);a.equal(performance(m,{source:'legacy'}).totals.fertility.numerator,9);a.equal(performance(m,{source:'legacy',practice:true}).totals.hatchRate.numerator,1);
a.equal(JSON.stringify(rows),before);a.throws(()=>hatchInputs({eggsSet:'1'},2),/cannot exceed/);a.throws(()=>hatchInputs({eggsChecked:'10'},2),/both/);a.throws(()=>hatchInputs({eggsChecked:'10',fertile:'11'},2),/cannot exceed/);a.throws(()=>hatchInputs({eggsSet:'4.5'},2),/whole numbers/);
const e=groupEvent(real,{date:'2026-12-21',kind:'hatch',count:'8',survived:'7',eggsSet:'12',eggsChecked:'10',fertile:'9'},'2026-12-21');a.equal(e.fv574_eggs_set,12);a.equal(e.fv574_eggs_checked,10);a.equal(e.fv574_fertile,9);a.equal(groupEvent(real,{date:'2026-12-21',kind:'hatch',count:'8'},'2026-12-21').fv574_eggs_set,null);
console.log('PASS: weighted paired-count rates, optional input validation, separate data sources, practice isolation, invalid/unknown handling, filters, goals and read-only snapshot');
