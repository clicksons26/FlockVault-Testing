(function(root){'use strict';
const str=v=>String(v??'').trim(),low=v=>str(v).toLowerCase(),yes=v=>v===true||low(v)==='true';
const states=['Considering','Planned','On hold','Cancelled'],types=['Not specified','Purebred / line preservation','Crossbreeding'];
const inactive=new Set(['sold','deceased','dead','rehomed','transferred','inactive','archived','lost','disposed']);
const trashed=p=>!!p._fv_trashed_at;
const testLabel=v=>/^(?:fv[ _-]*)?(?:test|practice|demo|qa)(?:[ _-]|$)/i.test(str(v));
const practice=p=>yes(p.fv426_practice)||yes(p.is_test)||yes(p.practice)||yes(p.fv414_practice)||testLabel(p.name||p.bird_name||p.birdName)||testLabel(p.id||p.bird_id||p.birdId)||['test','practice','demo'].includes(low(p.status));
const active=p=>!trashed(p)&&!yes(p.sold)&&!yes(p.voided)&&!yes(p.is_voided)&&!inactive.has(low(p.status))&&!inactive.has(low(p.bird_status));
const eligible=p=>active(p)&&!practice(p);
const available=(real,test,allow)=>allow?new Map([...real,...test]):real;
function validDate(v){return /^\d{4}-\d{2}-\d{2}$/.test(v)&&v>='1900-01-01'&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;}
function model(rows){
 const all=new Map(),birds=new Map(),testBirds=new Map(),pens=new Map(),testPens=new Map(),parents=new Map(),progress=new Set(),plans=[],actual=[],events=[],results=[];
 for(const r of rows){if(!r?.id||!r.payload||typeof r.payload!=='object'||Array.isArray(r.payload))throw Error('Incomplete farm records; refresh.');const p=r.payload,id=String(r.id);
  if(r.record_type==='bird'){all.set(id,r);if(active(p))(practice(p)?testBirds:birds).set(id,r);}
  if(r.record_type==='pen'&&active(p)&&!yes(p.is_brooder)&&![p.type,p.pen_type,p.housing_type,p.kind].some(v=>['brooder','nursery'].includes(low(v)))&&!/^hillbilly hatch house(?: \(brooder\))?$/i.test(str(p.name)))(practice(p)?testPens:pens).set(id,r);
  if(r.record_type==='hatch'&&p.fv426_pair_plan===true)plans.push(r);
  if(r.record_type==='hatch'&&p.fv_breeding_pair===true)actual.push(r);
  if(r.record_type==='hatch'&&p.fv_breeding_result===true)results.push(r);
  if(r.record_type==='hatch'&&p.fv427_plan_event===true)events.push(r);
  if(r.record_type==='hatch'&&p.fv427_plan_event===true&&str(p.fv427_plan_id))progress.add(str(p.fv427_plan_id));
  if(r.record_type==='hatch'&&p.fv424_parent_link===true&&!trashed(p)&&!practice(p)&&!yes(p.voided)){const child=str(p.fv424_child_id);if(!child)continue;const set=parents.get(child)||new Set();for(const v of [p.fv424_mother_id,p.fv424_father_id])if(str(v)&&str(v)!==child)set.add(str(v));parents.set(child,set);}
 }
 return {all,birds,testBirds,pens,testPens,parents,plans,progress,actual,events,results,records:rows,tracePens:new Map(rows.filter(r=>r.record_type==='pen').map(r=>[str(r.id),r]))};
}
function birdName(m,id){const p=m.all.get(String(id))?.payload;return p?str(p.name||p.birdName||p.bird_name||p.id)||'Unnamed bird':id?'Unavailable bird ('+id+')':'Not selected';}
function penName(m,id){const p=(m.pens.get(String(id))||m.testPens.get(String(id)))?.payload;return p?str(p.name||p.pen_name||p.label)||'Unnamed pen':id?'Unavailable pen':'Not assigned';}
function ancestry(m,id){const found=new Set(),queue=[[id,0]];for(let i=0;i<queue.length;i++){const [child,depth]=queue[i];if(depth>=5)continue;for(const parent of m.parents.get(child)||[]){if(parent===id||found.has(parent))continue;found.add(parent);queue.push([parent,depth+1]);}}return found;}
function review(m,a,b){
 if(!a||!b)return {level:'unknown',message:'Choose two birds to review known ancestry.'};
 if(a===b)return {level:'block',message:'The same bird cannot be paired with itself.'};
 const x=ancestry(m,a),y=ancestry(m,b),shared=[...x].filter(v=>y.has(v));
 if(x.has(b)||y.has(a))return {level:'warn',message:'Direct ancestor/descendant relationship recorded.'};
 if(shared.length)return {level:'warn',message:'Shared recorded ancestor(s): '+shared.map(v=>birdName(m,v)).join(', ')+'.'};
 return {level:'unknown',message:'No shared ancestor found within five recorded generations. Missing family links mean relatedness is unknown, not proof of unrelatedness.'};
}
function build(m,v,existing){
 const a=str(v.male),b=str(v.female),date=str(v.date),pen=str(v.pen),season=str(v.season),line=str(v.line),notes=str(v.notes),type=str(v.type),state=str(v.state);
 const birds=available(m.birds,m.testBirds,yes(v.practice)),pens=available(m.pens,m.testPens,yes(v.practice));
 if(!birds.has(a)||!birds.has(b))throw Error('Select two available active bird profiles. For test birds, first check Practice / test plan.');
 const warning=review(m,a,b);if(warning.level==='block')throw Error(warning.message);
 if(pen&&!pens.has(pen))throw Error('Select an available breeding pen or leave it unassigned.');
 if(date&&!validDate(date))throw Error('Enter a valid target date.');
 if(state==='Planned'&&!date)throw Error('Choose a target date for a Planned pairing, or use Considering.');
 if(!states.includes(state)||!types.includes(type))throw Error('Select a valid status and pairing type.');
 if(!season||season.length>100||line.length>200||notes.length>1000)throw Error('Enter a season name (up to 100 characters); keep goals and notes within their limits.');
 const mp=birds.get(a).payload,fp=birds.get(b).payload;
 const sex=p=>low(p.sex);
 if(/^(hen|female|pullet|hen\/female)$/.test(sex(mp))||/^(roo|male|rooster|cockerel|roo\/male)$/.test(sex(fp)))throw Error('Check the recorded sexes: the proposed male or female is in the wrong field.');
 return {...(existing||{}),fv426_pair_plan:true,fv426_male:a,fv426_female:b,fv426_date:date,fv426_status:state,fv426_notes:notes,fv426_practice:yes(v.practice),fv426_warning:warning.message,fv571_season:season,fv571_pen_id:pen,fv571_type:type,fv571_line_goal:line,fv571_male_bloodline:str(mp.bloodline||mp.line),fv571_female_bloodline:str(fp.bloodline||fp.line),fv571_male_breed:str(mp.breed),fv571_female_breed:str(fp.breed),created_at:existing?.created_at||new Date().toISOString(),fv571_updated_at:new Date().toISOString()};
}
// Phase 57.2: a read-only view of the same scoped farm snapshot.
const present=p=>!trashed(p)&&!yes(p.voided)&&!yes(p.is_voided);
const isPracticeEvent=p=>practice(p)||yes(p.fv427_practice);
const field=(p,...keys)=>keys.map(k=>str(p[k])).find(Boolean)||'';
function localToday(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
function seasonOverview(m,filters={},today=localToday()){
 const allow=filters.practice===true,year=str(filters.year),state=str(filters.state),type=str(filters.type);
 const allPlans=m.plans.filter(r=>present(r.payload)&&(allow||!practice(r.payload)));
 const allGroups=m.actual.filter(r=>present(r.payload)&&(allow||!practice(r.payload)));
 const years=[...new Set([...allPlans.map(r=>r.payload.fv426_date),...allPlans.map(r=>lifecycleGroup(r.payload)?.started),...allGroups.map(r=>r.payload.started)].filter(v=>validDate(str(v))).map(v=>String(v).slice(0,4)))].sort();
 const forYear=v=>!year||year==='all'||validDate(str(v))&&str(v).slice(0,4)===year;
 const planState=effectiveStatus;
 const planType=p=>types.includes(p.fv571_type)?p.fv571_type:'Not specified';
 const penRows=available(m.pens,m.testPens,allow),birdRows=available(m.birds,m.testBirds,allow);
 const aliases=new Map();
 for(const [id,r] of penRows){const p=r.payload;for(const raw of new Set([id,p.id,p.pen_id,p.penId,p.uuid,p.name,p.pen_name,p.penName,p.label,p.pen_label,p.title].map(low).filter(Boolean))){const set=aliases.get(raw)||new Set();set.add(id);aliases.set(raw,set);}}
 const resolve=raw=>{const s=str(raw);if(!s)return '';if(penRows.has(s))return s;const matches=aliases.get(low(s));return matches?.size===1?[...matches][0]:'';};
 const occupancy=new Map([...penRows.keys()].map(id=>[id,{real:[],practice:[]}]));
 let unresolved=0;
 for(const [id,r] of birdRows){const raw=field(r.payload,'pen','pen_id','penId');if(!raw)continue;const pen=resolve(raw);if(!pen){unresolved++;continue;}occupancy.get(pen)[m.testBirds.has(id)?'practice':'real'].push(id);}
 // Warnings use all eligible planned records, even those outside cosmetic filters.
 // Practice and real plans never compete with each other.
 const livePlans=allPlans.filter(r=>planState(r.payload)==='Planned');
 const birdIndex=new Map(),penDateIndex=new Map(),penPlanCounts=new Map();
 const bump=(m,k)=>m.set(k,(m.get(k)||0)+1);
 for(const r of livePlans){const p=r.payload,scope=practice(p)?'practice:':'real:',date=str(p.fv426_date),pid=resolve(p.fv571_pen_id);
  for(const id of new Set([str(p.fv426_male),str(p.fv426_female)].filter(Boolean))){const key=scope+id,stat=birdIndex.get(key)||{total:0,dates:new Map()};stat.total++;if(validDate(date))bump(stat.dates,date);birdIndex.set(key,stat);}
  if(pid){if(validDate(date))bump(penDateIndex,scope+pid+'@'+date);if(forYear(date))bump(penPlanCounts,scope+pid);}
 }
 const events=new Map();
 for(const r of m.events){const p=r.payload;if(!present(p)||(!allow&&isPracticeEvent(p)))continue;const id=str(p.fv427_plan_id);if(!id)continue;const a=events.get(id)||[];a.push(r);events.set(id,a);}
 const number=v=>v!==null&&v!==undefined&&str(v)!==''&&Number.isSafeInteger(Number(v))&&Number(v)>=0?Number(v):null;
 function progress(r){const data={events:0,eggs:0,hatched:0,survived:0,eggEntries:0,hatchEntries:0,survivalEntries:0,invalid:0};
  for(const e of events.get(String(r.id))||[]){const p=e.payload;if(isPracticeEvent(p)!==practice(r.payload))continue;data.events++;
   const kind=low(p.fv427_kind),eggs=number(p.fv427_eggs),hatched=number(p.fv427_hatched),survived=number(p.fv427_survived);
   if(kind==='eggs'){if(eggs===null)data.invalid++;else{data.eggs+=eggs;data.eggEntries++;}}
   if(kind==='hatch'){if(hatched===null)data.invalid++;else{data.hatched+=hatched;data.hatchEntries++;}if(survived!==null&&(hatched===null||survived>hatched))data.invalid++;else if(survived!==null){data.survived+=survived;data.survivalEntries++;}}
  }return data;
 }
 function pairField(p,role,fieldKey){const bird=m.all.get(str(p['fv426_'+role]))?.payload||{};return str(p['fv571_'+role+'_'+fieldKey])||(fieldKey==='breed'?str(bird.breed):field(bird,'bloodline','line'))||'Unknown';}
 const visible=allPlans.filter(r=>{const p=r.payload;return forYear(p.fv426_date)&&(!state||state==='all'||state===planState(p))&&(!type||type==='all'||type===planType(p));});
 const cards=visible.map(r=>{const p=r.payload,a=str(p.fv426_male),b=str(p.fv426_female),date=str(p.fv426_date),penId=resolve(p.fv571_pen_id),scope=practice(p)?'practice:':'real:',status=planState(p),warnings=[];
  const assigned=penId?occupancy.get(penId):null,occupants=assigned?(practice(p)?assigned.practice:assigned.real):[],others=occupants.filter(id=>id!==a&&id!==b);
  if(status==='Planned'){
   if(!validDate(date))warnings.push('Target date missing or invalid.');
   else if(date<today)warnings.push('Target date has passed; confirm the plan status.');
   if(!a||!b||a===b||![a,b].every(id=>m.birds.has(id)||(practice(p)&&m.testBirds.has(id))))warnings.push('One or both selected birds must be reviewed.');
   if(!penId)warnings.push(str(p.fv571_pen_id)?'Planned pen unavailable or ambiguous.':'No planned breeding pen assigned.');
   if(others.length)warnings.push(others.length+' other individually registered bird(s) currently assigned to this pen. Review before moving birds.');
   for(const id of new Set([a,b].filter(Boolean))){const stat=birdIndex.get(scope+id);if(stat?.total>1){const sameDate=validDate(date)&&(stat.dates.get(date)||0)>1;warnings.push(birdName(m,id)+(sameDate?' also appears on another plan for this target date.':' appears in '+(stat.total-1)+' other planned pairing(s); review timing.'));}}
   if(penId&&validDate(date)&&(penDateIndex.get(scope+penId+'@'+date)||0)>1)warnings.push('This pen is also scheduled in another plan on the same target date.');
  }
  return {id:r.id,name:str(p.fv571_season)||'Existing pairing plan',practice:practice(p),status,type:planType(p),date:validDate(date)?date:'',male:birdName(m,a),female:birdName(m,b),breed:pairField(p,'male','breed')+' × '+pairField(p,'female','breed'),line:pairField(p,'male','bloodline')+' × '+pairField(p,'female','bloodline'),goal:str(p.fv571_line_goal),pen:penId?penName(m,penId):str(p.fv571_pen_id)?'Unavailable pen':'Not assigned',warnings,progress:progress(r)};
 }).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||a.name.localeCompare(b.name));
 const counts={Considering:0,Planned:0,'On hold':0,Cancelled:0,Active:0,Ended:0,Unspecified:0};
 for(const c of cards)counts[c.status]++;
 const groups=allGroups.filter(r=>forYear(r.payload.started)).map(r=>{const p=r.payload;return {name:str(p.name)||'Unnamed breeding group',male:str(p.male)||'Unknown',female:str(p.female)||'Unknown',breed:str(p.breed)||'Unknown',line:str(p.bloodline)||'Unknown',state:['Active','Planned','Ended'].includes(p.state)?p.state:'Unspecified',date:validDate(str(p.started))?str(p.started):'',practice:practice(p)};}).concat(allPlans.filter(r=>lifecycleGroup(r.payload)&&forYear(lifecycleGroup(r.payload).started)).map(r=>{const g=lifecycleGroup(r.payload);return {name:str(g.name||r.payload.fv571_season)||'Activated plan',male:str(g.male)||'Unknown',female:str(g.female)||'Unknown',breed:str(g.breed)||'Unknown',line:str(g.bloodline)||'Unknown',state:['Active','Ended'].includes(g.state)?g.state:'Unspecified',date:str(g.started),ended:str(g.ended),pen:str(g.pen_name)||'Not assigned',practice:practice(r.payload),activated:true};})).sort((a,b)=>a.state.localeCompare(b.state)||a.name.localeCompare(b.name));
 const groupCounts={Active:0,Planned:0,Ended:0,Unspecified:0};for(const g of groups)groupCounts[g.state]++;
 const pens=[...penRows].map(([id,r])=>{const o=occupancy.get(id);return {id,name:penName(m,id),practice:m.testPens.has(id),occupants:o.real.length,testOccupants:o.practice.length,plans:penPlanCounts.get('real:'+id)||0,testPlans:penPlanCounts.get('practice:'+id)||0};}).sort((a,b)=>a.name.localeCompare(b.name));
 const breedMap=new Map(),lineMap=new Map();
 for(const c of cards){for(const [map,key] of [[breedMap,c.breed],[lineMap,c.line]]){const k=(c.practice?'PRACTICE · ':'')+key;map.set(k,(map.get(k)||0)+1);}}
 const sortMap=m=>[...m].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
 return {years,cards,counts,groups,groupCounts,pens,unresolved,breed:sortMap(breedMap),line:sortMap(lineMap),upcoming:cards.filter(c=>c.status==='Planned'&&c.date&&c.date>=today).length,overdue:cards.filter(c=>c.status==='Planned'&&c.date&&c.date<today).length,review:cards.filter(c=>c.warnings.length).length};
}
function initSeasonDashboard(panel,getModel){
 const make=(parent,tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;parent.append(e);return e;};
 const section=document.createElement('section');section.id='fv572Overview';section.className='card';panel.querySelector('#fv571Form').before(section);
 const css=make(section,'style');css.textContent='#fv572Overview{min-width:0;background:#f2f6ef;border:1px solid #bfd0ba;padding:12px;border-radius:12px;margin:14px 0}#fv572Overview .fv572-metrics,#fv572Overview .fv572-controls,#fv572Overview .fv572-split{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:8px}#fv572Overview .fv572-stat,#fv572Overview article{border:1px solid #c5d3c0;border-radius:9px;background:white;padding:11px;min-width:0;overflow-wrap:anywhere}#fv572Overview .fv572-stat strong{display:block;font-size:1.5rem}#fv572Overview article{margin:7px 0}#fv572Overview p{margin:6px 0}#fv572Overview .fv572-warn{color:#825315}#fv572Overview details{margin:10px 0}#fv572Overview summary{cursor:pointer;font-weight:650}#fv572Overview .fv572-list{max-height:580px;overflow:auto}#fv572Overview input,#fv572Overview select{max-width:100%}';
 make(section,'h3','🧬 Breeding Season Command Center · Phase 57.2');
 make(section,'p','Read-only overview. Planning records and actual breeding groups remain separate.');
 const controls=make(section,'div',undefined,'fv572-controls');
 function select(label,id,items){const l=make(controls,'label',label),s=make(l,'select');s.id=id;for(const [v,t] of items)s.add(new Option(t,v));return s;}
 const year=select('Season year','fv572Year',[['all','All years']]),state=select('Plan status','fv572State',[['all','All statuses'],...states.map(x=>[x,x]),['Active','Active'],['Ended','Ended'],['Unspecified','Unspecified']]),type=select('Pairing type','fv572Type',[['all','All types'],...types.map(x=>[x,x])]);
 const label=make(controls,'label'),test=make(label,'input');test.type='checkbox';test.id='fv572Practice';label.append(document.createTextNode(' Include practice in overview'));
 const status=make(section,'p','Refresh birds & plans to load the overview.');status.id='fv572Status';status.setAttribute('role','status');
 const body=make(section,'div');body.id='fv572Body';body.hidden=true;
 function reset(clearFilters=false){for(const c of [year,state,type,test])c.disabled=true;body.hidden=true;body.replaceChildren();status.textContent='Refresh birds & plans to load the overview.';if(clearFilters){year.replaceChildren(new Option('All years','all'));state.value='all';type.value='all';test.checked=false;}}
 function draw(){const m=getModel();if(!m){reset();return;}const data=seasonOverview(m,{year:year.value,state:state.value,type:type.value,practice:test.checked});
 const oldYear=year.value;year.replaceChildren(new Option('All years','all'));for(const y of data.years)year.add(new Option(y,y));if(data.years.includes(oldYear))year.value=oldYear;
 if(year.value!==oldYear){draw();return;}
 status.textContent='Saved farm snapshot · '+(test.checked?'Includes clearly labelled practice records.':'Practice records excluded.');
 for(const c of [year,state,type,test])c.disabled=false;body.hidden=false;body.replaceChildren();
 const metrics=make(body,'div',undefined,'fv572-metrics');for(const [name,value] of [['Matching plans',data.cards.length],['Upcoming planned',data.upcoming],['Past target date',data.overdue],['Plans to review',data.review]]){const e=make(metrics,'div',undefined,'fv572-stat');make(e,'strong',String(value));make(e,'span',name);}
 make(body,'p',Object.entries(data.counts).filter(([,n])=>n).map(([k,n])=>k+': '+n).join(' · ')||'No matching pairing plans.');
 function expandable(title,open=false){const d=make(body,'details');d.open=open;make(d,'summary',title);return make(d,'div',undefined,'fv572-list');}
 const schedule=expandable('Pairing schedule ('+data.cards.length+')',true);
 if(!data.cards.length)make(schedule,'p','No matching saved plans. Use the pairing form below to create a plan.');
 for(const c of data.cards.slice(0,100)){const card=make(schedule,'article');make(card,'strong',c.name+(c.practice?' · PRACTICE':''));make(card,'p',c.male+' × '+c.female+' · '+c.status+' · '+c.type);make(card,'p','Target: '+(c.date||'Not set')+' · Pen: '+c.pen);make(card,'p','Breed: '+c.breed+' · Bloodline: '+c.line);if(c.goal)make(card,'p','Goal: '+c.goal);
  if(c.warnings.length){const ul=make(card,'ul');for(const w of c.warnings)make(ul,'li',w,'fv572-warn');}
  const p=c.progress;make(card,'p',p.events?'Linked progress: '+p.events+' event(s) · eggs logged: '+(p.eggEntries?p.eggs:'—')+' · hatched: '+(p.hatchEntries?p.hatched:'—')+' · survived: '+(p.survivalEntries?p.survived:'—')+(p.invalid?' · '+p.invalid+' invalid value(s) to review':''):'No linked progress events.');
 }if(data.cards.length>100)make(schedule,'p','Showing first 100 plans. Filter by year, status or type.');
 const pens=expandable('Breeding pen review ('+data.pens.length+')');
 make(pens,'p','Current individually registered occupants only. Grouped chicks, capacity and future availability are not calculated; zero does not guarantee a vacant pen. Plan counts use year, not plan-status/type filters.');
 if(data.unresolved)make(pens,'p',data.unresolved+' bird(s) have an unmatched or ambiguous pen assignment.','fv572-warn');
 if(!data.pens.length)make(pens,'p','No available permanent pens.');
 for(const p of data.pens.slice(0,100)){const c=make(pens,'article');make(c,'strong',p.name+(p.practice?' · PRACTICE':''));make(c,'p',p.occupants+' individual occupant(s) · '+p.plans+' planned pairing(s)'+(test.checked?' · '+p.testOccupants+' practice occupant(s) · '+p.testPlans+' practice plan(s)':''));}
 if(data.pens.length>100)make(pens,'p','Showing first 100 pens.');
 const groups=expandable('Actual breeding register ('+data.groups.length+')');
 make(groups,'p',Object.entries(data.groupCounts).map(([k,n])=>k+': '+n).join(' · ')+' · Ended is the saved register status, not proof of hatch completion. Year and practice filters apply.');
 if(!data.groups.length)make(groups,'p','No matching actual breeding groups. A planned pairing does not create one.');
 for(const g of data.groups.slice(0,100)){const c=make(groups,'article');make(c,'strong',g.name+(g.practice?' · PRACTICE':''));make(c,'p',g.male+' × '+g.female+' · '+g.state+' · '+(g.date||'No start date'));make(c,'p',g.breed+' · '+g.line);if(g.activated)make(c,'p','Activated plan · Pen: '+g.pen+(g.ended?' · Ended: '+g.ended:''));}
 if(data.groups.length>100)make(groups,'p','Showing first 100 registered groups.');
 const breakdown=expandable('Breed & bloodline breakdown');
 const grid=make(breakdown,'div',undefined,'fv572-split');for(const [title,items] of [['Breed combinations',data.breed],['Bloodline combinations',data.line]]){const c=make(grid,'article');make(c,'strong',title);if(!items.length)make(c,'p','No matching plans.');for(const [key,num] of items.slice(0,100))make(c,'p',key+': '+num+' plan(s)');if(items.length>100)make(c,'p','Showing first 100 combinations.');}
 make(body,'p','Warnings compare all loaded planned pairings within their real or practice category, even when filters hide them. Same-day targets and current occupancy require review, not automatic pen bookings. Progress totals sum recorded events, not unique chicks.');
 }
 for(const c of [year,state,type,test])c.onchange=draw;reset(true);
 return {draw,reset};
}

// Phase 57.3: one lifecycle per saved plan, stored atomically on that plan.
const lifecycleGroup=p=>p?.fv573_group&&typeof p.fv573_group==='object'&&!Array.isArray(p.fv573_group)?p.fv573_group:null;
const effectiveStatus=p=>lifecycleGroup(p)?.state==='Active'?'Active':lifecycleGroup(p)?.state==='Ended'?'Ended':states.includes(p.fv426_status)?p.fv426_status:'Unspecified';
const breedingAvailable=p=>!yes(p.retired_from_breeding)&&active(p);
function activation(m,r,input,today=localToday()){
 const p=r?.payload,g=lifecycleGroup(p);if(!p||p.fv426_pair_plan!==true||!present(p)||g||p.fv426_status!=='Planned')throw Error('Choose a saved Planned pairing that has not been activated.');
 const date=str(input.date),pen=str(input.pen),a=str(p.fv426_male),b=str(p.fv426_female),test=practice(p);
 if(!validDate(date)||date>today)throw Error('Actual start date must be today or earlier.');
 if(!input.confirmed)throw Error('Confirm the actual pairing and pen assignment before activation.');
 const roster=available(m.birds,m.testBirds,test),pens=available(m.pens,m.testPens,test);
 if(!a||!b||a===b||![a,b].every(id=>roster.has(id)&&breedingAvailable(roster.get(id).payload)))throw Error('Both distinct birds must be available and not retired from breeding.');
 if(pen&&!pens.has(pen))throw Error('Choose an available permanent pen or deliberately leave it unassigned.');
 if(/^(hen|female|pullet|hen\/female)$/.test(low(roster.get(a).payload.sex))||/^(roo|male|rooster|cockerel|roo\/male)$/.test(low(roster.get(b).payload.sex)))throw Error('Check the recorded sexes before activating.');
 const identities=new Set([a,b]),names=new Set([birdName(m,a),birdName(m,b)].map(low).filter(Boolean));
 const name=str(p.fv571_season)||'Existing pairing plan';
 for(const other of m.plans){if(other.id===r.id||!present(other.payload)||practice(other.payload)!==test)continue;const x=lifecycleGroup(other.payload);if(!x||x.state!=='Active')continue;
  if([x.male_id,x.female_id].some(id=>identities.has(str(id))))throw Error('A selected bird is already in an active breeding group. End that group first.');
  if(pen&&str(x.pen_id)===pen)throw Error('This pen is already assigned to an active breeding group. End it or select another pen.');
 }
 for(const other of m.actual){const x=other.payload;if(!present(x)||practice(x)!==test||!['','active'].includes(low(x.state)))continue;
  if([x.male_id,x.female_id].some(id=>identities.has(str(id)))||[x.male,x.female].some(n=>names.has(low(n)))||low(x.name)===low(name))throw Error('Possible duplicate in the existing breeding register. Review and end or correct the older group before activating.');
  if(pen&&str(x.pen_id||x.fv571_pen_id)===pen)throw Error('An existing active breeding group uses this pen.');
 }
 const bp=id=>roster.get(id).payload,combine=k=>[a,b].map(id=>k==='breed'?str(bp(id).breed)||'Unknown':field(bp(id),'bloodline','line')||'Unknown').join(' × ');
 return {...p,fv573_group:{state:'Active',name,male_id:a,female_id:b,male:birdName(m,a),female:birdName(m,b),breed:combine('breed'),bloodline:combine('bloodline'),pen_id:pen,pen_name:pen?penName(m,pen):'Not assigned',started:date,ended:'',practice:test,activated_at:new Date().toISOString()}};
}
function endGroup(r,date,today=localToday(),events=[]){
 const p=r?.payload,g=lifecycleGroup(p);date=str(date);
 if(!p||!present(p)||!g||g.state!=='Active')throw Error('Choose an active group.');
 if(!validDate(date)||date>today||date<g.started)throw Error('End date must be between the actual start date and today.');
 if(events.some(e=>present(e.payload)&&e.payload.fv573_group_event===true&&low(e.payload.fv427_kind)==='eggs'&&String(e.payload.fv427_plan_id)===String(r.id)&&str(e.payload.fv427_date)>date))throw Error('A linked group egg collection occurs after this end date. Review the event before ending.');
 return {...p,fv573_group:{...g,state:'Ended',ended:date,ended_at:new Date().toISOString()}};
}
function groupEvent(r,input,today=localToday()){
 const p=r?.payload,g=lifecycleGroup(p),date=str(input.date),kind=str(input.kind);
 if(!p||!present(p)||!g||!['Active','Ended'].includes(g.state))throw Error('Choose an activated breeding group.');
 if(!['eggs','hatch'].includes(kind))throw Error('Choose eggs or hatch result.');
 if(!validDate(date)||date>today||date<g.started||(kind==='eggs'&&g.ended&&date>g.ended))throw Error(kind==='eggs'?'Egg collection date must be within the actual breeding dates, through today.':'Hatch result date must be on or after the actual start date, through today.');
 const count=v=>/^\d+$/.test(str(v))&&Number.isSafeInteger(Number(v))?Number(v):null;
 const n=count(input.count),survived=kind==='hatch'&&str(input.survived)?count(input.survived):null;
 if(n===null)throw Error('Enter a nonnegative whole number.');
 if(kind==='hatch'&&str(input.survived)&&(survived===null||survived>n))throw Error('Survived must be a whole number no greater than hatched.');
 const extra=kind==='hatch'?hatchInputs(input,n):{};
 const notes=str(input.notes);if(notes.length>1000)throw Error('Keep notes within 1000 characters.');
 return {fv427_plan_event:true,fv427_plan_id:String(r.id),fv427_kind:kind,fv427_date:date,fv427_eggs:kind==='eggs'?n:null,fv427_hatched:kind==='hatch'?n:null,fv427_survived:survived,fv427_notes:notes,fv427_practice:practice(p),fv573_group_event:true,...extra,created_at:new Date().toISOString()};
}
function initLifecycle(panel,getModel,action){
 const node=(host,tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;host.append(e);return e;};
 const box=document.createElement('section');box.id='fv573Lifecycle';box.className='card';panel.querySelector('#fv571Form').before(box);
 node(box,'h3','🐓 Breeding Group Activation · Phase 57.3');
 node(box,'p','Record a pairing that has actually started. Activation and ending never move birds, establish parentage, or adjust inventory. Activated groups stay linked to their original plan; use this section to manage them.');
 const lab=node(box,'label'),test=node(lab,'input');test.type='checkbox';test.id='fv573Practice';lab.append(document.createTextNode(' Include practice groups'));
 const status=node(box,'p','Refresh birds & plans to manage groups.');status.id='fv573Status';status.setAttribute('role','status');
 const body=node(box,'div');body.id='fv573Body';body.hidden=true;
 const makeField=(host,label,tag,id,type)=>{const l=node(host,'label',label),e=node(l,tag);e.id=id;if(type)e.type=type;return e;};
 const grid=node(body,'div');grid.className='fv571-grid';
 const plan=makeField(grid,'Saved Planned pairing','select','fv573Plan'),date=makeField(grid,'Actual start date','input','fv573Start','date'),pen=makeField(grid,'Actual breeding pen','select','fv573Pen');
 const cl=node(body,'label'),confirmed=node(cl,'input');confirmed.type='checkbox';confirmed.id='fv573Confirm';cl.append(document.createTextNode(' I confirm these birds have actually been paired (practice simulation if selected) and the recorded pen is correct.'));
 const activate=node(body,'button','Activate saved pairing');activate.type='button';activate.id='fv573Activate';
 const groups=node(body,'div');groups.id='fv573Groups';
 const event=node(body,'fieldset');event.id='fv573Events';node(event,'legend','Record linked egg or hatch progress');
 const eg=node(event,'div');eg.className='fv571-grid';
 const group=makeField(eg,'Activated group','select','fv573EventGroup'),kind=makeField(eg,'Event','select','fv573Kind'),when=makeField(eg,'Event date','input','fv573EventDate','date'),count=makeField(eg,'Eggs collected','input','fv573Count','number'),survived=makeField(eg,'Survived (optional)','input','fv573Survived','number'),eggsSet=makeField(eg,'Eggs set for this hatch (optional)','input','fv574EggsSet','number'),eggsChecked=makeField(eg,'Eggs checked (optional)','input','fv574EggsChecked','number'),fertile=makeField(eg,'Fertile eggs (optional)','input','fv574Fertile','number'),notes=makeField(event,'Notes (optional)','textarea','fv573Notes');
 kind.add(new Option('Egg collection','eggs'));kind.add(new Option('Hatch result','hatch'));count.min='0';count.step='1';survived.min='0';survived.step='1';for(const x of [eggsSet,eggsChecked,fertile]){x.min='0';x.max='100000';x.step='1';}notes.maxLength=1000;
 const hint=node(event,'p','For a hatch result, enter counts for that same hatch only. Hatch results can be dated after the group ends; egg collections must be within the breeding dates. Leave unknown counts blank; enter checked and fertile together. Do not enter the same hatch twice.');
 const log=node(event,'button','Save linked progress');log.type='button';log.id='fv573Log';
 let snapshot=null;
 const chosen=()=>snapshot?.plans.find(r=>String(r.id)===plan.value);
 function penOptions(){const r=chosen(),prior=str(r?.payload?.fv571_pen_id);pen.replaceChildren(new Option('Not assigned — record only',''));if(!r||!snapshot)return;for(const [id] of available(snapshot.pens,snapshot.testPens,practice(r.payload)))pen.add(new Option(penName(snapshot,id)+(snapshot.testPens.has(id)?' · PRACTICE':''),id));if([...pen.options].some(o=>o.value===prior))pen.value=prior;}
 function eventFields(){const hatch=kind.value==='hatch';count.parentElement.firstChild.textContent=hatch?'Chicks hatched':'Eggs collected';for(const x of [survived,eggsSet,eggsChecked,fertile]){x.parentElement.hidden=!hatch;if(!hatch)x.value='';}}
 function setMsg(t){status.textContent=t;}
 function reset(clear=false){snapshot=null;body.hidden=true;test.disabled=true;plan.replaceChildren();pen.replaceChildren();group.replaceChildren();groups.replaceChildren();confirmed.checked=false;count.value='';survived.value='';eggsSet.value='';eggsChecked.value='';fertile.value='';notes.value='';if(clear){test.checked=false;date.value='';when.value='';kind.value='eggs';}setMsg('Refresh birds & plans to manage groups.');}
 function draw(){snapshot=getModel();if(!snapshot){reset();return;}test.disabled=false;body.hidden=false;const today=localToday();date.max=today;when.max=today;date.value=today;when.value=today;
  const all=snapshot.plans.filter(r=>present(r.payload)&&(test.checked||!practice(r.payload))),old=plan.value,og=group.value;
  const candidates=all.filter(r=>r.payload.fv426_status==='Planned'&&!lifecycleGroup(r.payload));
  const gs=all.filter(r=>lifecycleGroup(r.payload));plan.replaceChildren(new Option('Choose saved plan',''));for(const r of candidates)plan.add(new Option((r.payload.fv571_season||'Existing pairing plan')+(practice(r.payload)?' · PRACTICE':''),r.id));plan.value=candidates.some(r=>String(r.id)===old)?old:'';penOptions();confirmed.checked=false;activate.disabled=!candidates.length;
  groups.replaceChildren();node(groups,'h4','Activated groups ('+gs.length+')');if(!gs.length)node(groups,'p','No activated groups in this view.');for(const r of gs.slice(0,100)){const g=lifecycleGroup(r.payload),c=node(groups,'article');c.className='fv571-entry';node(c,'strong',g.name+(practice(r.payload)?' · PRACTICE':''));node(c,'p',g.male+' × '+g.female+' · '+g.state+' · Pen: '+g.pen_name);node(c,'p','Actual start: '+g.started+(g.ended?' · End: '+g.ended:''));if(g.state==='Active'){const end=makeField(c,'Actual end date','input','fv573End-'+r.id,'date');end.min=g.started;end.max=today;end.value=today;const stop=node(c,'button','End breeding group');stop.type='button';stop.onclick=()=>{if(root.confirm('End this '+(practice(r.payload)?'PRACTICE ':'')+'group on the selected date? History and birds will remain.'))action('end',r,{date:end.value});};}}
  group.replaceChildren(new Option('Choose activated group',''));for(const r of gs)group.add(new Option(lifecycleGroup(r.payload).name+(practice(r.payload)?' · PRACTICE':''),r.id));group.value=gs.some(r=>String(r.id)===og)?og:'';event.disabled=!gs.length;count.value='';survived.value='';eggsSet.value='';eggsChecked.value='';fertile.value='';notes.value='';eventFields();setMsg('Loaded '+candidates.length+' eligible planned pairing(s) and '+gs.length+' activated group(s).');
 }
 test.onchange=draw;plan.onchange=()=>{penOptions();confirmed.checked=false;};pen.onchange=()=>{confirmed.checked=false;};kind.onchange=eventFields;
 activate.onclick=()=>{const r=chosen();if(!r){setMsg('Choose a saved Planned pairing first.');return;}if(!confirmed.checked){setMsg('Confirm the actual pairing and pen assignment first.');return;}if(!root.confirm('Activate '+(practice(r.payload)?'PRACTICE ':'')+(r.payload.fv571_season||'pairing')+'? This records a group only; no birds will be moved.'))return;action('activate',r,{date:date.value,pen:pen.value,confirmed:confirmed.checked});};
 log.onclick=()=>{const r=snapshot?.plans.find(r=>String(r.id)===group.value);if(!r){setMsg('Choose an activated group first.');return;}action('event',r,{kind:kind.value,date:when.value,count:count.value,survived:survived.value,eggsSet:eggsSet.value,eggsChecked:eggsChecked.value,fertile:fertile.value,notes:notes.value});};
 reset(true);return {draw,reset,setMsg};
}

// Phase 57.4: weighted rates from paired counts on the same saved result.
const safeCount=v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=100000?v:typeof v==='string'&&/^\d+$/.test(v.trim())&&Number(v)<=100000?Number(v):null;
const supplied=v=>v!==null&&v!==undefined&&str(v)!=='';
function hatchInputs(input,hatched){
 const raw=[input.eggsSet,input.eggsChecked,input.fertile],values=raw.map(v=>supplied(v)?safeCount(v):null);
 if(raw.some((v,i)=>supplied(v)&&values[i]===null))throw Error('Optional hatch counts must be whole numbers from 0 to 100,000.');
 const [set,checked,fertile]=values;
 if((checked===null)!==(fertile===null))throw Error('Enter both eggs checked and fertile, or leave both blank.');
 if(set!==null&&(hatched>set||(checked!==null&&checked>set)))throw Error('Hatched and checked cannot exceed eggs set.');
 if(checked!==null&&fertile>checked)throw Error('Fertile eggs cannot exceed eggs checked.');
 return {fv574_eggs_set:set,fv574_eggs_checked:checked,fv574_fertile:fertile};
}
const metric=()=>({numerator:0,denominator:0,entries:0});
function emptyPerformance(){return {entries:0,eggs:0,eggEntries:0,hatched:0,hatchEntries:0,survived:0,survivalEntries:0,invalid:0,fertility:metric(),hatchRate:metric(),survivalRate:metric()};}
const paired=(num,den)=>num!==null&&den!==null&&den>0&&num<=den;
function accumulate(s,event){
 s.entries++;s.invalid+=event.invalid;
 for(const [value,key,count] of [[event.eggs,'eggs','eggEntries'],[event.hatched,'hatched','hatchEntries'],[event.survived,'survived','survivalEntries']])if(value!==null){s[key]+=value;s[count]++;}
 for(const [key,num,den,ok] of [['fertility',event.fertile,event.checked,event.fertilityValid],['hatchRate',event.hatched,event.set,event.hatchValid],['survivalRate',event.survived,event.hatched,event.survivalValid]])if(ok&&paired(num,den)){s[key].numerator+=num;s[key].denominator+=den;s[key].entries++;}
}
function performance(m,filters={}){
 const legacy=filters.source==='legacy',practiceOnly=filters.practice===true,year=str(filters.year)||'all',type=str(filters.type)||'all',pair=str(filters.pair)||'all';
 const refs=new Map((legacy?m.actual:m.plans).filter(r=>present(r.payload)&&practice(r.payload)===practiceOnly).map(r=>[String(r.id),r]));
 const parents=legacy?m.actual:m.plans,allRefs=new Map(parents.map(r=>[String(r.id),r]));
 const metadata=r=>{const p=r.payload,g=lifecycleGroup(p),breedingType=types.includes(p.fv571_type)?p.fv571_type:'Not specified';
  const combo=key=>['male','female'].map(role=>str(p['fv571_'+role+'_'+key])||(key==='breed'?field(m.all.get(str(p['fv426_'+role]))?.payload||{},'breed'):field(m.all.get(str(p['fv426_'+role]))?.payload||{},'bloodline','line'))||'Unknown').join(' × ');
  return {id:String(r.id),name:legacy?str(p.name)||'Unnamed register group':str(g?.name||p.fv571_season)||'Existing pairing plan',breed:legacy?str(p.breed)||'Unknown':str(g?.breed)||combo('breed'),line:legacy?str(p.bloodline)||'Unknown':str(g?.bloodline)||combo('bloodline'),type:legacy?'Not specified':breedingType,goal:legacy?'':str(p.fv571_line_goal),state:legacy?str(p.state)||'Unspecified':effectiveStatus(p)};
 };
 const pairList=[...refs.values()].map(metadata).sort((a,b)=>a.name.localeCompare(b.name));
 const rows=legacy?m.results:m.events,quality={unlinked:0,mismatched:0,invalidDate:0,unsupported:0},events=[];
 for(const r of rows){const p=r.payload;if(!present(p))continue;
  const id=str(legacy?p.pair_id:p.fv427_plan_id),parent=allRefs.get(id),eventPractice=legacy?practice(p):isPracticeEvent(p);
  if(!parent||!present(parent.payload)){if(eventPractice===practiceOnly)quality.unlinked++;continue;}
  const parentPractice=practice(parent.payload);
  // A legacy result for a practice register group inherits that group's isolation.
  // A practice-marked result on a real group, or an explicitly mismatched plan event, is never included.
  if((legacy?eventPractice&&!parentPractice:eventPractice!==parentPractice)){if(eventPractice===practiceOnly||parentPractice===practiceOnly)quality.mismatched++;continue;}
  if(parentPractice!==practiceOnly||!refs.has(id))continue;
  const date=str(legacy?p.date:p.fv427_date);if(!validDate(date)){quality.invalidDate++;continue;}
  const kind=legacy?'hatch':low(p.fv427_kind);if(!['eggs','hatch'].includes(kind)){quality.unsupported++;continue;}
  const raw=kind==='eggs'?[p.fv427_eggs,null,null,null,null,null]:[null,legacy?p.hatched:p.fv427_hatched,legacy?p.survived:p.fv427_survived,legacy?p.eggs_set:p.fv574_eggs_set,legacy?p.eggs_checked:p.fv574_eggs_checked,legacy?p.fertile:p.fv574_fertile];
  let [eggs,hatched,survived,set,checked,fertile]=raw.map(safeCount);
  let invalid=raw.filter(v=>supplied(v)&&safeCount(v)===null).length;
  if(kind==='eggs'&&eggs===null&&!supplied(raw[0]))invalid++;
  if(kind==='hatch'&&hatched===null&&!supplied(raw[1]))invalid++;
  const hatchValid=hatched!==null&&set!==null&&hatched<=set;
  const fertilityValid=checked!==null&&fertile!==null&&fertile<=checked&&(set===null||checked<=set)&&(!supplied(raw[3])||set!==null);
  const survivalValid=survived!==null&&hatched!==null&&survived<=hatched;
  if(set!==null&&hatched!==null&&hatched>set)invalid++;
  if((checked!==null&&fertile!==null&&fertile>checked)||(set!==null&&checked!==null&&checked>set))invalid++;
  if(survived!==null&&(hatched===null||survived>hatched)){invalid++;survived=null;}
  // Keep the recorded raw hatch total unless it explicitly contradicts eggs set.
  if(set!==null&&hatched!==null&&hatched>set){hatched=null;survived=null;}
  events.push({id,date,eggs,hatched,survived,set,checked,fertile,invalid,fertilityValid,hatchValid,survivalValid:survivalValid&&hatched!==null});
 }
 const years=[...new Set(events.map(e=>e.date.slice(0,4)))].sort().reverse(),meta=new Map(pairList.map(p=>[p.id,p]));
 const matches=p=>(pair==='all'||p.id===pair)&&(type==='all'||p.type===type);
 const matching=pairList.filter(matches),totals=emptyPerformance(),byPair=new Map(matching.map(p=>[p.id,{...p,stats:emptyPerformance()}])),buckets={type:new Map(),breed:new Map(),line:new Map(),month:new Map()};
 const add=(map,key,event)=>{if(!map.has(key))map.set(key,emptyPerformance());accumulate(map.get(key),event);};
 for(const e of events){const p=meta.get(e.id);if(!p||!matches(p)||(year!=='all'&&e.date.slice(0,4)!==year))continue;accumulate(totals,e);accumulate(byPair.get(e.id).stats,e);add(buckets.type,p.type,e);add(buckets.breed,p.breed,e);add(buckets.line,p.line,e);add(buckets.month,e.date.slice(0,7),e);}
 const results=map=>[...map].map(([name,stats])=>({name,stats})).sort((a,b)=>a.name.localeCompare(b.name));
 return {years,pairList,totals,quality,pairs:[...byPair.values()],type:results(buckets.type),breed:results(buckets.breed),line:results(buckets.line),month:results(buckets.month)};
}
function initPerformance(panel,getModel){
 const el=(host,tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;host.append(e);return e;};
 const box=document.createElement('section');box.id='fv574Analytics';box.className='card';panel.querySelector('#fv571Form').before(box);
 el(box,'h3','📊 Breeding Performance & Bloodline Analytics · Phase 57.4');
 el(box,'p','Recorded results only. Plan-linked and older breeding-register results are viewed separately to avoid counting the same hatch twice. Practice data is never mixed with real results.');
 const fields=el(box,'div',undefined,'fv571-grid');
 function select(label,id,options){const l=el(fields,'label',label),s=el(l,'select');s.id=id;for(const [v,t] of options)s.add(new Option(t,v));return s;}
 const source=select('Result source','fv574Source',[['plan','Plan-linked progress'],['legacy','Older breeding register']]),scope=select('Records','fv574Scope',[['real','Real only'],['practice','Practice only']]),year=select('Result year','fv574Year',[['all','All years']]),type=select('Pairing type','fv574Type',[['all','All types'],...types.map(t=>[t,t])]),pair=select('Pair / group','fv574Pair',[['all','All groups']]);
 const status=el(box,'p','Refresh birds & plans to load analytics.');status.id='fv574Status';status.setAttribute('role','status');
 const body=el(box,'div');body.id='fv574Body';body.hidden=true;
 const css=el(box,'style');css.textContent='#fv574Analytics{min-width:0;background:#f3f6ef;border:1px solid #bfd0ba;border-radius:12px;padding:12px;margin:14px 0}#fv574Analytics .fv574-card{min-width:0;overflow-wrap:anywhere;background:white;border:1px solid #c5d3c0;border-radius:9px;padding:10px;margin:6px 0}#fv574Analytics .fv574-rate{font-size:1.45rem;display:block}#fv574Analytics .fv574-track{height:6px;background:#e2e7de;border-radius:5px;overflow:hidden;margin:6px 0}#fv574Analytics .fv574-fill{height:100%;background:#416b50}#fv574Analytics details{margin:12px 0}#fv574Analytics summary{cursor:pointer;font-weight:650}#fv574Analytics .fv574-list{max-height:540px;overflow:auto}#fv574Analytics p{overflow-wrap:anywhere}';
 const controls=[source,scope,year,type,pair];
 function reset(clear=false){for(const c of controls)c.disabled=true;body.hidden=true;body.replaceChildren();status.textContent='Refresh birds & plans to load analytics.';if(clear){source.value='plan';scope.value='real';type.value='all';year.replaceChildren(new Option('All years','all'));pair.replaceChildren(new Option('All groups','all'));}}
 const percent=r=>r.denominator>0?(100*r.numerator/r.denominator).toFixed(1)+'%':'Not recorded';
 function rateLine(r){return r.denominator>0?percent(r)+' ('+r.numerator+'/'+r.denominator+' across '+r.entries+' result(s))':'Not recorded (no valid paired counts)';}
 function summary(s){return 'Events: '+s.entries+' · Eggs collected: '+(s.eggEntries?s.eggs:'—')+' · Hatched: '+(s.hatchEntries?s.hatched:'—')+' · Survived: '+(s.survivalEntries?s.survived:'—');}
 function draw(){
  const m=getModel();if(!m){reset();return;}
  const fy=year.value,fp=pair.value;
  let data=performance(m,{source:source.value,practice:scope.value==='practice',year:fy,type:type.value,pair:fp});
  year.replaceChildren(new Option('All years','all'));for(const y of data.years)year.add(new Option(y,y));year.value=data.years.includes(fy)?fy:'all';
  pair.replaceChildren(new Option('All groups','all'));for(const p of data.pairList)pair.add(new Option(p.name+' · '+p.state,p.id));pair.value=data.pairList.some(p=>p.id===fp)?fp:'all';
  if(fy!==year.value||fp!==pair.value){draw();return;}
  for(const c of controls)c.disabled=false;body.hidden=false;body.replaceChildren();
  status.textContent=(scope.value==='practice'?'PRACTICE results only':'Real results only')+' · '+(source.value==='legacy'?'Older breeding register':'Plan-linked progress');
  const grid=el(body,'div',undefined,'fv571-grid');
  for(const [label,r] of [['Fertility · fertile / checked',data.totals.fertility],['Hatch rate · hatched / set',data.totals.hatchRate],['Survival · survived / hatched',data.totals.survivalRate]]){const c=el(grid,'div',undefined,'fv574-card');el(c,'span',label);el(c,'strong',percent(r),'fv574-rate');if(r.denominator){const track=el(c,'div',undefined,'fv574-track'),fill=el(track,'div',undefined,'fv574-fill');fill.style.width=(100*r.numerator/r.denominator)+'%';el(c,'p',r.numerator+' / '+r.denominator+' · '+r.entries+' valid result(s)');}else el(c,'p','No valid paired counts.');}
  el(body,'p',summary(data.totals));
  el(body,'p','Rates use only valid numerator/denominator counts on the same result: eggs collected are not eggs set. Missing values are not zero. Counts are recorded events, not unique animals.');
  function list(title,items,open=false,detail=false){const d=el(body,'details');d.open=open;el(d,'summary',title+' ('+items.length+')');const host=el(d,'div',undefined,'fv574-list');if(!items.length)el(host,'p','No matching records.');for(const p of items.slice(0,100)){const s=p.stats,c=el(host,'article',undefined,'fv574-card');el(c,'strong',p.name);if(detail){el(c,'p',p.state+' · '+p.type+' · '+p.breed+' · '+p.line);if(p.goal)el(c,'p','Goal: '+p.goal+' (text goal; no numerical target inferred)');}el(c,'p',summary(s));el(c,'p','Fertility: '+rateLine(s.fertility)+' · Hatch: '+rateLine(s.hatchRate)+' · Survival: '+rateLine(s.survivalRate));if(s.invalid)el(c,'p',s.invalid+' conflicting or malformed value(s); affected metrics excluded.');}if(items.length>100)el(host,'p','Showing first 100; use the filters to narrow the results.');}
  list('Performance by pair / group',data.pairs,true,true);list('Purebred / crossbred comparison',data.type);list('Breed combinations',data.breed);list('Bloodline combinations',data.line);list('Monthly results',data.month);
  const q=data.quality;el(body,'p','Data review (all dates in selected record source): '+q.unlinked+' unlinked/removed parent record(s) · '+q.mismatched+' practice mismatch(es) · '+q.invalidDate+' missing/invalid date(s) · '+q.unsupported+' non-count event(s). '+data.totals.invalid+' conflicting/malformed count(s) in filtered results.');
 }
 source.onchange=scope.onchange=()=>{year.value='all';type.value='all';pair.value='all';draw();};for(const c of [year,type,pair])c.onchange=draw;reset(true);return {draw,reset};
}

// Phase 57.5: yearly, pairing-specific targets. A goal is not an inventory transaction.
const goalKeys=[['eggs','Eggs collected','eggEntries'],['hatched','Chicks hatched','hatchEntries'],['survived','Chicks survived','survivalEntries']];
const goalYear=v=>/^\d{4}$/.test(str(v))&&Number(v)>=1900&&Number(v)<=9999;
const canonical=v=>v&&typeof v==='object'?(Array.isArray(v)?v.map(canonical):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]))):v;
const goalMap=p=>p.fv575_goals&&typeof p.fv575_goals==='object'&&!Array.isArray(p.fv575_goals)?p.fv575_goals:{};
const yearGoal=(p,year)=>goalMap(p)[String(year)]&&typeof goalMap(p)[String(year)]==='object'?goalMap(p)[String(year)]:null;
const goalTarget=v=>{const n=safeCount(v);return n!==null&&n>0?n:null;};
function buildGoals(r,input){
 const p=r?.payload,y=str(input.year);if(!p||!present(p)||p.fv426_pair_plan!==true)throw Error('Choose an available saved pairing.');
 if(!goalYear(y))throw Error('Choose a valid season year.');
 const goal={};for(const [key,label] of goalKeys){const v=input[key];if(supplied(v)&&goalTarget(v)===null)throw Error(label+' target must be a whole number from 1 to 100,000 or left blank.');goal[key]=supplied(v)?goalTarget(v):null;}
 if(goal.hatched!==null&&goal.survived!==null&&goal.survived>goal.hatched)throw Error('Survivor target cannot exceed hatch target.');
 // Eggs collected and hatched may be in different years or use previously collected eggs; no guessed link.
 const deadline=str(input.deadline);if(deadline&&(!validDate(deadline)||deadline.slice(0,4)!==y))throw Error('Deadline must be a valid date in the selected season year.');
 const traits=str(input.traits),bloodline=str(input.bloodline);if(traits.length>500||bloodline.length>500)throw Error('Keep each text goal within 500 characters.');
 if(!goalKeys.some(([k])=>goal[k]!==null)&&!traits&&!bloodline&&!deadline)throw Error('Enter at least one target, deadline or text goal. Use the explicit clear-goal button to remove a saved goal.');
 return {...p,fv575_goals:{...goalMap(p),[y]:{...goal,deadline,traits,bloodline,updated_at:new Date().toISOString()}}};
}
function clearGoals(r,year){
 const p=r?.payload,y=str(year);if(!p||!present(p)||p.fv426_pair_plan!==true||!goalYear(y)||!yearGoal(p,y))throw Error('No saved goal for this season.');
 const goals={...goalMap(p)};delete goals[y];return {...p,fv575_goals:goals};
}
function goalPerformance(m,filters={},today=localToday()){
 const year=goalYear(filters.year)?String(filters.year):today.slice(0,4),test=filters.practice===true;
 const data=performance(m,{source:'plan',practice:test,year}),byId=new Map(data.pairs.map(p=>[p.id,p]));
 const all=m.plans.filter(r=>present(r.payload)&&practice(r.payload)===test),years=new Set([today.slice(0,4),year,String(Number(today.slice(0,4))+1)]);
 const aggregate=Object.fromEntries(goalKeys.map(([k])=>[k,{target:0,actual:0,groups:0,withCounts:0,missing:0,met:0}]));
 let configured=0,complete=0,attention=0;
 const cards=[],options=[];
 for(const r of all){const id=String(r.id),p=r.payload,g=lifecycleGroup(p),meta=byId.get(id);if(!meta)continue;
  for(const y of Object.keys(goalMap(p)))if(goalYear(y))years.add(y);
  for(const d of [p.fv426_date,g?.started])if(validDate(str(d)))years.add(String(d).slice(0,4));
  const goal=yearGoal(p,year),stats=meta.stats,state=effectiveStatus(p),counts=goalKeys.map(([key,label,entry])=>({key,label,target:goalTarget(goal?.[key]),actual:stats[entry]>0?stats[key]:null}));
  const numerical=counts.filter(v=>v.target!==null);const fullyMet=numerical.length>0&&numerical.every(v=>v.actual!==null&&v.actual>=v.target);
  const due=validDate(str(goal?.deadline))&&goal.deadline<today,hasGap=numerical.some(v=>v.actual===null||v.actual<v.target),excluded=state==='Cancelled';
  let status=!goal?'No goal set':excluded?'Cancelled — excluded from totals':fullyMet?'Numeric targets met':due&&hasGap?'Needs attention — deadline passed':numerical.length&&numerical.every(v=>v.actual===null)?'Waiting for recorded counts':numerical.length?'In progress':due?'Text goal — review deadline':'Text goal / deadline only';
  if(goal&&!excluded){configured++;if(fullyMet)complete++;if(due&&(hasGap||!numerical.length))attention++;for(const v of numerical){const t=aggregate[v.key];t.target+=v.target;t.groups++;if(v.actual===null)t.missing++;else{t.actual+=v.actual;t.withCounts++;if(v.actual>=v.target)t.met++;}}}
  const card={id,name:meta.name,state,type:meta.type,breed:meta.breed,line:meta.line,originalGoal:meta.goal,goal,counts,status,excluded,fullyMet,attention:!!goal&&!excluded&&due&&(hasGap||!numerical.length),entries:stats.entries};
  options.push(card);
  if(goal||[p.fv426_date,g?.started].some(d=>validDate(str(d))&&String(d).slice(0,4)===year)||stats.entries>0)cards.push(card);
 }
 for(const y of data.years)years.add(y);
 const sort=(a,b)=>Number(b.attention)-Number(a.attention)||a.name.localeCompare(b.name);
 return {year,years:[...years].filter(goalYear).sort().reverse(),options:options.sort(sort),cards:cards.sort(sort),aggregate,configured,complete,attention};
}
function initGoals(panel,getModel,action){
 const el=(host,tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;host.append(e);return e;};
 const box=document.createElement('section');box.id='fv575Goals';box.className='card';panel.querySelector('#fv571Form').before(box);
 el(box,'h3','🎯 Breeding Goals & Season Targets · Phase 57.5');
 el(box,'p','Set planned targets for individual pairings in a calendar year. Progress uses recorded plan-linked events by event date, not predicted hatches or physical inventory. Practice and real goals stay separate.');
 const filters=el(box,'div',undefined,'fv571-grid');
 function select(host,label,id,opts){const l=el(host,'label',label),s=el(l,'select');s.id=id;for(const [v,t] of opts)s.add(new Option(t,v));return s;}
 const today=localToday(),defaultYear=String(Number(today.slice(0,4))+(today.slice(5,7)==='12'?1:0));
 const year=select(filters,'Season year','fv575Year',[[defaultYear,defaultYear]]),scope=select(filters,'Records','fv575Scope',[['real','Real only'],['practice','Practice only']]);
 const status=el(box,'p','Refresh birds & plans to manage goals.');status.id='fv575Status';status.setAttribute('role','status');
 const body=el(box,'div');body.hidden=true;body.id='fv575Body';
 const summary=el(body,'div');summary.id='fv575Summary';
 const form=el(body,'fieldset');form.id='fv575Form';el(form,'legend','Set or update pairing goals');
 const grid=el(form,'div',undefined,'fv571-grid'),pair=select(grid,'Saved pairing','fv575Pair',[['','Choose saved pairing']]);
 const field=(host,label,id,type)=>{const l=el(host,'label',label),e=el(l,type==='textarea'?'textarea':'input');e.id=id;if(type!=='textarea')e.type=type;return e;};
 const inputs={};for(const [k,label] of goalKeys){const x=field(grid,label+' target (optional)','fv575'+k[0].toUpperCase()+k.slice(1),'number');x.min='1';x.max='100000';x.step='1';inputs[k]=x;}
 const deadline=field(grid,'Review deadline (optional)','fv575Deadline','date'),traits=field(form,'Desired traits (optional)','fv575Traits','textarea'),bloodline=field(form,'Bloodline preservation goal (optional)','fv575Bloodline','textarea');traits.maxLength=500;bloodline.maxLength=500;
 const note=el(form,'p','Leave unknown or unneeded targets blank. A zero recorded count is different from no recorded count. Numeric chick targets are not automatic inventory actions.');
 const buttons=el(form,'div',undefined,'fv571-actions'),save=el(buttons,'button','Save season goals'),clear=el(buttons,'button','Clear goals for selected year');save.type=clear.type='button';save.id='fv575Save';clear.id='fv575Clear';clear.className='secondary';
 const list=el(body,'div');list.id='fv575List';
 const css=el(box,'style');css.textContent='#fv575Goals{min-width:0;background:#f3f6ef;border:1px solid #bfd0ba;border-radius:12px;padding:12px;margin:14px 0}#fv575Goals .fv575-card{min-width:0;overflow-wrap:anywhere;border:1px solid #c5d3c0;background:white;border-radius:9px;padding:10px;margin:7px 0}#fv575Goals .fv575-track{height:7px;background:#dce5d8;border-radius:5px;overflow:hidden;margin:7px 0}#fv575Goals .fv575-fill{height:100%;background:#416b50}#fv575Goals .fv575-attention{color:#825315;font-weight:600}#fv575Goals #fv575List{max-height:650px;overflow:auto}';
 let data=null,snapshot=null;
 const chosen=()=>snapshot?.plans.find(r=>String(r.id)===pair.value);
 function say(t){status.textContent=t;}
 function clearFields(){for(const el of [...Object.values(inputs),deadline,traits,bloodline])el.value='';}
 function fill(){clearFields();const r=chosen(),g=r&&yearGoal(r.payload,year.value);save.disabled=!r;clear.disabled=!g;deadline.min=year.value+'-01-01';deadline.max=year.value+'-12-31';if(!g)return;for(const [k] of goalKeys)inputs[k].value=goalTarget(g[k])??'';deadline.value=validDate(str(g.deadline))?g.deadline:'';traits.value=str(g.traits);bloodline.value=str(g.bloodline);}
 function progress(host,n,target,partial=false){if(target===null||target<=0){el(host,'p',n===null?'Not recorded · no target set':n+' recorded · no target set');return;}if(n===null){el(host,'p','Not recorded / '+target+' target');return;}const pct=100*n/target;el(host,'p',n+' / '+target+' · '+pct.toFixed(1)+'%'+(partial?' recorded (incomplete coverage)':''));const bar=el(host,'div',undefined,'fv575-track');el(bar,'div',undefined,'fv575-fill').style.width=Math.min(100,pct)+'%';}
 function reset(clearAll=false){snapshot=data=null;body.hidden=true;scope.disabled=year.disabled=true;pair.replaceChildren(new Option('Choose saved pairing',''));clearFields();summary.replaceChildren();list.replaceChildren();save.disabled=clear.disabled=true;if(clearAll){scope.value='real';year.replaceChildren(new Option(defaultYear,defaultYear));}say('Refresh birds & plans to manage goals.');}
 function draw(){snapshot=getModel();if(!snapshot){reset();return;}const y=year.value||defaultYear,old=pair.value;
  data=goalPerformance(snapshot,{year:y,practice:scope.value==='practice'});year.replaceChildren();for(const v of data.years)year.add(new Option(v,v));year.value=data.year;year.disabled=scope.disabled=false;body.hidden=false;
  pair.replaceChildren(new Option('Choose saved pairing',''));for(const p of data.options)pair.add(new Option(p.name+' · '+p.state,p.id));pair.value=data.options.some(p=>p.id===old)?old:'';fill();form.disabled=!data.options.length;
  say((scope.value==='practice'?'PRACTICE goals only':'Real goals only')+' · '+data.year+' · '+data.configured+' configured pairing(s)');
  summary.replaceChildren();el(summary,'h4','Season progress');el(summary,'p',data.complete+' pairing(s) met all numeric targets · '+data.attention+' need deadline review. Cancelled plans are excluded from totals.');
  const g=el(summary,'div',undefined,'fv571-grid');for(const [k,label] of goalKeys){const t=data.aggregate[k],c=el(g,'article',undefined,'fv575-card');el(c,'strong',label);if(!t.groups)el(c,'p','No targets set.');else{progress(c,t.withCounts?t.actual:null,t.target,t.missing>0);el(c,'p',t.met+' of '+t.groups+' target pairing(s) met · '+t.missing+' without recorded counts.');}}
  list.replaceChildren();el(list,'h4','Pairing targets ('+data.cards.length+')');if(!data.cards.length)el(list,'p','No pairing goals or recorded results for this year. Use the form above to set a goal.');
  for(const p of data.cards.slice(0,100)){const c=el(list,'article',undefined,'fv575-card');el(c,'strong',p.name);el(c,'p',p.state+' · '+p.type+' · '+p.breed+' · '+p.line);el(c,'p',p.status,p.attention?'fv575-attention':undefined);if(p.originalGoal)el(c,'p','Original breeding goal: '+p.originalGoal);if(p.goal){if(p.goal.deadline)el(c,'p','Review deadline: '+p.goal.deadline);if(p.goal.traits)el(c,'p','Desired traits: '+p.goal.traits);if(p.goal.bloodline)el(c,'p','Bloodline goal: '+p.goal.bloodline);}
   for(const v of p.counts){el(c,'strong',v.label);progress(c,v.actual,v.target);}
   const b=el(c,'button',p.goal?'Edit goals':'Set goals');b.type='button';b.className='secondary';b.onclick=()=>{pair.value=p.id;fill();form.scrollIntoView({block:'start'});};
  }if(data.cards.length>100)el(list,'p','Showing first 100 pairings; use the saved pairing selector to edit other goals.');
 }
 year.onchange=scope.onchange=()=>{pair.value='';draw();};pair.onchange=fill;
 save.onclick=()=>{const r=chosen(),input={year:year.value,deadline:deadline.value,traits:traits.value,bloodline:bloodline.value};for(const [k] of goalKeys)input[k]=inputs[k].value;try{buildGoals(r,input);}catch(e){say(e.message||String(e));return;}action('goals',r,input);};
 clear.onclick=()=>{const r=chosen();if(!r||!yearGoal(r.payload,year.value))return;if(root.confirm('Clear only the saved '+year.value+' goal settings? Pairing, progress and breeding history will remain.'))action('clearGoals',r,{year:year.value});};
 reset(true);return {draw,reset,say};
}

