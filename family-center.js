/* FlockVault Phase 56.1 — private account companion animals and litters. */
(() => {
  'use strict';
  const panel = document.getElementById('fvFamilyCenterPanel');
  if (!panel) return;
  const table = 'fv_family_records';
  const $ = id => panel.querySelector('#' + id);
  const typeLabels = {pet:'Pet',litter:'Litter',puppy:'Puppy',event:'Log entry'};
  const make = (tag, value, parent) => {
    const element = document.createElement(tag);
    if (value !== undefined && value !== null) element.textContent = String(value);
    if (parent) parent.append(element);
    return element;
  };
  const today = () => { const d = new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'); };
  const plusDays = (date,n) => {
    if (!date) return '';
    const d = new Date(date+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10);
  };
  const ageDays = date => date ? Math.floor((Date.parse(today()+'T00:00:00Z')-Date.parse(date+'T00:00:00Z'))/86400000) : null;
  const displayDate = date => date || 'Not recorded';
  const nice = r => r ? (r.kind==='puppy' ? [r.label,r.detail?.name].filter(Boolean).join(' · ') : r.label) : 'Unknown record';
  let records=[], key='', view='pets', busy=false, loaded=false, editRecord=null, activeLitter='', formKind='', generation=0;
  function session() {
    const b=window.__fvBreedingResultsBridge?.();
    if (!b?.api || !b?.me?.id || !b?.ctx?.farm_id || document.getElementById('viewer')?.classList.contains('hidden')) return null;
    return {api:b.api, uid:b.me.id, key:b.me.id+':'+b.ctx.farm_id};
  }
  function notice(message,error=false) {
    const s=$('fvFamilyStatus'); s.textContent=message; s.classList.toggle('warn',error);
  }
  function clearForm() {
    editRecord=null; formKind=''; $('fvFamilyForm').hidden=true; $('fvFamilyFields').replaceChildren();
  }
  function reset(k) {
    generation++; key=k; records=[]; loaded=false; busy=false; view='pets'; activeLitter=''; clearForm();
    $('fvFamilySearch').value=''; $('fvFamilyArchived').checked=false; $('fvFamilySummary').replaceChildren();
    $('fvFamilyList').replaceChildren(); $('fvFamilyTabs').replaceChildren(); $('fvFamilyTopActions').replaceChildren(); lock(false); notice(k?'Open the private Family Center to load your records.':'Sign in to access your records.');
  }
  function sync() {
    const s=session(); const k=s?.key||'';
    if(k!==key) reset(k);
    return s;
  }
  function same(s,token) { return session()?.key===s.key && generation===token; }
  function button(parent,label,fn,secondary=false) {
    const b=make('button',label,parent); b.type='button'; if(secondary)b.className='secondary';
    b.disabled=busy; b.addEventListener('click',fn); return b;
  }
  function lock(value) {
    busy=value;
    panel.querySelectorAll('button, input, select, textarea').forEach(e=>{e.disabled=value;});
  }
  const byId = id=>records.find(r=>r.id===id);
  const isActive = r=>!r.archived_at;
  const active = kind=>records.filter(r=>r.kind===kind&&isActive(r));
  const hasChild = id=>records.some(r=>r.parent_id===id&&isActive(r));
  function detailLine(parent,label,value) {
    if(value===undefined||value===null||value==='')return;
    const p=make('p',undefined,parent);p.className='fvfamily-line';
    make('strong',label+': ',p);make('span',value,p);
  }
  function summary() {
    const wrap=$('fvFamilySummary');wrap.replaceChildren();
    [['Pets',active('pet').length],['Litters',active('litter').length],['Puppies',active('puppy').length],['Rehomed',active('puppy').filter(r=>r.detail?.placement==='Rehomed').length]].forEach(([label,n])=>{
      const c=make('div',undefined,wrap);c.className='fvfamily-stat';make('strong',n,c);make('span',label,c);
    });
  }
  function changeView(next,litter='') {
    view=next;activeLitter=litter;clearForm();$('fvFamilySearch').value='';render();
  }
  function tabs() {
    const t=$('fvFamilyTabs');t.replaceChildren();
    for(const [v,l] of [['pets','🐕 Dogs & cats'],['litters','🐾 Litters & puppies'],['logs','📋 Care & weight logs']]){
      const b=button(t,l,()=>changeView(v),v!==view);b.setAttribute('aria-pressed',String(v===view));
    }
    const a=$('fvFamilyTopActions');a.replaceChildren();
    if(view==='pets')button(a,'+ Add pet',()=>openForm('pet'));
    if(view==='litters'){
      button(a,'+ Add litter',()=>openForm('litter'));
      if(activeLitter&&isActive(byId(activeLitter)||{archived_at:true}))button(a,'+ Add puppy',()=>openForm('puppy',activeLitter));
      if(activeLitter)button(a,'← All litters',()=>changeView('litters'),true);
    }
    if(view==='logs')button(a,'+ Add log entry',()=>openForm('event'));
  }
  function card(r,parent) {
    const d=r.detail||{};const el=make('article',undefined,parent);el.className='card fvfamily-card';
    make('h3',nice(r),el);
    if(r.archived_at) make('p','Archived',el).className='muted';
    if(r.kind==='pet'){
      detailLine(el,'Species',d.species);detailLine(el,'Breed',d.breed);detailLine(el,'Sex',d.sex);
      detailLine(el,'Birth date',r.entry_date);detailLine(el,'Approximate age',d.age_note);detailLine(el,'Care focus',d.focus);detailLine(el,'Next vet visit',d.vet_date);
    } else if(r.kind==='litter'){
      detailLine(el,'Mother',nice(byId(r.parent_id)));detailLine(el,'Birth date',r.entry_date);
      if(r.entry_date&&ageDays(r.entry_date)>=0)detailLine(el,'Age',ageDays(r.entry_date)+' days');
      detailLine(el,'Expected or actual count',d.count);detailLine(el,'Tracked puppies',active('puppy').filter(x=>x.parent_id===r.id).length);
      detailLine(el,'Sire / breed notes',d.sire);detailLine(el,'Expected due date',d.due_date);detailLine(el,'Litter state',d.status);
      const handoff=plusDays(r.entry_date,56);
      if(handoff)detailLine(el,'8-week planning date',handoff+' · vet and readiness checks still required');
    } else if(r.kind==='puppy'){
      const litter=byId(r.parent_id);
      detailLine(el,'Litter',nice(litter));detailLine(el,'Name',d.name);detailLine(el,'Sex',d.sex);
      detailLine(el,'Markings',d.markings);detailLine(el,'Placement',d.placement||'Undecided');detailLine(el,'Family / adopter',d.adopter);
      detailLine(el,'Vet clearance',d.vet_clearance||'Pending');detailLine(el,'Independent eating',d.eating||'Not checked');detailLine(el,'Go-home date',d.go_home);
      const weights=active('event').filter(x=>x.parent_id===r.id&&x.detail?.event_type==='Weight'&&Number(x.detail?.weight_g)>0).sort((a,b)=>(b.entry_date||'').localeCompare(a.entry_date||'')||b.created_at.localeCompare(a.created_at));
      if(weights[0])detailLine(el,'Latest weight',weights[0].detail.weight_g+' g · '+displayDate(weights[0].entry_date));
    } else {
      detailLine(el,'For',nice(byId(r.parent_id)));detailLine(el,'Date',r.entry_date);detailLine(el,'Type',d.event_type);
      if(d.event_type==='Weight'){detailLine(el,'Weight',d.weight_g?d.weight_g+' g':'Not recorded');detailLine(el,'Nursing',d.nursing);}
      detailLine(el,'Follow-up',d.follow_up);detailLine(el,'Status',d.status);
    }
    detailLine(el,'Notes',d.notes);
    const actions=make('div',undefined,el);actions.className='fvfamily-actions';
    button(actions,'Edit',()=>openForm(r.kind,r.parent_id,r),true);
    if(r.archived_at){
      button(actions,'Restore',()=>archive(r,false),true);
    }else{
      if(r.kind==='litter'){
        button(actions,'View puppies',()=>changeView('litters',r.id));
        button(actions,'+ Puppy',()=>openForm('puppy',r.id),true);
        if(Number(d.count)>0&&Number(d.count)<=30)button(actions,'Create missing puppy IDs',()=>generatePuppies(r),true);
        if(r.entry_date)button(actions,'Plan review milestones',()=>planMilestones(r),true);
      }
      if(r.kind==='pet'){
        button(actions,'+ Litter',()=>openForm('litter',r.id),true);
      }
      if(r.kind!=='event'){
        button(actions,r.kind==='puppy'?'+ Weight / care log':'+ Care / milestone',()=>openForm('event',r.id),true);
      }
      button(actions,'Archive',()=>archive(r,true),true);
    }
    return el;
  }
  function render() {
    if(!loaded)return;
    summary();tabs();
    const list=$('fvFamilyList');list.replaceChildren();
    const q=$('fvFamilySearch').value.trim().toLowerCase(), archived=$('fvFamilyArchived').checked;
    const eligible=r=>(archived||!r.archived_at)&&(!q||[nice(r),nice(byId(r.parent_id)),...Object.values(r.detail||{})].join(' ').toLowerCase().includes(q));
    let rows;
    if(view==='pets')rows=records.filter(r=>r.kind==='pet'&&eligible(r));
    else if(view==='logs')rows=records.filter(r=>r.kind==='event'&&eligible(r)).sort((a,b)=>(b.entry_date||'').localeCompare(a.entry_date||'')||b.created_at.localeCompare(a.created_at));
    else if(activeLitter){
      const lit=byId(activeLitter);
      if(!lit){activeLitter='';return render();}
      card(lit,list);const h=make('h3','Puppies',list);h.className='fvfamily-heading';
      rows=records.filter(r=>r.kind==='puppy'&&r.parent_id===activeLitter&&eligible(r)).sort((a,b)=>a.label.localeCompare(b.label,undefined,{numeric:true}));
    } else rows=records.filter(r=>r.kind==='litter'&&eligible(r));
    if(!rows.length){
      const e=make('p',q?'No matching records.':({pets:'No pets yet. Add a dog or cat to begin.',litters:activeLitter?'No puppies tracked yet. Add individuals or create numbered IDs from the litter count.':'No litters yet. Add a mother in Dogs & cats first.',logs:'No care or weight entries yet.'}[view]),list);
      e.className='muted';
    }else{
      const grid=make('div',undefined,list);grid.className='grid';for(const r of rows)card(r,grid);
    }
  }
  function field(key,label,type,value='',options=[],required=false) {
    const wrap=make('div',undefined,$('fvFamilyFields'));wrap.className='fvfamily-field';
    const l=make('label',label,wrap);const id='fvFamilyField_'+key;l.htmlFor=id;
    const e=make(type==='select'?'select':type==='textarea'?'textarea':'input',undefined,wrap);e.id=id;e.name=key;
    if(type!=='select'&&type!=='textarea')e.type=type;
    if(type==='select'){for(const item of options){const [v,txt]=Array.isArray(item)?item:[item,item];const o=make('option',txt,e);o.value=v;}}
    if(type==='textarea'){e.rows=3;e.maxLength=4000;}
    if(type==='text')e.maxLength=180;
    if(key==='count'){e.min='0';e.max='30';e.step='1';}
    if(key==='weight_g'){e.min='0.1';e.max='200000';e.step='0.1';}
    if(value!==undefined&&value!==null)e.value=String(value);
    if(type==='select'&&!e.value)e.selectedIndex=0;
    e.required=required;return e;
  }
  function parentOptions(k,r) {
    let allowed=k==='litter'?['pet']:k==='puppy'?['litter']:['pet','litter','puppy'];
    return [['','Choose a record'],...records.filter(x=>allowed.includes(x.kind)&&(!x.archived_at||x.id===r?.parent_id)).map(x=>[x.id,nice(x)+' ('+typeLabels[x.kind]+')'])];
  }
  function openForm(kind,parent='',r=null) {
    if(!loaded||busy)return;
    if(kind!=='pet'&&parentOptions(kind,r).length===1){notice('Add the linked animal or litter first.',true);return;}
    formKind=kind;editRecord=r;
    const d=r?.detail||{};$('fvFamilyFields').replaceChildren();
    $('fvFamilyFormTitle').textContent=(r?'Edit ':'Add ')+typeLabels[kind].toLowerCase();
    const f=(k,l,t='text',v=d[k]??'',o=[],required=false)=>field(k,l,t,v,o,required);
    if(kind!=='pet')f('parent_id',kind==='litter'?'Mother':kind==='puppy'?'Litter':'Animal or litter','select',parent,parentOptions(kind,r),true);
    f('label',kind==='pet'?'Name':kind==='litter'?'Litter name':kind==='puppy'?'Puppy ID (e.g. P01)':'Entry title','text',r?.label||'',[],true);
    if(kind==='pet'){
      f('species','Species','select',d.species||'Dog',['Dog','Cat','Other']); f('breed','Breed / mix');f('sex','Sex','select',d.sex||'Unknown',['Unknown','Female','Male']);
      f('entry_date','Birth date (if known)','date',r?.entry_date||''); f('age_note','Approximate age (if DOB unknown)');f('focus','Current care / training focus');f('vet_date','Next vet date','date');
    }else if(kind==='litter'){
      f('entry_date','Birth date (leave blank if not born)','date',r?.entry_date||'');f('due_date','Expected due date (if known)','date');f('count','Puppies / kittens expected or born','number',d.count??'');f('sire','Sire / breed notes');f('status','Litter status','select',d.status||'Born',['Planned','Pregnant','Born','Weaning','Complete']);
    }else if(kind==='puppy'){
      f('name','Name (optional)');f('sex','Sex (mark preliminary when uncertain)','select',d.sex||'Unknown',['Unknown','Female (preliminary)','Male (preliminary)','Female','Male']);f('markings','Collar / coat markings');f('placement','Placement','select',d.placement||'Undecided',['Undecided','Keep','Available','Reserved','Rehomed','Deceased']);f('adopter','Family / adopter (private)');f('vet_clearance','Vet clearance','select',d.vet_clearance||'Pending',['Pending','Cleared','Not cleared']);f('eating','Independent eating','select',d.eating||'Not checked',['Not checked','Not yet','Yes']);f('go_home','Actual / planned go-home date','date');
    }else{
      const type=f('event_type','Entry type','select',d.event_type||'Weight',['Weight','Vet visit','Medication','Vaccination','Milestone','Observation','Training']);
      f('entry_date','Date','date',r?.entry_date||today(),[],true);
      const grams=f('weight_g','Measured weight in grams','number',d.weight_g??'');
      const nursing=f('nursing','Nursing','select',d.nursing||'Not checked',['Not checked','Nursing','Not nursing','Not applicable']);
      function toggleWeight(){const visible=type.value==='Weight';grams.parentElement.hidden=!visible;nursing.parentElement.hidden=!visible;grams.required=visible;grams.disabled=!visible;nursing.disabled=!visible;}
      type.addEventListener('change',toggleWeight);toggleWeight();
      f('status','Status','select',d.status||'Recorded',['Recorded','Planned','Completed','Follow-up needed']);f('follow_up','Follow-up / action');
    }
    f('notes','Notes','textarea');
    $('fvFamilyForm').hidden=false;$('fvFamilyForm').scrollIntoView({block:'start',behavior:'smooth'});
  }
  async function reload(s,token) {
    const all=[];for(let start=0;;start+=500){
      const {data,error}=await s.api.from(table).select('*').eq('user_id',s.uid).order('created_at',{ascending:true}).order('id',{ascending:true}).range(start,start+499);
      if(error)throw error;all.push(...(data||[]));if((data||[]).length<500)break;
    }
    if(!same(s,token))return false;records=all;loaded=true;return true;
  }
  async function refresh() {
    const s=sync();if(!s){notice('Sign in and load your farm first.',true);return;}
    if(busy)return;const token=++generation;lock(true);notice('Loading private records…');
    try{if(await reload(s,token)){lock(false);render();notice('Private records loaded.');}}
    catch(e){if(same(s,token)){lock(false);notice('Could not load private records. Check your connection and try Refresh.',true);}}
  }
  async function transact(action,message,after) {
    const s=sync();if(!s||!loaded||busy)return;const token=++generation;lock(true);notice('Saving…');
    let wrote=false;
    try{
      await action(s);wrote=true;if(!await reload(s,token))return;
      lock(false);if(after)after();render();notice(message);
    }catch(e){if(same(s,token)){lock(false);notice(wrote?'Saved, but refresh failed. Please Refresh before trying again.':e?.code==='23505'?'That puppy ID already exists in this litter. Choose another ID.':'Could not save. Nothing has been confirmed; refresh before retrying.',true);}}
  }
  function currentParent(kind,id) {
    const p=byId(id);
    return p&&(!p.archived_at||p.id===editRecord?.parent_id)&&((kind==='litter'&&p.kind==='pet')||(kind==='puppy'&&p.kind==='litter')||(kind==='event'&&['pet','puppy','litter'].includes(p.kind)))?p:null;
  }
  async function save(e) {
    e.preventDefault();if(busy||!formKind)return;
    const kind=formKind, old=editRecord;
    const fd=new FormData($('fvFamilyForm'));const values=Object.fromEntries(fd.entries());
    const label=String(values.label||'').trim();
    if(!label){notice('Enter a name or ID.',true);return;}
    const parent=kind==='pet'?null:currentParent(kind,values.parent_id);
    if(kind!=='pet'&&!parent){notice('Select a valid linked record.',true);return;}
    const date=values.entry_date||null;delete values.label;delete values.parent_id;delete values.entry_date;
    for(const k of Object.keys(values))if(typeof values[k]==='string')values[k]=values[k].trim();
    if(kind==='litter'&&values.count!=='')values.count=Number(values.count);
    if(kind==='event'&&values.event_type==='Weight'){
      const grams=Number(values.weight_g);if(!Number.isFinite(grams)||grams<=0){notice('Enter an actual measured weight in grams.',true);return;}values.weight_g=grams;
    }else if(kind==='event'){delete values.weight_g;delete values.nursing;}
    if(kind==='puppy'&&values.placement==='Rehomed'){
      const min=plusDays(parent.entry_date,56);
      if(!values.go_home||!min||values.go_home<min||values.go_home>today()||values.vet_clearance!=='Cleared'||values.eating!=='Yes'){
        notice('To mark a puppy rehomed, confirm its birth date, actual go-home date at or after eight weeks and no later than today, vet clearance and independent eating.',true);return;
      }
    }
    if(kind==='event'&&old?.detail?.review_day&&values.event_type==='Milestone')values.review_day=old.detail.review_day;
    const row={kind,parent_id:parent?.id||null,parent_kind:parent?.kind||null,label,entry_date:date,detail:values,updated_at:new Date().toISOString()};
    await transact(async s=>{
      const query=old?s.api.from(table).update(row).eq('id',old.id).eq('user_id',s.uid):s.api.from(table).insert({...row,user_id:s.uid});
      const {data,error}=await query.select('id').single();if(error||!data)throw error||Error('No saved record');
    },old?'Record updated.':'Record saved.',()=>{clearForm();if(kind==='puppy'){view='litters';activeLitter=parent.id;}else if(kind==='event'){view='logs';}else if(kind==='litter'){view='litters';activeLitter='';}else view='pets';});
  }
  async function archive(r,on) {
    if(on&&hasChild(r.id)){notice('Archive linked active records first to preserve their history.',true);return;}
    if(!on&&r.parent_id&&!isActive(byId(r.parent_id)||{archived_at:true})){notice('Restore the linked parent record first.',true);return;}
    if(on&&!window.confirm('Archive '+nice(r)+'? You can restore it later.'))return;
    await transact(async s=>{
      const {data,error}=await s.api.from(table).update({archived_at:on?new Date().toISOString():null,updated_at:new Date().toISOString()}).eq('user_id',s.uid).eq('id',r.id).select('id').single();
      if(error||!data)throw error||Error('No record updated');
    },on?'Archived. Enable Show archived to restore.':'Record restored.',clearForm);
  }
  async function generatePuppies(r) {
    const count=Number(r.detail?.count);
    if(!Number.isInteger(count)||count<1||count>30||r.archived_at)return;
    const used=new Set(records.filter(x=>x.kind==='puppy'&&x.parent_id===r.id).map(x=>x.label.trim().toLowerCase()));
    const rows=[];for(let i=1;i<=count;i++){
      const label='P'+String(i).padStart(2,'0');
      if(!used.has(label.toLowerCase()))rows.push({kind:'puppy',parent_id:r.id,parent_kind:'litter',label,detail:{sex:'Unknown',placement:'Undecided',vet_clearance:'Pending',eating:'Not checked'}});
    }
    if(!rows.length){notice('All numbered puppy IDs already exist (including archived IDs).');return;}
    if(!window.confirm('Create '+rows.length+' missing IDs in '+nice(r)+'? No sex, name, or weight will be assumed.'))return;
    await transact(async s=>{
      const {data,error}=await s.api.from(table).insert(rows.map(x=>({...x,user_id:s.uid}))).select('id');
      if(error||(data||[]).length!==rows.length)throw error||Error('Unexpected record count');
    },rows.length+' puppy IDs created.',()=>{clearForm();view='litters';activeLitter=r.id;});
  }
  async function planMilestones(r) {
    if(!r.entry_date||r.archived_at)return;
    const reviewDays=[7,14,21,28,42,56,70];
    const rows=reviewDays.filter(n=>!records.some(x=>x.kind==='event'&&x.parent_id===r.id&&x.detail?.review_day===n)).map(n=>({
      kind:'event',parent_id:r.id,parent_kind:'litter',label:n/7+'-week litter review',entry_date:plusDays(r.entry_date,n),
      detail:{event_type:'Milestone',status:'Planned',review_day:n,notes:n===56?'Planning target only. Confirm veterinary clearance, independent eating and a suitable home before handoff.':'Planning reminder only. Record actual progress and follow your veterinarian’s guidance.'}
    }));
    if(!rows.length){notice('Review milestones already exist for this litter.');return;}
    if(!window.confirm('Create '+rows.length+' dated review reminders for this litter? These are planning targets, not treatment dates.'))return;
    await transact(async s=>{
      const {data,error}=await s.api.from(table).insert(rows.map(x=>({...x,user_id:s.uid}))).select('id');
      if(error||(data||[]).length!==rows.length)throw error||Error('Unexpected record count');
    },rows.length+' review milestones planned.',()=>{clearForm();view='logs';$('fvFamilySearch').value=r.label;});
  }
  async function exportPrivate() {
    const s=sync();if(!s||busy)return;
    const token=++generation;lock(true);notice('Preparing private export…');
    try{
      if(!await reload(s,token))return;
      const blob=new Blob([JSON.stringify({format:'flockvault-family-v1',exported_at:new Date().toISOString(),records},null,2)],{type:'application/json'});
      const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='FlockVault-Private-Family-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      lock(false);render();notice('Private export downloaded. Store it securely; it contains private information.');
    }catch(e){if(same(s,token)){lock(false);notice('Could not export. Please try again.',true);}}
  }
  $('fvFamilyForm').addEventListener('submit',save);$('fvFamilyCancel').onclick=clearForm;
  $('fvFamilyRefresh').onclick=refresh;$('fvFamilyExport').onclick=exportPrivate;
  $('fvFamilySearch').addEventListener('input',render);$('fvFamilyArchived').addEventListener('change',render);
  window.fvFamilyRefresh=()=>{sync();refresh();};
  setInterval(sync,300);sync();
})();
