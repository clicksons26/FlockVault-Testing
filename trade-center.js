'use strict';
(()=> {
 const categories=['bird','eggs','equipment','supplies','other'];
 const labels={bird:'Birds',eggs:'Eggs',equipment:'Equipment',supplies:'Supplies',other:'Other'};
 const species=['Chicken','Duck','Goose','Turkey','Other'],sexes=['Hen/Female','Roo/Male','Unknown'];
 const flag=v=>v===true||v===1||v==='1'||String(v).toLowerCase()==='true';
 const trade=p=>p?.transaction_kind==='trade';
 const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v&&v>='1900-01-01'&&v<='2099-12-31';
 const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(n||0)/100);
 function cents(v){const m=/^(\d+)(?:\.(\d{1,2}))?$/.exec(String(v).trim());if(!m)throw Error('Enter actual cash amounts with at most two decimals.');const n=Number(m[1])*100+Number((m[2]||'').padEnd(2,'0'));if(!Number.isSafeInteger(n)||n<0||n>999999999999)throw Error('Cash amount is outside supported range.');return n}
 function lines(rows){if(!Array.isArray(rows)||!rows.length||rows.length>20)throw Error('Add 1–20 items to each side of the trade.');return rows.map(r=>{const q=Number(r.quantity),d=String(r.description||'').trim();if(!categories.includes(r.category)||!d||d.length>160||!Number.isSafeInteger(q)||q<1||q>100000)throw Error('Every item needs an actual description, category and whole quantity.');return {category:r.category,description:d,quantity:q}})}
 function eligibleBird(r){const p=r.payload||{},s=String(p.status||p.bird_status||'active').trim().toLowerCase();return !p._fv_trashed_at&&!p.fv_trade_out_id&&!flag(p.sold)&&String(p.bird_status||'').toLowerCase()!=='sold'&&['','active','available','in flock','in_flock'].includes(s)}
 function eligibleSale(r){const p=r.payload||{};return !trade(p)&&p.sales_vault===true&&p.is_test===false&&!flag(p.voided)&&!flag(p.is_voided)&&!p._fv_trashed_at&&!p.fv_reservation_id&&['single','group','eggs','other'].includes(p.sale_type)&&validDate(p.sale_date)}
 function canVoid(p){return trade(p)&&!flag(p.voided)&&!p.trade_converted&&!p.bird_record_ids?.length&&!p.incoming_bird_ids?.length}
 function totals(rows){let count=0,incoming=0,outgoing=0;for(const r of rows){const p=r.payload;if(!trade(p)||flag(p.voided)||p._fv_trashed_at)continue;count++;incoming+=Number(p.amount_cents)||0;outgoing+=Number(p.trade_cash_out_cents)||0}return {count,incoming,outgoing}}
 function validate(v,converted){
  const cash_in_cents=cents(v.cashIn),cash_out_cents=cents(v.cashOut);
  if(cash_in_cents&&cash_out_cents)throw Error('Enter only one cash direction, received or paid.');
  if(!validDate(v.date))throw Error('Choose a valid trade date.');
  const partner=String(v.partner||'').trim(),notes=String(v.notes||'').trim();if(partner.length>120||notes.length>1000)throw Error('Partner or notes are too long.');
  const incoming=lines(v.incoming),outgoing=converted?[]:lines(v.outgoing),outgoing_ids=converted?[]:v.outgoingIds||[],register_incoming=converted?[]:(v.registrations||[]).map(r=>{const x={tag:String(r.tag||'').trim(),name:String(r.name||'').trim(),breed:String(r.breed||'').trim(),species:r.species,sex:r.sex};if(!x.tag||x.tag.length>70||x.name.length>120||!x.breed||x.breed.length>100||!species.includes(x.species)||!sexes.includes(x.sex))throw Error('Each incoming registered bird needs a unique tag, breed, species and sex.');return x});
  const n=(rs)=>rs.filter(x=>x.category==='bird').reduce((a,r)=>a+r.quantity,0);
  if(outgoing_ids.length>Math.min(n(outgoing),500)||new Set(outgoing_ids).size!==outgoing_ids.length)throw Error('Registered outgoing selection exceeds outgoing bird quantity.');
  if(register_incoming.length>Math.min(n(incoming),50)||new Set(register_incoming.map(r=>r.tag.toLowerCase())).size!==register_incoming.length)throw Error('Incoming registrations exceed received bird quantity or duplicate a tag.');
  return {date:v.date,partner,notes,outgoing,incoming,outgoing_ids,register_incoming,cash_in_cents,cash_out_cents,...(converted?{expected_updated_at:converted.updated_at}:{})};
 }
 function init(getContext,afterChange){
  const $=id=>document.getElementById(id),root=$('fv543Trades');if(!root)return null;
  let identity='',apiRef=null,rows=[],birds=[],ready=false,busy=false,epoch=0,pending=null;
  const context=()=>getContext(),sig=b=>b?.manager===true&&b?.ctx?.farm_id&&b?.me?.id&&b?.api?b.ctx.farm_id+':'+b.me.id:'',current=b=>sig(b)===identity&&!!identity&&b.api===apiRef&&context()?.api===apiRef&&sig(context())===identity;
  const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
  const say=(msg,err=false)=>{const e=$('fv543Status');e.textContent=msg;e.classList.toggle('fv543-error',err)};
  const localDay=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
  function field(label,element,key){const w=el('label',label);element.dataset.key=key;w.append(element);return w}
  function opt(values,display){const s=el('select');for(const v of values){const o=el('option',display?display(v):v);o.value=v;s.append(o)}return s}
  function input(max,value='',type='text'){const i=el('input');i.type=type;i.maxLength=max;i.value=value;return i}
  function removeButton(row){const b=el('button','Remove');b.type='button';b.className='secondary';b.onclick=()=>row.remove();return b}
  function addLine(side){
   const out=$(side);if(out.children.length>=20)return;
   const row=el('div');row.className='fv543-line fv543-grid';
   const q=input(6,'1','number');q.min='1';q.max='100000';q.step='1';q.required=true;
   const d=input(160);d.required=true;
   row.append(field('Category',opt(categories,k=>labels[k]),'category'),field('Quantity',q,'quantity'),field('Item description',d,'description'),removeButton(row));out.append(row);
  }
  function addRegistration(){
   const out=$('fv543Registrations');if(out.children.length>=50)return;
   const row=el('div');row.className='fv543-line fv543-grid';const t=input(70),b=input(100);t.required=b.required=true;
   const sx=opt(sexes);sx.value='Unknown';
   row.append(field('Bird tag / ID',t,'tag'),field('Name (optional)',input(120),'name'),field('Breed',b,'breed'),field('Species',opt(species),'species'),field('Sex',sx,'sex'),removeButton(row));out.append(row);
  }
  function readRows(id){return [...$(id).children].map(row=>Object.fromEntries([...row.querySelectorAll('[data-key]')].map(e=>[e.dataset.key,e.value])))}
  function conversion(){return rows.find(r=>r.id===$('fv543Convert').value&&eligibleSale(r))}
  function renderConversion(){
   const r=conversion(),on=!!r;
   $('fv543FormTitle').textContent=on?'Convert an existing sale to a trade':'Record a completed trade';
   for(const id of ['fv543OutgoingSection','fv543RegistrationSection'])$(id).hidden=on;
   for(const id of ['fv543ConversionNotice','fv543ConvertedOutgoing'])$(id).hidden=!on;
   for(const id of ['fv543OutgoingSection','fv543RegistrationSection'])for(const e of $(id).querySelectorAll('input,select,button'))e.disabled=on||busy;
   $('fv543Date').disabled=on||busy;
   if(on){$('fv543Date').value=r.payload.sale_date;$('fv543ConvertedOutgoing').textContent='Originally recorded: '+r.payload.quantity+' × '+r.payload.description+' · '+money(r.payload.amount_cents)+' (original cash amount; enter actual cash below).'}
  }
  function reset(){
   pending=null;$('fv543Form').reset();$('fv543Date').value=localDay();$('fv543CashIn').value=$('fv543CashOut').value='0';
   $('fv543Outgoing').replaceChildren();$('fv543Incoming').replaceChildren();$('fv543Registrations').replaceChildren();addLine('fv543Outgoing');addLine('fv543Incoming');
   for(const e of $('fv543Birds').querySelectorAll('input'))e.checked=false;
   $('fv543Convert').value='';renderConversion();
  }
  function controls(){
   $('fv543Save').disabled=busy||!ready;$('fv543Clear').disabled=busy;$('fv543Refresh').disabled=busy;
   for(const e of $('fv543Form').querySelectorAll('input,select,button,textarea'))if(e.id!=='fv543Save'&&e.id!=='fv543Clear')e.disabled=busy;
   renderConversion();
  }
  const itemText=items=>(items||[]).map(x=>x.quantity+' × '+x.description).join('; ');
  function renderHistory(){
   const t=rows.filter(r=>trade(r.payload)),a=totals(t);$('fv543Count').textContent=ready?String(a.count):'—';$('fv543In').textContent=ready?money(a.incoming):'—';$('fv543Out').textContent=ready?money(a.outgoing):'—';
   const list=$('fv543History');list.replaceChildren();const search=$('fv543Search').value.trim().toLowerCase();
   const display=t.filter(r=>!search||[r.payload.sale_date,r.payload.trade_partner,itemText(r.payload.trade_outgoing),itemText(r.payload.trade_incoming)].join(' ').toLowerCase().includes(search));
   if(!display.length)list.append(el('p',ready?'No matching trades.':'Trade records are not loaded.'));
   for(const r of display){let p=r.payload;const card=el('div');card.className='fv543-line';
    card.append(el('strong',p.sale_date+(p.trade_partner?' · '+p.trade_partner:'')+(flag(p.voided)?' · VOIDED':'')),el('p','Gave: '+itemText(p.trade_outgoing)),el('p','Received: '+itemText(p.trade_incoming)),el('p','Cash received '+money(p.amount_cents)+' · Cash paid '+money(p.trade_cash_out_cents)));
    if(p.trade_converted)card.append(el('p','Converted historical sale — original inventory unchanged.'));
    if(p.bird_record_ids?.length||p.incoming_bird_ids?.length)card.append(el('p',(p.bird_record_ids?.length||0)+' outgoing registered · '+(p.incoming_bird_ids?.length||0)+' incoming registered'));
    if(p.notes)card.append(el('p',p.notes));if(canVoid(p)){const b=el('button','Void ledger-only trade');b.type='button';b.className='secondary';b.disabled=busy;b.onclick=()=>doVoid(r);card.append(b)}list.append(card)
   }
  }
  function renderOptions(){
   const old=$('fv543Convert').value,sel=$('fv543Convert');sel.replaceChildren();const first=el('option','New trade');first.value='';sel.append(first);
   for(const r of rows.filter(eligibleSale)){const o=el('option',r.payload.sale_date+' · '+r.payload.description+' · '+money(r.payload.amount_cents));o.value=r.id;sel.append(o)}
   sel.value=rows.some(r=>r.id===old&&eligibleSale(r))?old:'';
   const selected=new Set([...$('fv543Birds').querySelectorAll('input:checked')].map(e=>e.value)),list=$('fv543Birds');list.replaceChildren();
   if(!birds.length)list.append(el('p','No eligible registered birds.'));
   for(const r of birds){const p=r.payload||{},w=el('label'),i=el('input');i.type='checkbox';i.value=r.id;i.checked=selected.has(r.id);w.append(i,document.createTextNode([p.name||'Unnamed bird',p.id||p.bird_id||p.bird_tag||'',p.breed||''].filter(Boolean).join(' · ')));list.append(w)}
   renderConversion();
  }
  async function page(b,type){const out=[];for(let offset=0;offset<=10000;offset+=500){
   const {data,error}=await b.api.from('farm_records').select('id,payload,updated_at,created_at').eq('farm_id',b.ctx.farm_id).eq('record_type',type).order('id',{ascending:true}).range(offset,offset+499);
   if(error)throw error;if(!current(b))throw Error('Farm session changed.');if(!Array.isArray(data))throw Error('Unexpected farm response.');out.push(...data);if(out.length>10000)throw Error('Trade record limit reached.');if(data.length<500)return out
  }throw Error('Trade record limit reached.')}
  async function refresh(){const b=context();if(!current(b))return;const g=++epoch;ready=false;controls();say('Loading trades and active birds…');try{
   const [s,bs]=await Promise.all([page(b,'sale'),page(b,'bird')]);if(!current(b)||g!==epoch)return;
   rows=s.sort((a,c)=>String(c.payload?.sale_date||c.created_at).localeCompare(String(a.payload?.sale_date||a.created_at)));birds=bs.filter(eligibleBird);ready=true;
   if(pending&&rows.some(r=>r.id===pending.id&&trade(r.payload))){reset();say('Trade saved and verified in history.')}else say('Trade history up to date.');
   renderOptions();renderHistory();
  }catch(e){if(current(b)&&g===epoch){rows=[];birds=[];say('Could not load trade history: '+e.message,true);renderOptions();renderHistory()}}finally{if(current(b)&&g===epoch)controls()}}
  function sync(){const b=context(),next=sig(b);if(next===identity&&b?.api===apiRef){root.hidden=!identity;return}
   ++epoch;identity=next;apiRef=b?.api||null;busy=false;ready=false;rows=[];birds=[];reset();renderOptions();renderHistory();controls();root.hidden=!next;say('Sign in to load trades.');if(next)void refresh();
  }
  async function verifiedRPC(b,action,id,data){
    const user=await b.api.auth.getUser();if(user.error||user.data?.user?.id!==b.me.id||!current(b))throw Error('Farm session changed; sign in again.');
    const r=await b.api.rpc('fv543_trade_action',{p_farm:b.ctx.farm_id,p_action:action,p_trade:id,p_data:data});if(r.error)throw Object.assign(Error(r.error.message||'Trade request failed.'),{code:r.error.code});if(!r.data||r.data.id!==id)throw Error('Trade save not confirmed. Refresh history before retrying.');return r.data;
  }
  async function save(e){e.preventDefault();const b=context();if(!current(b)||busy||!ready)return;
   try{
    const c=conversion(),v=validate({date:$('fv543Date').value,partner:$('fv543Partner').value,notes:$('fv543Notes').value,cashIn:$('fv543CashIn').value,cashOut:$('fv543CashOut').value,outgoing:readRows('fv543Outgoing'),incoming:readRows('fv543Incoming'),outgoingIds:[...$('fv543Birds').querySelectorAll('input:checked')].map(e=>e.value),registrations:readRows('fv543Registrations')},c);
    const action=c?'convert':'create',signature=JSON.stringify([action,c?.id||null,v]);
    if(pending&&pending.signature!==signature)throw Error('An earlier request was not confirmed. Refresh history and retry the same details before changing the form.');
    if(!pending&&!window.confirm(c?'Convert this actual sale to a trade without changing any existing bird inventory?':'Save this completed real trade and its selected bird movements?'))return;
    if(!pending)pending={id:c?.id||crypto.randomUUID(),signature};
    const request=pending;busy=true;controls();say('Saving trade securely…');
    await verifiedRPC(b,action,request.id,v);if(!current(b))return;pending=null;reset();
    try{await afterChange?.(b)}catch(e){if(current(b))say('Trade saved; refresh the farm to see inventory changes.',true)}
    if(current(b)){await refresh();say('Trade saved and confirmed.');}
   }catch(e){if(current(b)){if(e.code&&/^(P0001|22|23|42501)/.test(e.code))pending=null;say(e.message,true)}}finally{if(current(b)){busy=false;controls();renderHistory()}}
  }
  async function doVoid(r){const b=context();if(!current(b)||busy||!canVoid(r.payload)||!window.confirm('Void this ledger-only trade and its linked cash entry? History will remain.'))return;
   busy=true;controls();try{await verifiedRPC(b,'void',r.id,{});if(current(b)){try{await afterChange?.(b)}catch(_){}await refresh();say('Trade voided; history retained.')}}catch(e){if(current(b))say(e.message,true)}finally{if(current(b)){busy=false;controls();renderHistory()}}}
  $('fv543AddOutgoing').onclick=()=>addLine('fv543Outgoing');$('fv543AddIncoming').onclick=()=>addLine('fv543Incoming');$('fv543AddRegistration').onclick=addRegistration;
  $('fv543Convert').onchange=()=>{const c=conversion();if(c){$('fv543Partner').value=c.payload.buyer||'';$('fv543Date').value=c.payload.sale_date;$('fv543CashIn').value=$('fv543CashOut').value='0'}else $('fv543Date').value=localDay();renderConversion()};
  $('fv543Search').oninput=renderHistory;$('fv543Refresh').onclick=()=>refresh();$('fv543Clear').onclick=()=>{if(pending){say('Refresh history and retry the unconfirmed request before clearing.',true);return}reset()};$('fv543Form').onsubmit=save;
  reset();controls();sync();return {sync,refresh};
 }
 if(typeof window!=='undefined')window.fvInitTradeCenter=init;
 if(typeof module!=='undefined'&&module.exports)module.exports={validate,lines,cents,validDate,eligibleBird,eligibleSale,canVoid,totals};
})();