// Phase 57.6: reference-only provenance, not a stock movement or pedigree assignment.
// Older breeding-register records have their own stable IDs and pair-specific egg logs.
const traceGroupKind=r=>r?.payload?.fv426_pair_plan===true?'planner':r?.payload?.fv_breeding_pair===true?'register':'';
function traceGroupInfo(r){
 const p=r?.payload;if(!p||!present(p))return null;
 if(traceGroupKind(r)==='planner')return lifecycleGroup(p);
 if(traceGroupKind(r)!=='register')return null;
 const state=low(p.state||'Active');if(!['active','ended'].includes(state))return null;
 return {state:state==='ended'?'Ended':'Active',name:str(p.name),male:str(p.male),female:str(p.female),male_id:'',female_id:'',breed:str(p.breed),bloodline:str(p.bloodline),started:str(p.started),ended:validDate(str(p.ended))?str(p.ended):'',practice:practice(p)};
}
function traceGroups(m,test){return [...new Map([...m.actual,...m.plans].map(r=>[str(r.id),r])).values()].filter(r=>present(r.payload)&&practice(r.payload)===test&&['Active','Ended'].includes(traceGroupInfo(r)?.state));}
function traceEggInfo(e){const p=e.payload;return p.fv_egg_collection===true?{date:str(p.date),count:p.eggs,kind:'register',hatching:Number.isSafeInteger(p.hatching)?p.hatching:null,undecided:Number.isSafeInteger(p.undecided)?p.undecided:null}:{date:str(p.fv427_date),count:p.fv427_eggs,kind:'planner',hatching:null,undecided:null};}
function traceEggs(m,r){
 const g=traceGroupInfo(r),kind=traceGroupKind(r);if(!g)return [];
 return (kind==='register'?m.records:m.events).filter(e=>{
  const p=e.payload,x=traceEggInfo(e),d=x.date;if(e.record_type!=='hatch'||!present(p)||!Number.isSafeInteger(x.count)||x.count<=0||!validDate(d)||d>localToday()||validDate(str(g.started))&&d<g.started||g.ended&&d>g.ended)return false;
  if(kind==='register'){
   if(p.fv_egg_collection!==true||str(p.pair_id)!==str(r.id)||str(p.pen_id)||!practice(r.payload)&&isPracticeEvent(p))return false;
   if([p.eating,p.hatching,p.discarded,p.undecided].every(n=>Number.isSafeInteger(n)&&n>=0)&&p.eating+p.hatching+p.discarded+p.undecided===x.count&&p.hatching+p.undecided===0)return false;
   return true;
  }
  return p.fv_egg_collection!==true&&p.fv573_group_event===true&&str(p.fv427_plan_id)===str(r.id)&&isPracticeEvent(p)===practice(r.payload)&&p.fv427_kind==='eggs'&&validDate(str(g.started));
 });
}

