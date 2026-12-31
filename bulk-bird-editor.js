/* Phase 61.5 — explicit, previewed bulk profile changes. No records are created or deleted. */
(function(root){
'use strict';
const MAX=50, PAGE=50, COLS='id,farm_id,record_type,payload,created_at', FIELDS=['breed','bloodline','hatch_date','pen'];
const labels={breed:'Breed',bloodline:'Bloodline',hatch_date:'Hatch date',pen:'Assigned pen'};
const text=v=>v==null?'':String(v).trim(),norm=v=>text(v).normalize('NFKC').toLowerCase();
const first=(p,...keys)=>keys.map(k=>text(p[k])).find(Boolean)||'';
const flag=v=>v===true||v===1||['true','1'].includes(norm(v));
const inactive=new Set(['sold','deceased','dead','rehomed','transferred','inactive','archived','lost','disposed','void','voided']);
const present=p=>!!p&&!p._fv_trashed_at&&!p.trashed_at&&!p.archived_at&&!p._fv_archived_at&&!['archived','is_archived','voided','is_voided','sold'].some(k=>flag(p[k]))&&![p.status,p.bird_status].some(v=>inactive.has(norm(v)));
const practice=p=>Object.keys(p).some(k=>/^(?:is_test|test|test_mode|test_record|practice|is_practice|fv\d+_practice)$/.test(k)&&flag(p[k]))||[p.name,p.birdName,p.bird_name,p.id,p.bird_id].some(v=>/^(?:fv[ _-]*)?(?:test|practice|demo|qa)(?:[ _-]|$)/i.test(text(v)))||['test','practice','demo','qa'].includes(norm(p.status));
const activeBird=r=>r?.record_type==='bird'&&present(r.payload)&&!practice(r.payload)&&!r.payload.fv_trade_out_id;
const activePen=r=>r?.record_type==='pen'&&present(r.payload)&&!practice(r.payload);
const birdName=r=>first(r.payload,'name','birdName','bird_name')||'Unnamed bird';
const birdId=r=>first(r.payload,'id','bird_id','birdId')||r.id;
const penName=r=>first(r.payload,'name','pen_name','penName','label','title')||'Unnamed pen';
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const validDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(text(v))&&v>='1900-01-01'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const centralDay=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;};
function sex(p){const v=norm(p.sex);return /^(hen|female|hen\/female|pullet|f|duck hen)$/.test(v)?'female':/^(roo|rooster|male|roo\/male|cockerel|m|cock|drake|gander)$/.test(v)?'male':'unknown';}
function age(p,today){const d=first(p,'hatch_date','hatchDate');if(!validDate(d)||d>today)return 'unknown';const days=Math.floor((Date.parse(today)-Date.parse(d))/86400000);return days<42?'under6':days<112?'6to16':days<168?'16to24':'over24';}
const penRaw=p=>first(p,'pen','pen_id','penId','pen_name');
const strongKeys=r=>[r.id,r.payload.id,r.payload.pen_id,r.payload.penId,r.payload.uuid].map(norm).filter(Boolean);
const allKeys=r=>[...strongKeys(r),...[r.payload.name,r.payload.pen_name,r.payload.penName,r.payload.label,r.payload.title].map(norm).filter(Boolean)];
function resolvePen(raw,pens){const v=norm(raw);if(!v||['unknown','unassigned','not recorded','n/a'].includes(v))return '';const exact=pens.find(p=>p.id===raw);if(exact)return exact.id;let m=pens.filter(p=>strongKeys(p).includes(v));if(!m.length)m=pens.filter(p=>allKeys(p).includes(v));return m.length===1?m[0].id:'__unmatched';}
function penLabel(p,pens){const value=penRaw(p),id=resolvePen(value,pens);return id===''?'Unassigned':id==='__unmatched'?'Unmatched: '+value:penName(pens.find(r=>r.id===id));}
function filterBirds(rows,f,today){const pens=rows.filter(activePen),q=norm(f.search);return rows.filter(activeBird).filter(r=>{
 const p=r.payload;return (!q||norm([birdName(r),birdId(r),p.breed,p.bloodline].filter(Boolean).join(' ')).includes(q))&&(!f.breed||norm(p.breed)===f.breed)&&(!f.sex||sex(p)===f.sex)&&(!f.age||age(p,today)===f.age)&&(!f.pen||resolvePen(penRaw(p),pens)===(f.pen==='__unassigned'?'':f.pen));
 }).sort((a,b)=>birdName(a).localeCompare(birdName(b))||a.id.localeCompare(b.id));}
function validateRows(rows,farm){if(!Array.isArray(rows)||!farm)throw Error('Invalid farm snapshot.');const seen=new Set();for(const r of rows){if(r?.farm_id!==farm||typeof r.id!=='string'||!r.id||!['bird','pen'].includes(r.record_type)||!r.payload||typeof r.payload!=='object'||Array.isArray(r.payload)||seen.has(r.id))throw Error('Farm snapshot could not be verified.');seen.add(r.id);}return rows;}
function normalizeChanges(raw,pens,today){if(!raw||!Object.keys(raw).length||Object.keys(raw).some(k=>!FIELDS.includes(k)))throw Error('Choose at least one supported field to change.');const changes={};for(const [k,v] of Object.entries(raw)){if(typeof v!=='string')throw Error('Invalid field value.');const val=text(v);if(['breed','bloodline'].includes(k)&&(!val||val.length>120))throw Error('Enter a '+labels[k].toLowerCase()+' (1–120 characters).');if(k==='hatch_date'&&(!validDate(val)||val>today))throw Error('Choose a valid hatch date, not in the future.');if(k==='pen'&&val!=='__unassigned'&&!pens.some(p=>p.id===val))throw Error('Choose a saved destination pen or Unassigned.');changes[k]=val;}return changes;}
function housingValue(row,pens){const target=text(row.payload.id)||row.id;return pens.filter(p=>strongKeys(p).includes(norm(target))).length===1?target:row.id;}
function buildPlan(rows,farm,ids,raw,today){
 validateRows(rows,farm);if(!validDate(today))throw Error('Invalid review date.');if(!Array.isArray(ids)||!ids.length||ids.length>MAX||new Set(ids).size!==ids.length)throw Error('Select between 1 and '+MAX+' distinct active birds.');
 const pens=rows.filter(activePen),changes=normalizeChanges(raw,pens,today),destination=Object.hasOwn(changes,'pen')&&changes.pen!=='__unassigned'?pens.find(p=>p.id===changes.pen):null;
 const entries=ids.map(id=>{const row=rows.find(r=>r.id===id);if(!activeBird(row))throw Error('A selected bird is no longer eligible. Reload and select again.');const p=row.payload,patch={},details=[];
 for(const k of FIELDS){if(!Object.hasOwn(changes,k))continue;
  const v=changes[k],target=k==='pen'?(destination?housingValue(destination,pens):null):v;
  const correction={[k]:target};if(k==='hatch_date'&&Object.hasOwn(p,'hatchDate'))correction.hatchDate=target;
  if(k==='pen')for(const alias of ['pen_id','penId','pen_name'])if(Object.hasOwn(p,alias))correction[alias]=alias==='pen_name'?(destination?penName(destination):null):target;
  if(Object.entries(correction).some(([key,val])=>p[key]!==val)){
   Object.assign(patch,correction);const old=k==='pen'?penLabel(p,pens):k==='hatch_date'?first(p,'hatch_date','hatchDate')||'Not recorded':text(p[k])||'Not recorded';
   const next=k==='pen'?(destination?penName(destination):'Unassigned'):target;details.push({field:k,before:old,after:next});
  }
 }
 return {row,patch,details};});
 return {farm,changes,today,destination,entries};
}
function makePayload(entry,uid,now=new Date().toISOString()){
 const old=entry.row.payload,previous={...old};delete previous._fv_451_history;
 return {...old,...entry.patch,_fv_451_history:[...(Array.isArray(old._fv_451_history)?old._fv_451_history.slice(-14):[]),{at:now,action:'edit bird profile (bulk)',previous}],_fv_451_modified_at:now,_fv_451_modified_by:uid,_fv_profile_edited_at:now,_fv_profile_edited_by:uid};
}
async function verify(s,guard){if(!s?.manager||!s.api||!s.uid||!s.farm||!guard())throw Error('Owner or manager session changed.');const q=await s.api.auth.getUser();if(q.error||q.data?.user?.id!==s.uid||!guard())throw Error('Account or farm changed.');}
async function read(s,guard){await verify(s,guard);const rows=[];for(let offset=0;offset<30000;offset+=500){if(!guard())throw Error('Session changed.');const q=await s.api.from('farm_records').select(COLS).eq('farm_id',s.farm).in('record_type',['bird','pen']).order('id').range(offset,offset+499);if(q.error||!guard()||!Array.isArray(q.data)||q.data.length>500)throw Error('Could not verify saved bird and housing records.');rows.push(...q.data);if(q.data.length<500){await verify(s,guard);return validateRows(rows,s.farm);}}throw Error('Safe record load limit reached; no partial results displayed.');}
async function commit(s,guard,plan,progress=()=>{}){
 const results=plan.entries.map(e=>({id:e.row.id,name:birdName(e.row),birdId:birdId(e.row),state:e.details.length?'not_attempted':'unchanged'}));let attempted=0;
 const finish=(message)=>({results,attempted,message});
 try{
  if(plan.farm!==s.farm)throw Error('Farm changed.');const fresh=await read(s,guard),check=buildPlan(fresh,s.farm,plan.entries.map(e=>e.row.id),plan.changes,centralDay());
  if(!equal(plan.destination,check.destination)||plan.entries.some((e,i)=>!equal(e.row.payload,check.entries[i].row.payload)||!equal(e.patch,check.entries[i].patch)))throw Error('A selected bird or destination changed since the preview. No edits started. Reload and preview again.');
 }catch(e){return finish(e.message||'Preflight failed; no edits started.');}
 const changed=plan.entries.filter(e=>e.details.length);let done=0;
 for(const entry of changed){
  const result=results.find(x=>x.id===entry.row.id);
  try{
   await verify(s,guard);
   if(plan.destination){const q=await s.api.from('farm_records').select(COLS).eq('farm_id',s.farm).eq('record_type','pen').eq('id',plan.destination.id).single();
    if(q.error||!guard()||!q.data||q.data.farm_id!==s.farm||q.data.id!==plan.destination.id||!activePen(q.data)||!equal(q.data.payload,plan.destination.payload))throw Error('Destination changed. Remaining edits stopped.');await verify(s,guard);}
   const payload=makePayload(entry,s.uid);progress(done,changed.length);attempted++;
   const q=await s.api.from('farm_records').update({payload}).eq('farm_id',s.farm).eq('record_type','bird').eq('id',entry.row.id).eq('payload',JSON.stringify(entry.row.payload)).select(COLS).single();
   if(q.error||!q.data||q.data.id!==entry.row.id||q.data.farm_id!==s.farm||q.data.record_type!=='bird'||!equal(q.data.payload,payload)){result.state='not_confirmed';return finish('A save was not confirmed. Remaining edits stopped; reload before retrying.');}
   result.state='saved';done++;progress(done,changed.length);
   if(!guard())return finish('Session or page changed. Remaining edits stopped.');
  }catch(e){if(attempted>done)result.state='not_confirmed';return finish(e.message||'Save was interrupted. Reload before retrying.');}
 }
 return finish('All planned changes saved and verified.');
}
function sample(today){const farm='fv615-fictional',row=(id,record_type,payload)=>({id,farm_id:farm,record_type,payload}),date=n=>new Date(Date.parse(today)-n*86400000).toISOString().slice(0,10);return {farm,rows:[row('p1','pen',{name:'Copper Yard',id:'copper'}),row('p2','pen',{name:'Nursery',id:'nursery'}),row('p3','pen',{name:'Silkie Yard'}),row('b1','bird',{id:'M-01',name:'Copper chick 1',breed:'Black Copper Marans',sex:'Unknown',hatch_date:date(28),pen:'nursery',father_id:'parent-a'}),row('b2','bird',{id:'M-02',name:'Copper chick 2',breed:'Black Copper Marans',sex:'Unknown',hatch_date:date(28),pen:'nursery'}),row('b3','bird',{id:'M-03',name:'Blue Copper chick',breed:'Blue Copper Marans',sex:'Hen/Female',hatch_date:date(60),pen:'nursery'}),row('b4','bird',{id:'S-01',name:'Silkie hen',breed:'Silkie',sex:'Hen/Female',hatch_date:date(200),pen:'p3'}),row('b5','bird',{id:'S-02',name:'Silkie rooster',breed:'Silkie',sex:'Roo/Male',hatch_date:date(200),pen:'p3'}),row('b6','bird',{id:'M-04',name:'Copper grow-out',breed:'Black Copper Marans',sex:'Unknown'}),row('old','bird',{name:'Archived example',status:'deceased'})]};}
if(typeof module==='object'&&module.exports){module.exports={MAX,activeBird,activePen,sex,age,resolvePen,filterBirds,buildPlan,makePayload,read,commit,sample,centralDay};return;}
const doc=root.document;if(!doc)return;
function boot(){
 const $=id=>doc.getElementById(id),panel=$('fv615Panel'),host=$('fv615Body');if(!panel||!host)return;
 const el=(p,t,v,cl)=>{const e=doc.createElement(t);if(v!==undefined)e.textContent=v;if(cl)e.className=cl;p.append(e);return e;},btn=(p,label,id,fn)=>{const b=el(p,'button',label);b.type='button';b.id=id;b.onclick=fn;return b;};
 const top=el(host,'div',undefined,'fv615-actions'),loadBtn=btn(top,'Load saved birds','fv615Load',()=>load(false)),sampleBtn=btn(top,'Try sample data','fv615Sample',()=>load(true));sampleBtn.className='secondary';
 const status=el(host,'p','Sign in and load saved birds.');status.id='fv615Status';status.setAttribute('role','status');
 const work=el(host,'div');work.hidden=true;
 const filters=el(work,'div',undefined,'fv615-grid'),inputs={};
 const field=(parent,key,label,options)=>{const l=el(parent,'label',label),e=el(l,options?'select':'input');e.id='fv615Filter-'+key;inputs[key]=e;if(options)options.forEach(([v,t])=>{const o=el(e,'option',t);o.value=v;});else e.placeholder='Bird name or ID';return e;};
 field(filters,'search','Search birds');field(filters,'breed','Breed',[['','All breeds']]);field(filters,'pen','Housing',[['','All housing']]);field(filters,'sex','Sex',[['','All sexes'],['female','Hen / female'],['male','Roo / male'],['unknown','Unknown']]);field(filters,'age','Age',[['','All ages'],['under6','Under 6 weeks'],['6to16','6–under 16 weeks'],['16to24','16–under 24 weeks'],['over24','24 weeks and older'],['unknown','Unknown hatch date']]);
 const selectBar=el(work,'div',undefined,'fv615-actions'),selectBtn=btn(selectBar,'Select shown','fv615Select',()=>selectShown()),clearBtn=btn(selectBar,'Clear selection','fv615Clear',()=>{selected.clear();invalidate();drawRows();});clearBtn.className='secondary';
 const selection=el(work,'p','');selection.id='fv615Selection';
 const rowsBox=el(work,'div',undefined,'fv615-list');rowsBox.id='fv615Rows';
 const pages=el(work,'div',undefined,'fv615-actions'),prev=btn(pages,'Previous birds','fv615Prev',()=>{page--;drawRows();}),next=btn(pages,'Next birds','fv615Next',()=>{page++;drawRows();});
 const form=el(work,'section',undefined,'card');el(form,'h3','Fields to change');el(form,'p','Only checked fields will be changed. IDs, names, sex, lineage, photos, status and other data stay as they are.','muted');
 const updates=el(form,'div',undefined,'fv615-grid'),toggles={},values={};
 for(const k of FIELDS){const card=el(updates,'div',undefined,'fv615-field');const label=el(card,'label',undefined,'fv615-check');const c=el(label,'input');c.type='checkbox';c.id='fv615Change-'+k;el(label,'span','Change '+labels[k].toLowerCase());const value=el(card,k==='pen'?'select':'input');value.id='fv615Value-'+k;value.setAttribute('aria-label',labels[k]);if(k==='hatch_date')value.type='date';if(k==='breed'||k==='bloodline'){value.maxLength=120;value.placeholder='Enter '+labels[k].toLowerCase();}value.disabled=true;toggles[k]=c;values[k]=value;c.onchange=()=>{value.disabled=!c.checked||busy;invalidate();};value.oninput=()=>invalidate();value.onchange=()=>invalidate();}
 const previewBtn=btn(form,'Preview changes','fv615Preview',()=>preview());
 const previewBox=el(work,'section',undefined,'card');previewBox.id='fv615PreviewBox';previewBox.hidden=true;
 const resultBox=el(host,'section',undefined,'card');resultBox.id='fv615Results';resultBox.hidden=true;
 const scope=()=>{const b=root.__fvBreedingResultsBridge?.();return b?.manager===true&&b.api&&b.ctx?.farm_id&&b.me?.id&&!$('viewer')?.classList.contains('hidden')?{manager:true,api:b.api,farm:String(b.ctx.farm_id),uid:String(b.me.id)}:null;};
 const same=(a,b)=>!!a&&!!b&&a.api===b.api&&a.farm===b.farm&&a.uid===b.uid;
 const visible=()=>!panel.hidden&&!panel.classList.contains('fv46off')&&panel.getClientRects().length>0;
 let current=null,version=0,opened=false,busy=false,rows=null,farm=null,demo=false,selected=new Set(),shown=[],matchCount=0,page=0,plan=null;
 const valid=(s,v)=>same(scope(),s)&&same(current,s)&&version===v&&visible();
 const controls=()=>{loadBtn.disabled=!current||busy;sampleBtn.disabled=!current||busy;for(const e of Object.values(inputs))e.disabled=busy;for(const k of FIELDS){toggles[k].disabled=busy;values[k].disabled=busy||!toggles[k].checked;}selectBtn.disabled=busy||!shown.length;clearBtn.disabled=busy||!selected.size;previewBtn.disabled=busy||!selected.size;prev.disabled=busy||page===0;next.disabled=busy||!rows||((page+1)*PAGE>=matchCount);for(const b of previewBox.querySelectorAll('button'))b.disabled=busy;for(const c of rowsBox.querySelectorAll('input'))c.disabled=busy;};
 function invalidate(){plan=null;previewBox.hidden=true;previewBox.replaceChildren();}
 function clear(){version++;busy=false;rows=null;farm=null;demo=false;selected.clear();shown=[];matchCount=0;page=0;invalidate();work.hidden=true;rowsBox.replaceChildren();selection.textContent='';resultBox.hidden=true;resultBox.replaceChildren();for(const k of FIELDS){toggles[k].checked=false;values[k].value='';}for(const e of Object.values(inputs))e.value='';}
 function sync(){const s=scope(),show=!!s&&visible();if(!(same(s,current)||!s&&!current)||opened&&!show){clear();current=s;status.textContent=s?'Load your saved active birds, or try a fictional sample.':'Owner or manager sign-in required.';}opened=show;for(const id of ['fv615FlockOpen','fv615ProfileOpen']){const b=$(id);if(b)b.hidden=!s;}controls();}
 for(const id of ['fv615FlockOpen','fv615ProfileOpen']){const b=$(id);if(b)b.onclick=()=>{if(scope())root.fv46Navigate?.('fv615Panel');};}
 const filtersNow=()=>Object.fromEntries(Object.entries(inputs).map(([k,e])=>[k,e.value]));
 function opts(e,items){e.replaceChildren();for(const [v,l] of items){const o=el(e,'option',l);o.value=v;}}
 function prepare(){const pens=rows.filter(activePen).sort((a,b)=>penName(a).localeCompare(penName(b))),breeds=new Map();for(const r of rows.filter(activeBird)){const v=text(r.payload.breed);if(v&&!breeds.has(norm(v)))breeds.set(norm(v),v);}opts(inputs.breed,[['','All breeds'],...Array.from(breeds).sort((a,b)=>a[1].localeCompare(b[1]))]);const penOptions=pens.map(p=>[p.id,penName(p)+' · '+p.id.slice(0,8)]);
 opts(inputs.pen,[['','All housing'],['__unassigned','Unassigned'],['__unmatched','Unmatched / ambiguous'],...penOptions]);opts(values.pen,[['','Choose destination'],['__unassigned','Unassigned (clear pen)'],...penOptions]);for(const k of FIELDS){toggles[k].checked=false;values[k].value='';}values.hatch_date.max=centralDay();for(const e of Object.values(inputs))e.value='';selected.clear();page=0;invalidate();work.hidden=false;drawRows();}
 async function load(useDemo,preserve=false){sync();const s=current;if(!s||busy||!visible())return;const v=++version;busy=true;rows=null;selected.clear();shown=[];work.hidden=true;invalidate();if(!preserve){resultBox.hidden=true;resultBox.replaceChildren();}status.textContent=useDemo?'Preparing fictional birds…':'Loading saved active birds and housing…';controls();
 try{if(useDemo){const x=sample(centralDay());rows=x.rows;farm=x.farm;demo=true;}else{const x=await read(s,()=>valid(s,v));if(!valid(s,v))return;rows=x;farm=s.farm;demo=false;}if(valid(s,v)){status.textContent=(demo?'SAMPLE ONLY · no farm records read or written. ':'Saved farm snapshot · ')+rows.filter(activeBird).length+' eligible active birds. Sold, archived, test and trashed birds are excluded.';prepare();}}
 catch(e){if(valid(s,v))status.textContent=e.message||'Could not load saved birds.';}
 finally{if(valid(s,v)){busy=false;controls();}}
 }
 function drawRows(){if(!rows)return;const matches=filterBirds(rows,filtersNow(),centralDay()),pens=rows.filter(activePen);page=Math.max(0,Math.min(page,Math.max(0,Math.ceil(matches.length/PAGE)-1)));matchCount=matches.length;shown=matches.slice(page*PAGE,(page+1)*PAGE);rowsBox.replaceChildren();
 const hiddenCount=[...selected].filter(id=>!shown.some(r=>r.id===id)).length;selection.textContent=selected.size+' selected / '+MAX+' maximum · '+matches.length+' matching · '+(shown.length?'Showing '+(page*PAGE+1)+'–'+(page*PAGE+shown.length):'No birds shown')+(hiddenCount?' · '+hiddenCount+' selected outside this page':'');
 for(const r of shown){const label=el(rowsBox,'label',undefined,'fv615-bird');const c=el(label,'input');c.type='checkbox';c.checked=selected.has(r.id);c.dataset.birdId=r.id;const detail=el(label,'span');el(detail,'strong',birdName(r)+' · '+birdId(r));el(detail,'span',[text(r.payload.breed)||'Breed unknown',text(r.payload.bloodline),sex(r.payload)==='female'?'Hen / female':sex(r.payload)==='male'?'Roo / male':'Sex unknown',first(r.payload,'hatch_date','hatchDate')||'Hatch date unknown',penLabel(r.payload,pens)].filter(Boolean).join(' · '),'muted');c.onchange=()=>{if(c.checked){if(selected.size>=MAX){c.checked=false;status.textContent='Select up to '+MAX+' birds per operation.';return;}selected.add(r.id);}else selected.delete(r.id);invalidate();drawRows();};}
 if(!shown.length)el(rowsBox,'p','No matching active birds.');controls();}
 function selectShown(){const missing=shown.filter(r=>!selected.has(r.id));if(selected.size+missing.length>MAX){status.textContent='That would exceed '+MAX+' birds. Narrow your filters or clear some selections.';return;}missing.forEach(r=>selected.add(r.id));invalidate();drawRows();}
 for(const e of Object.values(inputs)){e.oninput=()=>{page=0;invalidate();drawRows();};e.onchange=e.oninput;}
 function preview(){if(!rows||busy||!selected.size||!valid(current,version))return;invalidate();try{const changes=Object.fromEntries(FIELDS.filter(k=>toggles[k].checked).map(k=>[k,values[k].value]));plan=buildPlan(rows,farm,[...selected],changes,centralDay());const changed=plan.entries.filter(e=>e.details.length);previewBox.hidden=false;el(previewBox,'h3','Review '+plan.entries.length+' selected bird(s)');el(previewBox,'p',(demo?'SAMPLE ONLY · ':'')+changed.length+' will change · '+(plan.entries.length-changed.length)+' already match. Each save is separately verified; if anything fails, remaining edits stop.');const list=el(previewBox,'div',undefined,'fv615-preview');for(const e of plan.entries){const c=el(list,'div',undefined,'fv615-preview-row');el(c,'strong',birdName(e.row)+' · '+birdId(e.row));for(const d of e.details)el(c,'p',labels[d.field]+': '+d.before+' → '+d.after);if(!e.details.length)el(c,'p','Already matches. No write.','muted');}if(changed.length)btn(previewBox,demo?'Apply sample changes':'Confirm and save '+changed.length+' bird(s)','fv615Confirm',()=>save());btn(previewBox,'Cancel preview','fv615Cancel',()=>invalidate()).className='secondary';previewBox.scrollIntoView({block:'nearest'});}
 catch(e){status.textContent=e.message||'Preview failed.';}}
 const stateLabels={saved:'Saved',unchanged:'No change needed',not_confirmed:'Not confirmed — recheck',not_attempted:'Not attempted'};
 function showResult(out,wasDemo){resultBox.hidden=false;resultBox.replaceChildren();const counts={saved:0,unchanged:0,not_confirmed:0,not_attempted:0};for(const r of out.results)counts[r.state]++;el(resultBox,'h3',wasDemo?'Sample results':'Bulk edit results');el(resultBox,'p',counts.saved+' saved · '+counts.unchanged+' unchanged · '+counts.not_confirmed+' not confirmed · '+counts.not_attempted+' not attempted');el(resultBox,'p',(wasDemo?'Fictional changes only. ': '')+out.message);for(const r of out.results)el(resultBox,'p',r.name+' · '+r.birdId+' · '+stateLabels[r.state]);resultBox.scrollIntoView({block:'nearest'});}
 async function save(){const s=current,v=version,p=plan,wasDemo=demo;if(!p||busy||!valid(s,v))return;busy=true;controls();status.textContent=wasDemo?'Applying fictional changes…':'Verifying fresh records before saving…';let out;
 try{if(wasDemo){const changed=new Map(p.entries.filter(e=>e.details.length).map(e=>[e.row.id,makePayload(e,'sample')]));rows=rows.map(r=>changed.has(r.id)?{...r,payload:changed.get(r.id)}:r);out={results:p.entries.map(e=>({id:e.row.id,name:birdName(e.row),birdId:birdId(e.row),state:changed.has(e.row.id)?'saved':'unchanged'})),attempted:changed.size,message:'No cloud reads or writes.'};}
 else out=await commit(s,()=>valid(s,v)&&plan===p,p,(done,total)=>{if(valid(s,v))status.textContent='Saving verified profiles · '+done+' of '+total+' complete. Keep this page open.';});
 if(!valid(s,v))return;invalidate();showResult(out,wasDemo);
 if(wasDemo){busy=false;prepare();status.textContent='SAMPLE ONLY · fictional changes saved locally for this visit.';}
 else{if(out.attempted){try{await root.__fvRefreshBirdViews?.({preservePage:true});}catch{/* independently reload verified rows below */}}if(valid(s,v)){busy=false;await load(false,true);}}
 }catch(e){if(valid(s,v)){busy=false;invalidate();status.textContent='Save not confirmed. Reload saved records before retrying.';rows=null;work.hidden=true;controls();}}
 finally{if(valid(s,v)){busy=false;controls();}}
 }
 root.fv615Sync=sync;root.setInterval(sync,250);sync();
}
boot();
})(typeof window==='undefined'?globalThis:window);
