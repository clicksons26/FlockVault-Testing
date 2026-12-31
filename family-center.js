/* FlockVault Family Center Phase 56.4 — reptiles alongside existing pets and family care. */
(() => {
  'use strict';
  const panel = document.getElementById('fvFamilyCenterPanel');
  if (!panel) return;
  const table = 'fv_family_records';
  const $ = id => panel.querySelector('#' + id);
  const typeLabels = {pet:'Pet',litter:'Litter',puppy:'Puppy',event:'Log entry'};
  const petSpecies=['Dog','Cat','Reptile','Other'];
  const isReptile=r=>r?.kind==='pet'&&r.detail?.species==='Reptile';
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
  const timeText = t => { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t||'')) return ''; const [h,m]=t.split(':').map(Number); return (h%12||12)+':'+String(m).padStart(2,'0')+' '+(h<12?'AM':'PM')+' CT'; };
  const displayDate = date => date || 'Not recorded';
  const nice = r => r ? (r.kind==='puppy' ? [r.label,r.detail?.name].filter(Boolean).join(' · ') : r.label) : 'Unknown record';
  let records=[], key='', view='pets', busy=false, loaded=false, editRecord=null, activeLitter='', formKind='', generation=0;
  // Private media is downloaded with the authenticated client, never a public URL.
  const photoTable='fv_family_photos',photoBucket='fv-family-private-photos';
  const imageUrls=new Map(),imageObservers=new Set();
  let photos=[],photosReady=false,photoSubject='',logSubject='',logType='All';
  const panelTitle=panel.querySelector('h2');
  if(panelTitle)panelTitle.textContent='🌿 Farm & Family · Phase 56.4';
  const intro=[...panel.querySelectorAll('p')].find(p=>p.textContent.startsWith('Dogs, cats, litters and care records.'));
  if(intro)intro.textContent='Dogs, cats, reptiles, litters and care records. Existing family access permissions apply.';
  const photoStyle=document.createElement('style');
  photoStyle.textContent='#fvFamilyCenterPanel .fvfamily-photo{display:block;width:100%;height:170px;object-fit:cover;border-radius:9px;background:#e5ece2;margin:8px 0}#fvFamilyCenterPanel .fvfamily-photo-full{height:auto;max-height:380px;object-fit:contain}#fvFamilyCenterPanel .fvfamily-health-list{display:grid;gap:8px;margin:10px 0}#fvFamilyCenterPanel .fvfamily-due{border-left:4px solid #b89436}#fvFamilyCenterPanel .fvfamily-late{border-left:4px solid #a94a3f}#fvFamilyCenterPanel .fvfamily-fields{min-width:0}';
  panel.prepend(photoStyle);
  function disconnectImages(){for(const observer of imageObservers)observer.disconnect();imageObservers.clear();}
  function releaseImages(){disconnectImages();for(const url of imageUrls.values())URL.revokeObjectURL(url);imageUrls.clear();}
  function photoFor(id){return photos.filter(p=>p.subject_id===id&&!p.archived_at).sort((a,b)=>b.created_at.localeCompare(a.created_at))[0];}
  function subjects(){return records.filter(r=>['pet','puppy'].includes(r.kind)&&!r.archived_at);}
  function subjectName(id){const r=byId(id);return r?nice(r)+(r.kind==='puppy'?' · '+nice(byId(r.parent_id)):''):'Unknown animal';}
  function subjectSelect(parent,label,value,options,onChange){
    const wrap=make('label',label,parent),el=make('select',undefined,wrap);
    for(const [v,txt] of options){const x=make('option',txt,el);x.value=v;}
    el.value=value;if(el.value!==value)el.value='';el.disabled=busy;
    el.addEventListener('change',()=>onChange(el.value));return el;
  }
  async function imageUrl(p,s){
    if(imageUrls.has(p.id))return imageUrls.get(p.id);
    const {data,error}=await s.api.storage.from(photoBucket).download(p.storage_path);
    if(error||!data)throw error||Error('Photo unavailable');
    if(session()?.key!==s.key||key!==s.key)throw Error('Account changed');
    if(imageUrls.has(p.id))return imageUrls.get(p.id);
    const url=URL.createObjectURL(data);imageUrls.set(p.id,url);return url;
  }
  function showPhoto(p,parent,full=false){
    if(!p||!photosReady)return;
    const image=make('img',undefined,parent);image.className='fvfamily-photo'+(full?' fvfamily-photo-full':'');
    image.alt=p.caption||'Private photo of '+subjectName(p.subject_id);image.loading='lazy';
    const s=session();if(!s)return;
    const load=async()=>{try{const url=await imageUrl(p,s);if(image.isConnected&&session()?.key===s.key)image.src=url;}
      catch(e){if(image.isConnected&&session()?.key===s.key){image.remove();make('p','Photo unavailable. Refresh to try again.',parent).className='muted';}}};
    if(typeof IntersectionObserver==='function'){
      const obs=new IntersectionObserver(entries=>{if(entries.some(x=>x.isIntersecting)){obs.disconnect();imageObservers.delete(obs);void load();}});
      imageObservers.add(obs);obs.observe(image);
    }else void load();
  }
  function downloadPhoto(p){
    const s=session();if(!s||busy)return;
    imageUrl(p,s).then(url=>{if(session()?.key!==s.key)return;const a=document.createElement('a');a.href=url;a.download='FlockVault-Photo-'+p.id+'.jpg';a.click();}).catch(()=>{if(session()?.key===s.key)notice('Could not download the private photo.',true);});
  }
  async function jpegFromFile(file){
    if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20*1024*1024)throw Error('Choose a JPEG, PNG or WebP image under 20 MB.');
    const url=URL.createObjectURL(file);
    try{
      const img=new Image();img.src=url;await img.decode();
      if(!img.naturalWidth||!img.naturalHeight)throw Error('Image could not be opened.');
      const scale=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));
      const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image processing not available.');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.84));if(!blob||blob.size>5*1024*1024)throw Error('Image could not be prepared within the upload limit.');
      return blob;
    }finally{URL.revokeObjectURL(url);}
  }
  async function uploadPhoto(r,file,caption,date){
    const s=sync();if(!s||busy||!photosReady||!r||r.archived_at)return;
    const token=++generation;lock(true);notice('Preparing and uploading private photo…');
    let id,path,uploaded=false,metadataAttempted=false,wrote=false;
    try{
      id=crypto.randomUUID();path=s.uid+'/'+r.id+'/'+id+'.jpg';
      const blob=await jpegFromFile(file);if(!same(s,token))return;
      const up=await s.api.storage.from(photoBucket).upload(path,blob,{contentType:'image/jpeg',upsert:false,cacheControl:'60'});
      if(up.error)throw up.error;uploaded=true;if(!same(s,token))return;
      metadataAttempted=true;
      const result=await s.api.from(photoTable).insert({id,user_id:s.uid,subject_id:r.id,subject_kind:r.kind,storage_path:path,caption:caption.trim().slice(0,300),photo_date:date||null}).select('id').single();
      if(result.error||!result.data)throw result.error||Error('No photo record returned');
      wrote=true;if(!await reload(s,token))return;
      lock(false);view='photos';photoSubject=r.id;render();notice(photosReady?'Photo saved privately.':'Photo saved. Refresh to load photo history.');
    }catch(e){
      // Only clean up when no metadata exists; the database policy prevents deleting a committed photo.
      if(uploaded&&!wrote&&same(s,token)){
        try{await s.api.storage.from(photoBucket).remove([path]);}catch(_){}
      }
      if(same(s,token)){lock(false);notice(wrote?'Photo saved, but refresh failed. Please Refresh.':metadataAttempted?'Photo save not confirmed. Refresh before retrying.':'Could not upload. Choose a supported photo under 20 MB and try again.',true);}
    }
  }
  function openPhotos(id=''){view='photos';photoSubject=id;clearForm();$('fvFamilySearch').value='';render();}
  function photoView(list,query,archived){
    if(!photosReady){make('p','Private photos could not load. Existing animal records are unchanged. Refresh to try again.',list).className='warn';return;}
    const opts=[['','All pet and puppy photos'],...subjects().map(r=>[r.id,subjectName(r.id)])];
    if(photoSubject&&!opts.some(x=>x[0]===photoSubject)){const old=byId(photoSubject);if(old&&archived)opts.push([old.id,subjectName(old.id)+' · archived']);else photoSubject='';}
    subjectSelect(list,'Animal',photoSubject,opts,v=>{photoSubject=v;render();});
    const r=byId(photoSubject);
    if(r&&!r.archived_at){
      const form=make('form',undefined,list);form.className='card';
      make('h3','Add photo for '+nice(r),form);
      const fl=make('label','Choose a photo',form),file=make('input',undefined,fl);file.type='file';file.accept='image/jpeg,image/png,image/webp';file.required=true;
      const cl=make('label','Caption / identifying markings (optional)',form),caption=make('input',undefined,cl);caption.maxLength=300;
      const dl=make('label','Photo date (optional)',form),date=make('input',undefined,dl);date.type='date';date.value=today();
      make('p','Photos are resized for mobile and stripped of camera metadata. Only your account can download them.',form).className='muted';
      const submit=make('button','Upload private photo',form);submit.type='submit';submit.disabled=busy;
      form.addEventListener('submit',e=>{e.preventDefault();if(file.files?.[0])void uploadPhoto(r,file.files[0],caption.value,date.value);});
    }else if(!r){make('p','Choose an animal above to upload a photo.',list).className='muted';}
    const filtered=photos.filter(p=>(archived||(!p.archived_at&&!byId(p.subject_id)?.archived_at))&&(!photoSubject||p.subject_id===photoSubject)&&(!query||[subjectName(p.subject_id),p.caption].join(' ').toLowerCase().includes(query))).sort((a,b)=>b.created_at.localeCompare(a.created_at));
    if(!filtered.length){make('p','No matching photos yet.',list).className='muted';return;}
    const grid=make('div',undefined,list);grid.className='grid';
    for(const p of filtered){
      const c=make('article',undefined,grid);c.className='card fvfamily-card';make('h3',subjectName(p.subject_id),c);showPhoto(p,c,true);
      detailLine(c,'Date',p.photo_date);detailLine(c,'Caption',p.caption);if(p.archived_at)make('p','Archived photo',c).className='muted';if(byId(p.subject_id)?.archived_at)make('p','Archived animal',c).className='muted';
      button(c,'Download photo',()=>downloadPhoto(p),true);
      button(c,'Edit caption / date',()=>{const cap=window.prompt('Photo caption',p.caption||'');if(cap===null)return;const value=window.prompt('Photo date (YYYY-MM-DD, blank if unknown)',p.photo_date||'');if(value===null)return;
        if(value&&!validDate(value)){notice('Enter a valid date in YYYY-MM-DD format.',true);return;}
        void updatePhoto(p,{caption:cap.trim().slice(0,300),photo_date:value||null},'Photo updated.');},true);
      button(c,p.archived_at?'Restore photo':'Archive photo',()=>{if(!p.archived_at&&!window.confirm('Archive this photo? It can be restored later.'))return;void updatePhoto(p,{archived_at:p.archived_at?null:new Date().toISOString()},p.archived_at?'Photo restored.':'Photo archived.');},true);
    }
  }
  async function updatePhoto(p,patch,message){
    await transact(async s=>{const {data,error}=await s.api.from(photoTable).update({...patch,updated_at:new Date().toISOString()}).eq('id',p.id).eq('user_id',s.uid).select('id').single();if(error||!data)throw error||Error('No photo updated');},message);
  }
  function validDate(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;}
  function weightText(d){
    if(!(Number(d?.weight_g)>0))return 'Not recorded';
    if(d.weight_unit&&d.weight_unit!=='g'&&Number(d.weight_value)>0)return d.weight_value+' '+d.weight_unit+' ('+d.weight_g+' g)';
    return d.weight_g+' g';
  }
  function openHistory(id=''){view='logs';logSubject=id;logType='All';clearForm();$('fvFamilySearch').value='';render();}
  function logFilters(list){
    subjectSelect(list,'Animal or litter',logSubject,[['','All records'],...records.filter(r=>r.kind!=='event'&&(!r.archived_at||r.id===logSubject)).map(r=>[r.id,subjectName(r.id)])],v=>{logSubject=v;render();});
    subjectSelect(list,'Entry type',logType,['All','Weight','Vet visit','Medication','Vaccination','Deworming','Milestone','Observation','Training'].map(x=>[x,x]),v=>{logType=v;render();});
    if(logSubject){
      const weights=active('event').filter(r=>r.parent_id===logSubject&&r.detail?.event_type==='Weight'&&Number(r.detail.weight_g)>0).sort((a,b)=>(b.entry_date||'').localeCompare(a.entry_date||'')||b.created_at.localeCompare(a.created_at));
      if(weights.length){const c=make('div',undefined,list);c.className='card';make('h3','Weight history · '+subjectName(logSubject),c);detailLine(c,'Latest',weightText(weights[0].detail)+' · '+displayDate(weights[0].entry_date));
        if(weights[1])detailLine(c,'Change since prior entry',((Number(weights[0].detail.weight_g)-Number(weights[1].detail.weight_g))>0?'+':'')+(Math.round((Number(weights[0].detail.weight_g)-Number(weights[1].detail.weight_g))*10)/10)+' g');
        detailLine(c,'Recorded weigh-ins',weights.length);button(c,'Show all weight entries',()=>{logType='Weight';render();},true);}
    }
  }
  function dueItems(){
    const due=[];
    for(const r of records.filter(isActive)){
      const d=r.detail||{};
      if(r.kind==='pet'&&validDate(d.vet_date))due.push({r,date:d.vet_date,time:d.vet_time,label:'Next vet visit',subject:nice(r)});
      if(r.kind==='event'&&isActive(byId(r.parent_id)||{archived_at:true})&&!isDeceased(byId(r.parent_id))){
        if(d.status==='Planned'&&validDate(r.entry_date))due.push({r,date:r.entry_date,time:d.event_time,label:r.label,subject:subjectName(r.parent_id)});
        if(d.status!=='Canceled'&&d.due_status!=='Done'&&validDate(d.next_due_date))due.push({r,date:d.next_due_date,time:d.next_due_time,label:d.follow_up||'Follow-up: '+r.label,subject:subjectName(r.parent_id)});
      }
    }
    return due.sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||'')||a.label.localeCompare(b.label));
  }
  function reminderView(list,query){
    make('p','Reminders come from your saved vet dates, planned log entries and entered follow-up dates. No treatment schedule is generated automatically.',list).className='muted';
    const all=dueItems().filter(x=>!query||[x.label,x.subject,x.date].join(' ').toLowerCase().includes(query));
    const now=today(),end=plusDays(now,30);
    for(const [title,items] of [['Overdue / today',all.filter(x=>x.date<=now)],['Next 30 days',all.filter(x=>x.date>now&&x.date<=end)],['Later',all.filter(x=>x.date>end)]]){
      make('h3',title+' ('+items.length+')',list);
      if(!items.length){make('p','Nothing scheduled.',list).className='muted';continue;}
      const grid=make('div',undefined,list);grid.className='fvfamily-health-list';
      for(const item of items){const c=make('div',undefined,grid);c.className='card '+(item.date<now?'fvfamily-late':'fvfamily-due');
        make('strong',item.label,c);detailLine(c,'Animal',item.subject);detailLine(c,'Due',item.date+(timeText(item.time)?' · '+timeText(item.time):'')+(item.date<now?' · overdue':item.date===now?' · today':''));
        button(c,'Edit / complete',()=>openForm(item.r.kind,item.r.parent_id,item.r),true);
      }
    }
  }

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
    generation++; releaseImages(); key=k; records=[]; photos=[]; photosReady=false; photoSubject=''; logSubject=''; logType='All'; loaded=false; busy=false; view='pets'; activeLitter=''; clearForm();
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
  const isDeceased = r=>r?.kind==='puppy'&&r.detail?.placement==='Deceased';
  const isRehomed = r=>r?.kind==='puppy'&&r.detail?.placement==='Rehomed';
  const inLitter = r=>r.kind==='puppy'&&isActive(r)&&!isDeceased(r)&&!isRehomed(r);
  const litterPuppies = id=>active('puppy').filter(r=>r.parent_id===id);
  function litterCounts(r){
    const puppies=litterPuppies(r.id),deceased=puppies.filter(isDeceased).length,rehomed=puppies.filter(isRehomed).length;
    const raw=r.detail?.count,born=raw!==''&&raw!=null?Number(raw):NaN;
    const countKnown=!!r.entry_date&&Number.isInteger(born)&&born>=puppies.length;
    return {puppies,deceased,rehomed,born:countKnown?born:null,living:countKnown?born-deceased:puppies.length-deceased,atHome:countKnown?born-deceased-rehomed:puppies.filter(inLitter).length};
  }
  const hasChild = id=>records.some(r=>r.parent_id===id&&isActive(r));
  function detailLine(parent,label,value) {
    if(value===undefined||value===null||value==='')return;
    const p=make('p',undefined,parent);p.className='fvfamily-line';
    make('strong',label+': ',p);make('span',value,p);
  }
  function summary() {
    const wrap=$('fvFamilySummary');wrap.replaceChildren();
    [['Pets',active('pet').length],['Reptiles',active('pet').filter(isReptile).length],['Litters',active('litter').length],['Active puppies',active('puppy').filter(inLitter).length],['Rehomed',active('puppy').filter(isRehomed).length],['Deceased',active('puppy').filter(isDeceased).length]].forEach(([label,n])=>{
      const c=make('div',undefined,wrap);c.className='fvfamily-stat';make('strong',n,c);make('span',label,c);
    });
  }
  function changeView(next,litter='') {
    view=next;activeLitter=litter;photoSubject='';logSubject='';logType='All';clearForm();$('fvFamilySearch').value='';render();
  }
  function tabs() {
    const t=$('fvFamilyTabs');t.replaceChildren();
    for(const [v,l] of [['pets','🐕 Dogs, cats & other pets'],['reptiles','🦎 Reptiles'],['litters','🐾 Litters & puppies'],['logs','📋 Health & weight logs'],['photos','📷 Photos'],['reminders','📅 Care reminders']]){
      const b=button(t,l,()=>changeView(v),v!==view);b.setAttribute('aria-pressed',String(v===view));
    }
    const a=$('fvFamilyTopActions');a.replaceChildren();
    if(view==='pets')button(a,'+ Add pet',()=>openForm('pet'));
    if(view==='reptiles')button(a,'+ Add reptile',()=>openForm('pet'));
    if(view==='litters'){
      button(a,'+ Add litter',()=>openForm('litter'));
      if(activeLitter&&isActive(byId(activeLitter)||{archived_at:true}))button(a,'+ Add puppy',()=>openForm('puppy',activeLitter));
      if(activeLitter)button(a,'← All litters',()=>changeView('litters'),true);
    }
    if(view==='logs')button(a,'+ Add log entry',()=>openForm('event',logSubject));
    if(view==='reminders')button(a,'+ Plan a care entry',()=>openForm('event'));
  }
  function card(r,parent) {
    const d=r.detail||{};const el=make('article',undefined,parent);el.className='card fvfamily-card';el.setAttribute('data-fv612-record',String(r.id));
    make('h3',nice(r),el);
    if(r.archived_at) make('p','Archived',el).className='muted';
    if(['pet','puppy'].includes(r.kind))showPhoto(photoFor(r.id),el);
    if(r.kind==='pet'){
      detailLine(el,'Species',d.species);detailLine(el,isReptile(r)?'Reptile type':'Breed / type',d.breed);detailLine(el,'Sex',d.sex);
      detailLine(el,'Birth date',r.entry_date);detailLine(el,'Approximate age',d.age_note);detailLine(el,'Care focus',d.focus);detailLine(el,'Next vet visit',d.vet_date);detailLine(el,'Vet appointment time',timeText(d.vet_time));
    } else if(r.kind==='litter'){
      detailLine(el,'Mother',nice(byId(r.parent_id)));detailLine(el,'Birth date',r.entry_date);
      if(r.entry_date&&ageDays(r.entry_date)>=0)detailLine(el,'Age',ageDays(r.entry_date)+' days');
      const stats=litterCounts(r);
      detailLine(el,r.entry_date?'Born (recorded)':'Expected count',d.count);
      if(r.entry_date||stats.puppies.length){
        detailLine(el,stats.born!==null?'Living (born minus recorded losses)':'Living puppies tracked',stats.living);
        detailLine(el,stats.born!==null?'Active in litter':'Active puppies tracked',stats.atHome);
        detailLine(el,'Deceased',stats.deceased);detailLine(el,'Rehomed',stats.rehomed);
      }
      detailLine(el,'Puppy records',stats.puppies.length);
      if(stats.born!==null&&stats.puppies.length<stats.born)make('p','Counts include puppies not yet individually recorded.',el).className='muted';
      detailLine(el,'Sire / breed notes',d.sire);detailLine(el,'Expected due date',d.due_date);detailLine(el,'Litter state',d.status);
      const handoff=plusDays(r.entry_date,56);
      if(handoff)detailLine(el,'8-week planning date',handoff+' · vet and readiness checks still required');
    } else if(r.kind==='puppy'){
      const litter=byId(r.parent_id);
      detailLine(el,'Litter',nice(litter));detailLine(el,'Name',d.name);detailLine(el,'Sex',d.sex);
      detailLine(el,'Markings',d.markings);detailLine(el,'Placement',d.placement||'Undecided');detailLine(el,'Family / adopter',d.adopter);
      if(isDeceased(r)){detailLine(el,'Date of passing',d.deceased_date||'Not recorded');detailLine(el,'Passing notes',d.deceased_notes);make('p','Remembered in litter history. Individual care reminders are inactive.',el).className='muted';}
      detailLine(el,'Vet clearance',d.vet_clearance||'Pending');detailLine(el,'Independent eating',d.eating||'Not checked');detailLine(el,'Go-home date',d.go_home);
      const weights=active('event').filter(x=>x.parent_id===r.id&&x.detail?.event_type==='Weight'&&Number(x.detail?.weight_g)>0).sort((a,b)=>(b.entry_date||'').localeCompare(a.entry_date||'')||b.created_at.localeCompare(a.created_at));
      if(weights[0])detailLine(el,'Latest weight',weightText(weights[0].detail)+' · '+displayDate(weights[0].entry_date));
    } else {
      detailLine(el,'For',nice(byId(r.parent_id)));detailLine(el,'Date',r.entry_date);detailLine(el,'Time',timeText(d.event_time));detailLine(el,'Type',d.event_type);
      if(d.event_type==='Weight'){detailLine(el,'Weight',weightText(d));detailLine(el,'Nursing',d.nursing);}
      detailLine(el,'Provider / clinic',d.provider);detailLine(el,'Product / treatment recorded',d.product);detailLine(el,'Dose as recorded',d.dose_recorded);detailLine(el,'Follow-up',d.follow_up);detailLine(el,'Next due / follow-up date',d.next_due_date);detailLine(el,'Follow-up time',timeText(d.next_due_time));if(d.next_due_date)detailLine(el,'Follow-up status',d.due_status||'Pending');detailLine(el,'Status',d.status);
    }
    detailLine(el,'Notes',d.notes);
    const actions=make('div',undefined,el);actions.className='fvfamily-actions';
    button(actions,'Edit',()=>openForm(r.kind,r.parent_id,r),true);
    if(['pet','puppy'].includes(r.kind)){button(actions,'📷 Photos',()=>openPhotos(r.id),true);button(actions,'Health history',()=>openHistory(r.id),true);}
    if(r.archived_at){
      button(actions,'Restore',()=>archive(r,false),true);
    }else{
      if(r.kind==='litter'){
        button(actions,'View puppies',()=>changeView('litters',r.id));
        button(actions,'+ Puppy',()=>openForm('puppy',r.id),true);
        if(Number(d.count)>0&&Number(d.count)<=30)button(actions,'Create missing puppy IDs',()=>generatePuppies(r),true);
        if(r.entry_date)button(actions,'Plan review milestones',()=>planMilestones(r),true);
      }
      if(r.kind==='pet'&&!isReptile(r)){
        button(actions,'+ Litter',()=>openForm('litter',r.id),true);
      }
      if(r.kind==='puppy'&&!isDeceased(r)){
        button(actions,'Mark as deceased',()=>openMortality(r),true);
      }
      if(r.kind!=='event'&&!isDeceased(r)){
        button(actions,r.kind==='puppy'?'+ Weight / care log':'+ Care / milestone',()=>openForm('event',r.id),true);
      }
      button(actions,'Archive',()=>archive(r,true),true);
    }
    return el;
  }
  function render() {
    if(!loaded)return;
    summary();tabs();
    const list=$('fvFamilyList');disconnectImages();list.replaceChildren();
    const q=$('fvFamilySearch').value.trim().toLowerCase(), archived=$('fvFamilyArchived').checked;
    const eligible=r=>(archived||!r.archived_at)&&(!q||[nice(r),nice(byId(r.parent_id)),...Object.values(r.detail||{})].join(' ').toLowerCase().includes(q));
    if(view==='photos'){photoView(list,q,archived);return;}
    if(view==='reminders'){reminderView(list,q);return;}
    if(view==='logs')logFilters(list);
    let rows;
    if(view==='pets')rows=records.filter(r=>r.kind==='pet'&&!isReptile(r)&&eligible(r));
    else if(view==='reptiles')rows=records.filter(r=>isReptile(r)&&eligible(r));
    else if(view==='logs')rows=records.filter(r=>r.kind==='event'&&eligible(r)&&(!logSubject||r.parent_id===logSubject)&&(logType==='All'||r.detail?.event_type===logType)).sort((a,b)=>(b.entry_date||'').localeCompare(a.entry_date||'')||b.created_at.localeCompare(a.created_at));
    else if(activeLitter){
      const lit=byId(activeLitter);
      if(!lit){activeLitter='';return render();}
      card(lit,list);
      const puppies=records.filter(r=>r.kind==='puppy'&&r.parent_id===activeLitter&&eligible(r)).sort((a,b)=>a.label.localeCompare(b.label,undefined,{numeric:true}));
      const living=puppies.filter(inLitter);
      make('h3','Active puppies ('+living.length+')',list).className='fvfamily-heading';
      if(!living.length)make('p',q?'No matching active puppies.':'No active individual puppies recorded.',list).className='muted';
      else{const grid=make('div',undefined,list);grid.className='grid';for(const r of living)card(r,grid);}
      for(const [label,items] of [['Rehomed puppies',puppies.filter(r=>!r.archived_at&&isRehomed(r))],['Remembered puppies · deceased',puppies.filter(r=>!r.archived_at&&isDeceased(r))],['Archived puppy records',puppies.filter(r=>r.archived_at)]]){
        if(!items.length)continue;
        const section=make('details',undefined,list);section.className='card';section.open=!!q;
        make('summary',label+' ('+items.length+')',section);
        const grid=make('div',undefined,section);grid.className='grid';for(const r of items)card(r,grid);
      }
      return;
    } else rows=records.filter(r=>r.kind==='litter'&&eligible(r));
    if(!rows.length){
      const e=make('p',q?'No matching records.':({pets:'No pets yet. Add a dog, cat or other pet to begin.',reptiles:'No reptiles yet. Add a snake, lizard, turtle or other reptile.',litters:activeLitter?'No puppies tracked yet. Add individuals or create numbered IDs from the litter count.':'No litters yet. Add a mother in Dogs, cats & other pets first.',logs:'No care or weight entries yet.'}[view]),list);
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
    if(key==='weight_value'){e.min='0.01';e.max='200000';e.step='any';}
    if(value!==undefined&&value!==null)e.value=String(value);
    if(type==='select'&&!e.value)e.selectedIndex=0;
    e.required=required;return e;
  }
  function parentOptions(k,r) {
    let allowed=k==='litter'?['pet']:k==='puppy'?['litter']:['pet','litter','puppy'];
    return [['','Choose a record'],...records.filter(x=>allowed.includes(x.kind)&&(!x.archived_at||x.id===r?.parent_id)&&(k!=='litter'||!isReptile(x)||x.id===r?.parent_id)).map(x=>[x.id,nice(x)+' ('+typeLabels[x.kind]+')'])];
  }
  function openMortality(r){
    if(!loaded||busy||!r||r.archived_at||isDeceased(r))return;
    formKind='mortality';editRecord=r;$('fvFamilyFields').replaceChildren();
    $('fvFamilyFormTitle').textContent='Mark '+nice(r)+' as deceased';
    const date=field('deceased_date','Date of passing','date',today(),[],true);date.max=today();
    const lit=byId(r.parent_id);if(lit?.entry_date)date.min=lit.entry_date;
    field('deceased_notes','Passing notes / cause (optional)','textarea','');
    make('p','This preserves the puppy’s photos, weight and care history, removes it from the active litter and stops individual care reminders from appearing.',$('fvFamilyFields')).className='muted';
    $('fvFamilyForm').hidden=false;$('fvFamilyForm').scrollIntoView({block:'start',behavior:'smooth'});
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
      const species=f('species','Species','select',d.species||(view==='reptiles'?'Reptile':'Dog'),petSpecies);
      const breed=f('breed','Breed / type');
      const updateBreed=()=>{breed.parentElement.querySelector('label').textContent=species.value==='Reptile'?'Reptile type (e.g. bearded dragon)':'Breed / mix';};
      species.addEventListener('change',updateBreed);updateBreed();f('sex','Sex','select',d.sex||'Unknown',['Unknown','Female','Male']);
      f('entry_date','Birth date (if known)','date',r?.entry_date||''); f('age_note','Approximate age (if DOB unknown)');f('focus','Current care / training focus');f('vet_date','Next vet date','date');f('vet_time','Vet appointment time (Central Time, optional)','time');
    }else if(kind==='litter'){
      f('entry_date','Birth date (leave blank if not born)','date',r?.entry_date||'');f('due_date','Expected due date (if known)','date');f('count','Puppies / kittens expected or born','number',d.count??'');f('sire','Sire / breed notes');f('status','Litter status','select',d.status||'Born',['Planned','Pregnant','Born','Weaning','Complete']);
    }else if(kind==='puppy'){
      f('name','Name (optional)');f('sex','Sex (mark preliminary when uncertain)','select',d.sex||'Unknown',['Unknown','Female (preliminary)','Male (preliminary)','Female','Male']);f('markings','Collar / coat markings');const placement=f('placement','Placement','select',d.placement||'Undecided',['Undecided','Keep','Available','Reserved','Rehomed','Deceased']);f('adopter','Family / adopter (private)');f('vet_clearance','Vet clearance','select',d.vet_clearance||'Pending',['Pending','Cleared','Not cleared']);f('eating','Independent eating','select',d.eating||'Not checked',['Not checked','Not yet','Yes']);f('go_home','Actual / planned go-home date','date');
      const passingDate=f('deceased_date','Date of passing','date',d.deceased_date||'');passingDate.max=today();
      const passingNotes=f('deceased_notes','Passing notes / cause (optional)','textarea');
      const hint=make('p','The puppy will remain in history, with photos and care logs. Individual care reminders will no longer be shown.',$('fvFamilyFields'));hint.className='muted';
      const togglePassing=()=>{const deceased=placement.value==='Deceased';passingDate.parentElement.hidden=passingNotes.parentElement.hidden=hint.hidden=!deceased;passingDate.required=deceased&&!isDeceased(r);passingDate.disabled=!deceased;passingNotes.disabled=!deceased;};
      placement.addEventListener('change',()=>{if(placement.value==='Deceased'&&!passingDate.value&&!isDeceased(r))passingDate.value=today();togglePassing();});togglePassing();
    }else{
      const type=f('event_type','Entry type','select',d.event_type||'Weight',['Weight','Vet visit','Medication','Vaccination','Deworming','Milestone','Observation','Training']);
      f('entry_date','Date','date',r?.entry_date||today(),[],true);f('event_time','Time (Central Time, optional)','time');
      const grams=f('weight_value','Measured weight','number',d.weight_value??d.weight_g??'');
      const unit=f('weight_unit','Weight unit','select',d.weight_unit||'g',[['g','Grams (g)'],['oz','Ounces (oz)'],['lb','Pounds (lb)'],['kg','Kilograms (kg)']]);
      const nursing=f('nursing','Nursing','select',d.nursing||'Not checked',['Not checked','Nursing','Not nursing','Not applicable']);
      function toggleWeight(){const visible=type.value==='Weight';grams.parentElement.hidden=!visible;unit.parentElement.hidden=!visible;nursing.parentElement.hidden=!visible;grams.required=visible;grams.disabled=!visible;unit.disabled=!visible;nursing.disabled=!visible;}
      type.addEventListener('change',toggleWeight);toggleWeight();
      f('status','Status','select',d.status||'Recorded',['Recorded','Planned','Completed','Canceled','Follow-up needed']);
      f('provider','Provider / clinic (optional)');f('product','Product / treatment recorded (optional)');f('dose_recorded','Dose as actually given or prescribed (optional)');
      f('follow_up','Follow-up / action');f('next_due_date','Next due / follow-up date (if known)','date');f('next_due_time','Follow-up time (Central Time, optional)','time');f('due_status','Follow-up status','select',d.due_status||'Pending',['Pending','Done']);
    }
    f('notes','Notes','textarea');
    $('fvFamilyForm').hidden=false;$('fvFamilyForm').scrollIntoView({block:'start',behavior:'smooth'});
  }
  async function reload(s,token) {
    const all=[];for(let start=0;;start+=500){
      const {data,error}=await s.api.from(table).select('*').eq('user_id',s.uid).order('created_at',{ascending:true}).order('id',{ascending:true}).range(start,start+499);
      if(error)throw error;all.push(...(data||[]));if((data||[]).length<500)break;
    }
    const media=[];let available=true;
    try{for(let start=0;;start+=500){const {data,error}=await s.api.from(photoTable).select('*').eq('user_id',s.uid).order('created_at',{ascending:false}).order('id',{ascending:true}).range(start,start+499);if(error)throw error;media.push(...(data||[]));if((data||[]).length<500)break;}}catch(e){available=false;}
    if(!same(s,token))return false;records=all;photos=available?media:[];photosReady=available;loaded=true;return true;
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
    return p&&(!p.archived_at||p.id===editRecord?.parent_id)&&((kind==='litter'&&p.kind==='pet'&&(!isReptile(p)||p.id===editRecord?.parent_id))||(kind==='puppy'&&p.kind==='litter')||(kind==='event'&&['pet','puppy','litter'].includes(p.kind)))?p:null;
  }
  async function save(e) {
    e.preventDefault();if(busy||!formKind)return;
    const kind=formKind, old=editRecord;
    const fd=new FormData($('fvFamilyForm'));const values=Object.fromEntries(fd.entries());
    if(kind==='mortality'){
      const lit=byId(old?.parent_id),date=values.deceased_date,notes=String(values.deceased_notes||'').trim();
      if(!old||!lit||old.archived_at||isDeceased(old)||!validDate(date)||date>today()||(lit.entry_date&&date<lit.entry_date)){
        notice('Choose a valid passing date between the litter birth date and today.',true);return;
      }
      if(!window.confirm('Mark '+nice(old)+' as deceased? The puppy’s record and history will be preserved.'))return;
      await transact(async s=>{
        let q=s.api.from(table).update({detail:{...old.detail,placement:'Deceased',deceased_date:date,deceased_notes:notes},updated_at:new Date().toISOString()}).eq('id',old.id).eq('user_id',s.uid).eq('kind','puppy');
        if(old.updated_at)q=q.eq('updated_at',old.updated_at);
        const {data,error}=await q.select('id').single();if(error||!data)throw error||Error('No saved record');
      },'Puppy saved in litter history. Active count and care reminders updated.',()=>{clearForm();view='litters';activeLitter=lit.id;});
      return;
    }
    const label=String(values.label||'').trim();
    if(!label){notice('Enter a name or ID.',true);return;}
    const parent=kind==='pet'?null:currentParent(kind,values.parent_id);
    if(kind!=='pet'&&!parent){notice('Select a valid linked record.',true);return;}
    const date=values.entry_date||null;delete values.label;delete values.parent_id;delete values.entry_date;
    for(const k of Object.keys(values))if(typeof values[k]==='string')values[k]=values[k].trim();
    if(kind==='litter'&&values.count!=='')values.count=Number(values.count);
    if(kind==='event'&&values.event_type==='Weight'){
      const measured=Number(values.weight_value),factors={g:1,oz:28.349523125,lb:453.59237,kg:1000},factor=factors[values.weight_unit];const grams=Math.round(measured*factor*10)/10;
      if(!Number.isFinite(grams)||grams<=0||grams>200000){notice('Enter a valid actual measured weight and unit.',true);return;}values.weight_g=grams;values.weight_value=measured;
    }else if(kind==='event'){delete values.weight_g;delete values.weight_value;delete values.weight_unit;delete values.nursing;}
    if(kind==='puppy'&&values.placement==='Rehomed'){
      const min=plusDays(parent.entry_date,56);
      if(!values.go_home||!min||values.go_home<min||values.go_home>today()||values.vet_clearance!=='Cleared'||values.eating!=='Yes'){
        notice('To mark a puppy rehomed, confirm its birth date, actual go-home date at or after eight weeks and no later than today, vet clearance and independent eating.',true);return;
      }
    }
    if(kind==='puppy'){
      if(values.placement==='Deceased'){
        if((!isDeceased(old)&&!values.deceased_date)||(values.deceased_date&&(!validDate(values.deceased_date)||values.deceased_date>today()||(parent.entry_date&&values.deceased_date<parent.entry_date)))){
          notice('Choose a valid passing date between the litter birth date and today.',true);return;
        }
        if(!isDeceased(old)&&!window.confirm('Mark '+label+' as deceased? The puppy will stay in litter history but leave the active count and individual reminders.'))return;
      }else{
        if(isDeceased(old)&&!window.confirm('Change the deceased status for '+label+'? This is for correcting the record and may reactivate reminders.'))return;
        values.deceased_date='';values.deceased_notes='';
      }
    }
    if(kind==='event'&&old?.detail?.review_day&&values.event_type==='Milestone')values.review_day=old.detail.review_day;
    const row={kind,parent_id:parent?.id||null,parent_kind:parent?.kind||null,label,entry_date:kind==='puppy'?old?.entry_date||null:date,detail:kind==='puppy'?{...old?.detail,...values}:values,updated_at:new Date().toISOString()};
    await transact(async s=>{
      const query=old?s.api.from(table).update(row).eq('id',old.id).eq('user_id',s.uid):s.api.from(table).insert({...row,user_id:s.uid});
      const {data,error}=await query.select('id').single();if(error||!data)throw error||Error('No saved record');
    },kind==='puppy'&&values.placement==='Deceased'?'Puppy saved in litter history. Active count and care reminders updated.':old?'Record updated.':'Record saved.',()=>{clearForm();if(kind==='puppy'){view='litters';activeLitter=parent.id;}else if(kind==='event'){view='logs';logSubject=parent.id;logType='All';}else if(kind==='litter'){view='litters';activeLitter='';}else view=values.species==='Reptile'?'reptiles':'pets';});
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
      const blob=new Blob([JSON.stringify({format:'flockvault-family-v1',exported_at:new Date().toISOString(),records,photos,photo_metadata_loaded:photosReady,photo_files_included:false},null,2)],{type:'application/json'});
      const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='FlockVault-Private-Family-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      lock(false);render();notice('Private records export downloaded. Photo metadata is listed; download actual photo files individually from Photos. Store both securely.');
    }catch(e){if(same(s,token)){lock(false);notice('Could not export. Please try again.',true);}}
  }
  const exportNote=[...panel.querySelectorAll('p')].find(x=>x.textContent.includes('Private records are exported separately'));
  if(exportNote)exportNote.textContent='Private records and photo metadata export separately from the farm backup. Actual photo files can be downloaded from Photos. Care reminders use only dates and optional Central Time values you enter.';
  $('fvFamilyForm').addEventListener('submit',save);$('fvFamilyCancel').onclick=clearForm;
  $('fvFamilyRefresh').onclick=refresh;$('fvFamilyExport').onclick=exportPrivate;
  $('fvFamilySearch').addEventListener('input',render);$('fvFamilyArchived').addEventListener('change',render);
  window.fvFamilyRefresh=()=>{sync();refresh();};
  window.fv612FamilyFocus=async id=>{const s=sync();if(!s)return;for(let i=0;busy&&i<40&&session()?.key===s.key;i++)await new Promise(resolve=>setTimeout(resolve,150));if(!loaded&&!busy)await refresh();if(session()?.key!==s.key||busy||!panel.getClientRects().length)return;const r=byId(id);if(!r||r.archived_at)return;$('fvFamilyArchived').checked=false;if(r.kind==='pet')changeView(isReptile(r)?'reptiles':'pets');else if(r.kind==='puppy')changeView('litters',r.parent_id);else if(r.kind==='litter')changeView('litters');else changeView('logs');const hit=[...panel.querySelectorAll('[data-fv612-record]')].find(e=>e.dataset.fv612Record===String(id));if(hit){let parent=hit.parentElement;while(parent&&parent!==panel){if(parent.tagName==='DETAILS')parent.open=true;parent=parent.parentElement;}hit.classList.add('fv612-focus');hit.tabIndex=-1;hit.focus({preventScroll:true});hit.scrollIntoView({block:'center'});setTimeout(()=>hit.classList.remove('fv612-focus'),2500);}};
  setInterval(sync,300);sync();
})();