// Pen collections never establish group identity by themselves. Manual selection is
// a user-attested association, isolated from the original egg and stock records.
function tracePenInfo(m,e){
 const p=e?.payload||{},id=str(p.pen_id),r=m.tracePens?.get(id)||m.records.find(r=>r.record_type==='pen'&&str(r.id)===id);
 return {id,name:str(p.pen_name)||str(r?.payload?.name)||(id==='yard'?'Free range / Yard':'Saved pen '+id),practice:isPracticeEvent(p)||testLabel(p.pen_name)||!!(r&&practice(r.payload))};
}
function tracePenEggs(m,r){
 const g=traceGroupInfo(r);if(!g)return [];
 return m.records.filter(e=>{
  const p=e.payload,x=traceEggInfo(e),d=x.date;if(e.record_type!=='hatch'||p.fv_egg_collection!==true||!present(p)||!str(p.pen_id)||str(p.pair_id)||!Number.isSafeInteger(x.count)||x.count<=0||!validDate(d)||d>localToday()||validDate(str(g.started))&&d<g.started||g.ended&&d>g.ended)return false;
  if(tracePenInfo(m,e).practice!==practice(r.payload))return false;
  if([p.eating,p.hatching,p.discarded,p.undecided].every(n=>Number.isSafeInteger(n)&&n>=0)&&p.eating+p.hatching+p.discarded+p.undecided===x.count&&p.hatching+p.undecided===0)return false;
  return true;
 }).sort((a,b)=>traceEggInfo(b).date.localeCompare(traceEggInfo(a).date)||str(a.id).localeCompare(str(b.id)));
}
function traceBatches(m){return m.records.filter(r=>r.record_type==='hatch'&&r.payload.incubation_batch===true&&present(r.payload)&&!practice(r.payload));}
function traceBatch(m,b){
 const events=m.records.filter(r=>r.record_type==='hatch'&&present(r.payload)&&r.payload.incubation_management_event===true&&str(r.payload.batch_id)===str(b.id)).sort((a,z)=>str(a.created_at).localeCompare(str(z.created_at)));
 const last=events.filter(r=>r.payload.action==='batch_correction').at(-1)?.payload.changes;
 return {...b.payload,...(last&&typeof last==='object'?last:{})};
}
function traceBuild(m,target,input,test=false){
 const r=traceGroups(m,test).find(r=>str(r.id)===str(input.group)),g=traceGroupInfo(r);
 if(!r||!g)throw Error('Choose an activated group or existing active/ended breeding-register group from this record category.');
 const source=str(input.collection_source)||'group';if(!['group','pen'].includes(source))throw Error('Choose a valid collection source.');
 const e=(source==='pen'?tracePenEggs(m,r):traceEggs(m,r)).find(e=>str(e.id)===str(input.egg));
 if(!e)throw Error(source==='pen'?'Choose an eligible saved pen egg collection.':'Choose a saved positive egg collection from this group.');
 const x=traceEggInfo(e),mode=str(input.mode);
 if(source==='pen'&&(input.penConfirm!==true||mode!=='mixed'))throw Error('For a pen collection, explicitly confirm manual association and select mixed / uncertain source.');
 if(!['single','mixed'].includes(mode)||input.confirm!==true)throw Error('Choose a source description and confirm the association.');
 let label='',batchDate='';
 if(test){if(str(target.id)!==str(r.id))throw Error('Practice must stay on the selected practice group.');label=str(input.label);if(!label||label.length>100)throw Error('Enter a simulated batch name, up to 100 characters.');}
 else {const b=traceBatches(m).find(b=>str(b.id)===str(target.id));if(!b)throw Error('Choose an existing non-practice incubation batch.');const p=traceBatch(m,b);label=str(p.name)||'Unnamed batch';batchDate=str(p.set_date);if(!validDate(batchDate)||batchDate<x.date)throw Error('Batch set date must be on or after the selected egg collection date.');}
 const key=test?'fv576_practice_trace':'fv576_trace',old=target.payload[key];
 if(old?.state==='Linked')throw Error('This record already has a source link. Unlink it before making a correction.');
 return {...target.payload,[key]:{state:'Linked',practice:test,group_id:str(r.id),egg_id:str(e.id),egg_date:x.date,source_kind:traceGroupKind(r),collection_source:source,...(source==='pen'?{pen_id:tracePenInfo(m,e).id,pen_name:tracePenInfo(m,e).name,collection_eggs:x.count}:{}),mode,label,set_date:batchDate,group_name:str(g.name),male_id:str(g.male_id),female_id:str(g.female_id),male:str(g.male),female:str(g.female),breed:str(g.breed),bloodline:str(g.bloodline),linked_at:new Date().toISOString()}};
}
function traceUnlink(target,test=false){
 const key=test?'fv576_practice_trace':'fv576_trace',old=target?.payload?.[key];
 if(!old||old.state!=='Linked'||old.practice!==test)throw Error('Choose a saved source link.');
 return {...target.payload,[key]:{...old,state:'Unlinked',unlinked_at:new Date().toISOString()}};
}
function traceDetails(m,b,t){
 const group=traceGroups(m,false).find(r=>str(r.id)===str(t.group_id));
 const manual=t.collection_source==='pen',egg=group&&(manual?tracePenEggs(m,group):traceEggs(m,group)).find(e=>str(e.id)===str(t.egg_id));
 const batch=traceBatch(m,b),g=traceGroupInfo(group),valid=!!egg&&!!g&&(!t.source_kind||t.source_kind===traceGroupKind(group))&&validDate(str(batch.set_date))&&batch.set_date>=traceEggInfo(egg).date&&traceEggInfo(egg).date===t.egg_date&&(!manual||tracePenInfo(m,egg).id===t.pen_id&&traceEggInfo(egg).count===t.collection_eggs)&&['name','male','female','breed','bloodline'].every(k=>str(g[k])===str(t[k==='name'?'group_name':k]));
 const groups=m.records.filter(r=>r.record_type==='hatch'&&present(r.payload)&&!practice(r.payload)&&r.payload.nursery_group===true&&str(r.payload.incubation_batch_id)===str(b.id));
 const gIds=new Set(groups.map(g=>str(g.id)));
 const birds=[...m.all.values()].filter(r=>!practice(r.payload)&&gIds.has(str(r.payload.nursery_group_id)));
 const results=m.records.filter(r=>r.record_type==='hatch'&&present(r.payload)&&!practice(r.payload)&&r.payload.incubation_hatch_result===true&&str(r.payload.batch_id)===str(b.id)).sort((a,z)=>str(a.created_at).localeCompare(str(z.created_at)));
 const parentLinks=m.records.filter(r=>r.record_type==='hatch'&&present(r.payload)&&!practice(r.payload)&&r.payload.fv424_parent_link===true);
 return {batch,valid,groups,birds:birds.map(b=>{const links=parentLinks.filter(l=>str(l.payload.fv424_child_id)===str(b.id));const complete=links.length===1&&str(links[0].payload.fv424_mother_id)&&str(links[0].payload.fv424_father_id);return {bird:b,pedigree:complete?(manual?'Individual parents recorded separately; manual pen source does not establish pedigree':!t.female_id||!t.male_id?'Individual parents recorded separately; register source has no verified bird IDs':str(links[0].payload.fv424_mother_id)===t.female_id&&str(links[0].payload.fv424_father_id)===t.male_id?'Recorded individual parents match source pair':'Recorded individual parents differ from source pair — review'):links.length?'Individual parentage incomplete or conflicting — review':'Individual parents not recorded'};}),result:results.at(-1)?.payload};
}
function initTrace(panel,getModel,action){
 const el=(host,tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;host.append(e);return e;};
 const box=el(panel,'section');box.id='fv576Trace';box.className='card';panel.querySelector('#fv571Form').before(box);
 el(box,'h3','🥚 Breeding Egg-to-Hatch Traceability · Phase 57.6.2');
 el(box,'p','Use either an existing breeding-register group or an activated planner group. Link an exact group collection or manually associate a previously saved pen collection with an incubation batch. Follow saved batch, nursery and bird IDs. This records a source association only; it does not assign individual parents, move stock or add counts.');
 const select=(host,label,id,opts)=>{const s=el(el(host,'label',label),'select');s.id=id;for(const [v,t] of opts)s.add(new Option(t,v));return s;};
 const scope=select(box,'Records','fv576Scope',[['real','Real only'],['practice','Practice simulation only']]);
 const status=el(box,'p','Refresh birds & plans to load source records.');status.id='fv576Status';status.setAttribute('role','status');
 const body=el(box,'div');body.id='fv576Body';body.hidden=true;
 const form=el(body,'fieldset');el(form,'legend','Record a breeding egg source');
 const grid=el(form,'div',undefined,'fv571-grid');
 const group=select(grid,'Saved breeding group','fv576Group',[['','Choose group']]),source=select(grid,'Collection source','fv576CollectionSource',[['group','Saved group collection'],['pen','Saved pen collection — manual link']]),pen=select(grid,'Filter pen','fv576Pen',[['','All eligible pens']]),egg=select(grid,'Recorded egg collection','fv576Egg',[['','Choose collection']]),batch=select(grid,'Existing incubation batch','fv576Batch',[['','Choose batch']]);
 const hint=el(form,'p','');hint.id='fv576Hint';
 const nameLabel=el(grid,'label','Simulated batch name'),name=el(nameLabel,'input');name.id='fv576Label';name.maxLength=100;
 const mode=select(form,'Source description','fv576Mode',[['','Choose source description'],['single','Recorded group is the sole known source of the batch'],['mixed','Group contributed eggs; batch is mixed or parentage uncertain']]);
 const cl=el(form,'label'),confirm=el(cl,'input');confirm.type='checkbox';confirm.id='fv576Confirm';cl.append(document.createTextNode(' I confirm this is the recorded egg source, not proof of individual parentage.'));
 const pl=el(form,'label'),pc=el(pl,'input');pc.type='checkbox';pc.id='fv576PenConfirm';pl.append(document.createTextNode(' I confirm this previously recorded pen collection includes eggs from the selected breeding group. I understand this is a manual source association, not verified parentage or an egg-stock transfer.'));
 const save=el(form,'button','Save source link');save.type='button';save.id='fv576Save';
 const list=el(body,'div');list.id='fv576List';
 const css=el(box,'style');css.textContent='#fv576Trace{min-width:0;background:#f3f6ef;border:1px solid #bfd0ba;border-radius:12px;padding:12px;margin:14px 0}#fv576Trace .fv576-entry{overflow-wrap:anywhere;background:white;border:1px solid #c5d3c0;border-radius:9px;padding:10px;margin:7px 0}#fv576List{max-height:650px;overflow:auto}#fv576Trace [hidden]{display:none!important}';
 let m=null;const test=()=>scope.value==='practice',say=t=>status.textContent=t;
 function options(s,prompt,rows,label){const prior=s.value;s.replaceChildren(new Option(prompt,''));for(const r of rows)s.add(new Option(label(r),str(r.id)));if(rows.some(r=>str(r.id)===prior))s.value=prior;}
 const selected=()=>m&&traceGroups(m,test()).find(r=>str(r.id)===group.value);
 function fill(){
  const r=selected(),manual=source.value==='pen',eggs=r?(manual?tracePenEggs(m,r):traceEggs(m,r)):[];pen.parentElement.hidden=!manual;pl.hidden=!manual;
  const ps=manual?[...new Map(eggs.map(e=>{const p=tracePenInfo(m,e);return [p.id,{id:p.id,name:p.name}];})).values()].sort((a,b)=>a.name.localeCompare(b.name)):[];
  options(pen,'All eligible pens',ps,p=>p.name);const shown=manual&&pen.value?eggs.filter(e=>tracePenInfo(m,e).id===pen.value):eggs;
  options(egg,'Choose collection',shown,e=>{const x=traceEggInfo(e);return (manual?tracePenInfo(m,e).name+' · ':'')+x.date+' · '+x.count+' recorded eggs'+(x.hatching!==null?' ('+x.hatching+' marked hatching)':'');});
  mode.querySelector('option[value="single"]').disabled=manual;if(manual)mode.value='mixed';
  hint.textContent=!r?'Choose an existing register group or an activated planner group.':manual?(shown.length?'Select an existing pen collection only if you know it includes eggs from this group. This manual association is recorded as mixed / uncertain; no existing eggs are added or moved.':'No eligible pen collections for this group and record category. Check collection dates and the actual pairing date; do not enter the same eggs again.'):!eggs.length?'No eligible group-specific egg collections. If you logged eggs by pen, change Collection source to Saved pen collection — manual link. Do not re-enter eggs.':traceGroupKind(r)==='register'?'Existing register egg collection — no activation or duplicate group needed.':'Planner-linked egg collection';
  save.disabled=!r||!egg.value;confirm.checked=false;pc.checked=false;
 }
 function reset(clear=false){m=null;body.hidden=true;scope.disabled=true;for(const [s,p] of [[group,'Choose group'],[egg,'Choose collection'],[batch,'Choose batch']])s.replaceChildren(new Option(p,''));name.value='';mode.value='';confirm.checked=false;pc.checked=false;save.disabled=true;pen.replaceChildren(new Option('All eligible pens',''));list.replaceChildren();if(clear){scope.value='real';source.value='group';}say('Refresh birds & plans to load source records.');}
 function draw(){m=getModel();if(!m){reset();return;}scope.disabled=false;body.hidden=false;const sim=test(),groups=traceGroups(m,sim),batches=traceBatches(m);batch.parentElement.hidden=sim;nameLabel.hidden=!sim;options(group,'Choose group',groups,r=>(traceGroupInfo(r).name||r.id)+' · '+(traceGroupKind(r)==='register'?'Existing register':'Activated planner')+(sim?' · PRACTICE':''));options(batch,'Choose batch',sim?[]:batches.filter(r=>r.payload.fv576_trace?.state!=='Linked'),r=>{const p=traceBatch(m,r);return (p.name||'Unnamed batch')+' · '+(p.set_date||'Date unknown')+' · '+(p.eggs_set??'Unknown')+' eggs set';});fill();
  const records=sim?groups:batches,key=sim?'fv576_practice_trace':'fv576_trace',linked=records.filter(r=>r.payload[key]?.state==='Linked'&&r.payload[key]?.practice===sim);
  say((sim?'PRACTICE simulation only — no real incubation batches':'Real saved records only')+' · '+linked.length+' linked source(s)');
  list.replaceChildren();el(list,'h4','Saved source links ('+linked.length+')');if(!linked.length)el(list,'p','No saved source links in this category.');
  for(const r of linked){const t=r.payload[key],c=el(list,'article',undefined,'fv576-entry');el(c,'strong',(sim?t.label:traceBatch(m,r).name||t.label)+(sim?' · PRACTICE':''));
   el(c,'p','Recorded source: '+(t.group_name||'Unnamed group')+' · '+(t.source_kind==='register'?'Existing register':'Activated planner')+' · collection '+t.egg_date);if(t.collection_source==='pen')el(c,'p','Manually associated pen collection: '+(t.pen_name||'Saved pen')+' · '+t.collection_eggs+' recorded eggs (reference, not allocated inventory)');el(c,'p',t.mode==='single'?'Sole known group source (not verified individual parentage)':'Mixed / uncertain source — no individual parentage inferred');el(c,'p','Source pair: '+(t.male||'Unknown')+' × '+(t.female||'Unknown')+' · '+(t.breed||'Breed unknown')+' · '+(t.bloodline||'Bloodline unknown'));
   if(sim)el(c,'p','Simulation only. No batch, nursery, birds, egg stock or parent records created.');
   else {const d=traceDetails(m,r,t);if(!d.valid)el(c,'strong','Source references or dates need review; do not rely on this association.');
    el(c,'p','Set: '+(d.batch.set_date||'Unknown')+' · '+(d.batch.eggs_set??'Unknown')+' eggs set');el(c,'p',d.result?'Latest recorded hatch: '+(d.result.hatched??'Unknown')+' hatched · '+(d.result.outcome_date||'Date unknown'):'No linked incubation hatch result yet.');
    el(c,'h5','Linked nursery groups ('+d.groups.length+')');for(const g of d.groups)el(c,'p',(g.payload.name||'Unnamed group')+' · '+(g.payload.hatch_date||'Date unknown')+' · '+(g.payload.brooder_name||'Brooder not specified')+' · '+(g.payload.hatched_count??'Unknown')+' recorded chicks');
    el(c,'h5','Registered birds through nursery IDs ('+d.birds.length+')');for(const x of d.birds){const p=x.bird.payload;el(c,'p',birdName(m,x.bird.id)+' · '+(trashed(p)?'Trash':str(p.status||p.bird_status)||'Active')+' · '+x.pedigree);}el(c,'p','These are existing records, not additional inventory. Source bloodline remains separate from individual pedigree.');
   }
   const b=el(c,'button','Unlink source');b.type='button';b.className='secondary';b.onclick=()=>{if(root.confirm('Remove this source association only? Egg, hatch, nursery and bird records will remain unchanged.'))action('unlinkTrace',r,{practice:sim});};
  }
 }
 scope.onchange=()=>{group.value='';egg.value='';batch.value='';name.value='';mode.value='';source.value='group';draw();};group.onchange=()=>{egg.value='';pen.value='';fill();};source.onchange=()=>{egg.value='';pen.value='';mode.value='';fill();};pen.onchange=()=>{egg.value='';fill();};egg.onchange=()=>{save.disabled=!egg.value;confirm.checked=false;pc.checked=false;};batch.onchange=mode.onchange=()=>{confirm.checked=false;pc.checked=false;};
 save.onclick=()=>{const sim=test(),r=sim?selected():m&&traceBatches(m).find(r=>str(r.id)===batch.value),input={practice:sim,group:group.value,egg:egg.value,label:name.value,mode:mode.value,confirm:confirm.checked,collection_source:source.value,penConfirm:pc.checked};try{if(!r)throw Error('Choose a '+(sim?'practice group':'saved incubation batch')+'.');traceBuild(m,r,input,sim);}catch(e){say(e.message||String(e));return;}action('saveTrace',r,input);};
 reset(true);return {draw,reset,say};
}


// Phase 57.7: read-only, ID-based lineage. Unknown or conflicting parent roles
// are never converted into edges, and incubation source is not a pedigree.
function lineageIndex(m,test=false){
 const roster=new Map([...m.all].filter(([,r])=>practice(r.payload)===test));
 const records=new Map(),unusable=new Set();
 for(const r of m.records){const p=r.payload;if(r.record_type!=='hatch'||p.fv424_parent_link!==true||!present(p))continue;const child=str(p.fv424_child_id);if(!roster.has(child))continue;if(!test&&practice(p)){unusable.add(child);continue;}const a=records.get(child)||[];a.push(p);records.set(child,a);}
 const pedigree=new Map(),up=new Map(),down=new Map();
 for(const [id,r] of roster){
  const rows=records.get(id)||[],role=key=>{const v=new Set(rows.map(p=>str(p[key])));if(v.size>1)return {id:'',state:'conflicting records'};const value=[...v][0];if(!value)return {id:'',state:unusable.has(id)?'practice link withheld':'not recorded'};if(value===id)return {id:'',state:'invalid self-link'};if(!roster.has(value))return {id:'',state:'unavailable or outside record category'};return {id:value,state:'recorded'};};
  let mother=role('fv424_mother_id'),father=role('fv424_father_id');
  if(mother.id&&mother.id===father.id){mother={id:'',state:'same bird in both parent roles'};father={id:'',state:'same bird in both parent roles'};}
  pedigree.set(id,{mother,father,recordCount:rows.length});
  const parents=[mother.id,father.id].filter(Boolean);up.set(id,parents);
  for(const parent of parents){const children=down.get(parent)||[];children.push(id);down.set(parent,children);}
 }
 const nursery=new Map(m.records.filter(r=>r.record_type==='hatch'&&present(r.payload)&&practice(r.payload)===test&&r.payload.nursery_group===true).map(r=>[str(r.id),r]));
 const batches=new Map(m.records.filter(r=>r.record_type==='hatch'&&present(r.payload)&&practice(r.payload)===test&&r.payload.incubation_batch===true).map(r=>[str(r.id),r]));
 return {roster,pedigree,up,down,nursery,batches,test};
}
function lineageWalk(graph,start,max=3){
 const depth=Math.max(1,Math.min(5,Number(max)||3)),seen=new Map([[start,0]]),queue=[start];
 for(let i=0;i<queue.length;i++){const id=queue[i],d=seen.get(id);if(d>=depth)continue;for(const next of graph.get(id)||[]){if(seen.has(next))continue;seen.set(next,d+1);queue.push(next);}}
 // Distinguish actual loops from a shared ancestor or descendant reached twice.
 const colors=new Map(),stack=[{id:start,pos:0}];colors.set(start,1);let cycle=false;
 while(stack.length){const item=stack.at(-1),neighbors=graph.get(item.id)||[];if(item.pos>=neighbors.length){colors.set(item.id,2);stack.pop();continue;}const next=neighbors[item.pos++];if(!seen.has(next))continue;const c=colors.get(next);if(c===1)cycle=true;else if(!c){colors.set(next,1);stack.push({id:next,pos:0});}}
 let more=false;for(const [id,d] of seen)if(d===depth&&(graph.get(id)||[]).some(x=>!seen.has(x)))more=true;
 return {items:queue.slice(1).map(id=>({id,generation:seen.get(id)})),cycle,more};
}
function lineageStatus(p){if(trashed(p))return 'In Trash (historical)';if(yes(p.sold)||low(p.status)==='sold'||low(p.bird_status)==='sold')return 'Sold';return str([p.bird_status,p.status].find(v=>inactive.has(low(v)))||p.bird_status||p.status)||'Active';}
function lineageSource(m,index,id){
 const bird=index.roster.get(id),nid=str(bird?.payload?.nursery_group_id),nursery=index.nursery.get(nid),bid=str(nursery?.payload?.incubation_batch_id),batch=index.batches.get(bid);
 if(!nid)return {message:'No nursery group recorded for this bird.'};
 if(!nursery)return {message:'Saved nursery reference is unavailable or outside this record category.'};
 const groupName=str(nursery.payload.name)||'Unnamed nursery group';
 if(!bid||!batch)return {message:'Nursery: '+groupName+' · incubation batch '+(bid?'unavailable':'not recorded')+'.'};
 const p=traceBatch(m,batch),t=batch.payload.fv576_trace,origin={nursery:groupName,batch:str(p.name)||'Unnamed batch',date:str(nursery.payload.hatch_date||bird.payload.hatch_date),trace:null};
 if(!index.test&&t?.state==='Linked'&&t.practice===false){
  origin.trace={group:str(t.group_name)||'Unnamed group',kind:t.collection_source==='pen'?'Manual pen association':t.source_kind==='register'?'Existing register source':'Planner source',mode:t.mode==='single'?'Sole known group source':'Mixed / uncertain source',bloodline:str(t.bloodline),valid:traceDetails(m,batch,t).valid};
 }
 return origin;
}
function lineageGroupOffspring(m,index,groupId){
 const r=traceGroups(m,index.test).find(r=>str(r.id)===str(groupId)),g=traceGroupInfo(r);
 if(!g)return null;
 const a=str(g.male_id),b=str(g.female_id),hasPairIds=!!a&&!!b&&a!==b&&index.roster.has(a)&&index.roster.has(b),both=[],one=[];
 if(hasPairIds)for(const [id,p] of index.pedigree){const paternal=p.father.id===a,maternal=p.mother.id===b;if(paternal&&maternal)both.push(id);else if(paternal||maternal)one.push(id);}
 // Simulated traces do not identify any actual offspring. Real batch records
 // are joined only by saved nursery and batch IDs, not names or bloodline labels.
 const source=new Map();
 if(!index.test){
  const refs=new Map([...index.batches].filter(([,batch])=>{const t=batch.payload.fv576_trace;return t?.state==='Linked'&&t.practice===false&&str(t.group_id)===str(groupId)&&(!t.source_kind||t.source_kind===traceGroupKind(r));}));
  const valid=new Map();for(const [id,batch] of refs)valid.set(id,traceDetails(m,batch,batch.payload.fv576_trace).valid);
  for(const [id,bird] of index.roster){const n=index.nursery.get(str(bird.payload.nursery_group_id)),bid=str(n?.payload.incubation_batch_id),batch=refs.get(bid);if(batch)source.set(id,{batch:str(traceBatch(m,batch).name)||'Unnamed batch',manual:batch.payload.fv576_trace.collection_source==='pen',valid:valid.get(bid)});}
 }
 return {hasPairIds,both,one,source};
}
function initLineage(panel,getModel){
 const el=(host,tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;host.append(e);return e;};
 const box=el(panel,'section');box.id='fv577Lineage';box.className='card';panel.querySelector('#fv571Form').before(box);el(box,'h3','🌳 Breeding Lineage & Offspring Tracking · Phase 57.7');
 el(box,'p','Explore saved family links, offspring and hatch origins. Read-only: bloodline labels and hatch sources do not establish individual parentage.');
 const filter=el(box,'div',undefined,'fv571-grid');
 function select(host,label,id,opts){const s=el(el(host,'label',label),'select');s.id=id;for(const [v,t] of opts)s.add(new Option(t,v));return s;}
 const scope=select(filter,'Records','fv577Scope',[['real','Real only'],['practice','Practice only']]),depth=select(filter,'Generations','fv577Depth',[['1','1 generation'],['2','2 generations'],['3','3 generations'],['4','4 generations'],['5','5 generations']]);depth.value='3';
 const status=el(box,'p','Refresh birds & plans to explore lineage.');status.id='fv577Status';status.setAttribute('role','status');
 const body=el(box,'div');body.id='fv577Body';body.hidden=true;
 const bird=select(body,'Registered bird (includes historical profiles)','fv577Bird',[['','Choose bird']]);
 const individual=el(body,'div');individual.id='fv577Individual';
 el(body,'h4','Offspring by breeding group');const group=select(body,'Saved breeding group','fv577Group',[['','Choose group']]),groupList=el(body,'div');groupList.id='fv577GroupList';
 const css=el(box,'style');css.textContent='#fv577Lineage{min-width:0;border:1px solid #bfd0ba;background:#f3f6ef;border-radius:12px;padding:12px;margin:14px 0}#fv577Lineage .fv577-card{overflow-wrap:anywhere;border:1px solid #c5d3c0;background:white;border-radius:9px;padding:10px;margin:7px 0}#fv577Lineage .fv577-scroll{max-height:520px;overflow:auto}#fv577Lineage [hidden]{display:none!important}';
 let m=null,index=null;
 const name=id=>birdName(m,id),test=()=>scope.value==='practice';
 const sortIds=ids=>[...ids].sort((a,b)=>name(a).localeCompare(name(b))||str(a).localeCompare(str(b)));
 function replace(s,prompt,ids,label){const old=s.value;s.replaceChildren(new Option(prompt,''));for(const id of ids)s.add(new Option(label(id),id));if(ids.includes(old))s.value=old;}
 function reset(clear=false){m=index=null;body.hidden=true;scope.disabled=depth.disabled=true;bird.replaceChildren(new Option('Choose bird',''));group.replaceChildren(new Option('Choose group',''));individual.replaceChildren();groupList.replaceChildren();if(clear){scope.value='real';depth.value='3';}status.textContent='Refresh birds & plans to explore lineage.';}
 function parentText(id,role){const p=index.pedigree.get(id)?.[role];return p?.id?name(p.id):'Unknown — '+(p?.state||'not recorded');}
 function showBird(id){if(!index?.roster.has(id))return;bird.value=id;renderBird();individual.scrollIntoView({block:'nearest'});}
 function card(host,id,extra=''){
  const r=index.roster.get(id),p=r.payload,c=el(host,'article',undefined,'fv577-card');
  el(c,'strong',name(id));el(c,'p',lineageStatus(p)+' · '+(str(p.breed)||'Breed not recorded')+' · '+(str(p.bloodline||p.line)||'Bloodline not recorded'));if(extra)el(c,'p',extra);
  el(c,'p','Recorded father: '+parentText(id,'father')+' · Recorded mother: '+parentText(id,'mother'));
  const b=el(c,'button','Explore bird');b.type='button';b.className='secondary';b.onclick=()=>showBird(id);return c;
 }
 function renderWalk(host,title,walk,description){
  el(host,'h4',title+' ('+walk.items.length+' unique profiles)');el(host,'p',description);
  if(walk.cycle)el(host,'strong','Recorded family links contain a cycle in this view. Review family records; no repeated profiles counted.');
  if(walk.more)el(host,'p','Additional generations exist beyond the selected depth.');
  if(!walk.items.length){el(host,'p','No eligible recorded links in this view. Unknown does not mean unrelated.');return;}
  const scroll=el(host,'div',undefined,'fv577-scroll');let shown=0;
  for(let d=1;d<=Number(depth.value);d++){const ids=sortIds(walk.items.filter(x=>x.generation===d).map(x=>x.id));if(!ids.length)continue;el(scroll,'h5','Generation '+d+' · '+ids.length+' unique profile(s)');for(const id of ids){if(shown>=200)break;card(scroll,id);shown++;}if(shown>=200)break;}
  if(walk.items.length>shown)el(scroll,'p','Showing first '+shown+' profiles. Select a bird or reduce the generation depth to narrow this view.');
 }
 function renderBird(){
  individual.replaceChildren();if(!index)return;const id=bird.value;if(!index.roster.has(id)){el(individual,'p','Choose a registered bird to see parents, ancestors, offspring and hatch source.');return;}
  const p=index.roster.get(id).payload;el(individual,'h4',name(id));el(individual,'p',lineageStatus(p)+' · '+(str(p.breed)||'Breed not recorded')+' · '+(str(p.bloodline||p.line)||'Bloodline not recorded'));
  el(individual,'p','Recorded father: '+parentText(id,'father')+' · Recorded mother: '+parentText(id,'mother'));
  const ancestry=lineageWalk(index.up,id,depth.value),descendants=lineageWalk(index.down,id,depth.value);el(individual,'p',(index.down.get(id)?.length||0)+' directly recorded offspring · '+descendants.items.length+' unique descendants in view');
  const origin=lineageSource(m,index,id),c=el(individual,'div',undefined,'fv577-card');el(c,'strong','Recorded hatch origin');
  if(origin.message)el(c,'p',origin.message);else{el(c,'p',origin.nursery+' · '+origin.batch+(origin.date?' · '+origin.date:''));if(origin.trace){const t=origin.trace;el(c,'p',t.group+' · '+t.kind+' · '+t.mode);el(c,'p','Source bloodline: '+(t.bloodline||'Not recorded')+' — separate from this bird’s recorded bloodline.');if(!t.valid)el(c,'strong','Saved source needs review in Phase 57.6.2.');}else el(c,'p','No linked breeding source recorded for this batch.');}
  renderWalk(individual,'Recorded offspring & descendants',descendants,'Generation 1 = direct offspring. Each registered bird counted once at its nearest recorded generation.');
  renderWalk(individual,'Recorded ancestors',ancestry,'Generation 1 = known parents. Missing or conflicting parent roles are not inferred.');
 }
 function renderGroup(){
  groupList.replaceChildren();if(!index||!group.value)return;const d=lineageGroupOffspring(m,index,group.value);if(!d)return;
  const all=new Set([...d.both,...d.one,...d.source.keys()]);el(groupList,'p',d.both.length+' with both recorded parents matching · '+d.one.length+' with one matching recorded parent · '+d.source.size+' linked by saved hatch source ('+[...d.source.values()].filter(x=>!x.valid).length+' need review) · '+all.size+' unique registered profiles. Categories can overlap.');
  if(!d.hasPairIds)el(groupList,'p','This group does not have two verified registered bird IDs. Hatch-source associations may be shown, but parent matches are not inferred from names.');
  if(!all.size){el(groupList,'p','No matching registered offspring or saved hatch-source birds in this record category.');return;}
  const scroll=el(groupList,'div',undefined,'fv577-scroll');for(const id of sortIds(all).slice(0,200)){const tags=[];if(d.both.includes(id))tags.push('Both individual parent IDs match');else if(d.one.includes(id))tags.push('One individual parent ID matches');const t=d.source.get(id);if(t)tags.push('Saved batch source: '+t.batch+(t.manual?' · manual pen association':'')+(t.valid?' · group source only':' · source needs review'));card(scroll,id,tags.join(' · '));}if(all.size>200)el(scroll,'p','Showing first 200 unique profiles.');
 }
 function draw(){m=getModel();if(!m){reset();return;}index=lineageIndex(m,test());scope.disabled=depth.disabled=false;body.hidden=false;replace(bird,'Choose bird',sortIds(index.roster.keys()),id=>name(id)+' · '+lineageStatus(index.roster.get(id).payload));const groups=traceGroups(m,test()),byId=new Map(groups.map(r=>[str(r.id),r]));replace(group,'Choose group', [...byId.keys()],id=>(traceGroupInfo(byId.get(id)).name||'Unnamed group')+' · '+(traceGroupKind(byId.get(id))==='register'?'Existing register':'Activated planner'));status.textContent=(test()?'PRACTICE profiles only':'Real saved profiles only')+' · '+index.roster.size+' registered bird profile(s). No records changed.';renderBird();renderGroup();}
 scope.onchange=()=>{bird.value='';group.value='';draw();};depth.onchange=renderBird;bird.onchange=renderBird;group.onchange=renderGroup;
 reset(true);return {draw,reset};
}


