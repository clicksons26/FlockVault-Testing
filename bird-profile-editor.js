/* Phase 61.4.2 — one verified bird profile editor for both Flock & Pens and Edit Bird Profiles. */
(function(root){
'use strict';
const doc=root.document,$=id=>doc.getElementById(id),panel=$('fvRenameBirdPanel');if(!panel)return;
const list=$('fvRenameList'),status=$('fvRenameStatus'),search=$('fvRenameSearch');
const create=(parent,tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;parent.append(e);return e;};
const nameOf=p=>String(p.name||p.birdName||p.bird_name||'Unnamed bird');
const idOf=r=>String(r.payload.id||r.payload.bird_id||r.payload.birdId||r.id);
const today=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;};
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const equal=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
let birds=[],active=null,loadedScope=null,loadVersion=0;
function scope(){const b=root.__fvBreedingResultsBridge?.();return b?.manager===true&&b.api&&b.ctx?.farm_id&&b.me?.id?{api:b.api,farm:String(b.ctx.farm_id),uid:String(b.me.id)}:null;}
const same=(a,b)=>!!a&&!!b&&a.api===b.api&&a.farm===b.farm&&a.uid===b.uid;
const current=s=>same(scope(),s);
function say(message){status.textContent=message;const other=$('fv6142BirdEditStatus');if(other)other.textContent=message;}
async function verify(s,guard=()=>true){if(!s||!current(s)||!guard())throw Error('Owner or manager access required.');const q=await s.api.auth.getUser();if(q.error||q.data?.user?.id!==s.uid||!current(s)||!guard())throw Error('Account or farm changed. Reopen the editor.');}
const validRow=(r,s,type)=>r?.farm_id===s.farm&&r.record_type===type&&typeof r.id==='string'&&r.payload&&typeof r.payload==='object'&&!Array.isArray(r.payload);
function render(){list.replaceChildren();if(!current(loadedScope))return;const term=search.value.trim().toLowerCase();let count=0;for(const r of birds){if(term&&!((nameOf(r.payload)+' '+idOf(r)).toLowerCase().includes(term)))continue;count++;const div=create(list,'div');div.style.cssText='padding:10px 3px;border-bottom:1px solid #aaa';const title=create(div,'strong',nameOf(r.payload));title.title='Bird ID: '+idOf(r);create(title,'small',' · '+(r.payload.breed||r.payload.type||'Bird'));const b=create(div,'button','✏️ Edit profile');b.type='button';b.style.marginLeft='12px';b.onclick=()=>open(r.id);}status.textContent=count+' saved bird(s) shown.';}
async function load(){const s=scope(),v=++loadVersion,guard=()=>v===loadVersion&&current(s);birds=[];loadedScope=null;list.replaceChildren();status.textContent='Loading saved birds…';try{await verify(s,guard);const all=[];for(let offset=0;offset<20000;offset+=500){const q=await s.api.from('farm_records').select('id,farm_id,record_type,payload').eq('farm_id',s.farm).eq('record_type','bird').order('id').range(offset,offset+499);if(q.error||!guard()||!Array.isArray(q.data)||q.data.some(r=>!validRow(r,s,'bird')))throw Error('Could not verify saved birds.');all.push(...q.data);if(q.data.length<500){await verify(s,guard);birds=all.filter(r=>!r.payload._fv_trashed_at);loadedScope=s;render();return;}}throw Error('Too many birds to load safely. Use Flock & Pens.');}catch(e){if(v===loadVersion)status.textContent=e.message;}}
function close(d){if(active?.dialog===d)active=null;d.close();d.remove();}
function sync(){const s=scope();if(loadedScope&&!same(loadedScope,s)){loadedScope=null;birds=[];loadVersion++;list.replaceChildren();status.textContent='Sign in and load your farm.';}if(active&&!same(active.scope,s)){const d=active.dialog;close(d);say('Account changed. Reopen the bird editor.');}}
async function open(id){
 const s=scope();if(!s||typeof id!=='string'||!id){say('Sign in as a farm owner / manager to edit birds.');return;}
 sync();if(active)return;
 const dialog=create(doc.body,'dialog');dialog.id='fv6142BirdEditor';dialog.style.cssText='width:480px;max-width:calc(100vw - 28px);max-height:88vh;overflow:auto;box-sizing:border-box;padding:16px';
 const heading=create(dialog,'h3','Edit bird profile'),msg=create(dialog,'p','Loading saved bird…');msg.setAttribute('role','status');
 const cancel=create(dialog,'button','Cancel');cancel.type='button';cancel.onclick=()=>close(dialog);
 active={dialog,scope:s,saving:false};const guard=()=>active?.dialog===dialog&&current(s);
 dialog.addEventListener('cancel',e=>{e.preventDefault();if(!active?.saving)close(dialog);});
 dialog.addEventListener('close',()=>{if(active?.dialog===dialog)active=null;dialog.remove();});
 dialog.showModal();
 try{
  await verify(s,guard);
  const [q,pens]=await Promise.all([
   s.api.from('farm_records').select('id,farm_id,record_type,payload').eq('farm_id',s.farm).eq('record_type','bird').eq('id',id).single(),
   s.api.from('farm_records').select('id,farm_id,record_type,payload').eq('farm_id',s.farm).eq('record_type','pen').order('id').limit(1000)
  ]);
  await verify(s,guard);
  if(q.error||!validRow(q.data,s,'bird')||q.data.id!==id||q.data.payload._fv_trashed_at)throw Error('That saved bird is no longer available. Refresh and retry.');
  if(pens.error||!Array.isArray(pens.data)||pens.data.length>=1000||pens.data.some(p=>!validRow(p,s,'pen')))throw Error('Could not verify housing. Refresh and retry.');
  const r=q.data,old=r.payload;dialog.replaceChildren();create(dialog,'h3','Edit bird · '+nameOf(old));create(dialog,'p','Bird ID: '+idOf(r)+' · ID, lineage and inventory status are protected.').className='muted';
  const form=create(dialog,'form'),fields={};
  function field(key,label,value,options,type='text',max=120){const l=create(form,'label',label);l.style.cssText='display:block;margin:8px 0';const e=create(l,options?'select':key==='notes'?'textarea':'input');e.name=key;e.style.cssText='display:block;width:100%;box-sizing:border-box';if(options){for(const [v,t] of options.concat(options.some(x=>x[0]===value)?[]:[[value,value+' (saved)']])){const o=create(e,'option',t);o.value=v;}}else if(key!=='notes')e.type=type;if(!options)e.maxLength=max;e.value=value;fields[key]=e;return e;}
  field('name','Bird name',String(old.name||old.birdName||old.bird_name||''),null,'text',100);
  field('breed','Breed',String(old.breed||''));
  field('type','Type / species',String(old.type||old.species||''),[['','Not recorded'],['Chicken','Chicken'],['Duck','Duck'],['Goose','Goose'],['Turkey','Turkey'],['Other','Other']]);
  field('sex','Sex',String(old.sex||''),[['','Not recorded'],['Hen/Female','Hen/Female'],['Roo/Male','Roo/Male'],['Unknown','Unknown']]);
  field('hatch_date','Hatch date',String(old.hatch_date||old.hatchDate||''),null,'date').max=today();
  field('bloodline','Bloodline',String(old.bloodline||''));
  const savedPen=String(old.pen||old.pen_id||old.penId||old.pen_name||''),available=pens.data.filter(p=>!p.payload._fv_trashed_at);
  const options=[['','Unassigned'],...available.map(p=>[String(p.payload.id||p.id),String(p.payload.name||p.payload.pen_name||p.id)])];
  field('pen','Assigned pen',savedPen,options);
  // Inactive or sold birds retain their saved historical housing.
  const state=String(old.status||old.bird_status||'active').toLowerCase();
  if(['sold','deceased','rehomed','transferred','inactive','archived'].includes(state)||old.sold===true||old.fv_trade_out_id)fields.pen.disabled=true;
  field('notes','Notes',String(old.notes||''),null,'text',500);
  const notice=create(form,'p','');notice.setAttribute('role','status');const save=create(form,'button','Save changes');save.type='submit';const cancel2=create(form,'button','Cancel');cancel2.type='button';cancel2.onclick=()=>close(dialog);
  const initial=Object.fromEntries(Object.entries(fields).map(([k,e])=>[k,e.value]));
  form.onsubmit=async e=>{
   e.preventDefault();if(!guard()||active.saving)return;active.saving=true;save.disabled=true;cancel2.disabled=true;
   try{
    const changed=Object.entries(fields).filter(([k,e])=>!e.disabled&&e.value!==initial[k]);if(!changed.length){close(dialog);return;}
    const patch={...old};
    for(const [k,e] of changed){const value=e.value.trim();if(k==='name'&&(!value||value.length>100))throw Error('Enter a bird name.');
     if(k==='hatch_date'&&value&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'1900-01-01'||value>today()||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value))throw Error('Enter a valid hatch date, not in the future.');
     if(k==='pen'&&value&&!available.some(p=>String(p.payload.id||p.id)===value))throw Error('Select saved housing.');
     if(k==='pen'&&value&&available.filter(p=>String(p.payload.id||p.id)===value).length!==1)throw Error('Housing name/ID is ambiguous. Select a unique saved pen.');
     patch[k]=value||(['pen','hatch_date'].includes(k)?null:'');
     const aliases=k==='name'?['birdName','bird_name']:k==='type'?['species']:k==='hatch_date'?['hatchDate']:k==='pen'?['pen_id','penId','pen_name']:[];
     for(const a of aliases)if(Object.hasOwn(old,a))patch[a]=a==='pen_name'&&value?options.find(x=>x[0]===value)?.[1]||value:patch[k];
    }
    notice.textContent='Verifying and saving…';await verify(s,guard);
    // Recheck chosen housing on the server before moving a bird, then compare-and-swap the complete bird payload.
    if(changed.some(([k])=>k==='pen')&&patch.pen){const chosen=available.find(p=>String(p.payload.id||p.id)===patch.pen);const checked=await s.api.from('farm_records').select('id,farm_id,record_type,payload').eq('farm_id',s.farm).eq('record_type','pen').eq('id',chosen.id).single();if(checked.error||!validRow(checked.data,s,'pen')||checked.data.id!==chosen.id||checked.data.payload._fv_trashed_at||!equal(checked.data.payload,chosen.payload))throw Error('Housing changed. Cancel and reopen the editor.');await verify(s,guard);}
    const previous={...old};delete previous._fv_451_history;const now=new Date().toISOString();patch._fv_451_history=[...(Array.isArray(old._fv_451_history)?old._fv_451_history.slice(-14):[]),{at:now,action:'edit bird profile',previous}];patch._fv_451_modified_at=now;patch._fv_451_modified_by=s.uid;patch._fv_profile_edited_at=now;patch._fv_profile_edited_by=s.uid;
    const result=await s.api.from('farm_records').update({payload:patch}).eq('farm_id',s.farm).eq('record_type','bird').eq('id',id).eq('payload',JSON.stringify(old)).select('id,farm_id,record_type,payload').single();
    if(result.error||!validRow(result.data,s,'bird')||result.data.id!==id||!equal(result.data.payload,patch))throw Error('Saved profile changes could not be verified. Cancel and reopen before retrying.');
    if(!guard())return;
    if(current(loadedScope)){birds=birds.map(b=>b.id===id?result.data:b);render();}
    close(dialog);say('Saved and verified: '+nameOf(patch)+'. Updating flock and dashboard…');
    try{if(typeof root.__fvRefreshBirdViews!=='function')throw Error('Refresh unavailable');await root.__fvRefreshBirdViews({preservePage:true});if(current(s))say('✅ Saved and verified: '+nameOf(patch)+'. Flock and dashboard updated.');}
    catch(err){if(current(s))say('✅ Saved: '+nameOf(patch)+'. Some views could not refresh ('+err.message+'). Use Refresh galleries.');}
   }catch(err){if(guard()){notice.textContent=err.message||'Save failed.';active.saving=false;save.disabled=false;cancel2.disabled=false;}}
  };
 }catch(err){if(guard())msg.textContent=err.message||'Could not open this bird. Refresh and retry.';}
}
$('fvRenameLoad').addEventListener('click',load);search.addEventListener('input',render);
root.fv6142OpenBirdEditor=open;root.fv6142EditorSync=sync;
root.setInterval?.(sync,250);sync();
})(window);
