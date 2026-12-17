'use strict';
(function(){
 const TABLES=['farm_records','fv_sales_catalog','fv_sales_customers','fv_sales_reservations','fv_sales_payment_events'];
 const LABELS={farm_records:'Farm records',fv_sales_catalog:'Pricing catalog',fv_sales_customers:'Customers',fv_sales_reservations:'Reservations',fv_sales_payment_events:'Payments / refunds'};
 const MAX_FILE=100*1024*1024, MAX_CENTS=99999999999999;
 const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const integer=(v,min,max)=>((typeof v==='number'||typeof v==='string'&&/^\d+$/.test(v))&&Number.isSafeInteger(Number(v))&&Number(v)>=min&&Number(v)<=max)?Number(v):null;
 const flag=v=>v===true||v==='true';
 const project=v=>typeof v==='string'&&/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(v)?v.toLowerCase():null;
 const timestamp=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
 const mark=v=>typeof v==='string'&&v.length>0;
 const same=(a,b)=>canonical(a)===canonical(b);
 function canonical(v){
  if(v===null||typeof v==='boolean'||typeof v==='string')return JSON.stringify(v);
  if(typeof v==='number'){if(!Number.isFinite(v))throw Error('Non-finite JSON number');return JSON.stringify(v)}
  if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
  if(obj(v))return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
  throw Error('Unsupported JSON value');
 }
 async function digest(v,cryptoProvider=globalThis.crypto){
  if(!cryptoProvider?.subtle)throw Error('Secure checksum support is unavailable. Use an HTTPS browser.');
  const bytes=new TextEncoder().encode(canonical(v));
  if(bytes.length>MAX_FILE)throw Error('Backup exceeds the in-app file safety limit.');
  return Array.from(new Uint8Array(await cryptoProvider.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 }
 function structure(snapshot){
  if(!obj(snapshot)||!uuid(snapshot.farm_id)||!timestamp(snapshot.snapshot_at)||!obj(snapshot.tables))throw Error('Missing or invalid farm snapshot.');
  if(Object.keys(snapshot.tables).sort().join(',')!==[...TABLES].sort().join(','))throw Error('Missing or unrecognized backup tables.');
  const counts={},maps={};
  for(const t of TABLES){
   const rows=snapshot.tables[t];if(!Array.isArray(rows))throw Error('Missing '+LABELS[t]+' list.');
   const map=new Map();
   for(const row of rows){
    if(!obj(row)||!uuid(row.id)||row.farm_id!==snapshot.farm_id||map.has(row.id))throw Error('Invalid, duplicate or cross-farm row in '+LABELS[t]+'.');
    if(t==='farm_records'&&(!mark(row.record_type)||!obj(row.payload)))throw Error('Invalid farm record payload.');
    map.set(row.id,row);
   }
   counts[t]=rows.length;maps[t]=map;
  }
  return {counts,maps};
 }
 function integrity(snapshot,scoped=structure(snapshot)){
  const {maps:m}=scoped,issues=[];
  const add=(code,table,id)=>issues.push({code,table,id});
  const net=new Map(),saleLinks=new Map();
  for(const c of m.fv_sales_catalog.values()){
   if(!mark(c.name)||!['bird','eggs','other'].includes(c.category)||!integer(c.pack_qty,1,100000)||!mark(c.pack_label)||!integer(c.price_cents,1,999999999))add('invalid_catalog_item','fv_sales_catalog',c.id);
  }
  for(const c of m.fv_sales_customers.values())if(!mark(c.name))add('invalid_customer','fv_sales_customers',c.id);
  for(const e of m.fv_sales_payment_events.values()){
   const amount=integer(e.amount_cents,1,MAX_CENTS);
   if(!m.fv_sales_reservations.has(e.reservation_id))add('missing_reservation','fv_sales_payment_events',e.id);
   if(!amount||!['payment','refund'].includes(e.kind)){add('invalid_payment','fv_sales_payment_events',e.id);continue}
   const n=(net.get(e.reservation_id)||0)+(e.kind==='payment'?amount:-amount);
   if(!Number.isSafeInteger(n))add('unsafe_payment_sum','fv_sales_payment_events',e.id);
   net.set(e.reservation_id,n);
  }
  for(const r of m.farm_records.values()){
   const p=r.payload;
   if(p.fv_reservation_id!==undefined){
    if(r.record_type!=='sale'||!m.fv_sales_reservations.has(p.fv_reservation_id))add('missing_or_invalid_reservation_link','farm_records',r.id);
    if(saleLinks.has(p.fv_reservation_id))add('duplicate_linked_sale','farm_records',r.id);
    saleLinks.set(p.fv_reservation_id,r.id);
   }
  }
  for(const o of m.fv_sales_reservations.values()){
   if(!m.fv_sales_customers.has(o.customer_id))add('missing_customer','fv_sales_reservations',o.id);
   const total=integer(o.total_cents,1,MAX_CENTS),paid=net.get(o.id)||0;
   if(!total||!integer(o.quantity,1,100000)||!mark(o.description)||!['bird','eggs','other'].includes(o.category))add('invalid_order_terms','fv_sales_reservations',o.id);
   if(!total||!Number.isSafeInteger(paid)||paid<0||paid>total||o.status==='completed'&&paid!==total||o.status==='cancelled'&&paid!==0)add('invalid_payment_balance','fv_sales_reservations',o.id);
   if(!['reserved','ready','completed','cancelled','voided'].includes(o.status))add('invalid_status','fv_sales_reservations',o.id);
   if(['completed','voided'].includes(o.status)){
    const r=m.farm_records.get(o.sale_record_id),p=r?.payload;
    if(!p||r.record_type!=='sale'||p.fv_reservation_id!==o.id||saleLinks.get(o.id)!==o.sale_record_id||
     !flag(p.sales_vault)||!(p.is_test===false||p.is_test==='false')||integer(p.amount_cents,1,MAX_CENTS)!==total||
     integer(p.quantity,1,100000)!==integer(o.quantity,1,100000)||flag(p.voided)!==(o.status==='voided')||
     flag(p.is_voided)||p._fv_trashed_at||
     p.sale_type!==(o.category==='bird'?(Number(o.quantity)===1?'single':'group'):o.category)
    )add('linked_sale_mismatch','fv_sales_reservations',o.id);
    if(p){
     const ids=p.bird_record_ids;if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.length>Number(o.quantity)||o.category!=='bird'&&ids.length)add('invalid_linked_birds','farm_records',r.id);
     else for(const id of ids){const b=m.farm_records.get(id);if(!b||b.record_type!=='bird')add('missing_linked_bird','farm_records',r.id)}
    }
   }else if(o.sale_record_id!=null||saleLinks.has(o.id))add('unexpected_sale_for_open_or_cancelled_order','fv_sales_reservations',o.id);
  }
  return issues;
 }
 async function makeBackup(snapshot,projectUrl,cryptoProvider){
  const p=project(projectUrl);if(!p)throw Error('Unknown Supabase project.');
  const scoped=structure(snapshot);
  const body={format:'flockvault-farm-data-backup',version:2,project_url:p,farm_id:snapshot.farm_id,snapshot_at:snapshot.snapshot_at,counts:scoped.counts,tables:snapshot.tables};
  const checksum=await digest(body,cryptoProvider);
  return {backup:{...body,checksum:{algorithm:'SHA-256',value:checksum}},issues:integrity(snapshot,scoped)};
 }
 function legacy(b){
  if(b.format!=='flockvault-farm-records-export'||b.version!==1||!Array.isArray(b.records)||b.record_count!==b.records.length||!uuid(b.farm_id))throw Error('Invalid legacy backup.');
  const ids=new Set();for(const r of b.records){if(!obj(r)||!uuid(r.id)||ids.has(r.id)||r.farm_id!==b.farm_id||!mark(r.record_type)||!obj(r.payload))throw Error('Invalid, duplicate or cross-farm legacy record.');ids.add(r.id)}
  return {version:1,counts:{farm_records:b.records.length},issues:[],verified:false};
 }
 async function verify(b,cryptoProvider){
  if(!obj(b))throw Error('Expected a backup JSON object.');
  if(b.format==='flockvault-farm-records-export')return legacy(b);
  if(b.version!==2||b.format!=='flockvault-farm-data-backup'||!project(b.project_url)||b.project_url!==project(b.project_url))throw Error('Unrecognized backup format or project.');
  const expectedKeys=['format','version','project_url','farm_id','snapshot_at','counts','tables','checksum'];
  if(Object.keys(b).sort().join(',')!==expectedKeys.sort().join(','))throw Error('Unexpected or missing manifest fields.');
  const scoped=structure(b);
  if(!same(b.counts,scoped.counts))throw Error('Backup table counts do not match.');
  if(!obj(b.checksum)||Object.keys(b.checksum).sort().join(',')!=='algorithm,value'||b.checksum.algorithm!=='SHA-256'||!/^([a-f0-9]{64})$/.test(b.checksum.value))throw Error('Missing or invalid SHA-256 checksum.');
  const {checksum,...body}=b;if(await digest(body,cryptoProvider)!==checksum.value)throw Error('Checksum mismatch. The backup is damaged or changed.');
  return {version:2,counts:scoped.counts,issues:integrity(b,scoped),verified:true};
 }
 function compare(backup,current,projectUrl){
  if(backup.version!==2||backup.farm_id!==current.farm_id||backup.project_url!==project(projectUrl))throw Error('This backup is not from the current farm and project.');
  const a=structure(backup),b=structure(current);
  const backupIssues=integrity(backup,a),currentIssues=integrity(current,b);
  const review={format:'flockvault-recovery-review',version:1,project_url:backup.project_url,farm_id:backup.farm_id,backup_snapshot_at:backup.snapshot_at,current_snapshot_at:current.snapshot_at,backup_checksum:backup.checksum.value,backup_issues:backupIssues,current_issues:currentIssues,tables:{}};
  for(const t of TABLES){
   const x=a.maps[t],y=b.maps[t],missing=[],changed=[],currentOnly=[];let identical=0;
   for(const [id,row] of x){if(!y.has(id))missing.push(id);else if(!same(row,y.get(id)))changed.push(id);else identical++}
   for(const id of y.keys())if(!x.has(id))currentOnly.push(id);
   review.tables[t]={identical,missing,changed,current_only:currentOnly};
  }
  return review;
 }
 function scope(b){return b?.manager===true&&b.api&&uuid(b.ctx?.farm_id)&&mark(b.me?.id)&&project(b.projectUrl)?b.projectUrl+'|'+b.ctx.farm_id+'|'+b.me.id:''}
 function init(getContext,doc=document){
  const $=id=>doc.getElementById(id),owner=$('fv533OwnerBackup');if(!owner)return null;
  let identity='',client=null,epoch=0,exporting=false,checking=false,comparing=false,verifiedFile=null,review=null;
  const matches=(b,g)=>epoch===g&&!!identity&&scope(b)===identity&&scope(getContext())===identity&&b.api===client&&getContext().api===client;
  const status=(id,s)=>{$(id).textContent=s};
  function controls(){
   const signed=!!identity;owner.hidden=!signed;
   $('fv533Export').disabled=!signed||exporting;
   $('fv533Compare').disabled=!signed||checking||comparing||!verifiedFile||verifiedFile.info.version!==2||verifiedFile.file.farm_id!==getContext()?.ctx?.farm_id||verifiedFile.file.project_url!==project(getContext()?.projectUrl);
   $('fv533ReviewExport').disabled=!review||comparing||!signed;
   $('fv533Clear').disabled=!verifiedFile&&!checking&&!comparing;
  }
  function clear(){epoch++;exporting=false;checking=false;comparing=false;verifiedFile=null;review=null;$('fvVerifyFile').value='';status('fvVerifyStatus','No backup selected.');status('fvVerifyDetails','');status('fv533ReviewStatus','');$('fv533Review').replaceChildren();status('fv533ExportStatus',identity?'Ready to export a private farm snapshot.':'Owner or manager access required.');controls()}
  function sync(){const b=getContext(),id=scope(b);if(id===identity&&client===b?.api){controls();return}identity=id;client=b?.api;clear()}
  function download(content,name){
   const raw=JSON.stringify(content);const blob=new Blob([raw],{type:'application/json'});if(blob.size>MAX_FILE)throw Error('File too large for in-app export.');
   const url=URL.createObjectURL(blob),a=doc.createElement('a');a.href=url;a.download=name;doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function snapshot(b,g){
   const {data,error}=await b.api.rpc('fv533_backup_snapshot',{p_farm:b.ctx.farm_id});if(error)throw error;
   if(!matches(b,g))throw Error('Account or farm changed.');
   if(data?.farm_id!==b.ctx.farm_id)throw Error('Unexpected farm in snapshot.');
   structure(data);return data;
  }
  function present(b,info){
   const lines=TABLES.filter(t=>Object.hasOwn(info.counts,t)).map(t=>LABELS[t]+': '+info.counts[t]);
   lines.unshift('Farm ID: '+b.farm_id,'Date: '+(b.snapshot_at||b.exported_at||'Unknown'));
   if(info.version===2)lines.splice(1,0,'Project: '+b.project_url);
   if(info.issues.length){const tally={};for(const q of info.issues)tally[q.code]=(tally[q.code]||0)+1;lines.push('Link / balance issues: '+info.issues.length,...Object.entries(tally).map(([k,v])=>k.replaceAll('_',' ')+': '+v))}
   lines.push(info.version===1?'Legacy export: no checksum, new sales tables, or project binding. Compare is disabled.':'SHA-256 checksum detects accidental changes; it is not proof of authenticity.');
   status('fvVerifyDetails',lines.join('\n'));
  }
  function showReview(r){
   const host=$('fv533Review');host.replaceChildren();
   const table=doc.createElement('table'),header=doc.createElement('tr');
   const cell=(row,tag,v)=>{const e=doc.createElement(tag);e.textContent=String(v);row.append(e)};
   for(const v of ['Data','Identical','Missing now','Changed','Added since'])cell(header,'th',v);const head=doc.createElement('thead');head.append(header);table.append(head);const body=doc.createElement('tbody');
   for(const t of TABLES){const row=doc.createElement('tr'),q=r.tables[t];for(const v of [LABELS[t],q.identical,q.missing.length,q.changed.length,q.current_only.length])cell(row,'td',v);body.append(row)}table.append(body);host.append(table);
   const changed=TABLES.reduce((n,t)=>n+r.tables[t].changed.length,0),missing=TABLES.reduce((n,t)=>n+r.tables[t].missing.length,0);
   status('fv533ReviewStatus','Review only. '+missing+' backup row(s) missing now; '+changed+' row(s) differ. '+r.backup_issues.length+' backup link/balance issue(s), '+r.current_issues.length+' current issue(s). '+(changed||missing||r.backup_issues.length||r.current_issues.length?'Manual review required; never overwrite newer records.':'All backup rows match the current farm.')+' No records changed.');
  }
  $('fv533Export').onclick=async()=>{sync();const b=getContext();if(!identity||exporting)return;const g=epoch;exporting=true;controls();status('fv533ExportStatus','Capturing one consistent farm snapshot…');try{const result=await makeBackup(await snapshot(b,g),b.projectUrl);if(!matches(b,g))return;download(result.backup,'FlockVault-Farm-Data-Backup-'+result.backup.snapshot_at.slice(0,10)+'.json');status('fv533ExportStatus','Backup downloaded: '+Object.values(result.backup.counts).reduce((a,n)=>a+n,0)+' rows with checksum. '+(result.issues.length?'Warning: '+result.issues.length+' link or balance issue(s); verify the file and contact support.':'Keep the private file in a safe location.'))}catch(e){if(matches(b,g))status('fv533ExportStatus','Backup not completed. '+(e.message||'Retry when online.'))}finally{if(matches(b,g)){exporting=false;controls()}}};
  $('fvVerifyFile').onchange=async()=>{sync();const file=$('fvVerifyFile').files?.[0];if(!file)return;clear();const g=epoch;checking=true;controls();status('fvVerifyStatus','Reading file and checking integrity…');try{if(file.size>MAX_FILE)throw Error('File exceeds the 100 MiB verification limit.');const parsed=JSON.parse(await file.text()),info=await verify(parsed);if(epoch!==g)return;verifiedFile={file:parsed,info};status('fvVerifyStatus',info.version===1?'Legacy backup structure passed; completeness and checksum not verified.':info.issues.length?'Checksum passed, but linked records need review.':'Checksum, counts, farm scope and linked sales checks passed.');present(parsed,info);if(info.version===2&&(!identity||parsed.farm_id!==getContext()?.ctx?.farm_id||parsed.project_url!==project(getContext()?.projectUrl)))status('fv533ReviewStatus','Sign in to the original farm and project to compare.');}catch(e){if(epoch===g)status('fvVerifyStatus','Backup check failed: '+(e.message||'Invalid backup.'))}finally{if(epoch===g){checking=false;controls()}}};
  $('fv533Compare').onclick=async()=>{sync();const b=getContext(),v=verifiedFile;if(!v||$('fv533Compare').disabled)return;const g=epoch;comparing=true;review=null;controls();status('fv533ReviewStatus','Comparing backup with current database snapshot on this device…');try{const current=await snapshot(b,g);if(!matches(b,g))return;review=compare(v.file,current,b.projectUrl);showReview(review)}catch(e){if(matches(b,g))status('fv533ReviewStatus','Comparison not completed: '+(e.message||'Try again.'))}finally{if(matches(b,g)){comparing=false;controls()}}};
  $('fv533Clear').onclick=clear;
  $('fv533ReviewExport').onclick=()=>{if(review&&identity&&!comparing)try{download(review,'FlockVault-Recovery-Review-'+review.current_snapshot_at.slice(0,10)+'.json')}catch(e){status('fv533ReviewStatus','Review download failed: '+e.message)}};
  sync();return {sync};
 }
 if(typeof window!=='undefined')window.fvInitBackupCenter=init;
 if(typeof module!=='undefined'&&module.exports)module.exports={TABLES,canonical,digest,structure,integrity,makeBackup,verify,compare,scope,init};
})();