// Phase 57.8: compare recorded evidence, never predict compatibility or rank birds.
function candidateIds(r,legacy=false){const p=r.payload,g=lifecycleGroup(p);return legacy?[str(p.male_id),str(p.female_id)]:[str(g?.male_id||p.fv426_male),str(g?.female_id||p.fv426_female)];}
function candidateTotals(rows){const out=emptyPerformance();for(const r of rows){const t=r.stats;for(const k of ['entries','eggs','eggEntries','hatched','hatchEntries','survived','survivalEntries','invalid'])out[k]+=t[k];for(const k of ['fertility','hatchRate','survivalRate'])for(const n of ['numerator','denominator','entries'])out[k][n]+=t[k][n];}return out;}
function candidateReview(m,a,b,filters={}){
 const test=filters.practice===true,index=lineageIndex(m,test),year=str(filters.year)||'all';
 if(!a||!b||a===b||!index.roster.has(a)||!index.roster.has(b))return null;
 const pa=index.roster.get(a).payload,pb=index.roster.get(b).payload,one=lineageWalk(index.up,a,5),two=lineageWalk(index.up,b,5),as=new Map(one.items.map(x=>[x.id,x.generation])),bs=new Map(two.items.map(x=>[x.id,x.generation]));
 const shared=[...as].filter(([id])=>bs.has(id)).map(([id,generation])=>({id,a:generation,b:bs.get(id)}));
 const relationship={direct:as.has(b)||bs.has(a),shared,cycle:one.cycle||two.cycle,more:one.more||two.more};
 const profile=(id,walk)=>{const p=index.roster.get(id).payload,ids=[id,...walk.items.filter(x=>x.generation<5).map(x=>x.id)],missing=ids.reduce((n,x)=>{const t=index.pedigree.get(x);return n+(!t?.father.id?1:0)+(!t?.mother.id?1:0);},0);return {id,name:birdName(m,id),breed:str(p.breed),line:str(p.bloodline||p.line),sex:str(p.sex),status:lineageStatus(p),active:active(p),ancestors:walk.items.length,missing,parents:index.pedigree.get(id),retired:/retired/i.test(str(p.bird_status||p.status))};};
 const A=profile(a,one),B=profile(b,two);
 const sources=['plan','legacy'].map(source=>{
  const legacy=source==='legacy',refs=new Map((legacy?m.actual:m.plans).filter(r=>present(r.payload)&&practice(r.payload)===test).map(r=>[str(r.id),r])),data=performance(m,{source,practice:test,year});
  const known=data.pairs.map(x=>({ ...x,ids:candidateIds(refs.get(x.id),legacy)})).filter(x=>x.ids.every(id=>index.roster.has(id))&&x.ids[0]!==x.ids[1]);
  const ar=known.filter(x=>x.ids.includes(a)&&x.stats.entries),br=known.filter(x=>x.ids.includes(b)&&x.stats.entries),pair=known.filter(x=>x.ids.includes(a)&&x.ids.includes(b)&&x.stats.entries);
  return {source,years:data.years,a:{groups:ar.length,stats:candidateTotals(ar)},b:{groups:br.length,stats:candidateTotals(br)},pair:{groups:pair.length,stats:candidateTotals(pair)},unidentified:data.pairs.filter(x=>x.stats.entries&&!known.some(k=>k.id===x.id)).length};
 });
 const goals=[];for(const r of m.plans){const p=r.payload;if(!present(p)||practice(p)!==test)continue;const ids=candidateIds(r);if(!ids.includes(a)||!ids.includes(b)||ids[0]===ids[1])continue;const label=str(lifecycleGroup(p)?.name||p.fv571_season)||'Existing plan',goal=str(p.fv571_line_goal);if(goal)goals.push({name:label,year:'Original goal',text:goal});
  for(const [y,v] of Object.entries(goalMap(p))){if(!goalYear(y)||year!=='all'&&year!==y||!v||typeof v!=='object')continue;const text=[str(v.bloodline),str(v.traits)].filter(Boolean).join(' · ');if(text)goals.push({name:label,year:y,text});}
 }
 const sexType=v=>/^(roo|rooster|male|cockerel|roo\/male)$/i.test(v)?'male':/^(hen|female|pullet|hen\/female)$/i.test(v)?'female':'unknown';
 return {A,B,relationship,sources,goals,sexMatch:sexType(A.sex)!=='unknown'&&sexType(A.sex)===sexType(B.sex),breedMatch:!!A.breed&&!!B.breed&&low(A.breed)===low(B.breed),lineMatch:!!A.line&&!!B.line&&low(A.line)===low(B.line)};
}
function initCandidates(panel,getModel){
 const el=(host,tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;host.append(e);return e;};
 const box=el(panel,'section');box.id='fv578Candidates';box.className='card';panel.querySelector('#fv571Form').before(box);el(box,'h3','🔎 Breeding Candidate Review · Phase 57.8');
 el(box,'p','Compare two registered birds using saved profiles, known family links and recorded group outcomes. No ranking, genetic prediction, automatic pairing or inventory changes.');
 const grid=el(box,'div',undefined,'fv571-grid');
 function select(host,label,id,opts){const s=el(el(host,'label',label),'select');s.id=id;for(const [v,t] of opts)s.add(new Option(t,v));return s;}
 const scope=select(grid,'Records','fv578Scope',[['real','Real only'],['practice','Practice only']]),year=select(grid,'Result / goal year','fv578Year',[['all','All years']]);
 const status=el(box,'p','Refresh birds & plans to review candidates.');status.id='fv578Status';status.setAttribute('role','status');
 const body=el(box,'div');body.id='fv578Body';body.hidden=true;
 const fields=el(body,'div',undefined,'fv571-grid'),a=select(fields,'Candidate A','fv578A',[['','Choose bird']]),b=select(fields,'Candidate B','fv578B',[['','Choose bird']]),out=el(body,'div');out.id='fv578Review';
 const css=el(box,'style');css.textContent='#fv578Candidates{min-width:0;border:1px solid #bfd0ba;background:#f3f6ef;border-radius:12px;padding:12px;margin:14px 0}#fv578Candidates .fv578-card{overflow-wrap:anywhere;background:white;border:1px solid #c5d3c0;border-radius:9px;padding:10px;margin:7px 0}#fv578Candidates .fv578-history{max-height:600px;overflow:auto}#fv578Candidates [hidden]{display:none!important}';
 let m=null;
 function reset(clear=false){m=null;body.hidden=true;scope.disabled=year.disabled=true;a.replaceChildren(new Option('Choose bird',''));b.replaceChildren(new Option('Choose bird',''));out.replaceChildren();if(clear){scope.value='real';year.replaceChildren(new Option('All years','all'));}status.textContent='Refresh birds & plans to review candidates.';}
 function profile(host,p,label){const c=el(host,'article',undefined,'fv578-card');el(c,'h4',label+' · '+p.name);el(c,'p',(p.sex||'Sex not recorded')+' · '+p.status);el(c,'p','Breed: '+(p.breed||'Not recorded'));el(c,'p','Bloodline: '+(p.line||'Not recorded'));el(c,'p','Father: '+(p.parents.father.id?birdName(m,p.parents.father.id):'Unknown — '+p.parents.father.state));el(c,'p','Mother: '+(p.parents.mother.id?birdName(m,p.parents.mother.id):'Unknown — '+p.parents.mother.state));el(c,'p',p.ancestors+' unique recorded ancestor(s) · '+p.missing+' unresolved parent roles within the reviewed tree');if(!p.active||p.retired)el(c,'strong','Profile is inactive or retired — review before breeding.');}
 function results(host,label,item){const c=el(host,'article',undefined,'fv578-card');el(c,'strong',label);const s=item.stats;el(c,'p',item.groups+' ID-linked group(s) · '+s.entries+' recorded event(s)');for(const [key,title] of [['fertility','Fertility'],['hatchRate','Hatch rate'],['survivalRate','Survival']]){const t=s[key];el(c,'p',title+': '+(t.denominator? (100*t.numerator/t.denominator).toFixed(1)+'% · '+t.numerator+' / '+t.denominator+' ('+t.entries+' paired result(s))':'Not recorded with valid paired counts'));}if(s.invalid)el(c,'p',s.invalid+' invalid count issue(s) excluded from affected rates.');}
 function render(){out.replaceChildren();if(!m||!a.value||!b.value){el(out,'p','Choose two different birds to compare.');return;}if(a.value===b.value){el(out,'strong','Choose two different birds.');return;}const d=candidateReview(m,a.value,b.value,{practice:scope.value==='practice',year:year.value});if(!d)return;
  const profiles=el(out,'div',undefined,'fv571-grid');profile(profiles,d.A,'Candidate A');profile(profiles,d.B,'Candidate B');
  el(out,'h4','Recorded relationship & bloodline review');if(d.relationship.direct)el(out,'strong','Direct ancestor/descendant relationship recorded — review family history.');if(d.relationship.cycle)el(out,'strong','A cycle is present in saved family links — correct records before interpreting them.');
  if(d.relationship.shared.length){el(out,'strong',d.relationship.shared.length+' shared recorded ancestor(s)');for(const x of d.relationship.shared.slice(0,62))el(out,'p',birdName(m,x.id)+' · generation '+x.a+' / '+x.b);}else el(out,'p','No shared recorded ancestor found within five generations. Missing records mean relatedness remains unknown.');
  if(d.relationship.more)el(out,'p','Known family links extend beyond five generations.');if(d.sexMatch)el(out,'strong','Both birds have the same recorded sex; review the profiles.');if(!d.A.sex||!d.B.sex)el(out,'p','Sex is not recorded for one or both profiles.');
  el(out,'p',!d.A.breed||!d.B.breed?'Breed comparison incomplete.':d.breedMatch?'Recorded breed labels match.':'Recorded breed labels differ.');el(out,'p',!d.A.line||!d.B.line?'Bloodline comparison incomplete.':d.lineMatch?'Recorded bloodline labels match; this is not proof of genetic identity.':'Recorded bloodline labels differ.');
  el(out,'h4','Saved goals for this exact pair');if(!d.goals.length)el(out,'p','No matching text goals recorded for the selected year.');for(const g of d.goals.slice(0,100))el(el(out,'article',undefined,'fv578-card'),'p',g.name+' · '+g.year+': '+g.text);
  el(out,'h4','Recorded breeding history');el(out,'p','Group outcomes are not individual fertility measurements. The same pair may appear in both bird histories. Plan-linked and older register results remain separate; no name matching or cross-source totals.');
  for(const x of d.sources){el(out,'h5',x.source==='plan'?'Plan-linked results':'Older breeding register results');const cards=el(out,'div',undefined,'fv571-grid');results(cards,d.A.name+' — group history',x.a);results(cards,d.B.name+' — group history',x.b);results(cards,'Exact pair together',x.pair);if(x.unidentified)el(out,'p',x.unidentified+' group(s) with recorded events lack two usable registered bird IDs; not assigned to birds by name.');}
 }
 function draw(){m=getModel();if(!m){reset();return;}scope.disabled=year.disabled=false;body.hidden=false;const test=scope.value==='practice',roster=new Map([...m.all].filter(([,r])=>practice(r.payload)===test&&active(r.payload))),ids=[...roster.keys()].sort((x,y)=>birdName(m,x).localeCompare(birdName(m,y)));for(const s of [a,b]){const old=s.value;s.replaceChildren(new Option('Choose bird',''));for(const id of ids)s.add(new Option(birdName(m,id)+' · '+(str(roster.get(id).payload.breed)||'Breed unknown'),id));if(roster.has(old))s.value=old;}
  const old=year.value,ys=new Set([localToday().slice(0,4),String(Number(localToday().slice(0,4))+1)]);for(const source of ['plan','legacy'])for(const y of performance(m,{source,practice:test}).years)ys.add(y);for(const r of m.plans)if(present(r.payload)&&practice(r.payload)===test)for(const y of Object.keys(goalMap(r.payload)))if(goalYear(y))ys.add(y);year.replaceChildren(new Option('All years','all'));for(const y of [...ys].sort().reverse())year.add(new Option(y,y));year.value=old==='all'||ys.has(old)?old:'all';status.textContent=(test?'PRACTICE candidates only':'Real registered candidates only')+' · '+ids.length+' available profiles. Read-only review.';render();}
 scope.onchange=()=>{a.value='';b.value='';draw();};a.onchange=b.onchange=year.onchange=render;reset(true);return {draw,reset};
}


