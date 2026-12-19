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
 const all=new Map(),birds=new Map(),testBirds=new Map(),pens=new Map(),testPens=new Map(),parents=new Map(),progress=new Set(),plans=[];
 for(const r of rows){if(!r?.id||!r.payload||typeof r.payload!=='object'||Array.isArray(r.payload))throw Error('Incomplete farm records; refresh.');const p=r.payload,id=String(r.id);
  if(r.record_type==='bird'){all.set(id,r);if(active(p))(practice(p)?testBirds:birds).set(id,r);}
  if(r.record_type==='pen'&&active(p)&&!yes(p.is_brooder)&&![p.type,p.pen_type,p.housing_type,p.kind].some(v=>['brooder','nursery'].includes(low(v)))&&!/^hillbilly hatch house(?: \(brooder\))?$/i.test(str(p.name)))(practice(p)?testPens:pens).set(id,r);
  if(r.record_type==='hatch'&&p.fv426_pair_plan===true)plans.push(r);
  if(r.record_type==='hatch'&&p.fv427_plan_event===true&&str(p.fv427_plan_id))progress.add(str(p.fv427_plan_id));
  if(r.record_type==='hatch'&&p.fv424_parent_link===true&&!trashed(p)&&!practice(p)&&!yes(p.voided)){const child=str(p.fv424_child_id);if(!child)continue;const set=parents.get(child)||new Set();for(const v of [p.fv424_mother_id,p.fv424_father_id])if(str(v)&&str(v)!==child)set.add(str(v));parents.set(child,set);}
 }
 return {all,birds,testBirds,pens,testPens,parents,plans,progress};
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
function init(getBridge){
 const $=id=>document.getElementById('fv571'+id),panel=$('Panel');if(!panel)return null;
 let signed=false,scope=null,seq=0,busy=false,m=null,editing=null;
 const get=()=>{const b=getBridge();return signed&&b?.manager===true&&b.api&&b.ctx?.farm_id&&b.me?.id?{api:b.api,farm:b.ctx.farm_id,user:b.me.id}:null;};
 const same=b=>{const x=get();return !!x&&x.api===b.api&&x.farm===b.farm&&x.user===b.user;};
 const say=t=>$('Status').textContent=t;
 const el=(host,tag,text)=>{const e=document.createElement(tag);e.textContent=String(text??'');host.append(e);return e;};
 function buttons(){const locked=busy||!scope||!m;$('Refresh').disabled=busy||!scope;$('Form').disabled=locked;for(const b of $('List').querySelectorAll('button'))b.disabled=locked;}
 function resetForm(){editing=null;$('Season').value='';$('Male').value='';$('Female').value='';$('Pen').value='';$('Date').value='';$('Type').value='Not specified';$('State').value='Considering';$('Line').value='';$('Notes').value='';$('Practice').checked=false;$('Save').textContent='Save pairing plan';populate();preview();}
 function reset(){seq++;scope=null;busy=false;m=null;$('List').replaceChildren();$('Search').value='';$('View').value='active';$('ShowPractice').checked=false;$('RosterHint').textContent='Refresh to load available birds.';for(const key of ['Male','Female','Pen'])$(key).replaceChildren(new Option(key==='Pen'?'Not assigned':'Choose bird',''));resetForm();say('Refresh to load this farm’s breeding plans.');buttons();}
 function sync(on){signed=!!on;const b=get();panel.hidden=!b;if(!b){if(scope)reset();return;}if(!scope||!same(scope)){reset();scope=b;buttons();}}
 function options(key,map,label){const s=$(key),prior=s.value;s.replaceChildren(new Option(key==='Pen'?'Not assigned':'Choose bird',''));for(const [id] of [...map].sort((a,b)=>label(a[0]).localeCompare(label(b[0]))))s.add(new Option(label(id),id));if(map.has(prior))s.value=prior;}
 function selectSaved(key,value){const s=$(key);if(value&&![...s.options].some(o=>o.value===value))s.add(new Option('Unavailable: verify saved selection',value));s.value=value||'';}
 function preview(){const out=$('Warning');out.replaceChildren();if(!m)return;const a=$('Male').value,b=$('Female').value;if(!a||!b){el(out,'p','Select both birds to compare recorded breed, bloodline and ancestry.');return;}
  for(const [role,id] of [['Male',a],['Female',b]]){const p=m.all.get(id)?.payload||{};el(out,'p',role+': '+birdName(m,id)+' · '+(str(p.breed)||'Breed unknown')+' · '+(str(p.bloodline||p.line)||'Bloodline unknown'));}
  const r=review(m,a,b);el(out,'strong',r.message).className=r.level==='unknown'?'muted':'warn';}
 function edit(r){if(busy||!scope||!same(scope)||!m||trashed(r.payload))return;const p=r.payload;editing=r.id;$('Practice').checked=practice(p);populate();$('Season').value=str(p.fv571_season)||'Existing pairing plan';selectSaved('Male',str(p.fv426_male));selectSaved('Female',str(p.fv426_female));selectSaved('Pen',str(p.fv571_pen_id));$('Date').value=str(p.fv426_date);$('State').value=states.includes(p.fv426_status)?p.fv426_status:'Considering';$('Type').value=types.includes(p.fv571_type)?p.fv571_type:'Not specified';$('Line').value=str(p.fv571_line_goal);$('Notes').value=str(p.fv426_notes);$('Save').textContent='Save changes';preview();$('Form').scrollIntoView({block:'start'});}
 function populate(){if(!m||!scope||!same(scope))return;const allow=$('Practice').checked,b=available(m.birds,m.testBirds,allow),p=available(m.pens,m.testPens,allow);for(const key of ['Male','Female'])options(key,b,id=>birdName(m,id)+(m.testBirds.has(id)?' · PRACTICE':''));options('Pen',p,id=>penName(m,id)+(m.testPens.has(id)?' · PRACTICE':''));$('RosterHint').textContent=m.birds.size+' active bird(s) · '+m.testBirds.size+' practice bird(s)'+(allow?' available.':' hidden until Practice / test plan is checked.')+' · '+(m.all.size-m.birds.size-m.testBirds.size)+' inactive or unavailable bird(s).';}
 function draw(){if(!m||!scope||!same(scope))return;populate();preview();render();}
 function render(){const out=$('List');out.replaceChildren();if(!m||!scope||!same(scope))return;
  const q=low($('Search').value),bin=$('View').value==='trash';const result=m.plans.filter(r=>trashed(r.payload)===bin&&($('ShowPractice').checked||!practice(r.payload))).filter(r=>{const p=r.payload;return !q||low([p.fv571_season,p.fv426_date,p.fv426_status,p.fv571_type,p.fv571_line_goal,p.fv426_notes,birdName(m,p.fv426_male),birdName(m,p.fv426_female),penName(m,p.fv571_pen_id)].join(' ')).includes(q);}).sort((a,b)=>str(a.payload.fv426_date||'9999').localeCompare(str(b.payload.fv426_date||'9999')));
  if(!result.length)el(out,'p',bin?'No plans in Trash.':'No matching plans.');for(const r of result){const p=r.payload,card=el(out,'article','');card.className='fv571-entry';el(card,'h4',(p.fv571_season||'Existing pairing plan')+(practice(p)?' · PRACTICE':''));el(card,'strong',birdName(m,p.fv426_male)+' × '+birdName(m,p.fv426_female));el(card,'p',(p.fv426_date||'Date not set')+' · '+(p.fv426_status||'Considering')+' · '+penName(m,p.fv571_pen_id));el(card,'p',(p.fv571_type||'Pairing type not specified')+(p.fv571_line_goal?' · '+p.fv571_line_goal:''));el(card,'p',review(m,p.fv426_male,p.fv426_female).message);if(p.fv426_notes)el(card,'p',p.fv426_notes);
   const row=el(card,'div','');row.className='fv571-actions';if(!bin){const e=el(row,'button','Edit');e.type='button';e.className='secondary';e.onclick=()=>edit(r);}
   if(!bin&&m.progress.has(String(r.id)))el(card,'p','Has linked breeding progress: keep the pairing and practice status unchanged. Use Cancelled instead of Trash.');else{const button=el(row,'button',bin?'Restore':'Move to Trash');button.type='button';button.className='secondary';button.onclick=()=>toggle(r,bin);}}
  buttons();}
 async function fetchRows(b,run){const out=[],seen=new Set();for(let i=0;i<30000;i+=500){if(!same(b)||seq!==run)throw Error('Farm changed.');const q=await b.api.from('farm_records').select('id,farm_id,record_type,payload').eq('farm_id',b.farm).in('record_type',['bird','pen','hatch']).order('id',{ascending:true}).range(i,i+499);if(!same(b)||seq!==run)throw Error('Farm changed.');if(q.error)throw q.error;if(!Array.isArray(q.data))throw Error('Incomplete records.');for(const r of q.data){if(r.farm_id!==b.farm||!r.id||seen.has(r.id))throw Error('Unexpected or changing farm records; retry.');seen.add(r.id);out.push(r);}if(q.data.length<500)return out;}throw Error('Record limit reached; no incomplete results shown.');}
 async function refresh(){const b=scope;if(!b||!same(b)||busy)return;const run=++seq;busy=true;m=null;$('List').replaceChildren();resetForm();say('Loading birds, pens, saved plans and ancestry…');buttons();try{const next=model(await fetchRows(b,run));if(!same(b)||seq!==run)return;m=next;draw();say('Loaded '+m.plans.filter(r=>!trashed(r.payload)).length+' saved plans. No farm inventory changed.');}catch(e){if(same(b)&&seq===run){m=null;say('Could not refresh: '+(e.message||e));}}finally{if(same(b)&&seq===run){busy=false;buttons();}}}
 function form(){const v={};for(const k of ['Season','Male','Female','Pen','Date','Type','State','Line','Notes'])v[k.toLowerCase()]=$(k).value;v.practice=$('Practice').checked;return v;}
 async function write(payload,record){const b=scope;if(!b||!same(b)||busy||!m)return;const run=++seq;busy=true;buttons();say('Saving plan…');try{
  let q;if(record){q=b.api.from('farm_records').update({payload}).eq('id',record.id).eq('farm_id',b.farm).eq('record_type','hatch').eq('payload->>fv426_pair_plan','true').eq('payload',JSON.stringify(record.payload));}else q=b.api.from('farm_records').insert({farm_id:b.farm,record_type:'hatch',payload});
  const result=await q.select('id,farm_id,record_type,payload').single();if(!same(b)||seq!==run)return;if(result.error)throw result.error;if(result.data?.farm_id!==b.farm||result.data?.record_type!=='hatch'||result.data?.payload?.fv426_pair_plan!==true||!result.data.id||(record&&result.data.id!==record.id))throw Error('Save could not be verified. Refresh before retrying.');
  const next=model(await fetchRows(b,run));if(!same(b)||seq!==run)return;m=next;resetForm();draw();say('Saved and verified. Bird profiles, pens and hatch inventory were not changed.');
 }catch(e){if(same(b)&&seq===run){m=null;$('List').replaceChildren();say('Could not confirm save: '+(e.message||e)+'. Refresh before retrying.');}}finally{if(same(b)&&seq===run){busy=false;buttons();}}}
 function save(){if(!m||busy||!scope||!same(scope))return;try{const r=editing?m.plans.find(r=>r.id===editing&&!trashed(r.payload)):null;if(editing&&!r)throw Error('Plan no longer available. Refresh.');const p=build(m,form(),r?.payload);if(r&&m.progress.has(String(r.id))&&(p.fv426_male!==r.payload.fv426_male||p.fv426_female!==r.payload.fv426_female||p.fv426_practice!==yes(r.payload.fv426_practice)))throw Error('This plan has linked progress. Keep the birds and practice status unchanged; create a new plan instead.');if(review(m,p.fv426_male,p.fv426_female).level==='warn'&&!root.confirm(p.fv426_warning+' Save as a planning record only?'))return;write(p,r);}catch(e){say(e.message||e);}}
 function toggle(r,restore){if(busy||!scope||!same(scope)||!m)return;if(!restore&&m.progress.has(String(r.id))){say('This plan has linked breeding progress. Use Cancelled instead of Trash.');return;}if(!root.confirm(restore?'Restore this pairing plan?':'Move this pairing plan to Trash? No bird or hatch inventory will change.'))return;const p={...r.payload};if(restore)delete p._fv_trashed_at;else p._fv_trashed_at=new Date().toISOString();write(p,r);}
 $('Refresh').onclick=refresh;$('Save').onclick=save;$('Cancel').onclick=resetForm;$('Practice').onchange=()=>{populate();preview();};for(const k of ['Male','Female'])$(k).onchange=preview;$('Search').oninput=render;for(const k of ['View','ShowPractice'])$(k).onchange=render;
 root.fv571PlannerRefresh=refresh;return {sync,refresh};
}
if(typeof module!=='undefined')module.exports={model,review,build,validDate,eligible,init};else root.fvInitBreedingPlanner=init;
})(typeof window==='undefined'?globalThis:window);