// Phase 57.9: year-scoped report; never merge legacy and planner event totals.
function reportHatchDate(bird,nursery){const values=[str(bird?.payload?.hatch_date),str(nursery?.payload?.hatch_date)].filter(Boolean);if(!values.length||values.some(d=>!validDate(d))||new Set(values).size>1)return '';return values[0];}
function reportOffspring(m,test,year){
 const index=lineageIndex(m,test),groups=new Map(traceGroups(m,test).map(r=>[str(r.id),r])),result=new Map(),years=new Set(),refs=new Map();
 if(test)return {result,years}; // simulated practice traces are not actual registered hatch origins
 for(const [id,batch] of index.batches){const t=batch.payload.fv576_trace,r=groups.get(str(t?.group_id));if(t?.state!=='Linked'||t.practice!==false||!r||t.source_kind&&t.source_kind!==traceGroupKind(r))continue;refs.set(id,{id:str(r.id),batch,trace:t,valid:null});}
 for(const [id,b] of index.roster){const n=index.nursery.get(str(b.payload.nursery_group_id)),ref=refs.get(str(n?.payload?.incubation_batch_id));if(!ref)continue;if(ref.valid===null)ref.valid=traceDetails(m,ref.batch,ref.trace).valid;const date=reportHatchDate(b,n);const y=date.slice(0,4);if(y)years.add(y);const stats=result.get(ref.id)||{count:0,both:0,one:0,unknown:0,review:0,undated:0};
  if(!date)stats.undated++;else if(y===year){stats.count++;if(!ref.valid)stats.review++;const p=index.pedigree.get(id),known=Number(!!p?.father.id)+Number(!!p?.mother.id);if(known===2)stats.both++;else if(known===1)stats.one++;else stats.unknown++;}
  result.set(ref.id,stats);
 }
 return {result,years};
}
const reportYear=(v,year)=>validDate(str(v))&&str(v).slice(0,4)===year;
function seasonReport(m,filters={}){
 const year=goalYear(filters.year)?String(filters.year):localToday().slice(0,4),test=filters.practice===true,source=['plan','legacy'].includes(filters.source)?filters.source:'both',years=new Set([localToday().slice(0,4),String(Number(localToday().slice(0,4))+1),year]),goalData=goalPerformance(m,{year,practice:test}),goalRows=new Map(goalData.options.map(x=>[x.id,x]));
 for(const y of goalData.years)years.add(y);
 const off=reportOffspring(m,test,year);for(const y of off.years)years.add(y);
 const sections=[];
 for(const k of ['plan','legacy']){
  const legacy=k==='legacy',refs=new Map((legacy?m.actual:m.plans).filter(r=>present(r.payload)&&practice(r.payload)===test).map(r=>[str(r.id),r])),perf=performance(m,{source:k,practice:test,year}),rows=[];
  for(const y of perf.years)years.add(y);
  for(const x of perf.pairs){const r=refs.get(x.id),p=r.payload,g=lifecycleGroup(p),dates=legacy?[p.started,p.ended]:[p.fv426_date,g?.started,g?.ended],targets=legacy?null:goalRows.get(x.id),offspring=off.result.get(x.id)||{count:0,both:0,one:0,unknown:0,review:0,undated:0};for(const d of dates)if(validDate(str(d)))years.add(str(d).slice(0,4));
   if(!x.stats.entries&&!dates.some(d=>reportYear(d,year))&&!targets?.goal&&!offspring.count)continue;
   rows.push({...x,goal:targets?.goal||null,goalStatus:targets?.status||'',goalCounts:targets?.counts||[],originalGoal:targets?.originalGoal||'',offspring,dates:legacy?[str(p.started),str(p.ended)]:[str(p.fv426_date),str(g?.started),str(g?.ended)]});
  }
  if(source!=='both'&&source!==k)continue;
  rows.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));const offspring=rows.reduce((t,r)=>{for(const key of Object.keys(t))t[key]+=r.offspring[key];return t;},{count:0,both:0,one:0,unknown:0,review:0,undated:0});
  sections.push({source:k,label:legacy?'Older breeding register':'Plan-linked progress',rows,totals:candidateTotals(rows),breed:perf.breed,line:perf.line,quality:perf.quality,offspring,goals:legacy?null:{configured:goalData.configured,complete:goalData.complete,attention:goalData.attention,aggregate:goalData.aggregate}});
 }
 return {year,practice:test,source,years:[...years].filter(goalYear).sort().reverse(),sections};
}
function reportRate(t){return t.denominator?((100*t.numerator/t.denominator).toFixed(1)+'% · '+t.numerator+' / '+t.denominator+' ('+t.entries+' paired result(s))'):'Not recorded with valid paired counts';}
function reportCSV(report){
 const header=['Year','Records','Result source','Group ID','Group name','Register status','Pairing type','Recorded breed','Recorded bloodline','Result events','Eggs collected','Hatched','Survived','Fertile eggs','Eggs checked','Fertility %','Hatched for rate','Eggs set for rate','Hatch rate %','Survived for rate','Hatched for survival rate','Survival %','Egg target','Hatch target','Survival target','Goal status','Bloodline goal','Desired traits','Registered hatch-source offspring in year','Both parent IDs recorded','One parent ID recorded','No usable parent IDs recorded','Hatch-source links needing review','Linked profiles with unknown/conflicting hatch year (not counted)','Invalid count issues'];
 const rate=t=>t.denominator?Number((100*t.numerator/t.denominator).toFixed(1)):null,metric=t=>[t.entries?t.numerator:null,t.entries?t.denominator:null,rate(t)],goal=(r,key)=>r.goalCounts.find(x=>x.key===key)?.target??null;
 const lines=[header];for(const sec of report.sections)for(const r of sec.rows){const s=r.stats,o=r.offspring;lines.push([report.year,report.practice?'PRACTICE':'REAL',sec.label,r.id,r.name,r.state,r.type,r.breed,r.line,s.entries,s.eggEntries?s.eggs:null,s.hatchEntries?s.hatched:null,s.survivalEntries?s.survived:null,...metric(s.fertility),...metric(s.hatchRate),...metric(s.survivalRate),goal(r,'eggs'),goal(r,'hatched'),goal(r,'survived'),r.goalStatus,str(r.goal?.bloodline||r.originalGoal),str(r.goal?.traits),o.count,o.both,o.one,o.unknown,o.review,o.undated,s.invalid]);}
 // Spreadsheet formula defense: neutralize dangerous leading text, preserve actual numeric fields.
 const quote=v=>{if(v===null||v===undefined)return '""';let x=String(v);if(typeof v==='string'&&/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(x))x="'"+x;return '"'+x.replace(/"/g,'""')+'"';};
 return lines.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
}
function initReports(panel,getModel){
 const el=(host,tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;host.append(e);return e;};
 const box=el(panel,'section');box.id='fv579Report';box.className='card';panel.querySelector('#fv571Form').before(box);el(box,'h3','📋 Breeding Season Reports · Phase 57.9');el(box,'p','Calendar-year report of saved outcomes, targets and hatch-linked registered profiles. Export is private to your device; no data or stock changes.');
 const grid=el(box,'div',undefined,'fv571-grid');
 function select(label,id,opts){const s=el(el(grid,'label',label),'select');s.id=id;for(const [v,t] of opts)s.add(new Option(t,v));return s;}
 const year=select('Season year','fv579Year',[[localToday().slice(0,4),localToday().slice(0,4)]]),scope=select('Records','fv579Scope',[['real','Real only'],['practice','Practice only']]),source=select('Result source','fv579Source',[['both','Both — separate sections'],['plan','Plan-linked progress'],['legacy','Older breeding register']]);
 const status=el(box,'p','Refresh birds & plans to load the report.');status.id='fv579Status';status.setAttribute('role','status');
 const body=el(box,'div');body.id='fv579Body';body.hidden=true;
 const actions=el(body,'div',undefined,'fv571-actions'),csv=el(actions,'button','Download CSV'),print=el(actions,'button','Print / save PDF');csv.id='fv579CSV';print.id='fv579Print';csv.type=print.type='button';print.className='secondary';
 const content=el(body,'div');content.id='fv579Content';
 const css=el(box,'style');css.textContent='#fv579Report{min-width:0;border:1px solid #bfd0ba;background:#f3f6ef;border-radius:12px;padding:12px;margin:14px 0}#fv579Report .fv579-card{overflow-wrap:anywhere;background:white;border:1px solid #c5d3c0;border-radius:9px;padding:10px;margin:7px 0}#fv579Report .fv579-scroll{max-height:680px;overflow:auto}#fv579Report [hidden]{display:none!important}';
 let m=null,data=null;
 function reset(clear=false){m=data=null;body.hidden=true;scope.disabled=year.disabled=source.disabled=true;csv.disabled=print.disabled=true;content.replaceChildren();if(clear){scope.value='real';source.value='both';year.replaceChildren(new Option(localToday().slice(0,4),localToday().slice(0,4)));}status.textContent='Refresh birds & plans to load the report.';}
 function metrics(host,s){
  el(host,'p','Recorded events: '+s.entries+' · Eggs collected: '+(s.eggEntries?s.eggs:'Not recorded')+' · Hatched: '+(s.hatchEntries?s.hatched:'Not recorded')+' · Survived: '+(s.survivalEntries?s.survived:'Not recorded'));
  for(const [key,label] of [['fertility','Fertility'],['hatchRate','Hatch rate'],['survivalRate','Survival']])el(host,'p',label+': '+reportRate(s[key]));
  if(s.invalid)el(host,'p',s.invalid+' invalid count issue(s) excluded from affected metrics.');
 }
 function offspring(host,o){el(host,'p','Registered hatch-source offspring in year: '+o.count+' · Both parent IDs recorded: '+o.both+' · One: '+o.one+' · No usable IDs: '+o.unknown+(o.review?' · '+o.review+' saved source links need review':''));if(o.undated)el(host,'p',o.undated+' linked profiles have unknown/conflicting hatch dates; not counted in this year.');}
 function breakdown(host,label,rows){el(host,'h5',label+' ('+rows.length+')');if(!rows.length)el(host,'p','No recorded events in this category.');for(const r of rows.slice(0,200)){const c=el(host,'article',undefined,'fv579-card');el(c,'strong',r.name);metrics(c,r.stats);}if(rows.length>200)el(host,'p','Showing first 200 labels. Group CSV contains all matching group rows.');}
 function render(prepared){content.replaceChildren();if(!m)return;data=prepared?.sections?prepared:seasonReport(m,{year:year.value,practice:scope.value==='practice',source:source.value});el(content,'h3','FlockVault · '+data.year+' breeding season report');el(content,'strong',data.practice?'PRACTICE ONLY — simulated records':'REAL FARM RECORDS ONLY');el(content,'p','Results by saved event date; hatch-source offspring by recorded hatch date. Source-linked birds are not automatically confirmed individual offspring of a pair. Separate result sources must not be summed. Missing counts are not zero.');
  for(const sec of data.sections){const section=el(content,'section',undefined,'fv579-card');el(section,'h4',sec.label+' · '+sec.rows.length+' matching group(s)');metrics(section,sec.totals);offspring(section,sec.offspring);if(sec.goals){el(section,'h5','Season targets');el(section,'p',sec.goals.complete+' of '+sec.goals.configured+' configured pairing(s) met all numeric targets · '+sec.goals.attention+' need deadline review. Cancelled plans excluded from goal totals.');for(const [k,label] of goalKeys){const t=sec.goals.aggregate[k];el(section,'p',label+': '+(t.groups?(t.withCounts?t.actual:'Not recorded')+' / '+t.target+' target · '+t.missing+' missing count group(s)':'No target set'));}}
   const details=el(section,'div',undefined,'fv579-scroll');el(details,'h5','Group details');if(!sec.rows.length)el(details,'p','No matching saved groups.');for(const r of sec.rows.slice(0,500)){const c=el(details,'article',undefined,'fv579-card');el(c,'strong',r.name+' · '+r.state);el(c,'p',r.type+' · '+r.breed+' · '+r.line);metrics(c,r.stats);offspring(c,r.offspring);if(r.goal){el(c,'p','Goal: '+r.goalStatus);for(const v of r.goalCounts)if(v.target!==null)el(c,'p',v.label+': '+(v.actual??'Not recorded')+' / '+v.target+' target');if(r.goal.bloodline||r.goal.traits)el(c,'p',[str(r.goal.bloodline),str(r.goal.traits)].filter(Boolean).join(' · '));}}
   if(sec.rows.length>500)el(details,'p','Showing first 500 groups in the screen/print view. CSV includes all matching group rows.');breakdown(details,'Recorded breed combinations',sec.breed);breakdown(details,'Recorded bloodline combinations',sec.line);
   el(section,'p','Source data review (all loaded dates): '+sec.quality.unlinked+' unlinked/removed group result(s) · '+sec.quality.mismatched+' category mismatch(es) · '+sec.quality.invalidDate+' invalid date(s).');
  }csv.disabled=print.disabled=false;status.textContent='Report ready · '+data.year+' · '+(data.practice?'PRACTICE':'REAL')+' · no data changed.';
 }
 function draw(){m=getModel();if(!m){reset();return;}scope.disabled=year.disabled=source.disabled=false;body.hidden=false;const old=year.value,prepared=seasonReport(m,{year:old,practice:scope.value==='practice',source:source.value}),available=prepared.years;year.replaceChildren();for(const y of available)year.add(new Option(y,y));year.value=available.includes(old)?old:localToday().slice(0,4);render(prepared.year===year.value?prepared:null);}
 function current(){return !!m&&getModel()===m&&!!data&&data.year===year.value&&data.practice===(scope.value==='practice')&&data.source===source.value;}
 csv.onclick=()=>{if(!current())return;const text=reportCSV(data),blob=new root.Blob(['\uFEFF',text],{type:'text/csv;charset=utf-8'}),url=root.URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='FlockVault-breeding-season-'+data.year+'-'+(data.practice?'practice':'real')+'.csv';document.body.append(a);a.click();a.remove();root.setTimeout(()=>root.URL.revokeObjectURL(url),1000);status.textContent='CSV export prepared from the current report.';};
 print.onclick=()=>{if(!current())return;const w=root.open('','_blank');if(!w){status.textContent='Print window blocked. Allow popups for FlockVault and retry.';return;}const doc=w.document;doc.title='FlockVault '+data.year+' breeding season report';const style=doc.createElement('style');style.textContent='body{font-family:Arial,sans-serif;color:#16251c;margin:24px;line-height:1.4}h3,h4,h5{break-after:avoid}article{break-inside:avoid;border:1px solid #bbb;padding:8px;margin:8px 0}p{margin:5px 0} @media print{body{margin:12mm}}';doc.head.append(style);doc.body.replaceChildren(doc.importNode(content,true));w.focus();w.print();};
 year.onchange=source.onchange=render;scope.onchange=draw;reset(true);return {draw,reset};
}


// Phase 58.0: navigation only. Move the existing DOM nodes, never recreate forms,
// change their IDs or substitute new persistence handlers.
// Phase 58.2: availability is derived from saved records, never a biological eligibility decision.
const readinessPractice=p=>practice(p)||['test_mode','test_record','is_practice','fv427_practice'].some(k=>yes(p[k]))||yes(lifecycleGroup(p)?.practice);
const readinessRetired=p=>yes(p.retired_from_breeding)||[p.bird_status,p.status].some(v=>/retired/i.test(str(v)));
const readinessSex=v=>/^(roo|rooster|male|cockerel|roo\/male|drake|gander|tom)$/i.test(str(v))?'male':/^(hen|female|pullet|hen\/female|duck hen|goose)$/i.test(str(v))?'female':'unknown';
const readinessLabels={available:'No recorded pairing',planned:'Planned pairing',paired:'Active group',review:'Possible legacy match',retired:'Retired from breeding',unavailable:'Unavailable / historical'};
function breedingReadiness(m,test=false,today=localToday()){
 if(!validDate(today))throw Error('Invalid review date.');
 const roster=new Map([...m.all].filter(([,r])=>readinessPractice(r.payload)===test)),pens=new Map([...m.pens,...m.testPens].filter(([,r])=>readinessPractice(r.payload)===test)),nursery=new Map(m.records.filter(r=>r.record_type==='hatch'&&r.payload.nursery_group===true&&present(r.payload)&&readinessPractice(r.payload)===test).map(r=>[str(r.id),r]));
 // Resolve IDs first, and only use unique pen aliases. Legacy bird names are possibilities, never confirmed identities.
 const aliases=new Map(),names=new Map(),birdLinks=new Map(),penLinks=new Map(),occupancy=new Map();
 const put=(map,key,value)=>{if(!key)return;const a=map.get(key)||new Set();a.add(value);map.set(key,a);};
 for(const [id,r] of pens){const p=r.payload;for(const key of new Set([id,p.id,p.pen_id,p.penId,p.uuid,p.name,p.pen_name,p.penName,p.label,p.pen_label,p.title].map(low).filter(Boolean)))put(aliases,key,id);}
 for(const [id,r] of roster){put(names,low(birdName(m,id)),id);if(active(r.payload)){const pen=resolvePen(field(r.payload,'pen','pen_id','penId'));if(pen)put(occupancy,pen,id);}}
 function resolvePen(raw){const key=str(raw);if(pens.has(key))return key;const set=aliases.get(low(key));return set?.size===1?[...set][0]:'';}
 const quality={unresolvedBirdRefs:0,unresolvedPenRefs:0,legacyGroups:0,unknownAge:0,unresolvedHousing:0};
 const groups=[],plans=[];
 for(const r of m.plans){const p=r.payload;if(!present(p)||readinessPractice(p)!==test)continue;const g=lifecycleGroup(p),state=effectiveStatus(p);if(state==='Active'&&g)groups.push({id:str(r.id),name:str(g.name||p.fv571_season)||'Activated plan',birds:[str(g.male_id),str(g.female_id)],rawPen:str(g.pen_id),kind:'active',legacy:false});else if(!g&&state==='Planned')plans.push({id:str(r.id),name:str(p.fv571_season)||'Saved pairing plan',birds:[str(p.fv426_male),str(p.fv426_female)],rawPen:str(p.fv571_pen_id),date:validDate(str(p.fv426_date))?str(p.fv426_date):'',kind:'planned',legacy:false});}
 for(const r of m.actual){const p=r.payload;if(!present(p)||readinessPractice(p)!==test||!['','active'].includes(low(p.state)))continue;quality.legacyGroups++;groups.push({id:str(r.id),name:str(p.name)||'Older breeding group',birds:[str(p.male_id),str(p.female_id)],legacyNames:[str(p.male),str(p.female)],rawPen:field(p,'pen_id','fv571_pen_id','pen','pen_name'),kind:'active',legacy:true,unspecified:!str(p.state)});}
 for(const entry of [...groups,...plans]){
  const known=new Set(),possible=new Set();
  for(let i=0;i<2;i++){const id=entry.birds[i];if(id&&roster.has(id)){known.add(id);continue;}
   if(entry.legacy&&!id&&entry.legacyNames[i]){const raw=entry.legacyNames[i];if(roster.has(raw)){known.add(raw);continue;}const matches=names.get(low(raw));if(matches?.size)for(const match of matches)possible.add(match);}
   quality.unresolvedBirdRefs++;
  }
  for(const id of known){const a=birdLinks.get(id)||[];a.push({entry,confirmed:true});birdLinks.set(id,a);}
  for(const id of possible)if(!known.has(id)){const a=birdLinks.get(id)||[];a.push({entry,confirmed:false});birdLinks.set(id,a);}
  entry.known=[...known];entry.possible=[...possible];entry.pen=resolvePen(entry.rawPen);if(entry.rawPen&&!entry.pen)quality.unresolvedPenRefs++;
  if(entry.pen){const a=penLinks.get(entry.pen)||[];a.push(entry);penLinks.set(entry.pen,a);}
 }
 const counts=Object.fromEntries(Object.keys(readinessLabels).map(k=>[k,0])),birds=[];
 for(const [id,r] of roster){const p=r.payload,links=birdLinks.get(id)||[],confirmed=links.filter(x=>x.confirmed&&x.entry.kind==='active'),pending=links.filter(x=>x.entry.kind==='planned'),possible=links.filter(x=>!x.confirmed),warnings=[];
  const retired=readinessRetired(p),state=!active(p)?'unavailable':retired?'retired':confirmed.length?'paired':possible.length?'review':pending.length?'planned':'available';
  const raw=field(p,'pen','pen_id','penId'),housing=resolvePen(raw);if(raw&&!housing&&active(p))quality.unresolvedHousing++;
  const linked=nursery.get(str(p.nursery_group_id)),dates=[str(p.hatch_date),str(linked?.payload?.hatch_date)].filter(Boolean),valid=dates.length&&dates.every(d=>validDate(d)&&d<=today)&&new Set(dates).size===1;
  const age=valid?Math.round((Date.parse(today+'T00:00:00Z')-Date.parse(dates[0]+'T00:00:00Z'))/86400000):null;
  const ageIssue=age===null?(dates.length?'Invalid, future or conflicting hatch date':'Hatch date not recorded'):'';
  if(age===null)quality.unknownAge++;
  if(confirmed.length>1)warnings.push('Recorded in more than one active group.');
  if(confirmed.length&&pending.length)warnings.push('Active group and planned pairing overlap — review timing.');
  if(pending.length>1)warnings.push('Multiple planned pairings — review dates and timing.');
  if(possible.length)warnings.push('Name-only older group match; confirm bird identity before pairing.');
  if((retired||!active(p))&&links.length)warnings.push('Retired or unavailable bird still referenced by a pending or active record.');
  if(confirmed.some(x=>x.entry.unspecified))warnings.push('Older group has no saved status; treated as potentially active.');
  if(pending.some(x=>!x.entry.date))warnings.push('Planned pairing has no valid target date.');
  if(raw&&!housing)warnings.push('Recorded housing is unavailable, ambiguous or not a permanent breeding pen.');
  counts[state]++;birds.push({id,name:birdName(m,id),breed:str(p.breed)||'Breed not recorded',species:str(p.species||p.type)||'Species not recorded',sex:str(p.sex)||'Not recorded',sexType:readinessSex(p.sex),line:str(p.bloodline||p.line)||'Not recorded',profileStatus:lineageStatus(p),state,age,ageIssue,hatch:age===null?'':dates[0],ageSource:age===null?'':str(p.hatch_date)?'Bird profile':'Linked hatch group',housing:housing?penName(m,housing):raw?'Unresolved housing':'Unassigned',links:links.map(x=>({name:x.entry.name,kind:x.entry.kind,confirmed:x.confirmed,date:x.entry.date||'',legacy:x.entry.legacy})),warnings});
 }
 const penRows=[];for(const [id] of pens){const entries=penLinks.get(id)||[],activeGroups=entries.filter(e=>e.kind==='active'),planned=entries.filter(e=>e.kind==='planned'),occupants=[...(occupancy.get(id)||[])],warnings=[],dateCounts=new Map();
  for(const e of planned)if(e.date)dateCounts.set(e.date,(dateCounts.get(e.date)||0)+1);
  if(activeGroups.length>1)warnings.push('Multiple active groups recorded for this pen.');
  if(activeGroups.length&&planned.length)warnings.push('An active group and planned pairing both reference this pen.');
  if([...dateCounts.values()].some(n=>n>1))warnings.push('More than one planned pairing on the same target date.');
  if(planned.some(e=>occupants.some(id=>!e.known.includes(id))))warnings.push('Other individually registered birds currently assigned to this pen.');
  const state=activeGroups.length?'active':occupants.length?'occupied':planned.length?'planned':'unassigned';
  penRows.push({id,name:penName(m,id),state,occupants:occupants.length,activeGroups:activeGroups.length,planned:planned.length,links:entries.map(e=>({name:e.name,kind:e.kind,date:e.date||''})),warnings});
 }
 const order={available:0,planned:1,paired:2,review:3,retired:4,unavailable:5};
 birds.sort((a,b)=>order[a.state]-order[b.state]||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));penRows.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 return {asOf:today,practice:test,birds,pens:penRows,counts,quality,penCounts:{unassigned:penRows.filter(x=>x.state==='unassigned').length,review:penRows.filter(x=>x.warnings.length).length},warningBirds:birds.filter(x=>x.warnings.length).length};
}
function initReadiness(panel,getModel){
 const el=(host,tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;host.append(e);return e;};
 const box=el(panel,'section',undefined,'card');box.id='fv582Readiness';panel.querySelector('#fv571Form').before(box);el(box,'h3','🐓 Breeding Readiness Dashboard · Phase 58.2');el(box,'p','Review recorded bird availability, ages, pairings and permanent pens. This is not a determination of breeding maturity, health, compatibility or physical pen space.');
 const grid=el(box,'div',undefined,'fv571-grid'),select=(label,id,opts)=>{const s=el(el(grid,'label',label),'select');s.id=id;for(const [v,t] of opts)s.add(new Option(t,v));return s;};
 const scope=select('Records','fv582Scope',[['real','Real only'],['practice','Practice only']]),state=select('Bird availability','fv582State',[['all','All statuses'],...Object.entries(readinessLabels)]),sex=select('Recorded sex','fv582Sex',[['all','All sexes'],['male','Male'],['female','Female'],['unknown','Unspecified / other']]);
 const search=el(el(grid,'label','Find bird, breed, line or pen'),'input');search.type='search';search.id='fv582Search';search.placeholder='Search birds and pens';
 const status=el(box,'p','Refresh birds & plans to load recorded availability.');status.id='fv582Status';status.setAttribute('role','status');
 const body=el(box,'div');body.id='fv582Body';body.hidden=true;
 const metrics=el(body,'div',undefined,'fv582-metrics');metrics.id='fv582Metrics';const birdSection=el(body,'section');const birdTitle=el(birdSection,'h4','Registered birds');const birdList=el(birdSection,'div',undefined,'fv582-scroll');birdList.id='fv582Birds';
 const penSection=el(body,'section');const penTitle=el(penSection,'h4','Permanent pens');const penList=el(penSection,'div',undefined,'fv582-scroll');penList.id='fv582Pens';const quality=el(body,'p');quality.id='fv582Quality';quality.className='muted';
 const css=el(box,'style');css.textContent='#fv582Readiness{min-width:0;border:1px solid #bfd0ba;background:#f3f6ef;border-radius:12px;padding:12px;margin:14px 0}#fv582Readiness .fv582-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,138px),1fr));gap:8px;margin:12px 0}#fv582Readiness .fv582-card{overflow-wrap:anywhere;min-width:0;background:white;border:1px solid #c5d3c0;border-radius:9px;padding:10px;margin:7px 0}#fv582Readiness .fv582-scroll{max-height:580px;overflow:auto}#fv582Readiness .fv582-metrics strong{display:block;font-size:1.3rem}#fv582Readiness [hidden]{display:none!important}';
 let m=null,data=null;
 function reset(clear=false){m=data=null;body.hidden=true;scope.disabled=state.disabled=sex.disabled=search.disabled=true;metrics.replaceChildren();birdList.replaceChildren();penList.replaceChildren();quality.textContent='';status.textContent='Refresh birds & plans to load recorded availability.';if(clear){scope.value='real';state.value=sex.value='all';search.value='';}}
 function render(){if(!m||getModel()!==m||!data){reset();return;}const q=low(search.value);metrics.replaceChildren();birdList.replaceChildren();penList.replaceChildren();const card=(host)=>el(host,'article',undefined,'fv582-card');
  for(const [label,n] of [['Individual profiles',data.birds.length],...Object.entries(readinessLabels).map(([k,v])=>[v,data.counts[k]]),['Pens with no recorded assignments',data.penCounts.unassigned]]){const c=card(metrics);el(c,'span',label);el(c,'strong',String(n));}
  const birds=data.birds.filter(r=>(state.value==='all'||r.state===state.value)&&(sex.value==='all'||r.sexType===sex.value)&&(!q||low([r.name,r.breed,r.species,r.line,r.housing].join(' ')).includes(q))),pens=data.pens.filter(r=>!q||low(r.name).includes(q));
  status.textContent=(data.practice?'PRACTICE ONLY':'REAL RECORDS ONLY')+' · Saved snapshot as of '+data.asOf+' · '+data.warningBirds+' bird(s) and '+data.penCounts.review+' pen(s) with review notes. Summary counts include the whole selected record category.';
  birdTitle.textContent='Registered birds ('+birds.length+')';penTitle.textContent='Permanent pens ('+pens.length+')';
  if(!birds.length)el(birdList,'p','No matching bird profiles.');for(const b of birds.slice(0,150)){const c=card(birdList);el(c,'h4',b.name);el(c,'strong',readinessLabels[b.state]);el(c,'p',b.species+' · '+b.breed+' · '+b.sex+' · '+b.profileStatus);el(c,'p','Bloodline: '+b.line+' · Housing: '+b.housing);el(c,'p',b.age===null?'Age unknown · '+b.ageIssue:'Recorded age: '+Math.floor(b.age/7)+'w '+b.age%7+'d · Hatch: '+b.hatch+' ('+b.ageSource+')');
   for(const a of b.links.slice(0,20))el(c,'p',(a.confirmed?(a.kind==='active'?'Active group':'Planned pairing'):'Possible older group')+': '+a.name+(a.date?' · '+a.date:''));
   if(b.links.length>20)el(c,'p','Additional linked records: '+(b.links.length-20));for(const w of b.warnings)el(c,'p',w,'warn');}
  if(birds.length>150)el(birdList,'p','Showing first 150 profiles; use filters or search to narrow the list.');
  if(!pens.length)el(penList,'p','No matching permanent pens.');for(const p of pens.slice(0,150)){const c=card(penList);el(c,'h4',p.name);el(c,'strong',p.state==='unassigned'?'No recorded assignments':p.state==='active'?'Active group recorded':p.state==='occupied'?'Recorded occupants':'Planned pairing recorded');el(c,'p',p.occupants+' individually registered current occupant(s) · '+p.activeGroups+' active/potential older group(s) · '+p.planned+' planned pairing(s)');for(const a of p.links.slice(0,20))el(c,'p',(a.kind==='active'?'Active / potential group: ':'Planned: ')+a.name+(a.date?' · '+a.date:''));if(p.links.length>20)el(c,'p','Additional linked records: '+(p.links.length-20));for(const w of p.warnings)el(c,'p',w,'warn');}
  if(pens.length>150)el(penList,'p','Showing first 150 pens; search to narrow the list.');
  const z=data.quality;quality.textContent='Review notes: '+z.unresolvedBirdRefs+' unresolved or name-only pairing reference(s) · '+z.unresolvedPenRefs+' unresolved pairing pen reference(s) · '+z.unresolvedHousing+' unresolved individual housing reference(s) · '+z.unknownAge+' profile(s) with unknown age. '+z.legacyGroups+' older active/potential group record(s). No recorded assignment does not prove a pen is empty or a bird is available; group-only inventory is not counted as individual occupants. Practice and real records stay separate.';
 }
 function draw(){m=getModel();if(!m){reset();return;}scope.disabled=state.disabled=sex.disabled=search.disabled=false;body.hidden=false;data=breedingReadiness(m,scope.value==='practice');render();}
 scope.onchange=draw;state.onchange=sex.onchange=render;search.oninput=render;reset(true);return {draw,reset};
}

// Phase 58.3 — date-based view of saved breeding records; no automatic scheduling or inventory changes.
const calKinds={target:'Pairing target',group:'Group start / end',eggs:'Egg collection',hatch:'Recorded hatch',batch:'Incubation set',expected:'Expected hatch'};
const calSources={planner:'Planner',register:'Older register',incubation:'Incubation'};
function breedingMonthBounds(month){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(str(month))||month<'1900-01'||month>'2099-12')throw Error('Choose a month from 1900–2099.');const [y,n]=month.split('-').map(Number),start=month+'-01',last=new Date(Date.UTC(y,n,0)).toISOString().slice(0,10);return {start,last,count:Number(last.slice(-2)),offset:new Date(start+'T00:00:00Z').getUTCDay()};}
function breedingMoveMonth(month,n){const {start}=breedingMonthBounds(month),d=new Date(start+'T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);const v=d.toISOString().slice(0,7);return v<'1900-01'||v>'2099-12'?month:v;}
// Incubation records are classified by their saved parent batch. Core incubation
// management/results are often unflagged child records; never move them into
// real records if their parent is practice. Explicit practice on real is excluded.
function calendarIncubationBatches(m,today){
 const byId=new Map(),changes=new Map(),results=new Map();
 for(const r of m.records){const p=r.payload;if(r.record_type==='hatch'&&p.incubation_batch===true&&present(p))byId.set(str(r.id),r);}
 for(const r of m.records){const p=r.payload,b=byId.get(str(p.batch_id));if(r.record_type!=='hatch'||!present(p)||!b||readinessPractice(p)&&!readinessPractice(b.payload))continue;
  const map=p.incubation_management_event===true?changes:p.incubation_hatch_result===true?results:null;if(map){const a=map.get(str(b.id))||[];a.push(r);map.set(str(b.id),a);}
 }
 const order=(a,z)=>str(a.created_at).localeCompare(str(z.created_at))||str(a.id).localeCompare(str(z.id));
 return [...byId].map(([id,b])=>{const p=b.payload,be=(changes.get(id)||[]).slice().sort(order),patch=be.filter(r=>r.payload.action==='batch_correction').at(-1)?.payload.changes,archived=be.filter(r=>['archive_batch','restore_batch'].includes(r.payload.action)).at(-1)?.payload.action==='archive_batch',batch={...p,...(patch&&typeof patch==='object'?patch:{})},date=str(batch.set_date),days=Number(batch.days??batch.incubation_days),hatches=(results.get(id)||[]).slice().sort(order),latest=hatches.at(-1),due=!archived&&!latest&&validDate(date)&&date<=today&&Number.isInteger(days)&&days>0&&days<=100?new Date(Date.parse(date+'T00:00:00Z')+days*86400000).toISOString().slice(0,10):'';
  return {b,batch,date,days,due,archived,results:hatches,latest,practice:readinessPractice(p)};
 });
}
function breedingCalendar(m,month,filters={},today=localToday()){
 const bounds=breedingMonthBounds(month);if(!validDate(today))throw Error('Invalid review date.');const test=filters.practice===true,source=str(filters.source)||'all',category=str(filters.category)||'all',events=[],periods=[],quality={date:0,scope:0,unlinked:0,trace:0},byRecord=new Map(m.records.map(r=>[str(r.id),r]));
 const inScope=p=>present(p)&&readinessPractice(p)===test,refs=new Map(),allRefs=new Map(),penRows=new Map([...m.pens,...m.testPens].filter(([,r])=>inScope(r.payload))),aliases=new Map();
 const addSet=(map,k,v)=>{if(!k)return;const a=map.get(k)||new Set();a.add(v);map.set(k,a);};
 for(const [id,r] of penRows){const p=r.payload;for(const a of [id,p.id,p.pen_id,p.penId,p.uuid,p.name,p.pen_name,p.penName,p.label,p.pen_label,p.title].map(low).filter(Boolean))addSet(aliases,a,id);}
 const penId=v=>{const k=str(v);if(penRows.has(k))return k;const a=aliases.get(low(k));return a?.size===1?[...a][0]:'';};
 const penLabel=v=>penId(v)?penName(m,penId(v)):str(v)?'Unavailable / unresolved pen':'Not assigned';
 const birdLabel=id=>{const r=m.all.get(str(id));return r&&readinessPractice(r.payload)===test?birdName(m,id):'Unknown or outside record category';};
 const emit=(item,actual=false)=>{const date=str(item.date);if(!validDate(date)||actual&&date>today){quality.date++;return;}if(date>=bounds.start&&date<=bounds.last)events.push({...item,date});};
 const targets=[],plannedIndex=new Map(),penIndex=new Map(),activePenIndex=new Map(),activeBirdIndex=new Map();
 for(const r of new Map([...m.plans,...m.actual].map(r=>[str(r.id),r])).values()){const p=r.payload;allRefs.set(str(r.id),r);if(!inScope(p))continue;const legacy=p.fv426_pair_plan!==true,g=legacy?null:lifecycleGroup(p),state=legacy?(str(p.state)||'Unspecified'):effectiveStatus(p),id=str(r.id),name=legacy?str(p.name)||'Older breeding group':str(g?.name||p.fv571_season)||'Saved pairing plan',src=legacy?'register':'planner',rawPen=legacy?field(p,'pen_id','fv571_pen_id','pen','pen_name'):g?str(g.pen_id):str(p.fv571_pen_id),rawBirds=legacy?[str(p.male_id),str(p.female_id)]:[str(g?.male_id||p.fv426_male),str(g?.female_id||p.fv426_female)],pair=legacy?'Older register group (bird identity may be name-only)':rawBirds.map(birdLabel).join(' × '),ref={id,name,src,rawPen,pen:penId(rawPen),pair,rawBirds,state,started:str(legacy?p.started:g?.started),ended:str(legacy?p.ended:g?.ended)};
  refs.set(id,ref);
  const target=legacy?low(state)==='planned'?str(p.started):'':str(p.fv426_date);
  if(target){const t={...ref,rawPen:legacy?rawPen:str(p.fv571_pen_id),pen:penId(legacy?rawPen:p.fv571_pen_id),rawBirds:legacy?rawBirds:[str(p.fv426_male),str(p.fv426_female)],date:target,planned:low(state)==='planned'};targets.push(t);
   if(t.planned&&validDate(target)){if(t.pen)addSet(penIndex,t.pen+'|'+target,id);for(const b of t.rawBirds.filter(Boolean))addSet(plannedIndex,b+'|'+target,id);}
  }else if(low(state)==='planned')quality.date++;
  if(!['active','ended','unspecified'].includes(low(state))||!legacy&&!g)continue;
  const active=low(state)==='active',ended=low(state)==='ended',possible=legacy&&low(state)==='unspecified';
  if(active||possible){if(ref.pen)addSet(activePenIndex,ref.pen,id);for(const b of ref.rawBirds.filter(Boolean))addSet(activeBirdIndex,b,id);}
  if(!validDate(ref.started)||ref.started>today){quality.date++;continue;}
  const endOK=!ended||validDate(ref.ended)&&ref.ended>=ref.started&&ref.ended<=today;
  emit({id:id+':start',date:ref.started,kind:'group',source:src,title:name,label:possible?'Older group start · status unspecified':'Recorded group start',detail:pair+' · '+penLabel(rawPen),warnings:possible?['Older group status unspecified; verify actual pairing.']:[]},true);
  if(ended){if(endOK)emit({id:id+':end',date:ref.ended,kind:'group',source:src,title:name,label:'Recorded group end',detail:pair+' · '+penLabel(rawPen),warnings:[]},true);else quality.date++;}
  // Unknown end dates do not create an invented active interval. In-progress groups run only through today.
  if(endOK&&!possible&&(active||ended)){const stop=ended?ref.ended:today;if(ref.started<=bounds.last&&stop>=bounds.start)periods.push({id,name,source:src,pair,pen:penLabel(rawPen),started:ref.started,ended:ended?ref.ended:'',state:active?'Active':'Ended'});}
 }
 for(const t of targets){const warnings=[];if(t.planned&&validDate(t.date)){if(t.pen&&(penIndex.get(t.pen+'|'+t.date)?.size||0)>1)warnings.push('Same pen has another planned pairing on this date.');if(t.rawBirds.some(b=>(plannedIndex.get(b+'|'+t.date)?.size||0)>1))warnings.push('A bird appears in another planned pairing on this date.');if(t.pen&&activePenIndex.has(t.pen))warnings.push('Pen currently has a recorded active or potential older group; review timing.');if(t.rawBirds.some(b=>activeBirdIndex.has(b)))warnings.push('Selected bird currently has a recorded active or potential older group; review timing.');if(t.rawPen&&!t.pen)warnings.push('Planned pen unavailable or ambiguous.');}
  emit({id:t.id+':target',date:t.date,kind:'target',source:t.src,title:t.name,label:'Target date · '+t.state,detail:t.pair+' · Planned pen: '+penLabel(t.rawPen),warnings});
 }
 // Use record IDs and preserve separate sources; no combined egg/chick totals.
 const linkedEggRecords=new Set();
 for(const r of m.records){const p=r.payload;if(r.record_type!=='hatch'||!present(p))continue;const planner=p.fv427_plan_event===true,regEgg=p.fv_egg_collection===true&&!!str(p.pair_id)&&!str(p.pen_id),regHatch=p.fv_breeding_result===true;if(!planner&&!regEgg&&!regHatch)continue;
  const kind=planner?low(p.fv427_kind):regEgg?'eggs':'hatch';if(!['eggs','hatch'].includes(kind))continue;
  const parentId=str(planner?p.fv427_plan_id:p.pair_id),parent=allRefs.get(parentId),ref=refs.get(parentId),eventTest=readinessPractice(p);
  if(!parent||!present(parent.payload)){if(eventTest===test)quality.unlinked++;continue;}
  const parentTest=readinessPractice(parent.payload),mismatch=planner?eventTest!==parentTest:eventTest&&!parentTest;
  if(mismatch){if(eventTest===test||parentTest===test)quality.scope++;continue;}if(!ref||ref.src!==(planner?'planner':'register'))continue;
  const date=str(planner?p.fv427_date:p.date),n=safeCount(kind==='eggs'?(planner?p.fv427_eggs:p.eggs):(planner?p.fv427_hatched:p.hatched)),warnings=[];
  if(n===null)warnings.push('Count missing or invalid — review saved event.');
  if(validDate(ref.started)&&date<ref.started||kind==='eggs'&&validDate(ref.ended)&&date>ref.ended)warnings.push('Event date outside recorded group dates — review.');
  if(!validDate(ref.started)&&planner)warnings.push('Actual group start not recorded.');
  if(kind==='eggs')linkedEggRecords.add(parentId+'|'+str(r.id));
  emit({id:str(r.id)+':event',date,kind,source:ref.src,title:ref.name,label:kind==='eggs'?'Recorded egg collection':'Recorded hatch result',detail:(n===null?'Count not recorded':n+(kind==='eggs'?' egg(s) recorded':' chick(s) hatched'))+' · '+ref.pair,warnings},true);
 }
 const incubation=calendarIncubationBatches(m,today);
 for(const {b,batch,date,days,due,archived,results,latest,practice} of incubation){if(practice!==test)continue;const t=b.payload.fv576_trace;
   const ref=refs.get(str(t?.group_id)),parent=allRefs.get(str(t?.group_id)),g=traceGroupInfo(parent),egg=byRecord.get(str(t?.egg_id)),ep=egg?.payload;const eo=ep?traceEggInfo(egg):null,manual=t?.collection_source==='pen';
   const allNonHatching=ep&&eo&&[ep.eating,ep.hatching,ep.discarded,ep.undecided].every(n=>Number.isSafeInteger(n)&&n>=0)&&ep.eating+ep.hatching+ep.discarded+ep.undecided===eo.count&&ep.hatching+ep.undecided===0,goodEgg=t?.state==='Linked'&&!test&&t.practice===false&&ref&&g&&['Active','Ended'].includes(g.state)&&!allNonHatching&&egg?.record_type==='hatch'&&ep&&inScope(ep)&&eo&&validDate(eo.date)&&eo.date<=today&&eo.date===t.egg_date&&Number.isSafeInteger(eo.count)&&eo.count>0&&(!validDate(ref.started)||eo.date>=ref.started)&&(!validDate(ref.ended)||eo.date<=ref.ended)&&(!t.source_kind||t.source_kind===traceGroupKind(parent));
   const correctSource=goodEgg&&(manual?ep.fv_egg_collection===true&&!!str(ep.pen_id)&&!str(ep.pair_id)&&tracePenInfo(m,egg).practice===false&&str(ep.pen_id)===str(t.pen_id)&&eo.count===t.collection_eggs&&t.mode==='mixed':ref.src==='register'?ep.fv_egg_collection===true&&str(ep.pair_id)===ref.id&&!str(ep.pen_id):ep.fv573_group_event===true&&ep.fv427_kind==='eggs'&&str(ep.fv427_plan_id)===ref.id&&validDate(ref.started));
   const linked=!!(correctSource&&validDate(date)&&date<=today&&date>=eo.date&&!['name','male','female','breed','bloodline'].some(k=>str(g[k])!==str(t[k==='name'?'group_name':k])));
   const review=t?.state==='Linked'&&!linked;if(review)quality.trace++;
   const title=str(batch.name)||'Unnamed incubation batch',eggs=safeCount(batch.eggs_set),detail=[str(batch.incubator)?'Incubator: '+str(batch.incubator):'Incubator not recorded',eggs===null?'Egg count not recorded':eggs+' egg(s) set',linked?'Saved source: '+ref.name+(manual?' · Manual pen association (mixed / uncertain)':' · Recorded source association')+' · Not proof of individual parentage':review?'Breeding-source link needs review; association not used':'No breeding source linked'].join(' · ');
   const sourceWarnings=review?['Saved breeding-source association could not be verified. Incubation record shown independently.']:[];
   if(linked&&manual&&!linkedEggRecords.has(ref.id+'|'+str(egg.id))){linkedEggRecords.add(ref.id+'|'+str(egg.id));emit({id:ref.id+'|'+str(egg.id)+':manual',date:eo.date,kind:'eggs',source:'incubation',title:ref.name,label:'Manually associated pen egg collection',detail:eo.count+' recorded eggs · Source reference only; no allocation or new inventory',warnings:[]},true);}
   emit({id:str(b.id)+':set',date,kind:'batch',source:'incubation',title,label:(linked?'Linked batch set':'Incubation batch set')+(archived?' · Archived':''),detail,warnings:sourceWarnings},true);
   if(latest){const x=latest.payload,n=safeCount(x.hatched);emit({id:str(latest.id)+':batch-hatch',date:str(x.outcome_date),kind:'hatch',source:'incubation',title,label:linked?'Linked incubation hatch result':'Incubation hatch result',detail:detail+' · '+(n===null?'Hatch count not recorded':n+' chick(s) hatched'),warnings:[...sourceWarnings,...(results.length>1?['Latest saved result shown; multiple result records exist.']:[]),...(validDate(date)&&str(x.outcome_date)<date?['Recorded outcome is before the set date — review.']:[])]},true);}
   else if(due){emit({id:str(b.id)+':expected',date:due,kind:'expected',source:'incubation',title,label:'Expected hatch · estimate',detail:detail+' · '+days+' day(s) from saved set date',warnings:[...sourceWarnings,...(due<today?['Expected date passed; verify actual outcome.']:[])]});}
 }
 const filtered=events.filter(e=>(source==='all'||e.source===source)&&(category==='all'||e.kind===category)).sort((a,b)=>a.date.localeCompare(b.date)||a.kind.localeCompare(b.kind)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
 return {...bounds,month,today,practice:test,incubations:incubation.filter(x=>!x.archived&&!x.latest).map(x=>({id:str(x.b.id),name:str(x.batch.name)||'Unnamed incubation batch',incubator:str(x.batch.incubator)||'Incubator not recorded',eggs:safeCount(x.batch.eggs_set),date:x.date,due:x.due,practice:x.practice})).sort((a,b)=>a.date.localeCompare(b.date)||a.name.localeCompare(b.name)),events:filtered,periods:periods.filter(p=>source==='all'||p.source===source).sort((a,b)=>a.started.localeCompare(b.started)||a.name.localeCompare(b.name)),quality,warningEvents:filtered.filter(e=>e.warnings.length).length};
}
function initBreedingCalendar(panel,getModel){
 const el=(host,tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;host.append(e);return e;};
 const box=el(panel,'section',undefined,'card');box.id='fv583Calendar';panel.querySelector('#fv571Form').before(box);el(box,'h3','📅 Breeding Season Calendar · Phase 58.3.2');el(box,'p','Calendar of saved targets, actual group dates, egg collections, and all saved incubation batches in the selected record category. Expected hatch dates are estimates; recorded outcomes are separate. A breeding-source link is not proof of parentage. No records, stock or bookings are created.');
 const grid=el(box,'div',undefined,'fv571-grid'),select=(label,id,opts)=>{const s=el(el(grid,'label',label),'select');s.id=id;for(const [v,t] of opts)s.add(new Option(t,v));return s;};
 const scope=select('Records','fv583Scope',[['real','Real only'],['practice','Practice only']]),source=select('Source','fv583Source',[['all','All — separately labelled'],...Object.entries(calSources)]),category=select('Event type','fv583Kind',[['all','All event types'],...Object.entries(calKinds)]),view=select('Agenda view','fv583View',[['month','Whole month'],['day','Selected date']]);
 const status=el(box,'p','Refresh birds & plans to load the calendar.');status.id='fv583Status';status.setAttribute('role','status');
 const body=el(box,'div');body.id='fv583Body';body.hidden=true;
 const controls=el(body,'div',undefined,'fv571-actions'),button=(host,label,id,fn)=>{const b=el(host,'button',label);b.type='button';b.id=id;b.onclick=fn;return b;};
 const prev=button(controls,'‹ Previous','fv583Prev',()=>go(breedingMoveMonth(month,-1))),input=el(el(controls,'label','Month'),'input');input.type='month';input.id='fv583Month';input.min='1900-01';input.max='2099-12';const next=button(controls,'Next ›','fv583Next',()=>go(breedingMoveMonth(month,1))),current=button(controls,'This month','fv583Today',()=>go(localToday().slice(0,7),localToday()));
 const batchBox=el(body,'section',undefined,'fv583-card');batchBox.id='fv583BatchBox';el(batchBox,'h4','🥚 Saved incubation batches');el(batchBox,'p','Open batches without a recorded hatch result, all dates. Real and practice records are shown separately. Calendar filters do not hide these batches.');button(batchBox,'Refresh saved records','fv583RefreshBatches',()=>panel.querySelector('#fv571Refresh')?.click());const batchList=el(batchBox,'div',undefined,'fv583-scroll');batchList.id='fv583BatchList';
 const cal=el(body,'div',undefined,'fv583-grid');cal.id='fv583Grid';cal.setAttribute('role','group');cal.setAttribute('aria-label','Calendar dates');
 const agendaTitle=el(body,'h4','Month agenda'),agenda=el(body,'div',undefined,'fv583-scroll');agenda.id='fv583Agenda';const periodsTitle=el(body,'h4','Recorded groups overlapping this month'),periods=el(body,'div',undefined,'fv583-scroll');periods.id='fv583Periods';const note=el(body,'p');note.id='fv583Review';note.className='muted';
 const css=el(box,'style');css.textContent='#fv583Calendar{min-width:0;border:1px solid #bfd0ba;background:#f3f6ef;border-radius:12px;padding:12px;margin:14px 0}#fv583Calendar .fv583-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin:12px 0;min-width:0}#fv583Calendar .fv583-week{font-size:.8rem;text-align:center;font-weight:600}#fv583Calendar .fv583-day{display:flex;flex-direction:column;align-items:center;justify-content:center;margin:0;min-width:0;min-height:48px;padding:3px 1px;border:1px solid #bdcdb8;border-radius:6px;background:#fff;color:#234231;font-size:.9rem;white-space:normal}#fv583Calendar .fv583-day[aria-current="date"]{outline:2px solid #a48332;outline-offset:-2px}#fv583Calendar .fv583-day[aria-pressed="true"]{background:#315b46;color:#fff}#fv583Calendar .fv583-day small{font-size:.65rem}#fv583Calendar .fv583-card{overflow-wrap:anywhere;min-width:0;background:white;border:1px solid #c5d3c0;border-radius:9px;padding:10px;margin:7px 0}#fv583Calendar .fv583-scroll{max-height:560px;overflow:auto}#fv583Calendar [hidden]{display:none!important}';
 let m=null,data=null,month=localToday().slice(0,7),selected=localToday();
 function reset(clear=false){m=data=null;body.hidden=true;for(const c of [scope,source,category,view,input,prev,next,current])c.disabled=true;cal.replaceChildren();agenda.replaceChildren();periods.replaceChildren();batchList.replaceChildren();note.textContent='';status.textContent='Refresh birds & plans to load the calendar.';if(clear){scope.value='real';source.value=category.value='all';view.value='month';month=localToday().slice(0,7);selected=localToday();input.value=month;}}
 function render(){if(!m||getModel()!==m||!data){reset();return;}cal.replaceChildren();agenda.replaceChildren();periods.replaceChildren();batchList.replaceChildren();input.value=month;prev.disabled=month==='1900-01';next.disabled=month==='2099-12';
  status.textContent=(data.practice?'PRACTICE ONLY':'REAL RECORDS ONLY')+' · '+data.events.length+' dated record(s) in this month · '+data.warningEvents+' with review notes. Event counts are records, not egg or chick totals.';
  for(const isPractice of [false,true]){const items=data.incubations.filter(x=>x.practice===isPractice);const group=el(batchList,'section');el(group,'h4',(isPractice?'PRACTICE batches':'Real batches')+' ('+items.length+')');if(!items.length)el(group,'p','No open saved batches in this category.');for(const b of items.slice(0,150)){const card=el(group,'article',undefined,'fv583-card');el(card,'strong',b.name+(isPractice?' · PRACTICE':''));el(card,'p',b.incubator+' · '+(b.eggs===null?'Egg count not recorded':b.eggs+' egg(s) set'));el(card,'p','Set: '+(validDate(b.date)?b.date:'Missing or invalid date')+' · Expected hatch: '+(b.due||'Not available; review set date and incubation days'));if(b.due&&b.due<data.today)el(card,'p','Expected date passed; verify actual outcome.','warn');if(validDate(b.date)&&b.date<=data.today&&b.date.slice(0,7)>='1900-01'&&b.date.slice(0,7)<='2099-12')button(card,'View set date','fv583Set-'+b.id,()=>{scope.value=isPractice?'practice':'real';source.value='incubation';category.value='batch';view.value='day';go(b.date.slice(0,7),b.date);});if(b.due&&b.due.slice(0,7)<='2099-12')button(card,'View expected hatch','fv583Due-'+b.id,()=>{scope.value=isPractice?'practice':'real';source.value='incubation';category.value='expected';view.value='day';go(b.due.slice(0,7),b.due);});}if(items.length>150)el(group,'p','Showing first 150 open batches; review Incubation for the rest.');}
  const days=new Map();for(const e of data.events){const a=days.get(e.date)||[];a.push(e);days.set(e.date,a);}
  for(const d of ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'])el(cal,'span',d,'fv583-week');for(let i=0;i<data.offset;i++)el(cal,'span');
  for(let i=1;i<=data.count;i++){const date=month+'-'+String(i).padStart(2,'0'),items=days.get(date)||[],b=el(cal,'button',undefined,'fv583-day');b.type='button';b.dataset.fv583Date=date;b.setAttribute('aria-label',date+', '+items.length+' record(s)');b.setAttribute('aria-pressed',String(date===selected));if(date===data.today)b.setAttribute('aria-current','date');el(b,'strong',String(i));if(items.length)el(b,'small',String(items.length)+(items.some(x=>x.warnings.length)?'!':''));b.onclick=()=>{selected=date;view.value='day';render();};}
  const shown=view.value==='day'?days.get(selected)||[]:data.events;agendaTitle.textContent=(view.value==='day'?selected:'Month agenda · '+month)+' ('+shown.length+')';
  if(!shown.length)el(agenda,'p','No matching dated records.');for(const e of shown.slice(0,200)){const c=el(agenda,'article',undefined,'fv583-card');el(c,'strong',e.date+' · '+e.label);el(c,'h4',e.title);el(c,'p',calSources[e.source]+' · '+e.detail);for(const w of e.warnings)el(c,'p',w,'warn');}if(shown.length>200)el(agenda,'p','Showing first 200 records; select a date or event type to narrow the agenda.');
  periodsTitle.textContent='Recorded groups overlapping this month ('+data.periods.length+')';if(!data.periods.length)el(periods,'p','No groups with a confirmed recorded date range in this month.');for(const p of data.periods.slice(0,150)){const c=el(periods,'article',undefined,'fv583-card');el(c,'strong',p.name+' · '+p.state);el(c,'p',calSources[p.source]+' · '+p.started+' → '+(p.ended||'No end recorded; shown through today'));el(c,'p',p.pair+' · Pen: '+p.pen);}if(data.periods.length>150)el(periods,'p','Showing first 150 group records.');
  const q=data.quality;note.textContent='Record review across selected category: '+q.date+' missing, invalid or future actual date(s) · '+q.unlinked+' unlinked event(s) · '+q.scope+' scope mismatch(es) · '+q.trace+' source link(s) needing review. Active group periods are not projected into future months. Same-day conflicts are review notes, not reservations. Separate saved event sources may describe the same physical hatch; do not sum them as unique animals.';
 }
 function draw(){m=getModel();if(!m){reset();return;}body.hidden=false;for(const c of [scope,source,category,view,input,prev,next,current])c.disabled=false;data=breedingCalendar(m,month,{practice:scope.value==='practice',source:source.value,category:category.value});render();}
 function go(value,date){try{breedingMonthBounds(value);}catch{input.value=month;return;}month=value;selected=date||month+'-01';draw();}
 input.onchange=()=>go(input.value);scope.onchange=source.onchange=category.onchange=draw;view.onchange=render;reset(true);return {draw,reset};
}

// Phase 58.4: read-only, saved incubation and machine workload. A reservation is
// original eggs set on an open record, not the count physically in a machine.
function incubationWorkload(m,filters={},today=localToday()){
 if(!validDate(today))throw Error('Invalid review date.');
 const test=filters.practice===true,horizon=[7,14,30,60].includes(Number(filters.days))?Number(filters.days):14,add=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+86400000*n).toISOString().slice(0,10),through=add(today,horizon),groups=new Map(),allBatches=calendarIncubationBatches(m,today);
 const count=v=>{const n=safeCount(v);return n!==null&&n>0&&n<=10000?n:null;};
 const get=(name)=>{const k=low(name);if(!groups.has(k))groups.set(k,{name:str(name)||'Incubator not recorded',records:[],batches:[]});return groups.get(k);};
 for(const r of m.records){const p=r.payload;if(r.record_type==='hatch'&&p.fv_incubator===true&&present(p)&&readinessPractice(p)===test)get(p.name).records.push(r);}
 const batches=[];for(const x of allBatches){if(x.practice!==test||x.archived||x.latest)continue;const p=x.batch,lock=Number(p.lockdown_day),lockdown=x.due&&Number.isInteger(lock)&&lock>=1&&lock<=x.days?add(x.date,lock-1):'',b={id:str(x.b.id),name:str(p.name)||'Unnamed batch',machine:str(p.incubator)||'Incubator not recorded',breed:str(p.breed)||str(p.species)||'Breed / species not recorded',eggs:count(p.eggs_set),set:x.date,due:x.due,lockdown,warnings:[]};
  if(!x.due)b.warnings.push('Missing, invalid or future set date / invalid incubation days; review schedule.');
  else if(!lockdown)b.warnings.push('Lockdown day not recorded or invalid; review schedule.');
  if(b.eggs===null)b.warnings.push('Egg count unavailable; capacity estimate incomplete.');
  if(b.due&&b.due<today)b.warnings.push('Expected hatch date passed; verify actual outcome before releasing reserved spaces.');
  else if(lockdown&&lockdown<today)b.warnings.push('Scheduled lockdown date passed; check actual progress.');
  batches.push(b);get(p.incubator).batches.push(b);
 }
 const machines=[...groups].map(([key,g])=>{const registered=!!key&&g.records.length===1,p=registered?g.records[0].payload:{},capacity=registered?count(p.capacity):null,state=registered?str(p.state)||'Not recorded':'Not registered / unresolved',known=g.batches.reduce((s,b)=>s+(b.eggs??0),0),unknown=g.batches.filter(b=>b.eggs===null).length,warnings=[];
  if(!registered)warnings.push(!key?'Incubator name missing; capacity unknown.':g.records.length>1?'Multiple registered incubators share this name; association and capacity unresolved.':'No matching registered incubator; capacity unknown.');
  else if(capacity===null)warnings.push('Registered capacity invalid or not recorded.');
  if(capacity!==null&&known>capacity)warnings.push('Recorded eggs exceed registered capacity; check machine and counts.');
  if(unknown)warnings.push('One or more batch egg counts missing or invalid; free spaces cannot be estimated.');
  if(['cleaning','maintenance','out of service','unavailable'].includes(low(state)))warnings.push((g.batches.length?'Open batch records on a machine marked ':'Machine marked ')+state+'; review availability before setting eggs.');
  // Check staggered lockdown vs pre-lockdown incubation using extrema instead of
  // quadratic pair comparisons. A named unresolved machine is only a possible match.
  const dated=g.batches.filter(b=>b.lockdown&&b.due).sort((a,b)=>a.lockdown.localeCompare(b.lockdown)||a.id.localeCompare(b.id));let maxDue='',overlap=false;
  for(let i=0;i<dated.length;){let j=i;const day=dated[i].lockdown;while(j<dated.length&&dated[j].lockdown===day){const b=dated[j++];if(maxDue&&maxDue>=b.set&&b.set<day)overlap=true;}while(i<j){if(dated[i].due>maxDue)maxDue=dated[i].due;i++;}}
  if(key&&overlap)warnings.push('Staggered lockdown dates may overlap other batches still incubating; review shared-machine scheduling.');
  return {name:registered?str(p.name):g.name,state,capacity,known,unknown,free:capacity!==null&&!unknown?Math.max(0,capacity-known):null,registered,overlap:Boolean(key&&overlap),warnings,batches:g.batches.sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999')||a.name.localeCompare(b.name))};
 }).sort((a,b)=>Number(b.batches.length>0)-Number(a.batches.length>0)||a.name.localeCompare(b.name));
 const calendar=new Map(),review=[];
 function event(b,date,type){if(!date||date<today||date>through)return;const list=calendar.get(date)||[];list.push({type,name:b.name,machine:b.machine,breed:b.breed,eggs:b.eggs,id:b.id});calendar.set(date,list);}
 for(const b of batches){event(b,b.lockdown,'lockdown');event(b,b.due,'hatch');if(b.warnings.length)review.push(b);}
 const schedule=[...calendar].sort(([a],[b])=>a.localeCompare(b)).map(([date,events])=>{events.sort((a,b)=>a.type.localeCompare(b.type)||a.machine.localeCompare(b.machine)||a.name.localeCompare(b.name));const hatch=events.filter(e=>e.type==='hatch');return {date,events,lockdowns:events.length-hatch.length,hatches:hatch.length,hatchEggs:hatch.reduce((n,e)=>n+(e.eggs??0),0),hatchUnknown:hatch.filter(e=>e.eggs===null).length};});
 return {today,through,practice:test,horizon,machines,batches:batches.length,knownEggs:batches.reduce((n,b)=>n+(b.eggs??0),0),unknownEggBatches:batches.filter(b=>b.eggs===null).length,schedule,review,lockdowns:schedule.reduce((n,d)=>n+d.lockdowns,0),hatches:schedule.reduce((n,d)=>n+d.hatches,0)};
}
function initIncubationWorkload(panel,getModel){
 const el=(host,tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;host.append(e);return e;};
 const box=el(panel,'section',undefined,'card');box.id='fv584Workload';panel.querySelector('#fv571Form').before(box);el(box,'h3','🥚 Incubator Capacity & Hatch Workload · Phase 58.4');el(box,'p','Read-only view of open saved batches and registered machines. Reserved eggs are original eggs set, not a physical count; no spaces are booked or automatically released.');
 const controls=el(box,'div',undefined,'fv571-grid'),select=(label,id,opts)=>{const s=el(el(controls,'label',label),'select');s.id=id;for(const [v,t] of opts)s.add(new Option(t,v));return s;},scope=select('Records','fv584Scope',[['real','Real only'],['practice','Practice only']]),horizon=select('Schedule look ahead','fv584Days',[['7','7 days'],['14','14 days'],['30','30 days'],['60','60 days']]);horizon.value='14';
 const reload=el(box,'button','Refresh saved records');reload.type='button';reload.id='fv584Refresh';reload.onclick=()=>panel.querySelector('#fv571Refresh')?.click();
 const status=el(box,'p','Refresh birds & plans to load incubation workload.');status.id='fv584Status';status.setAttribute('role','status');const body=el(box,'div');body.id='fv584Body';body.hidden=true;
 const metrics=el(body,'div',undefined,'fv584-metrics');metrics.id='fv584Metrics';el(body,'h4','Incubator reservations');const machines=el(body,'div',undefined,'fv584-cards');machines.id='fv584Machines';el(body,'h4','Upcoming lockdowns, hatches & brooder preparation');const schedule=el(body,'div',undefined,'fv584-cards');schedule.id='fv584Schedule';el(body,'h4','Batches to review');const review=el(body,'div',undefined,'fv584-cards');review.id='fv584Review';
 const css=el(box,'style');css.textContent='#fv584Workload{min-width:0;border:1px solid #bfd0ba;background:#f3f6ef;border-radius:12px;padding:12px;margin:14px 0}#fv584Workload .fv584-metrics,#fv584Workload .fv584-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:9px;min-width:0}#fv584Workload .fv584-item{border:1px solid #c5d3c0;border-radius:9px;padding:10px;background:white;min-width:0;overflow-wrap:anywhere}#fv584Workload .fv584-item h4{margin:0 0 7px}#fv584Workload .fv584-item p{margin:5px 0}#fv584Workload .fv584-metric strong{display:block;font-size:1.45rem}#fv584Workload .fv584-meter{height:9px;background:#e0e7dc;border-radius:8px;overflow:hidden;margin:8px 0}#fv584Workload .fv584-meter span{display:block;height:100%;background:#315b46}#fv584Workload [hidden]{display:none!important}';
 function reset(clear=false){body.hidden=true;for(const n of [metrics,machines,schedule,review])n.replaceChildren();status.textContent='Refresh birds & plans to load incubation workload.';for(const c of [scope,horizon])c.disabled=true;if(clear){scope.value='real';horizon.value='14';}}
 const eggs=(known,unknown)=>known+' recorded egg(s)'+(unknown?' + '+unknown+' batch(es) with unknown count':'');
 function draw(){const m=getModel();if(!m){reset();return;}const d=incubationWorkload(m,{practice:scope.value==='practice',days:horizon.value});if(getModel()!==m){reset();return;}body.hidden=false;scope.disabled=horizon.disabled=false;for(const n of [metrics,machines,schedule,review])n.replaceChildren();
  status.textContent=(d.practice?'PRACTICE ONLY · ':'REAL RECORDS ONLY · ')+'Saved farm snapshot · Schedule '+d.today+' through '+d.through+'. Lockdown is calculated from the saved lockdown day; hatch dates are estimates.';
  for(const [name,val] of [['Open batches',d.batches],['Eggs set on open batches',eggs(d.knownEggs,d.unknownEggBatches)],['Upcoming lockdowns',d.lockdowns],['Expected hatches',d.hatches]]){const card=el(metrics,'div',undefined,'fv584-item fv584-metric');el(card,'strong',String(val));el(card,'span',name);}
  if(!d.machines.length)el(machines,'p','No matching registered machines or open batches. Add incubators or save a batch in Hatching.');
  for(const a of d.machines.slice(0,150)){const card=el(machines,'article',undefined,'fv584-item');el(card,'h4',a.name);el(card,'p',a.state+' · '+(a.capacity===null?'Capacity unknown':'Registered capacity: '+a.capacity+' eggs'));el(card,'p','Reserved: '+eggs(a.known,a.unknown));el(card,'p','Estimated free spaces: '+(a.free===null?'Unknown':a.free));if(a.capacity!==null&&!a.unknown){const meter=el(card,'div',undefined,'fv584-meter');meter.setAttribute('aria-label','Recorded reservation '+a.known+' of '+a.capacity);el(meter,'span').style.width=Math.min(100,a.known/a.capacity*100)+'%';}
   for(const w of a.warnings)el(card,'p','⚠ '+w,'warn');
   if(!a.batches.length)el(card,'p','No open batches.');for(const b of a.batches.slice(0,100)){el(card,'strong',b.name);el(card,'p',b.breed+' · '+(b.eggs===null?'Egg count unknown':b.eggs+' eggs set'));el(card,'p','Set: '+(validDate(b.set)?b.set:'Unknown')+' · Lockdown: '+(b.lockdown||'Unknown')+' · Expected hatch: '+(b.due||'Unknown'));}
   if(a.batches.length>100)el(card,'p','First 100 batches shown; see Incubation for all records.');
  }if(d.machines.length>150)el(machines,'p','First 150 machine groups shown; see Incubation for all records.');
  if(!d.schedule.length)el(schedule,'p','No dated upcoming events within this window.');
  for(const day of d.schedule){const card=el(schedule,'article',undefined,'fv584-item');el(card,'h4',day.date);el(card,'p',day.lockdowns+' lockdown(s) · '+day.hatches+' expected hatch(es)');if(day.hatches)el(card,'p','Brooder preparation: '+eggs(day.hatchEggs,day.hatchUnknown)+' set across expected hatches. Not a predicted chick count.');
   for(const e of day.events.slice(0,150))el(card,'p',(e.type==='lockdown'?'🔒 Lockdown':'🐣 Expected hatch')+' · '+e.name+' · '+e.machine+' · '+e.breed+' · '+(e.eggs===null?'Count unknown':e.eggs+' eggs set'));if(day.events.length>150)el(card,'p','First 150 events shown.');
  }
  if(!d.review.length)el(review,'p','No batch date or count review flags.');for(const b of d.review.slice(0,150)){const card=el(review,'article',undefined,'fv584-item');el(card,'h4',b.name+' · '+b.machine);for(const w of b.warnings)el(card,'p',w,'warn');}if(d.review.length>150)el(review,'p','First 150 review records shown.');
 }
 scope.onchange=horizon.onchange=draw;reset(true);return {draw,reset};
}
// Phase 58.5 — compare saved nursery and incubation records without changing inventory.
function nurseryReadiness(m,filters={},today=localToday()){
 if(!validDate(today))throw Error('Invalid review date.');
 const test=filters.practice===true,horizon=[7,14,30,60].includes(Number(filters.days))?Number(filters.days):14,add=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+86400000*n).toISOString().slice(0,10),through=add(today,horizon),from=add(today,-horizon),inScope=p=>present(p)&&readinessPractice(p)===test;
 const isBrooder=p=>yes(p.is_brooder)||[p.type,p.pen_type,p.housing_type,p.kind].some(v=>['brooder','nursery'].includes(low(v)))||/^hillbilly hatch house(?: \(brooder\))?$/i.test(str(p.name));
 const alias=new Map(),penIds=new Set(),brooders=new Map(),groups=new Map(),events=new Map(),links=new Map(),batches=calendarIncubationBatches(m,today).filter(x=>x.practice===test),batchById=new Map(batches.map(x=>[str(x.b.id),x])),quality={eventScope:0,orphanEvents:0,unresolvedGroups:0,invalidGroups:0,missingSources:0};
 for(const r of m.records){const p=r.payload;if(r.record_type!=='pen'||!inScope(p)||!active(p))continue;const id=str(r.id),name=field(p,'name','pen_name','penName','label','title')||'Unnamed brooder';penIds.add(id);if(isBrooder(p))brooders.set(id,{id,name,groups:[],individualProfiles:0,linkedProfiles:0});
  for(const k of new Set([id,p.id,p.pen_id,p.penId,p.uuid,p.name,p.pen_name,p.penName,p.label].map(low).filter(Boolean))){const list=alias.get(k)||new Set();list.add(id);alias.set(k,list);}
 }
 const resolve=raw=>{const k=str(raw);if(penIds.has(k))return brooders.has(k)?k:'';const ids=alias.get(low(k)),id=ids?.size===1?[...ids][0]:'';return brooders.has(id)?id:'';},records=new Map(m.records.filter(r=>r.record_type==='hatch'&&r.payload.nursery_group===true&&present(r.payload)).map(r=>[str(r.id),r]));
 for(const r of records.values()){const p=r.payload;if(!inScope(p))continue;if(str(p.incubation_batch_id)){const k=str(p.incubation_batch_id),a=links.get(k)||[];a.push(r);links.set(k,a);if(!batchById.has(k))quality.missingSources++;}if(active(p))groups.set(str(r.id),r);}
 for(const r of m.records){const p=r.payload;if(r.record_type!=='hatch'||p.brooder_group_event!==true||!present(p)||!['loss','transfer','void'].includes(p.action))continue;const id=str(p.group_id),parent=records.get(id);if(!parent){if(inScope(p))quality.orphanEvents++;continue;}if(!groups.has(id))continue;if(readinessPractice(p)&&!test){quality.eventScope++;continue;}const a=events.get(id)||[];a.push(r);events.set(id,a);}
 const unresolved=[],groupRows=[];
 for(const [id,r] of groups){const p=r.payload,ev=events.get(id)||[],eventById=new Map(ev.filter(e=>['loss','transfer'].includes(e.payload.action)).map(e=>[str(e.id),e])),voided=new Set(),issues=[];let invalid=false;
  for(const e of ev.filter(e=>e.payload.action==='void')){const d=str(e.payload.event_date),target=eventById.get(str(e.payload.voids_event_id));if(!target||!validDate(d)||d>today){issues.push('Correction target or date needs review.');invalid=true;}else voided.add(str(target.id));}
  const original=safeCount(p.hatched_count),hatch=str(p.hatch_date);if(original===null){issues.push('Original hatch count invalid or missing.');invalid=true;}if(!validDate(hatch)||hatch>today){issues.push('Hatch date invalid, missing or in the future.');invalid=true;}
  let loss=0,transferred=0;for(const e of eventById.values()){if(voided.has(str(e.id)))continue;const q=e.payload,n=safeCount(q.count),d=str(q.event_date);if(n===null||n<=0||!validDate(d)||d>today||validDate(hatch)&&d<hatch){issues.push('Loss or transfer has an invalid count/date; remaining count needs review.');invalid=true;continue;}if(q.action==='loss')loss+=n;else transferred+=n;}
  if(original!==null&&loss+transferred>original){issues.push('Recorded losses plus transfers exceed original hatch count.');invalid=true;}
  const remaining=invalid?null:original-loss-transferred,raw=field(p,'brooder_pen_id','brooder_name'),housing=resolve(raw),source=str(p.incubation_batch_id),b={id,name:str(p.name)||'Unnamed nursery group',breed:field(p,'breed','species')||'Breed / species not recorded',hatch,original,loss,transferred,remaining,brooder:housing?brooders.get(housing).name:raw?'Unresolved brooder: '+raw:'No brooder recorded',source:source?(batchById.get(source)?str(batchById.get(source).batch.name)||'Unnamed batch':'Incubation link unavailable'):'No explicit incubation link',issues};
  if(invalid)quality.invalidGroups++;if(!housing&&remaining!==0){quality.unresolvedGroups++;issues.push('Brooder assignment missing or ambiguous; not included in a named brooder count.');unresolved.push(b);}else if(housing)brooders.get(housing).groups.push(b);
  groupRows.push(b);
 }
 for(const r of m.records){const p=r.payload;if(r.record_type!=='bird'||!inScope(p)||!active(p))continue;const id=resolve(field(p,'pen','pen_id','pen_name'));if(id){const a=brooders.get(id);a.individualProfiles++;if(str(p.nursery_group_id))a.linkedProfiles++;}}
 const sorted=[...brooders.values()].map(x=>({...x,known:x.groups.reduce((n,g)=>n+(g.remaining??0),0),unknown:x.groups.filter(g=>g.remaining===null).length,groups:x.groups.filter(g=>g.remaining!==0||g.issues.length).sort((a,b)=>a.hatch.localeCompare(b.hatch)||a.name.localeCompare(b.name))})).sort((a,b)=>a.name.localeCompare(b.name));
 const upcoming=[],handoff=[];
 for(const x of batches){const id=str(x.b.id),name=str(x.batch.name)||'Unnamed incubation batch',machine=str(x.batch.incubator)||'Incubator not recorded',breed=field(x.batch,'breed','species')||'Breed / species not recorded',eggs=safeCount(x.batch.eggs_set),linked=links.get(id)||[],counts=linked.map(r=>safeCount(r.payload.hatched_count)),linkedKnown=counts.reduce((n,v)=>n+(v??0),0),linkUnknown=counts.some(v=>v===null),base={id,name,machine,breed,eggs,linkedKnown,linkUnknown,linkedGroups:linked.length};
  if(!x.archived&&!x.latest&&x.due&&x.due>=today&&x.due<=through)upcoming.push({...base,due:x.due});
  if(x.latest){const date=str(x.latest.payload.outcome_date),hatched=safeCount(x.latest.payload.hatched),valid=validDate(date)&&date<=today,issues=[],difference=valid&&hatched!==null&&!linkUnknown?hatched-linkedKnown:null;
   if(!valid)issues.push('Outcome date needs review.');if(hatched===null)issues.push('Recorded hatch count invalid or missing.');if(linkUnknown)issues.push('One or more linked nursery hatch counts missing/invalid.');if(difference!==null&&difference<0)issues.push('Linked nursery original counts exceed latest recorded hatch count.');if(x.results.length>1)issues.push('Multiple result records; latest only shown.');
   if(!valid||date>=from)handoff.push({...base,date,hatched,difference,issues});
  }else if(linked.length){handoff.push({...base,date:'',hatched:null,difference:null,issues:['Explicit nursery links exist, but no recorded hatch result for comparison.']});}
 }
 upcoming.sort((a,b)=>a.due.localeCompare(b.due)||a.name.localeCompare(b.name));handoff.sort((a,b)=>(b.date||'0000').localeCompare(a.date||'0000')||a.name.localeCompare(b.name));
 return {today,through,from,practice:test,horizon,brooders:sorted,unresolved,groupKnown:groupRows.reduce((n,g)=>n+(g.remaining??0),0),unknownGroups:groupRows.filter(g=>g.remaining===null).length,individualProfiles:sorted.reduce((n,b)=>n+b.individualProfiles,0),upcoming,handoff,quality};
}
function initNurseryReadiness(panel,getModel){
 const el=(host,tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;host.append(e);return e;};
 const box=el(panel,'section',undefined,'card');box.id='fv585Nursery';panel.querySelector('#fv571Form').before(box);el(box,'h3','🐣 Nursery & Brooder Readiness · Phase 58.5');el(box,'p','Review remaining group chicks, brooder assignments, upcoming hatches, and recorded nursery handoffs. Group counts and individual bird profiles may overlap; never add them together. No transfers or reservations are made.');
 const controls=el(box,'div',undefined,'fv571-grid'),select=(label,id,opts)=>{const s=el(el(controls,'label',label),'select');s.id=id;for(const [v,t] of opts)s.add(new Option(t,v));return s;},scope=select('Records','fv585Scope',[['real','Real only'],['practice','Practice only']]),days=select('Upcoming / recent window','fv585Days',[['7','7 days'],['14','14 days'],['30','30 days'],['60','60 days']]);days.value='14';
 const refresh=el(box,'button','Refresh saved records');refresh.type='button';refresh.id='fv585Refresh';refresh.onclick=()=>panel.querySelector('#fv571Refresh')?.click();
 const status=el(box,'p','Refresh birds & plans to load nursery readiness.');status.id='fv585Status';status.setAttribute('role','status');const body=el(box,'div');body.id='fv585Body';body.hidden=true;
 const metrics=el(body,'div',undefined,'fv585-grid');metrics.id='fv585Metrics';el(body,'h4','Current brooders and nursery ledger');const hosts=el(body,'div',undefined,'fv585-grid');hosts.id='fv585Brooders';el(body,'h4','Groups without a resolved brooder');const unresolved=el(body,'div',undefined,'fv585-grid');unresolved.id='fv585Unresolved';el(body,'h4','Upcoming hatches · prepare space');const upcoming=el(body,'div',undefined,'fv585-grid');upcoming.id='fv585Upcoming';el(body,'h4','Recent recorded hatch-to-nursery handoffs');const handoffs=el(body,'div',undefined,'fv585-grid');handoffs.id='fv585Handoffs';const quality=el(body,'p');quality.id='fv585Review';
 const css=el(box,'style');css.textContent='#fv585Nursery{min-width:0;background:#f3f6ef;border:1px solid #bfd0ba;border-radius:12px;padding:12px;margin:14px 0}#fv585Nursery .fv585-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:9px;min-width:0}#fv585Nursery .fv585-card{border:1px solid #c5d3c0;background:#fff;padding:10px;border-radius:9px;min-width:0;overflow-wrap:anywhere}#fv585Nursery .fv585-card h4{margin:0 0 6px}#fv585Nursery .fv585-card p{margin:5px 0}#fv585Nursery .fv585-metric strong{display:block;font-size:1.45rem}#fv585Nursery [hidden]{display:none!important}';
 const clear=()=>{for(const n of [metrics,hosts,unresolved,upcoming,handoffs])n.replaceChildren();quality.textContent='';};
 function reset(all=false){body.hidden=true;clear();scope.disabled=days.disabled=true;status.textContent='Refresh birds & plans to load nursery readiness.';if(all){scope.value='real';days.value='14';}}
 const linked=b=>b.linkedKnown+' original chick(s) in '+b.linkedGroups+' explicitly linked nursery group(s)'+(b.linkUnknown?' + unknown count(s)':'');
 const group=(host,g)=>{const c=el(host,'article',undefined,'fv585-card');el(c,'strong',g.name);el(c,'p',g.breed+' · '+(g.hatch||'Hatch date unknown'));el(c,'p',g.brooder+' · '+g.source);el(c,'p','Original hatch: '+(g.original??'Unknown')+' · Remaining group chicks: '+(g.remaining??'Needs review'));if(g.remaining!==null)el(c,'p','Recorded losses: '+g.loss+' · Transferred out: '+g.transferred);for(const w of g.issues)el(c,'p','⚠ '+w,'warn');};
 function draw(){const m=getModel();if(!m){reset();return;}const d=nurseryReadiness(m,{practice:scope.value==='practice',days:days.value});if(getModel()!==m){reset();return;}clear();body.hidden=false;scope.disabled=days.disabled=false;status.textContent=(d.practice?'PRACTICE ONLY':'REAL RECORDS ONLY')+' · Saved snapshot · Upcoming through '+d.through+'; recent outcomes since '+d.from+'.';
  for(const [label,val] of [['Registered brooders',d.brooders.length],['Known remaining group chicks',d.groupKnown+(d.unknownGroups?' + '+d.unknownGroups+' group(s) needing review':'')],['Individual profiles in brooders (separate)',d.individualProfiles],['Upcoming hatch batches',d.upcoming.length]]){const c=el(metrics,'div',undefined,'fv585-card fv585-metric');el(c,'strong',String(val));el(c,'span',label);}
  if(!d.brooders.length)el(hosts,'p','No matching registered brooders. Create one in Flock & pens if needed.');for(const b of d.brooders.slice(0,150)){const c=el(hosts,'article',undefined,'fv585-card');el(c,'h4',b.name);el(c,'p','Remaining nursery group chicks: '+b.known+(b.unknown?' + '+b.unknown+' group(s) needing review':''));el(c,'p','Individual bird profiles: '+b.individualProfiles+' ('+b.linkedProfiles+' with nursery links; separate from group count)');if(!b.groups.length)el(c,'p','No open group ledger counts.');for(const g of b.groups.slice(0,100))group(c,g);if(b.groups.length>100)el(c,'p','First 100 groups shown.');}
  if(d.brooders.length>150)el(hosts,'p','First 150 brooders shown.');if(!d.unresolved.length)el(unresolved,'p','No open groups with unresolved brooder assignments.');for(const g of d.unresolved.slice(0,150))group(unresolved,g);if(d.unresolved.length>150)el(unresolved,'p','First 150 unresolved groups shown.');
  if(!d.upcoming.length)el(upcoming,'p','No expected hatches within the selected window.');for(const b of d.upcoming.slice(0,150)){const c=el(upcoming,'article',undefined,'fv585-card');el(c,'h4',b.name);el(c,'p',b.machine+' · '+b.breed);el(c,'p','Expected hatch: '+b.due+' · '+(b.eggs===null?'Egg count unknown':b.eggs+' eggs originally set'));el(c,'p','Nursery links: '+linked(b));el(c,'p','Planning reference only — not a predicted chick count or reserved brooder spaces.');}if(d.upcoming.length>150)el(upcoming,'p','First 150 upcoming batches shown.');
  if(!d.handoff.length)el(handoffs,'p','No recent hatch outcomes or linked batches needing comparison.');for(const b of d.handoff.slice(0,150)){const c=el(handoffs,'article',undefined,'fv585-card');el(c,'h4',b.name);el(c,'p',b.machine+' · '+b.breed);el(c,'p',(b.date||'No result date')+' · Recorded hatched: '+(b.hatched??'Unknown'));el(c,'p','Nursery links: '+linked(b));if(b.difference!==null)el(c,'p',b.difference===0?'Recorded hatch count matches original linked nursery counts.':b.difference>0?b.difference+' recorded hatch chick(s) not accounted for by explicit nursery links; review before any transfer.':'Linked nursery counts exceed recorded hatch result; review.');for(const w of b.issues)el(c,'p','⚠ '+w,'warn');}if(d.handoff.length>150)el(handoffs,'p','First 150 handoff comparisons shown.');el(handoffs,'p','A missing link does not prove a chick was never moved or registered. Compare actual records before transferring.');
  const q=d.quality;quality.textContent='Data review: '+q.invalidGroups+' invalid group ledger(s) · '+q.unresolvedGroups+' unresolved group housing link(s) · '+q.missingSources+' missing or out-of-scope batch reference(s) · '+q.orphanEvents+' orphan group event(s) · '+q.eventScope+' practice scope mismatch(es).';
 }
 scope.onchange=days.onchange=draw;reset(true);return {draw,reset};
}
// Phase 58.6 — action-oriented view of existing yearly goals, as of today.
// Surplus on one pairing never erases another pairing's recorded shortfall.
function goalProgressReview(m,filters={},today=localToday()){
 if(!validDate(today))throw Error('Invalid review date.');
 const year=goalYear(filters.year)?str(filters.year):today.slice(0,4),test=filters.practice===true,days=[7,14,30,60].includes(Number(filters.days))?Number(filters.days):30,through=new Date(Date.parse(today+'T00:00:00Z')+days*86400000).toISOString().slice(0,10),years=new Set([today.slice(0,4),year,String(Number(today.slice(0,4))+1)]),plans=m.plans.filter(r=>present(r.payload)&&practice(r.payload)===test),refs=new Map(plans.map(r=>[str(r.id),r])),future=new Map(),futureYears=new Set();
 for(const r of m.events){const p=r.payload,id=str(p.fv427_plan_id),date=str(p.fv427_date);if(!present(p)||!refs.has(id)||isPracticeEvent(p)!==test||!validDate(date)||date<=today)continue;futureYears.add(date.slice(0,4));if(date.slice(0,4)===year)future.set(id,(future.get(id)||0)+1);}
 const snapshot={...m,events:m.events.filter(r=>{const date=str(r.payload.fv427_date);return !validDate(date)||date<=today;})},perf=performance(snapshot,{source:'plan',practice:test,year}),meta=new Map(perf.pairs.map(x=>[x.id,x]));for(const y of [...perf.years,...futureYears])years.add(y);
 const totals=Object.fromEntries(goalKeys.map(([key,label])=>[key,{label,target:0,actual:0,configured:0,withCounts:0,met:0,knownShortfall:0,missingPairs:0,missingTargetUnits:0}]));
 const list=[];let configured=0,numericMet=0,attention=0,withoutGoal=0,cancelled=0,waiting=0;
 for(const r of plans){const p=r.payload,id=str(r.id),x=meta.get(id),g=lifecycleGroup(p),raw=goalMap(p)[year],hasGoal=Object.hasOwn(goalMap(p),year),goal=hasGoal&&raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:null,dates=[str(p.fv426_date),str(g?.started),str(g?.ended)];
  if(!x)continue;for(const y of Object.keys(goalMap(p)))if(goalYear(y))years.add(y);for(const date of dates)if(validDate(date))years.add(date.slice(0,4));
  const start=str(g?.started),end=x.state==='Ended'?str(g?.ended):x.state==='Active'?today:'',overlaps=validDate(start)&&start<=today&&validDate(end)&&end>=start&&start<=year+'-12-31'&&end>=year+'-01-01';
  if(!hasGoal&&!dates.some(d=>validDate(d)&&d.slice(0,4)===year)&&!x.stats.entries&&!future.has(id)&&!overlaps)continue;
  const fields=goalKeys.map(([key,label,entry])=>{const target=goalTarget(goal?.[key]),actual=x.stats[entry]>0?x.stats[key]:null;return {key,label,target,actual,shortfall:target!==null&&actual!==null?Math.max(0,target-actual):null};});
  const numeric=fields.filter(x=>x.target!==null),met=numeric.length>0&&numeric.every(x=>x.actual!==null&&x.actual>=x.target),missing=numeric.some(x=>x.actual===null),textGoal=!!(str(goal?.traits)||str(goal?.bloodline)),deadlineRaw=str(goal?.deadline),deadline=validDate(deadlineRaw)&&deadlineRaw.slice(0,4)===year?deadlineRaw:'',excluded=x.state==='Cancelled',issues=[],reasons=[];
  if(hasGoal&&(!goal||(!numeric.length&&!textGoal&&!deadline)))issues.push('Saved goal is empty or malformed; review in Season goals.');
  if(goal&&goalKeys.some(([key])=>supplied(goal[key])&&goalTarget(goal[key])===null))issues.push('One or more numeric targets are invalid.');
  if(goalTarget(goal?.hatched)!==null&&goalTarget(goal?.survived)!==null&&goalTarget(goal.survived)>goalTarget(goal.hatched))issues.push('Saved survivor target exceeds hatch target.');
  if(deadlineRaw&&!deadline)issues.push('Review deadline is invalid or outside the selected year.');
  if(x.stats.invalid)issues.push(x.stats.invalid+' saved count issue(s); affected counts excluded by performance rules.');
  if(future.has(id))issues.push(future.get(id)+' future-dated progress event(s) excluded from as-of totals.');
  const needsDeadline=hasGoal&&(!met||textGoal),past=!!deadline&&deadline<today,dueToday=deadline===today,soon=!!deadline&&deadline>today&&deadline<=through;
  if(!excluded){if(!hasGoal){withoutGoal++;reasons.push('No saved goal for this season.');}else{configured++;if(met)numericMet++;if(missing)waiting++;
    if(needsDeadline&&past)reasons.push('Review deadline passed.');else if(needsDeadline&&dueToday)reasons.push('Review due today.');else if(needsDeadline&&soon)reasons.push('Review deadline approaching.');
    if(x.state==='Ended'&&(!met||textGoal))reasons.push('Group ended; review remaining targets and any later hatch results.');
    if(missing)reasons.push('One or more target counts not recorded.');
    if(textGoal)reasons.push('Text goals require your own assessment; no automatic completion.');
    for(const f of numeric){const t=totals[f.key];t.configured++;t.target+=f.target;if(f.actual===null){t.missingPairs++;t.missingTargetUnits+=f.target;}else{t.withCounts++;t.actual+=f.actual;t.knownShortfall+=f.shortfall;if(f.actual>=f.target)t.met++;}}
   }if(issues.length)reasons.push('Saved data needs review.');
  }else cancelled++;
  const urgent=!excluded&&(issues.length>0||needsDeadline&&(past||dueToday||soon)||x.state==='Ended'&&hasGoal&&(!met||textGoal)),needsReview=!excluded&&(urgent||!hasGoal||missing);
  if(needsReview)attention++;
  const status=excluded?'Cancelled — excluded':!hasGoal?'No seasonal goal':urgent?(past&&needsDeadline?'Deadline passed':dueToday&&needsDeadline?'Review today':soon&&needsDeadline?'Deadline approaching':'Needs review'):met?(textGoal?'Numeric targets met · text review':'Numeric targets met'):missing?'Waiting for recorded counts':numeric.length?'In progress':'Manual goal review';
  const priority=excluded?6:issues.length?0:past&&needsDeadline?1:dueToday&&needsDeadline?1:urgent?2:!hasGoal||missing?3:met?5:4;
  list.push({id,name:x.name,breed:x.breed,line:x.line,type:x.type,state:x.state,hasGoal,met,excluded,needsReview,priority,status,deadline,traits:str(goal?.traits),bloodline:str(goal?.bloodline),originalGoal:x.goal,plannedDate:validDate(dates[0])?dates[0]:'',fields,issues,reasons,entries:x.stats.entries});
 }
 list.sort((a,b)=>a.priority-b.priority||(a.deadline||'9999').localeCompare(b.deadline||'9999')||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 return {year,years:[...years].filter(goalYear).sort().reverse(),practice:test,today,through,configured,numericMet,attention,withoutGoal,cancelled,waiting,totals,list,quality:perf.quality};
}
function initGoalProgressReview(panel,getModel){
 const el=(host,tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;host.append(e);return e;};
 const box=el(panel,'section',undefined,'card');box.id='fv586Review';panel.querySelector('#fv571Form').before(box);el(box,'h3','🎯 Breeding Season Goals & Progress Review · Phase 58.6');el(box,'p','Review saved targets and plan-linked counts through today. Missing counts are not zero. Practice records stay separate; this view never changes goals, breeding status or inventory.');
 const controls=el(box,'div',undefined,'fv571-grid'),select=(label,id,opts)=>{const s=el(el(controls,'label',label),'select');s.id=id;for(const [v,t] of opts)s.add(new Option(t,v));return s;},today=localToday(),defaultYear=String(Number(today.slice(0,4))+(today.slice(5,7)==='12'?1:0)),year=select('Season year','fv586Year',[[defaultYear,defaultYear]]),scope=select('Records','fv586Scope',[['real','Real only'],['practice','Practice only']]),days=select('Deadline look ahead','fv586Days',[['7','7 days'],['14','14 days'],['30','30 days'],['60','60 days']]),filter=select('Pairing review','fv586Filter',[['all','All season pairings'],['attention','Needs attention'],['no-goal','No goal saved'],['met','Numeric targets met'],['cancelled','Cancelled']]);days.value='30';
 const actions=el(box,'div',undefined,'fv571-actions'),refresh=el(actions,'button','Refresh saved records'),manage=el(actions,'button','Manage season goals');refresh.type=manage.type='button';refresh.id='fv586Refresh';manage.id='fv586Manage';refresh.onclick=()=>panel.querySelector('#fv571Refresh')?.click();manage.onclick=()=>panel.querySelector('[data-fv580-choose="fv575Goals"]')?.click();
 const status=el(box,'p','Refresh birds & plans to load goal review.');status.id='fv586Status';status.setAttribute('role','status');const body=el(box,'div');body.hidden=true;body.id='fv586Body';
 const metrics=el(body,'div',undefined,'fv586-grid');metrics.id='fv586Metrics';el(body,'h4','Season-wide target gaps');const totals=el(body,'div',undefined,'fv586-grid');totals.id='fv586Totals';el(body,'p','Individual pairing gaps are calculated separately, so extra eggs or chicks on one pairing cannot cover a shortfall on another. Missing count targets are flagged separately, not assumed unmet.');const heading=el(body,'h4','Pairing review');const list=el(body,'div',undefined,'fv586-grid');list.id='fv586List';const quality=el(body,'p');quality.id='fv586Quality';
 const css=el(box,'style');css.textContent='#fv586Review{min-width:0;background:#f3f6ef;border:1px solid #bfd0ba;border-radius:12px;padding:12px;margin:14px 0}#fv586Review .fv586-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:9px;min-width:0}#fv586Review .fv586-card{border:1px solid #c5d3c0;background:#fff;padding:10px;border-radius:9px;min-width:0;overflow-wrap:anywhere}#fv586Review .fv586-card h4{margin:0 0 6px}#fv586Review .fv586-card p{margin:5px 0}#fv586Review .fv586-metric strong{display:block;font-size:1.45rem}#fv586Review .fv586-track{height:8px;border-radius:8px;background:#e0e7dc;overflow:hidden;margin:6px 0}#fv586Review .fv586-track span{display:block;height:100%;background:#315b46}#fv586Review [hidden]{display:none!important}';
 let data=null,reviewModel=null;
 function reset(all=false){data=null;reviewModel=null;body.hidden=true;for(const n of [metrics,totals,list])n.replaceChildren();quality.textContent='';for(const c of [year,scope,days,filter,manage])c.disabled=true;status.textContent='Refresh birds & plans to load goal review.';if(all){year.replaceChildren(new Option(defaultYear,defaultYear));scope.value='real';days.value='30';filter.value='all';}}
 function render(){const d=data;if(!d)return;if(getModel()!==reviewModel){reset(true);return;}list.replaceChildren();const selected=filter.value,rows=d.list.filter(x=>selected==='all'||(selected==='attention'&&x.needsReview)||(selected==='no-goal'&&!x.hasGoal&&!x.excluded)||(selected==='met'&&x.met&&!x.excluded)||(selected==='cancelled'&&x.excluded));heading.textContent='Pairing review ('+rows.length+' of '+d.list.length+')';if(!rows.length)el(list,'p','No matching pairings for this season.');for(const r of rows.slice(0,250)){const c=el(list,'article',undefined,'fv586-card');el(c,'h4',r.name);el(c,'strong',r.status);el(c,'p',r.state+' · '+r.type+' · '+r.breed+' · '+r.line);el(c,'p','Pairing target: '+(r.plannedDate||'Not set')+' · Review deadline: '+(r.deadline||'Not set'));for(const f of r.fields.filter(f=>f.target!==null)){el(c,'p',f.label+': '+(f.actual===null?'Not recorded':f.actual)+' / '+f.target+' target'+(f.shortfall!==null?' · '+f.shortfall+' known remaining':''));if(f.actual!==null){const bar=el(c,'div',undefined,'fv586-track');bar.setAttribute('aria-label',f.label+' recorded '+f.actual+' of '+f.target);el(bar,'span').style.width=Math.min(100,100*f.actual/f.target)+'%';}}if(r.originalGoal)el(c,'p','Pairing goal: '+r.originalGoal);if(r.traits)el(c,'p','Desired traits: '+r.traits);if(r.bloodline)el(c,'p','Bloodline goal: '+r.bloodline);for(const item of [...r.issues,...r.reasons])el(c,'p','• '+item,r.needsReview?'warn':undefined);}if(rows.length>250)el(list,'p','First 250 matches shown. Use review filters or Season goals for additional records.');}
 function draw(){const m=getModel();if(!m){reset();return;}const d=goalProgressReview(m,{year:year.value||defaultYear,practice:scope.value==='practice',days:days.value});if(getModel()!==m){reset();return;}reviewModel=m;data=d;year.replaceChildren();for(const y of d.years)year.add(new Option(y,y));year.value=d.year;for(const c of [year,scope,days,filter,manage])c.disabled=false;body.hidden=false;status.textContent=(d.practice?'PRACTICE ONLY':'REAL RECORDS ONLY')+' · '+d.year+' · Recorded through '+d.today+' · Deadline window through '+d.through+'. Cancelled plans excluded from target totals.';metrics.replaceChildren();totals.replaceChildren();
  for(const [label,val] of [['Pairings with saved goals',d.configured],['Pairings with numeric targets met',d.numericMet],['Pairings needing attention',d.attention],['Pairings without a season goal',d.withoutGoal]]){const c=el(metrics,'div',undefined,'fv586-card fv586-metric');el(c,'strong',String(val));el(c,'span',label);}
  for(const t of Object.values(d.totals)){const c=el(totals,'article',undefined,'fv586-card');el(c,'h4',t.label);if(!t.configured){el(c,'p','No saved targets.');continue;}el(c,'p','Recorded: '+(t.withCounts?t.actual:'Not recorded')+' / '+t.target+' combined target');el(c,'p','Individual targets met: '+t.met+' / '+t.configured);el(c,'p','Known remaining across pairings with usable counts: '+(t.withCounts?t.knownShortfall:'Not available'));el(c,'p','Missing count: '+t.missingPairs+' pairing(s) · '+t.missingTargetUnits+' target units needing records.');}
  const q=d.quality;quality.textContent='Source review (loaded dates): '+q.unlinked+' unlinked result(s) · '+q.mismatched+' practice mismatch(es) · '+q.invalidDate+' invalid date(s) · '+q.unsupported+' unsupported event(s).';render();
 }
 year.onchange=scope.onchange=days.onchange=draw;filter.onchange=render;reset(true);return {draw,reset};
}

// Phase 58.7: a read-only decision aid, never a new breeding plan or genetic recommendation.
const nextStepLabels={review:'Needs review',repeat:'Consider repeating',monitor:'Monitor active group',plan:'Continue planning',cancelled:'Cancelled — excluded'};
function seasonNextSteps(m,filters={},today=localToday()){
 const d=goalProgressReview(m,filters,today),test=d.practice,year=d.year,refs=new Map(m.plans.filter(r=>present(r.payload)&&practice(r.payload)===test).map(r=>[str(r.id),r])),snap={...m,events:m.events.filter(r=>{const date=str(r.payload.fv427_date);return !validDate(date)||date<=today;})},stats=new Map(performance(snap,{source:'plan',practice:test,year}).pairs.map(x=>[x.id,x.stats])),indices=[lineageIndex(m,false),lineageIndex(m,true)],walkCache=new Map(),allEvents=new Map(),busyBirds=new Map(),busyNames=new Map();
 const add=(map,key,id)=>{if(!key)return;if(!map.has(key))map.set(key,new Set());map.get(key).add(id);};
 for(const r of m.plans){const p=r.payload,g=lifecycleGroup(p);if(!present(p)||practice(p)!==test||g?.state!=='Active')continue;for(const id of [g.male_id,g.female_id])add(busyBirds,str(id),str(r.id));}
 for(const r of m.actual){const p=r.payload;if(!present(p)||practice(p)!==test||!['','active'].includes(low(p.state)))continue;for(const id of [p.male_id,p.female_id])add(busyBirds,str(id),'legacy:'+r.id);for(const n of [p.male,p.female])add(busyNames,low(n),'legacy:'+r.id);}
 for(const r of m.events){const p=r.payload,id=str(p.fv427_plan_id);if(!present(p)||!refs.has(id))continue;if(!allEvents.has(id))allEvents.set(id,[]);allEvents.get(id).push(p);}
 function walk(i,id){const key=i+':'+id;if(!walkCache.has(key))walkCache.set(key,lineageWalk(indices[i].up,id,5));return walkCache.get(key);}
 const counts=Object.fromEntries(Object.keys(nextStepLabels).map(k=>[k,0])),list=[];
 for(const goal of d.list){
  const r=refs.get(goal.id),p=r.payload,g=lifecycleGroup(p),s=stats.get(goal.id)||emptyPerformance(),ids=g?[str(g.male_id),str(g.female_id)]:[str(p.fv426_male),str(p.fv426_female)],profiles=ids.map(id=>m.all.get(id)?.payload),names=ids.map((id,i)=>profiles[i]&&(!practice(profiles[i])||test)?birdName(m,id):profiles[i]?'Unavailable bird':str(g?.[i===0?'male':'female'])||'Unavailable bird'),warnings=[],notes=[];
  const warn=t=>{if(!warnings.includes(t))warnings.push(t);};
  let category='plan';
  if(goal.excluded){category='cancelled';notes.push('Cancelled records are not considered for reuse.');}
  else{
   for(const issue of goal.issues)warn(issue);
   if(!ids[0]||!ids[1]||ids[0]===ids[1])warn('Two distinct saved parent identities are required.');
   if(g&&(str(g.male_id)!==str(p.fv426_male)||str(g.female_id)!==str(p.fv426_female)))warn('Activated parent identities differ from the saved plan; verify the history.');
   if(g&&supplied(g.practice)&&yes(g.practice)!==test)warn('Activated group practice status differs from the plan.');
   if(g&&(!validDate(str(g.started))||str(g.started)>today||g.state==='Ended'&&(!validDate(str(g.ended))||str(g.ended)<str(g.started)||str(g.ended)>today)))warn('Actual breeding dates need review.');
   for(let i=0;i<2;i++){const b=profiles[i],role=i===0?'Male':'Female';if(!b||!test&&practice(b)){warn(role+' profile is missing or outside this record category.');continue;}if(!breedingAvailable(b)||/retired/i.test(str(b.bird_status)+' '+str(b.status)))warn(role+' is no longer available for breeding.');const sex=low(b.sex),expected=i===0?/^(roo|rooster|male|cockerel|roo\/male)$/:/^(hen|female|pullet|hen\/female)$/;if(!expected.test(sex))warn(role+' recorded sex needs confirmation.');const blocked=[...(busyBirds.get(ids[i])||[]),...(busyNames.get(low(birdName(m,ids[i])))||[])].some(id=>id!==goal.id);if(blocked)warn(role+' may already be assigned to another active breeding group.');}
   if(ids[0]&&ids[1]&&ids[0]!==ids[1]&&profiles.every(Boolean)&&profiles.every(b=>!practice(b)||test)){
    const types=profiles.map(b=>practice(b)?1:0);if(types[0]!==types[1]){warn('Mixed real/practice parent profiles; review their pedigrees separately.');}
    else{const i=types[0],a=walk(i,ids[0]),b=walk(i,ids[1]),as=new Set(a.items.map(x=>x.id)),bs=new Set(b.items.map(x=>x.id));if(as.has(ids[1])||bs.has(ids[0]))warn('Direct ancestor/descendant relationship recorded.');if([...as].some(x=>bs.has(x)))warn('Shared recorded ancestor found.');if(a.cycle||b.cycle)warn('A recorded pedigree contains a cycle.');const nodes=new Set([...ids,...a.items.filter(x=>x.generation<5).map(x=>x.id),...b.items.filter(x=>x.generation<5).map(x=>x.id)]);let incomplete=false;for(const id of nodes){const pair=indices[i].pedigree.get(id);for(const v of [pair?.mother,pair?.father]){if(!v?.id)incomplete=true;if(v?.state&&!['recorded','not recorded'].includes(v.state))warn('A recorded pedigree link is conflicting, unavailable or invalid.');}}if(incomplete||a.more||b.more)notes.push('Pedigree is incomplete or extends beyond the five-generation check; relatedness is not established.');else notes.push('No guarantee of genetic compatibility, health or offspring quality.');}
   }
   for(const e of allEvents.get(goal.id)||[]){const date=str(e.fv427_date),kind=low(e.fv427_kind);if(isPracticeEvent(e)!==test){warn('A linked event has mismatched practice status; excluded from results.');continue;}if(!validDate(date)){warn('A linked event has an invalid date; excluded from results.');continue;}if(date.slice(0,4)!==year||date>today)continue;if(!['eggs','hatch'].includes(kind))warn('A linked event has an unsupported result type.');if(g&&validDate(str(g.started))&&date<str(g.started)||g?.state==='Ended'&&kind==='eggs'&&validDate(str(g.ended))&&date>str(g.ended))warn('A linked event is outside saved breeding dates.');}
   const numeric=goal.fields.filter(f=>f.target!==null),missing=numeric.some(f=>f.actual===null),shortfall=numeric.some(f=>f.shortfall>0),manual=!!(goal.traits||goal.bloodline||goal.originalGoal),ended=goal.state==='Ended',activeGroup=goal.state==='Active',meaningful=s.hatched>0&&s.survived>0&&s.survivalRate.entries>0&&s.survivalEntries>=s.hatchEntries;
   if(goal.state==='On hold')warn('Pairing is on hold; review before making a reuse decision.');
   if(goal.state==='Unspecified')warn('Saved pairing status is unspecified.');
   if(manual)notes.push('Assess recorded breeding traits and bloodline goals manually; counts alone cannot verify them.');
   if(!goal.hasGoal)notes.push('No seasonal goal saved; set a target before judging success.');
   else if(!numeric.length)notes.push('No numeric targets saved for this season.');
   if(missing)notes.push('One or more target counts are missing, not zero.');
   if(shortfall)notes.push('At least one recorded numeric target is below its saved goal.');
   if(goal.deadline&&goal.deadline<=today&&(!goal.met||manual))warn('Season goal review deadline is due or past.');
   if(ended){
    if(!goal.met)warn('Ended group has no fully met numeric seasonal target set.');
    if(!meaningful)warn('Complete recorded hatch and positive survivor evidence is needed for a repeat review.');
    if(manual)warn('Manual trait or bloodline assessment is still required.');
   }else if(activeGroup){
    if(s.hatchEntries&&(!s.hatched||s.survivalEntries<s.hatchEntries||s.survived===0))warn('Recorded hatch or survivor evidence is incomplete or zero; check the group.');
    notes.push('Group is still active; continue logging actual results before deciding on another pairing.');
   }else{
    if(s.entries)warn('Progress exists but the pairing has not been recorded as an activated group.');
    notes.push('Review parent availability, pen and timing before activation.');
   }
   if(warnings.length)category='review';else if(ended&&goal.met&&meaningful&&!manual){category='repeat';notes.push('Saved numeric targets met and positive hatch/survivor results recorded. Consider this pairing again only after reviewing current health, pedigree, goals and availability.');}
   else if(activeGroup)category='monitor';else category='plan';
  }
  counts[category]++;list.push({...goal,category,categoryLabel:nextStepLabels[category],parents:names,stats:s,warnings,notes});
 }
 const rank=['review','repeat','monitor','plan','cancelled'];list.sort((a,b)=>rank.indexOf(a.category)-rank.indexOf(b.category)||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 return {year,years:d.years,today,practice:test,counts,list,quality:d.quality};
}
function initSeasonNextSteps(panel,getModel){
 const el=(host,tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;host.append(e);return e;},box=el(panel,'section',undefined,'card');box.id='fv587NextSteps';panel.querySelector('#fv571Form').before(box);
 el(box,'h3','🧬 Breeding Season Review & Next Steps · Phase 58.7');el(box,'p','Review a season’s recorded plan-linked outcomes before planning another pairing. These are review prompts, not automatic breeding recommendations; no plans, birds or inventory are changed.');
 const controls=el(box,'div',undefined,'fv571-grid'),select=(label,id,opts)=>{const s=el(el(controls,'label',label),'select');s.id=id;for(const [v,t] of opts)s.add(new Option(t,v));return s;},defaultYear=localToday().slice(0,4),year=select('Season year','fv587Year',[[defaultYear,defaultYear]]),scope=select('Records','fv587Scope',[['real','Real only'],['practice','Practice only']]),filter=select('Next step','fv587Filter',[['all','All pairings'],...Object.entries(nextStepLabels)]);
 const actions=el(box,'div',undefined,'fv571-actions'),btn=(id,txt,fn)=>{const b=el(actions,'button',txt);b.id=id;b.type='button';b.onclick=fn;return b;},refresh=btn('fv587Refresh','Refresh saved records',()=>panel.querySelector('#fv571Refresh')?.click()),goals=btn('fv587Goals','Review season goals',()=>panel.querySelector('[data-fv580-choose="fv586Review"]')?.click()),candidates=btn('fv587Candidates','Review candidate birds',()=>panel.querySelector('[data-fv580-choose="fv578Candidates"]')?.click()),status=el(box,'p','Refresh birds & plans to load seasonal review.');status.id='fv587Status';status.setAttribute('role','status');
 const body=el(box,'div');body.id='fv587Body';const metrics=el(body,'div',undefined,'fv587-grid');metrics.id='fv587Metrics';const heading=el(body,'h4','Pairing decisions'),list=el(body,'div',undefined,'fv587-grid');list.id='fv587List';const quality=el(body,'p');quality.id='fv587Quality';
 const css=el(box,'style');css.textContent='#fv587NextSteps{min-width:0;background:#f3f6ef;border:1px solid #bfd0ba;border-radius:12px;padding:12px;margin:14px 0}#fv587NextSteps .fv587-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));gap:9px;min-width:0}#fv587NextSteps .fv587-card{min-width:0;overflow-wrap:anywhere;background:#fff;border:1px solid #c5d3c0;border-radius:9px;padding:10px}#fv587NextSteps .fv587-card h4{margin:0 0 6px}#fv587NextSteps .fv587-card p{margin:5px 0}#fv587NextSteps .fv587-metric strong{display:block;font-size:1.45rem}#fv587NextSteps [hidden]{display:none!important}';
 let data=null,reviewModel=null;const inputs=[year,scope,filter,goals,candidates];
 function reset(all=false){data=null;reviewModel=null;body.hidden=true;metrics.replaceChildren();list.replaceChildren();quality.textContent='';for(const c of inputs)c.disabled=true;status.textContent='Refresh birds & plans to load seasonal review.';if(all){year.replaceChildren(new Option(defaultYear,defaultYear));scope.value='real';filter.value='all';}}
 const rate=r=>r.denominator>0?(100*r.numerator/r.denominator).toFixed(1)+'% ('+r.numerator+'/'+r.denominator+'; '+r.entries+' recorded result(s))':'Not recorded';
 function render(){if(!data)return;if(getModel()!==reviewModel){reset(true);return;}const rows=data.list.filter(r=>filter.value==='all'||r.category===filter.value);list.replaceChildren();heading.textContent='Pairing decisions ('+rows.length+' of '+data.list.length+')';if(!rows.length)el(list,'p','No matching pairings in this season.');for(const r of rows.slice(0,250)){const t=r.stats,c=el(list,'article',undefined,'fv587-card');el(c,'h4',r.name);el(c,'strong',r.categoryLabel,r.category==='review'?'warn':undefined);el(c,'p',r.parents.join(' × ')+' · '+r.state);el(c,'p',r.breed+' · '+r.line);el(c,'p','Recorded: '+(t.eggEntries?t.eggs:'—')+' eggs collected · '+(t.hatchEntries?t.hatched:'—')+' hatched · '+(t.survivalEntries?t.survived:'—')+' survived');el(c,'p','Fertility: '+rate(t.fertility));el(c,'p','Hatch rate: '+rate(t.hatchRate));el(c,'p','Survival: '+rate(t.survivalRate));for(const f of r.fields.filter(f=>f.target!==null))el(c,'p',f.label+': '+(f.actual===null?'Not recorded':f.actual)+' / '+f.target+' target');if(r.traits)el(c,'p','Desired traits: '+r.traits);if(r.bloodline)el(c,'p','Bloodline goal: '+r.bloodline);if(r.originalGoal)el(c,'p','Pairing goal: '+r.originalGoal);for(const item of r.warnings)el(c,'p','Review: '+item,'warn');for(const item of r.notes)el(c,'p',item);}if(rows.length>250)el(list,'p','First 250 matches shown. Use the next-step filter to narrow results.');}
 function draw(){const m=getModel();if(!m){reset();return;}const d=seasonNextSteps(m,{year:year.value||defaultYear,practice:scope.value==='practice'});if(getModel()!==m){reset(true);return;}data=d;reviewModel=m;year.replaceChildren();for(const y of d.years)year.add(new Option(y,y));year.value=d.year;for(const c of inputs)c.disabled=false;body.hidden=false;status.textContent=(d.practice?'PRACTICE ONLY':'REAL RECORDS ONLY')+' · Season '+d.year+' · Results through '+d.today+' · Current parent availability checked. Older register outcomes are separate.';metrics.replaceChildren();for(const [key,label] of Object.entries(nextStepLabels)){const c=el(metrics,'div',undefined,'fv587-card fv587-metric');el(c,'strong',String(d.counts[key]));el(c,'span',label);}const q=d.quality;quality.textContent='Source review (loaded dates): '+q.unlinked+' unlinked result(s) · '+q.mismatched+' practice mismatch(es) · '+q.invalidDate+' invalid date(s) · '+q.unsupported+' unsupported event(s). Rates use only valid paired counts; recorded events are not unique animals, and samples cannot establish future performance.';render();}
 year.onchange=scope.onchange=draw;filter.onchange=render;reset(true);return {draw,reset};
}


// Phase 58.8: explicitly preview a new plan; never clone historical results.
function nextSeasonDraft(m,input,today=localToday()){
 const test=input.practice===true,sourceYear=str(input.sourceYear),date=str(input.date),year=date.slice(0,4),sourceId=str(input.sourceId);
 if(!validDate(today)||!goalYear(sourceYear)||!validDate(date)||date<today||Number(year)<=Number(sourceYear))throw Error('Choose a new target date today or later, in a year after the source season.');
 const old=m.plans.find(r=>str(r.id)===sourceId&&present(r.payload)&&practice(r.payload)===test);
 if(!old||effectiveStatus(old.payload)==='Cancelled')throw Error('Choose an available, non-cancelled source pairing.');
 const source=seasonNextSteps(m,{year:sourceYear,practice:test},today).list.find(r=>r.id===sourceId);
 if(!source||source.excluded)throw Error('Source pairing does not belong to this season.');
 const p=old.payload,g=lifecycleGroup(p),male=str(g?g.male_id:p.fv426_male),female=str(g?g.female_id:p.fv426_female),pen=str(input.pen),roster=available(m.birds,m.testBirds,test);
 if(g&&(male!==str(p.fv426_male)||female!==str(p.fv426_female)))throw Error('Activated parent identities differ from the saved plan; correct the source before carrying it forward.');
 for(const id of [male,female]){const b=roster.get(id)?.payload;if(!b||!breedingAvailable(b)||/retired/i.test(str(b.status)+' '+str(b.bird_status)))throw Error('Both parents must be available and not retired from breeding. Review the source or create a different pairing.');}
 const state=str(input.state);if(!['Planned','Considering'].includes(state))throw Error('Choose Planned or Considering for this new pairing.');
 // Whitelist: source contributes parents and practice category only; goals, dates, pen and notes are new inputs.
 let payload=build(m,{season:input.season,male,female,pen,date,type:types.includes(input.type)?input.type:'Not specified',state,line:input.line,notes:input.notes,practice:test});
 payload.fv588_carried_from={plan_id:sourceId,source_year:sourceYear,target_year:year};
 const goalInput={year,eggs:input.eggs,hatched:input.hatched,survived:input.survived,deadline:input.deadline,traits:input.traits,bloodline:input.bloodline};
 if(goalKeys.some(([k])=>supplied(goalInput[k]))||['deadline','traits','bloodline'].some(k=>supplied(goalInput[k])))payload=buildGoals({payload},goalInput);
 const warnings=[],push=t=>{if(!warnings.includes(t))warnings.push(t);},samePair=(a,b)=>a===male&&b===female||a===female&&b===male;
 if(source.category!=='repeat')push('Source review: '+source.categoryLabel+'. Historical success has not been established for this selection.');
 for(const w of source.warnings)push('Source review: '+w);
 if(source.originalGoal||source.traits||source.bloodline)push('Prior text goals need manual assessment; they were not copied.');
 const ancestry=review(m,male,female);if(ancestry.level==='warn')push(ancestry.message);else push('Known ancestry does not establish unrelatedness or genetic compatibility.');
 for(const r of m.plans){const x=r.payload,sid=x.fv588_carried_from;if(practice(x)===test&&sid&&str(sid.plan_id)===sourceId&&str(sid.target_year)===year)throw Error('This source pairing already has a saved carry-forward plan for '+year+' (including cancelled or trashed plans). Review or restore the original instead.');if(!present(x)||practice(x)!==test||effectiveStatus(x)==='Cancelled')continue;const group=lifecycleGroup(x),ids=group?[str(group.male_id),str(group.female_id)]:[str(x.fv426_male),str(x.fv426_female)],xd=str(x.fv426_date),same=ids.some(id=>id===male||id===female);
  if(xd===date&&samePair(ids[0],ids[1]))throw Error('A pairing with these parents already has this target date.');
  if(group?.state==='Active'){if(same)push('A selected parent is currently assigned to another active breeding group.');if(pen&&str(group.pen_id)===pen)push('Selected pen is currently assigned to an active breeding group.');}
  if(!group&&['Planned','Considering'].includes(effectiveStatus(x))&&xd===date){if(same)push('A selected parent appears on another plan for this target date.');if(pen&&str(x.fv571_pen_id)===pen)push('Selected pen appears on another plan for this target date.');}
 }
 for(const r of m.actual){const x=r.payload;if(!present(x)||practice(x)!==test||!['','active'].includes(low(x.state)))continue;const ids=[str(x.male_id),str(x.female_id)],names=[low(x.male),low(x.female)],parents=[low(birdName(m,male)),low(birdName(m,female))];if(ids.some(id=>id===male||id===female)||names.some(n=>n&&parents.includes(n)))push('A selected parent may be in an older active breeding-register group.');if(pen&&str(x.pen_id||x.fv571_pen_id)===pen)push('Selected pen may be assigned in the older active breeding register.');}
 if(!pen)push('No breeding pen assigned; choose one before pairing if needed.');
 else{const pens=available(m.pens,m.testPens,test),aliases=new Set([pen,penName(m,pen),...['id','pen_id','penId','uuid','name','pen_name','penName','label','pen_label','title'].map(k=>pens.get(pen)?.payload?.[k])].map(low).filter(Boolean));let others=0;for(const [id,b] of roster){if(id===male||id===female||practice(b.payload)!==test)continue;if(aliases.has(low(field(b.payload,'pen','pen_id','penId'))))others++;}if(others)push(others+' other registered bird(s) may currently occupy the selected pen.');}
 const stable={...payload};delete stable.created_at;delete stable.fv571_updated_at;if(stable.fv575_goals){const goal={...stable.fv575_goals[year]};delete goal.updated_at;stable.fv575_goals={[year]:goal};}
 const fingerprint=JSON.stringify(canonical({payload:stable,warnings,source:old.payload,sourceReview:{category:source.category,fields:source.fields,stats:source.stats},parents:[roster.get(male)?.payload,roster.get(female)?.payload],pen:pen?available(m.pens,m.testPens,test).get(pen)?.payload:null}));
 return {payload,warnings,source,year,fingerprint,parents:[birdName(m,male),birdName(m,female)],pen:penName(m,pen)};
}

function initNextSeason(panel,getModel,saveAction){
 const el=(host,tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;host.append(e);return e;},box=el(panel,'section',undefined,'card');box.id='fv588Carry';panel.querySelector('#fv571Form').before(box);
 el(box,'h3','🧬 Next Season Planning · Phase 58.8');el(box,'p','Carry an earlier saved pairing into a new season. Set new targets, review current parents and pens, then explicitly save a new plan. Earlier goals, hatch results, activation and inventory are never copied or changed.');
 const status=el(box,'p','Refresh birds & plans to load source pairings.');status.id='fv588Status';status.setAttribute('role','status');const refresh=el(box,'button','Refresh saved records');refresh.type='button';refresh.id='fv588Refresh';refresh.onclick=()=>panel.querySelector('#fv571Refresh')?.click();
 const body=el(box,'div');body.id='fv588Body';const pick=el(body,'div',undefined,'fv571-grid'),select=(h,label,id,opts)=>{const s=el(el(h,'label',label),'select');s.id=id;for(const [v,t] of opts)s.add(new Option(t,v));return s;},defaultYear=localToday().slice(0,4),sourceYear=select(pick,'Source season year','fv588SourceYear',[[defaultYear,defaultYear]]),scope=select(pick,'Records','fv588Scope',[['real','Real only'],['practice','Practice only']]),source=select(pick,'Earlier saved pairing','fv588Source',[['','Choose source pairing']]),history=el(body,'div');history.id='fv588History';
 const draft=el(body,'div');draft.id='fv588Draft';el(draft,'h4','New pairing plan');const grid=el(draft,'div',undefined,'fv571-grid'),input=(h,label,id,type='text',max)=>{const s=el(el(h,'label',label),type==='textarea'?'textarea':'input');s.id=id;if(type!=='textarea')s.type=type;if(max)s.maxLength=max;if(type==='number'){s.min='1';s.max='100000';s.step='1';}return s;},name=input(grid,'New season / plan name','fv588Name','text',100),date=input(grid,'New target date','fv588Date','date'),pen=select(grid,'New planned breeding pen','fv588Pen',[['','Not assigned']]),state=select(grid,'New plan status','fv588State',[['Planned','Planned'],['Considering','Considering']]),type=select(grid,'Pairing type','fv588Type',types.map(t=>[t,t])),line=input(grid,'New pairing goal (optional)','fv588Line','text',200),notes=input(grid,'New planning notes (optional)','fv588Notes','textarea',1000);
 el(draft,'h4','New season targets (optional)');const tg=el(draft,'div',undefined,'fv571-grid'),eggs=input(tg,'Eggs collected','fv588Eggs','number'),hatched=input(tg,'Chicks hatched','fv588Hatched','number'),survived=input(tg,'Chicks survived','fv588Survived','number'),deadline=input(tg,'Review deadline','fv588Deadline','date'),traits=input(tg,'Desired traits','fv588Traits','textarea',500),bloodline=input(tg,'Bloodline goal','fv588Bloodline','textarea',500);
 const actions=el(draft,'div',undefined,'fv571-actions'),preview=el(actions,'button','Preview new plan');preview.id='fv588Preview';preview.type='button';const out=el(draft,'div');out.id='fv588Review';const confirmLabel=el(draft,'label'),confirmed=el(confirmLabel,'input');confirmed.type='checkbox';confirmed.id='fv588Confirmed';confirmLabel.append(document.createTextNode(' I confirm this is a new planning record, and I have reviewed the parent, timing and pen notes.'));const save=el(draft,'button','Save new pairing plan');save.id='fv588Save';save.type='button';save.disabled=true;
 const css=el(box,'style');css.textContent='#fv588Carry{min-width:0;background:#f3f6ef;border:1px solid #bfd0ba;border-radius:12px;padding:12px;margin:14px 0}#fv588History,#fv588Review{overflow-wrap:anywhere;min-width:0;border:1px solid #c5d3c0;border-radius:9px;background:#fff;padding:10px;margin:9px 0}#fv588Carry textarea{max-width:100%;min-width:0}#fv588Carry [hidden]{display:none!important}';
 let data=null,loadedModel=null,prepared=null;const fields=[name,date,pen,state,type,line,notes,eggs,hatched,survived,deadline,traits,bloodline],say=t=>status.textContent=t;
 function invalidate(){prepared=null;confirmed.checked=false;confirmed.disabled=true;save.disabled=true;out.replaceChildren();out.hidden=true;}
 function clearDraft(){for(const c of fields)c.value='';state.value='Planned';type.value='Not specified';pen.replaceChildren(new Option('Not assigned',''));invalidate();draft.hidden=true;history.replaceChildren();history.hidden=true;}
 function reset(all=false){data=null;loadedModel=null;body.hidden=true;sourceYear.disabled=scope.disabled=source.disabled=true;source.replaceChildren(new Option('Choose source pairing',''));clearDraft();say('Refresh birds & plans to load source pairings.');if(all){sourceYear.replaceChildren(new Option(defaultYear,defaultYear));scope.value='real';}}
 function selection(){clearDraft();if(!data||getModel()!==loadedModel)return;const selected=data.list.find(x=>x.id===source.value&&!x.excluded);if(!selected)return;const r=loadedModel.plans.find(x=>str(x.id)===selected.id);if(!r)return;history.hidden=false;el(history,'strong',selected.name+' · '+selected.categoryLabel);el(history,'p',selected.parents.join(' × ')+' · '+selected.state);el(history,'p','Previous season counts: '+(selected.stats.eggEntries?selected.stats.eggs:'—')+' eggs collected · '+(selected.stats.hatchEntries?selected.stats.hatched:'—')+' hatched · '+(selected.stats.survivalEntries?selected.stats.survived:'—')+' survived');for(const f of selected.fields.filter(f=>f.target!==null))el(history,'p',f.label+': '+(f.actual===null?'Not recorded':f.actual)+' / '+f.target+' previous target');for(const w of selected.warnings)el(history,'p',w,'warn');el(history,'p','New target fields start blank; earlier goals and results stay with the source.');const nextYear=String(Number(data.year)+1),suffix=' — '+nextYear;name.value=selected.name.slice(0,100-suffix.length)+suffix;type.value=types.includes(r.payload.fv571_type)?r.payload.fv571_type:'Not specified';date.min=localToday()>nextYear+'-01-01'?localToday():nextYear+'-01-01';pen.replaceChildren(new Option('Not assigned',''));for(const [id] of [...available(loadedModel.pens,loadedModel.testPens,data.practice)].sort((a,b)=>penName(loadedModel,a[0]).localeCompare(penName(loadedModel,b[0]))))pen.add(new Option(penName(loadedModel,id)+(loadedModel.testPens.has(id)?' · PRACTICE':''),id));draft.hidden=false;}
 function draw(){const m=getModel();if(!m){reset();return;}const d=seasonNextSteps(m,{year:sourceYear.value||defaultYear,practice:scope.value==='practice'});if(getModel()!==m){reset(true);return;}data=d;loadedModel=m;sourceYear.replaceChildren();const years=[...new Set([...d.years,String(Number(defaultYear)-1)])].filter(goalYear).sort().reverse();for(const y of years)sourceYear.add(new Option(y,y));sourceYear.value=d.year;source.replaceChildren(new Option('Choose source pairing',''));for(const x of d.list.filter(r=>!r.excluded))source.add(new Option(x.name+' · '+x.categoryLabel,x.id));sourceYear.disabled=scope.disabled=source.disabled=false;body.hidden=false;clearDraft();say((d.practice?'PRACTICE ONLY':'REAL RECORDS ONLY')+' · '+(source.options.length-1)+' source pairing(s) for '+d.year+'. Choose an earlier pairing to prepare a new plan.');}
 function values(){return {sourceId:source.value,sourceYear:sourceYear.value,practice:scope.value==='practice',season:name.value,date:date.value,pen:pen.value,state:state.value,type:type.value,line:line.value,notes:notes.value,eggs:eggs.value,hatched:hatched.value,survived:survived.value,deadline:deadline.value,traits:traits.value,bloodline:bloodline.value};}
 preview.onclick=()=>{invalidate();const m=getModel();if(!m||m!==loadedModel){reset(true);return;}out.hidden=false;try{const v=values(),d=nextSeasonDraft(m,v),g=yearGoal(d.payload,d.year);prepared={input:v,fingerprint:d.fingerprint};el(out,'h4','Review new '+(v.practice?'PRACTICE ':'')+'pairing');el(out,'p',d.payload.fv571_season+' · '+d.payload.fv426_date+' · '+d.payload.fv426_status);el(out,'p',d.parents.join(' × ')+' · Pen: '+d.pen);for(const [k,label] of goalKeys)if(g?.[k]!==null&&g?.[k]!==undefined)el(out,'p',label+' target: '+g[k]);if(g?.deadline)el(out,'p','Review deadline: '+g.deadline);if(g?.traits)el(out,'p','Desired traits: '+g.traits);if(g?.bloodline)el(out,'p','Bloodline goal: '+g.bloodline);for(const w of d.warnings)el(out,'p','Review: '+w,'warn');el(out,'p','Saving creates one new plan only. No historical record, group activation, bird assignment or stock count will change.');confirmed.disabled=false;}catch(e){el(out,'p',e.message||String(e),'warn');}};
 confirmed.onchange=()=>{save.disabled=!prepared||!confirmed.checked;};save.onclick=()=>{if(!prepared||!confirmed.checked||getModel()!==loadedModel)return;const x=prepared;save.disabled=true;saveAction(x.input,x.fingerprint);};
 for(const c of fields){c.oninput=invalidate;c.onchange=invalidate;}source.onchange=selection;sourceYear.onchange=scope.onchange=draw;reset(true);return {draw,reset,say};
}

function initHub(panel){
 const find=id=>panel.querySelector('#'+id);
 const form=find('fv571Form'),list=find('fv571List'),status=find('fv571Status');
 const groups=[
  {id:'planning',label:'🧬 Pairing & planning',tools:[['fv572Overview','Season overview'],['fv580PlansTool','Pairing plans'],['fv582Readiness','Readiness dashboard'],['fv583Calendar','Breeding calendar'],['fv588Carry','Next season planning']]},
  {id:'groups',label:'🐓 Breeding groups',tools:[['fv573Lifecycle','Group activation']]},
  {id:'trace',label:'🥚 Egg-to-hatch',tools:[['fv576Trace','Egg-to-hatch traceability'],['fv584Workload','Incubator workload'],['fv585Nursery','Nursery readiness']]},
  {id:'lineage',label:'🌳 Lineage & offspring',tools:[['fv577Lineage','Lineage & offspring']]},
  {id:'performance',label:'📊 Performance & review',tools:[['fv574Analytics','Performance analytics'],['fv578Candidates','Candidate review']]},
  {id:'reports',label:'🎯 Goals & reports',tools:[['fv575Goals','Season goals'],['fv579Report','Season reports'],['fv586Review','Goals & progress review'],['fv587NextSteps','Season review & next steps']]}
 ];
 // Fail open if the shell layout is unexpectedly missing a required node.
 if(!form||!list||!status||form.parentElement!==panel||list.parentElement!==panel||groups.flatMap(g=>g.tools).some(([id])=>id!=='fv580PlansTool'&&!find(id)))return {reset(){}};
 const planNodes=[];for(let n=form;n;n=n.nextElementSibling){planNodes.push(n);if(n===list)break;}if(planNodes.at(-1)!==list)return {reset(){}};
 const el=(host,tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;if(host)host.append(e);return e;};
 const planTool=el(null,'section');planTool.id='fv580PlansTool';planTool.className='card';el(planTool,'h3','🧬 Pairing plans · Phase 57.1');for(const n of planNodes)planTool.append(n);
 const heading=panel.querySelector('h2');if(heading){heading.textContent='🧬 Breeding Hub · Phase 58.0';const intro=heading.nextElementSibling;if(intro?.tagName==='P')intro.textContent='Plan pairings, manage groups and explore your recorded breeding history. Select a section below.';}
 const css=el(panel,'style');css.textContent='#fv571Panel .fv580-nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:8px;margin:14px 0}#fv571Panel .fv580-nav button,#fv571Panel .fv580-tools button{margin:0;min-width:0;min-height:44px;max-width:100%;white-space:normal;overflow-wrap:anywhere;font-weight:650;text-align:center;border:1px solid #b3c6b0;border-radius:9px;background:#eef3e9;color:#234231;padding:9px 10px}#fv571Panel .fv580-nav button[aria-pressed="true"],#fv571Panel .fv580-tools button[aria-pressed="true"]{background:#315b46;border-color:#315b46;color:#fff}#fv571Panel .fv580-nav button:focus-visible,#fv571Panel .fv580-tools button:focus-visible{outline:3px solid #9e741e;outline-offset:2px}#fv571Panel .fv580-tools{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0 0 10px}#fv571Panel .fv580-pane{min-width:0;max-width:100%}#fv571Panel [data-fv580-pane][hidden],#fv571Panel [data-fv580-tool][hidden]{display:none!important}@media(max-width:540px){#fv571Panel .fv580-nav{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}#fv571Panel .fv580-nav button,#fv571Panel .fv580-tools button{font-size:.87rem;padding:8px 5px}}';
 const nav=el(null,'div',undefined,'fv580-nav');nav.id='fv580Nav';nav.setAttribute('role','group');nav.setAttribute('aria-label','Breeding hub sections');status.after(nav);
 const rootPanes=el(null,'div');rootPanes.id='fv580Panes';nav.after(rootPanes);
 const buttons=new Map(),panes=new Map(),selections=new Map(),toolButtons=new Map(),toolNodes=new Map();let selected='planning';
 for(const g of groups){
  const button=el(nav,'button',g.label);button.type='button';button.dataset.fv580Tab=g.id;button.id='fv580Tab-'+g.id;button.setAttribute('aria-controls','fv580Pane-'+g.id);buttons.set(g.id,button);
  const pane=el(rootPanes,'section',undefined,'fv580-pane');pane.id='fv580Pane-'+g.id;pane.dataset.fv580Pane=g.id;pane.setAttribute('aria-labelledby',button.id);panes.set(g.id,pane);selections.set(g.id,g.tools[0][0]);
  const sub=g.tools.length>1?el(pane,'div',undefined,'fv580-tools'):null;if(sub){sub.setAttribute('role','group');sub.setAttribute('aria-label',g.label+' tools');}
  for(const [id,label] of g.tools){const node=id==='fv580PlansTool'?planTool:find(id);node.dataset.fv580Tool=id;pane.append(node);toolNodes.set(id,node);if(sub){const b=el(sub,'button',label);b.type='button';b.dataset.fv580Choose=id;b.setAttribute('aria-controls',id);toolButtons.set(id,b);b.onclick=()=>{selected=g.id;selections.set(g.id,id);show();};}}
  button.onclick=()=>{selected=g.id;show();};
 }
 function show(){
  for(const g of groups){const active=g.id===selected;buttons.get(g.id).setAttribute('aria-pressed',String(active));panes.get(g.id).hidden=!active;for(const [id] of g.tools){const current=selections.get(g.id)===id;toolNodes.get(id).hidden=!current;toolButtons.get(id)?.setAttribute('aria-pressed',String(current));}}
 }
 function reset(){selected='planning';for(const g of groups)selections.set(g.id,g.tools[0][0]);show();}
 reset();return {reset};
}

function init(getBridge){
 const $=id=>document.getElementById('fv571'+id),panel=$('Panel');if(!panel)return null;
 let signed=false,scope=null,seq=0,busy=false,m=null,editing=null;
 const get=()=>{const b=getBridge();return signed&&b?.manager===true&&b.api&&b.ctx?.farm_id&&b.me?.id?{api:b.api,farm:b.ctx.farm_id,user:b.me.id}:null;};
 const same=b=>{const x=get();return !!x&&x.api===b.api&&x.farm===b.farm&&x.user===b.user;};
 const overview=initSeasonDashboard(panel,()=>m&&scope&&same(scope)?m:null);
 const lifecycle=initLifecycle(panel,()=>m&&scope&&same(scope)?m:null,lifecycleAction);
 const analytics=initPerformance(panel,()=>m&&scope&&same(scope)?m:null);
 const goals=initGoals(panel,()=>m&&scope&&same(scope)?m:null,lifecycleAction);
 const trace=initTrace(panel,()=>m&&scope&&same(scope)?m:null,traceAction);
 const lineage=initLineage(panel,()=>m&&scope&&same(scope)?m:null);
 const candidates=initCandidates(panel,()=>m&&scope&&same(scope)?m:null);
 const reports=initReports(panel,()=>m&&scope&&same(scope)?m:null);
 const readiness=initReadiness(panel,()=>m&&scope&&same(scope)?m:null);
 const breedingCal=initBreedingCalendar(panel,()=>m&&scope&&same(scope)?m:null);
 const workload=initIncubationWorkload(panel,()=>m&&scope&&same(scope)?m:null);
 const nurseryReady=initNurseryReadiness(panel,()=>m&&scope&&same(scope)?m:null);
 const goalReview=initGoalProgressReview(panel,()=>m&&scope&&same(scope)?m:null);
 const nextSteps=initSeasonNextSteps(panel,()=>m&&scope&&same(scope)?m:null);
 const carry=initNextSeason(panel,()=>m&&scope&&same(scope)?m:null,carryAction);
 const hub=initHub(panel);
 const say=t=>$('Status').textContent=t;
 const el=(host,tag,text)=>{const e=document.createElement(tag);e.textContent=String(text??'');host.append(e);return e;};
 function buttons(){const locked=busy||!scope||!m;$('Refresh').disabled=busy||!scope;$('Form').disabled=locked;for(const b of $('List').querySelectorAll('button'))b.disabled=locked;}
 function resetForm(){editing=null;$('Season').value='';$('Male').value='';$('Female').value='';$('Pen').value='';$('Date').value='';$('Type').value='Not specified';$('State').value='Considering';$('Line').value='';$('Notes').value='';$('Practice').checked=false;$('Save').textContent='Save pairing plan';populate();preview();}
 function reset(){seq++;scope=null;busy=false;m=null;overview.reset(true);lifecycle.reset(true);analytics.reset(true);goals.reset(true);trace.reset(true);lineage.reset(true);candidates.reset(true);reports.reset(true);readiness.reset(true);breedingCal.reset(true);workload.reset(true);nurseryReady.reset(true);goalReview.reset(true);nextSteps.reset(true);carry.reset(true);hub.reset();$('List').replaceChildren();$('Search').value='';$('View').value='active';$('ShowPractice').checked=false;$('RosterHint').textContent='Refresh to load available birds.';for(const key of ['Male','Female','Pen'])$(key).replaceChildren(new Option(key==='Pen'?'Not assigned':'Choose bird',''));resetForm();say('Refresh to load this farm’s breeding plans.');buttons();}
 function sync(on){signed=!!on;const b=get();panel.hidden=!b;if(!b){if(scope)reset();return;}if(!scope||!same(scope)){reset();scope=b;buttons();}}
 function options(key,map,label){const s=$(key),prior=s.value;s.replaceChildren(new Option(key==='Pen'?'Not assigned':'Choose bird',''));for(const [id] of [...map].sort((a,b)=>label(a[0]).localeCompare(label(b[0]))))s.add(new Option(label(id),id));if(map.has(prior))s.value=prior;}
 function selectSaved(key,value){const s=$(key);if(value&&![...s.options].some(o=>o.value===value))s.add(new Option('Unavailable: verify saved selection',value));s.value=value||'';}
 function preview(){const out=$('Warning');out.replaceChildren();if(!m)return;const a=$('Male').value,b=$('Female').value;if(!a||!b){el(out,'p','Select both birds to compare recorded breed, bloodline and ancestry.');return;}
  for(const [role,id] of [['Male',a],['Female',b]]){const p=m.all.get(id)?.payload||{};el(out,'p',role+': '+birdName(m,id)+' · '+(str(p.breed)||'Breed unknown')+' · '+(str(p.bloodline||p.line)||'Bloodline unknown'));}
  const r=review(m,a,b);el(out,'strong',r.message).className=r.level==='unknown'?'muted':'warn';}
 function edit(r){if(busy||!scope||!same(scope)||!m||trashed(r.payload)||lifecycleGroup(r.payload))return;const p=r.payload;editing=r.id;$('Practice').checked=practice(p);populate();$('Season').value=str(p.fv571_season)||'Existing pairing plan';selectSaved('Male',str(p.fv426_male));selectSaved('Female',str(p.fv426_female));selectSaved('Pen',str(p.fv571_pen_id));$('Date').value=str(p.fv426_date);$('State').value=states.includes(p.fv426_status)?p.fv426_status:'Considering';$('Type').value=types.includes(p.fv571_type)?p.fv571_type:'Not specified';$('Line').value=str(p.fv571_line_goal);$('Notes').value=str(p.fv426_notes);$('Save').textContent='Save changes';preview();$('Form').scrollIntoView({block:'start'});}
 function populate(){if(!m||!scope||!same(scope))return;const allow=$('Practice').checked,b=available(m.birds,m.testBirds,allow),p=available(m.pens,m.testPens,allow);for(const key of ['Male','Female'])options(key,b,id=>birdName(m,id)+(m.testBirds.has(id)?' · PRACTICE':''));options('Pen',p,id=>penName(m,id)+(m.testPens.has(id)?' · PRACTICE':''));$('RosterHint').textContent=m.birds.size+' active bird(s) · '+m.testBirds.size+' practice bird(s)'+(allow?' available.':' hidden until Practice / test plan is checked.')+' · '+(m.all.size-m.birds.size-m.testBirds.size)+' inactive or unavailable bird(s).';}
 function draw(){if(!m||!scope||!same(scope))return;populate();preview();render();overview.draw();lifecycle.draw();analytics.draw();goals.draw();trace.draw();lineage.draw();candidates.draw();reports.draw();readiness.draw();breedingCal.draw();workload.draw();nurseryReady.draw();goalReview.draw();nextSteps.draw();carry.draw();}
 function render(){const out=$('List');out.replaceChildren();if(!m||!scope||!same(scope))return;
  const q=low($('Search').value),bin=$('View').value==='trash';const result=m.plans.filter(r=>trashed(r.payload)===bin&&($('ShowPractice').checked||!practice(r.payload))).filter(r=>{const p=r.payload;return !q||low([p.fv571_season,p.fv426_date,p.fv426_status,p.fv571_type,p.fv571_line_goal,p.fv426_notes,birdName(m,p.fv426_male),birdName(m,p.fv426_female),penName(m,p.fv571_pen_id)].join(' ')).includes(q);}).sort((a,b)=>str(a.payload.fv426_date||'9999').localeCompare(str(b.payload.fv426_date||'9999')));
  if(!result.length)el(out,'p',bin?'No plans in Trash.':'No matching plans.');for(const r of result){const p=r.payload,card=el(out,'article','');card.className='fv571-entry';card.dataset.fv612Record=String(r.id);el(card,'h4',(p.fv571_season||'Existing pairing plan')+(practice(p)?' · PRACTICE':''));el(card,'strong',birdName(m,p.fv426_male)+' × '+birdName(m,p.fv426_female));el(card,'p',(p.fv426_date||'Date not set')+' · '+effectiveStatus(p)+' · '+penName(m,p.fv571_pen_id));el(card,'p',(p.fv571_type||'Pairing type not specified')+(p.fv571_line_goal?' · '+p.fv571_line_goal:''));el(card,'p',review(m,p.fv426_male,p.fv426_female).message);if(p.fv426_notes)el(card,'p',p.fv426_notes);
   if(lifecycleGroup(p)){el(card,'p','Activated group history is managed above in Phase 57.3.');continue;}const row=el(card,'div','');row.className='fv571-actions';if(!bin){const e=el(row,'button','Edit');e.type='button';e.className='secondary';e.onclick=()=>edit(r);}
   if(!bin&&m.progress.has(String(r.id)))el(card,'p','Has linked breeding progress: keep the pairing and practice status unchanged. Use Cancelled instead of Trash.');else{const button=el(row,'button',bin?'Restore':'Move to Trash');button.type='button';button.className='secondary';button.onclick=()=>toggle(r,bin);}}
  buttons();}
 async function fetchRows(b,run){const out=[],seen=new Set();for(let i=0;i<30000;i+=500){if(!same(b)||seq!==run)throw Error('Farm changed.');const q=await b.api.from('farm_records').select('id,farm_id,record_type,payload,created_at').eq('farm_id',b.farm).in('record_type',['bird','pen','hatch']).order('id',{ascending:true}).range(i,i+499);if(!same(b)||seq!==run)throw Error('Farm changed.');if(q.error)throw q.error;if(!Array.isArray(q.data))throw Error('Incomplete records.');for(const r of q.data){if(r.farm_id!==b.farm||!r.id||seen.has(r.id))throw Error('Unexpected or changing farm records; retry.');seen.add(r.id);out.push(r);}if(q.data.length<500)return out;}throw Error('Record limit reached; no incomplete results shown.');}
 async function refresh(){const b=scope;if(!b||!same(b)||busy)return;const run=++seq;busy=true;m=null;overview.reset();lifecycle.reset();analytics.reset();goals.reset();trace.reset();lineage.reset();candidates.reset();reports.reset();readiness.reset();breedingCal.reset();workload.reset();nurseryReady.reset();goalReview.reset();nextSteps.reset();carry.reset();$('List').replaceChildren();resetForm();say('Loading birds, pens, saved plans and ancestry…');buttons();try{const next=model(await fetchRows(b,run));if(!same(b)||seq!==run)return;m=next;draw();say('Loaded '+m.plans.filter(r=>!trashed(r.payload)).length+' saved plans. No farm inventory changed.');}catch(e){if(same(b)&&seq===run){m=null;say('Could not refresh: '+(e.message||e));}}finally{if(same(b)&&seq===run){busy=false;buttons();}}}
 async function lifecycleAction(kind,record,input){const b=scope;if(!b||!same(b)||busy||!m)return;const run=++seq;busy=true;overview.reset();lifecycle.reset();analytics.reset();goals.reset();trace.reset();lineage.reset();candidates.reset();reports.reset();readiness.reset();breedingCal.reset();workload.reset();nurseryReady.reset();goalReview.reset();nextSteps.reset();carry.reset();buttons();say('Checking latest farm records…');try{
  const fresh=model(await fetchRows(b,run));if(!same(b)||seq!==run)return;const r=fresh.plans.find(x=>String(x.id)===String(record.id));
  if(!r||JSON.stringify(r.payload)!==JSON.stringify(record.payload))throw Error('The plan changed. Refresh and review before trying again.');
  const goalAction=kind==='goals'||kind==='clearGoals',payload=kind==='goals'?buildGoals(r,input):kind==='clearGoals'?clearGoals(r,input.year):kind==='activate'?activation(fresh,r,input):kind==='end'?endGroup(r,input.date,localToday(),fresh.events):groupEvent(r,input);
  let q;if(kind==='event'){const id=root.crypto?.randomUUID?.();if(!id)throw Error('Secure random ID unavailable; open the HTTPS app.');q=b.api.from('farm_records').insert({id,farm_id:b.farm,record_type:'hatch',payload});}else q=b.api.from('farm_records').update({payload}).eq('id',r.id).eq('farm_id',b.farm).eq('record_type','hatch').eq('payload->>fv426_pair_plan','true').eq('payload',JSON.stringify(r.payload));
  const result=await q.select('id,farm_id,record_type,payload').single();if(!same(b)||seq!==run)return;if(result.error)throw result.error;const data=result.data;if(!data?.id||data.farm_id!==b.farm||data.record_type!=='hatch'||(kind==='event'?data.payload?.fv427_plan_id!==String(r.id)||data.payload?.fv573_group_event!==true:data.id!==r.id||(goalAction?data.payload?.fv426_pair_plan!==true||JSON.stringify(canonical(goalMap(data.payload)))!==JSON.stringify(canonical(goalMap(payload))):data.payload?.fv573_group?.state!==payload.fv573_group.state)))throw Error('Save could not be verified. Refresh before retrying.');
  const next=model(await fetchRows(b,run));if(!same(b)||seq!==run)return;m=next;resetForm();draw();const msg=goalAction?(kind==='goals'?'Season goals saved. Pairing and inventory unchanged.':'Season goals cleared. Breeding history unchanged.'):kind==='activate'?'Breeding group activated. No bird or inventory changes.':kind==='end'?'Breeding group ended. History preserved.':'Linked progress saved. Inventory unchanged.';say(msg);if(goalAction)goals.say(msg);else lifecycle.setMsg(msg);
 }catch(e){if(same(b)&&seq===run){m=null;overview.reset();lifecycle.reset();analytics.reset();goals.reset();trace.reset();lineage.reset();candidates.reset();reports.reset();readiness.reset();breedingCal.reset();workload.reset();nurseryReady.reset();goalReview.reset();nextSteps.reset();carry.reset();$('List').replaceChildren();const msg='Could not complete action: '+(e.message||e)+'. Refresh before retrying.';say(msg);if(kind==='goals'||kind==='clearGoals')goals.say(msg);else lifecycle.setMsg(msg);}}finally{if(same(b)&&seq===run){busy=false;buttons();}}}
 async function traceAction(kind,record,input){const b=scope;if(!b||!same(b)||busy||!m)return;const run=++seq;busy=true;overview.reset();lifecycle.reset();analytics.reset();goals.reset();trace.reset();lineage.reset();candidates.reset();reports.reset();readiness.reset();breedingCal.reset();workload.reset();nurseryReady.reset();goalReview.reset();nextSteps.reset();carry.reset();buttons();say('Checking latest trace records…');try{
  const fresh=model(await fetchRows(b,run));if(!same(b)||seq!==run)return;const test=input.practice===true,r=(test?traceGroups(fresh,true):traceBatches(fresh)).find(x=>str(x.id)===str(record.id));
  if(!r||JSON.stringify(r.payload)!==JSON.stringify(record.payload))throw Error('Source record changed. Refresh and review.');
  const payload=kind==='unlinkTrace'?traceUnlink(r,test):traceBuild(fresh,r,input,test),key=test?'fv576_practice_trace':'fv576_trace';
  const result=await b.api.from('farm_records').update({payload}).eq('id',r.id).eq('farm_id',b.farm).eq('record_type','hatch').eq('payload',JSON.stringify(r.payload)).select('id,farm_id,record_type,payload').single();
  if(!same(b)||seq!==run)return;if(result.error)throw result.error;const data=result.data;if(data?.id!==r.id||data.farm_id!==b.farm||data.record_type!=='hatch'||JSON.stringify(canonical(data.payload?.[key]))!==JSON.stringify(canonical(payload[key])))throw Error('Save not verified. Refresh before retrying.');
  const next=model(await fetchRows(b,run));if(!same(b)||seq!==run)return;m=next;resetForm();draw();const msg=kind==='unlinkTrace'?'Source link removed. Inventory and individual parent records unchanged.':'Source link saved. Inventory and individual parent records unchanged.';say(msg);trace.say(msg);
 }catch(e){if(same(b)&&seq===run){m=null;overview.reset();lifecycle.reset();analytics.reset();goals.reset();trace.reset();lineage.reset();candidates.reset();reports.reset();readiness.reset();breedingCal.reset();workload.reset();nurseryReady.reset();goalReview.reset();nextSteps.reset();carry.reset();$('List').replaceChildren();const msg='Could not complete trace action: '+(e.message||e)+'. Refresh before retrying.';say(msg);trace.say(msg);}}finally{if(same(b)&&seq===run){busy=false;buttons();}}}

 async function carryAction(input,fingerprint){
  const b=scope;if(!b||!same(b)||busy||!m)return;const run=++seq;busy=true;overview.reset();lifecycle.reset();analytics.reset();goals.reset();trace.reset();lineage.reset();candidates.reset();reports.reset();readiness.reset();breedingCal.reset();workload.reset();nurseryReady.reset();goalReview.reset();nextSteps.reset();carry.reset();buttons();say('Checking latest farm records before creating the new plan…');
  try{const fresh=model(await fetchRows(b,run));if(!same(b)||seq!==run)return;const d=nextSeasonDraft(fresh,input);if(d.fingerprint!==fingerprint)throw Error('Source, parent, pen or review details changed. Refresh and preview again.');if(!root.crypto?.subtle)throw Error('Secure ID unavailable; open the HTTPS app.');const key=JSON.stringify(['fv588',b.farm,input.practice,input.sourceId,d.year]),bytes=new Uint8Array(await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))).slice(0,16);bytes[6]=(bytes[6]&15)|128;bytes[8]=(bytes[8]&63)|128;const hex=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join(''),id=hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20);if(!same(b)||seq!==run)return;const result=await b.api.from('farm_records').insert({id,farm_id:b.farm,record_type:'hatch',payload:d.payload}).select('id,farm_id,record_type,payload').single();if(!same(b)||seq!==run)return;if(result.error)throw result.error;const v=result.data;if(v?.id!==id||v.farm_id!==b.farm||v.record_type!=='hatch'||JSON.stringify(canonical(v.payload))!==JSON.stringify(canonical(d.payload)))throw Error('Save could not be verified. Refresh and check existing plans before retrying.');
   const next=model(await fetchRows(b,run));if(!same(b)||seq!==run)return;if(!next.plans.some(r=>str(r.id)===id&&JSON.stringify(canonical(r.payload))===JSON.stringify(canonical(d.payload))))throw Error('New plan not found after save. Refresh before retrying.');m=next;resetForm();draw();const msg='New '+(input.practice?'PRACTICE ':'')+'pairing plan saved and verified. Earlier breeding history and inventory unchanged.';say(msg);carry.say(msg);
  }catch(e){if(same(b)&&seq===run){m=null;overview.reset();lifecycle.reset();analytics.reset();goals.reset();trace.reset();lineage.reset();candidates.reset();reports.reset();readiness.reset();breedingCal.reset();workload.reset();nurseryReady.reset();goalReview.reset();nextSteps.reset();carry.reset();$('List').replaceChildren();const msg='Could not confirm new plan: '+(e.message||e)+' Refresh and review saved plans before retrying.';say(msg);carry.say(msg);}}finally{if(same(b)&&seq===run){busy=false;buttons();}}
 }

 function form(){const v={};for(const k of ['Season','Male','Female','Pen','Date','Type','State','Line','Notes'])v[k.toLowerCase()]=$(k).value;v.practice=$('Practice').checked;return v;}
 async function write(payload,record){const b=scope;if(!b||!same(b)||busy||!m)return;const run=++seq;busy=true;overview.reset();lifecycle.reset();analytics.reset();goals.reset();trace.reset();lineage.reset();candidates.reset();reports.reset();readiness.reset();breedingCal.reset();workload.reset();nurseryReady.reset();goalReview.reset();nextSteps.reset();carry.reset();buttons();say('Saving plan…');try{
  let q;if(record){q=b.api.from('farm_records').update({payload}).eq('id',record.id).eq('farm_id',b.farm).eq('record_type','hatch').eq('payload->>fv426_pair_plan','true').eq('payload',JSON.stringify(record.payload));}else q=b.api.from('farm_records').insert({farm_id:b.farm,record_type:'hatch',payload});
  const result=await q.select('id,farm_id,record_type,payload').single();if(!same(b)||seq!==run)return;if(result.error)throw result.error;if(result.data?.farm_id!==b.farm||result.data?.record_type!=='hatch'||result.data?.payload?.fv426_pair_plan!==true||!result.data.id||(record&&result.data.id!==record.id))throw Error('Save could not be verified. Refresh before retrying.');
  const next=model(await fetchRows(b,run));if(!same(b)||seq!==run)return;m=next;resetForm();draw();say('Saved and verified. Bird profiles, pens and hatch inventory were not changed.');
 }catch(e){if(same(b)&&seq===run){m=null;overview.reset();lifecycle.reset();analytics.reset();goals.reset();trace.reset();lineage.reset();candidates.reset();reports.reset();readiness.reset();breedingCal.reset();workload.reset();nurseryReady.reset();goalReview.reset();nextSteps.reset();carry.reset();$('List').replaceChildren();say('Could not confirm save: '+(e.message||e)+'. Refresh before retrying.');}}finally{if(same(b)&&seq===run){busy=false;buttons();}}}
 function save(){if(!m||busy||!scope||!same(scope))return;try{const r=editing?m.plans.find(r=>r.id===editing&&!trashed(r.payload)):null;if(editing&&(!r||lifecycleGroup(r.payload)))throw Error('Plan no longer editable. Refresh.');const p=build(m,form(),r?.payload);if(r&&m.progress.has(String(r.id))&&(p.fv426_male!==r.payload.fv426_male||p.fv426_female!==r.payload.fv426_female||p.fv426_practice!==yes(r.payload.fv426_practice)))throw Error('This plan has linked progress. Keep the birds and practice status unchanged; create a new plan instead.');if(review(m,p.fv426_male,p.fv426_female).level==='warn'&&!root.confirm(p.fv426_warning+' Save as a planning record only?'))return;write(p,r);}catch(e){say(e.message||e);}}
 function toggle(r,restore){if(busy||!scope||!same(scope)||!m)return;if(lifecycleGroup(r.payload)){say('Activated group history is managed above.');return;}if(!restore&&m.progress.has(String(r.id))){say('This plan has linked breeding progress. Use Cancelled instead of Trash.');return;}if(!root.confirm(restore?'Restore this pairing plan?':'Move this pairing plan to Trash? No bird or hatch inventory will change.'))return;const p={...r.payload};if(restore)delete p._fv_trashed_at;else p._fv_trashed_at=new Date().toISOString();write(p,r);}
 $('Refresh').onclick=refresh;$('Save').onclick=save;$('Cancel').onclick=resetForm;$('Practice').onchange=()=>{populate();preview();};for(const k of ['Male','Female'])$(k).onchange=preview;$('Search').oninput=render;for(const k of ['View','ShowPractice'])$(k).onchange=render;
 root.fv571PlannerRefresh=refresh;return {sync,refresh};
}
if(typeof module!=='undefined')module.exports={model,review,build,validDate,eligible,seasonOverview,activation,endGroup,groupEvent,effectiveStatus,performance,hatchInputs,buildGoals,clearGoals,goalPerformance,traceGroupInfo,traceEggInfo,traceGroups,traceEggs,tracePenInfo,tracePenEggs,traceBatches,traceBuild,traceUnlink,traceDetails,lineageIndex,lineageWalk,lineageSource,lineageGroupOffspring,lineageStatus,candidateReview,candidateTotals,reportHatchDate,seasonReport,reportCSV,reportRate,breedingReadiness,breedingCalendar,incubationWorkload,nurseryReadiness,goalProgressReview,seasonNextSteps,nextSeasonDraft,breedingMonthBounds,breedingMoveMonth,init};else root.fvInitBreedingPlanner=init;
})(typeof window==='undefined'?globalThis:window);
