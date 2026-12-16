/* FlockVault Phase 52.6 — read-only farm assistant. Shared by Beta and LIVE. */
(function(root){
'use strict';
const DAY=86400000;
const iso=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const shift=(x,n)=>iso(x)&&Number.isInteger(n)?new Date(Date.parse(x+'T00:00:00Z')+n*DAY).toISOString().slice(0,10):'';
const diff=(a,b)=>Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/DAY);
const localDay=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
const good=p=>p&&!p._fv_trashed_at&&!p.voided&&!p.is_test&&!p.test_mode&&!p.test_record&&!p.practice&&!p.is_practice&&!p.fv431_practice&&!p.fv436_practice;
const name=(v,f)=>String(v||f).slice(0,160);
const ownNum=x=>x!==null&&x!==undefined&&x!==''&&Number.isFinite(Number(x));
function calculate(rows,today,horizon=7,threshold=5){
 if(!iso(today)||!Number.isInteger(horizon)||horizon<1||horizon>31||!Number.isFinite(threshold)||threshold<0)throw Error('Invalid reminder settings');
 const rs=rows.filter(r=>good(r.payload)).sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||''))||String(a.id).localeCompare(String(b.id)));
 const out=[],last=shift(today,horizon),events=new Map(),results=new Set(),done=new Set(),weekly=new Map(),treatDone=new Set(),used=new Map();
 const add=(kind,date,title,detail,id)=>{if(iso(date)&&date<=last)out.push({kind,date,title,detail,id,days:diff(date,today)});};
 for(const r of rs){const p=r.payload;
  if(p.incubation_management_event&&p.batch_id){const v=events.get(p.batch_id)||{};if(p.action==='batch_correction')v.changes=p.changes||{};if(p.action==='archive_batch'||p.action==='restore_batch')v.archived=p.action==='archive_batch';events.set(p.batch_id,v);}
  if(p.incubation_hatch_result&&p.batch_id)results.add(p.batch_id);
  if(p.fv_chore_completion)done.add(p.chore_id+'|'+p.completed_date);
  if(p.fv431_completion)weekly.set(p.fv431_task_id+'|'+p.fv431_occurrence,!!p.fv431_done);
  if(p.fv436_completion)treatDone.add(p.fv436_schedule_id);
  if(p.fv_feed_usage&&ownNum(p.pounds)&&Number(p.pounds)>=0)used.set(p.purchase_id,(used.get(p.purchase_id)||0)+Number(p.pounds));
 }
 for(const r of rs){let p=r.payload;
  if(p.incubation_batch&&!results.has(r.id)&&!events.get(r.id)?.archived){
   p={...p,...events.get(r.id)?.changes};
   if(iso(p.set_date)&&Number.isInteger(Number(p.days))&&Number(p.days)>0&&Number(p.days)<=100){
    const due=shift(p.set_date,Number(p.days)),lock=Number(p.lockdown_day);
    const label=name(p.name,'Incubation batch'),detail=name(p.incubator,'Incubator not named');
    if(Number.isInteger(lock)&&lock>0&&lock<=Number(p.days)&&today<=due)add('Lockdown',shift(p.set_date,lock-1),label,detail,r.id+':lock');
    add('Expected hatch',due,label,detail+' · review outcome if past due',r.id+':hatch');
   }
  }
  if(p.fv_chore_definition&&iso(p.start_date)){
   for(let n=-14;n<=horizon;n++){const d=shift(today,n);if(d<p.start_date)continue;const due=p.frequency==='once'?d===p.start_date:p.frequency==='daily'?true:p.frequency==='weekly'?new Date(d+'T00:00:00Z').getUTCDay()===Number(p.weekday):false;
    if(due&&!done.has(r.id+'|'+d))add('Chore',d,name(p.title,'Chore'),name(p.area,'General farm'),r.id+':'+d);}
  }
  if(p.fv431_task&&iso(p.fv431_start)){
   for(let n=-14;n<=horizon;n++){const d=shift(today,n),days=diff(d,p.fv431_start);if(days<0)continue;
    const dt=new Date(d+'T00:00:00Z'),base=new Date(p.fv431_start+'T00:00:00Z'),lastDay=new Date(Date.UTC(dt.getUTCFullYear(),dt.getUTCMonth()+1,0)).getUTCDate();
    const due=p.fv431_repeat==='once'?days===0:p.fv431_repeat==='daily'?true:p.fv431_repeat==='weekly'?days%7===0:p.fv431_repeat==='monthly'?dt.getUTCDate()===Math.min(base.getUTCDate(),lastDay):false;
    if(due&&!weekly.get(r.id+'|'+d))add('Chore',d,name(p.fv431_title,'Chore'),name(p.fv431_pen,'General farm'),r.id+':'+d);}
  }
  if(p.fv436_schedule&&!treatDone.has(r.id))add('Treatment reminder',p.fv436_date,name(p.fv436_task,'Saved follow-up'),name(p.fv436_bird_name,'Bird')+' · verify instructions before treatment',r.id);
  if(p.fv_pen_maintenance&&iso(p.next_due))add('Maintenance',p.next_due,name(p.type,'Maintenance'),name(p.area,'General farm'),r.id);
  if(p.fv_supply_item&&String(p.category||'').toLowerCase()==='feed'&&ownNum(p.quantity)&&Number(p.quantity)===0)add('Feed stock',today,name(p.name,'Feed item'),'Recorded quantity is zero; check actual stock.',r.id);
  if(p.fv_feed_purchase&&ownNum(p.weight_lb)&&ownNum(p.bags)&&Number(p.weight_lb)>0&&Number(p.bags)>0){
   const pounds=Number(p.weight_lb)*Number(p.bags)-(used.get(r.id)||0);
   if(pounds>=0&&pounds<=threshold)add('Feed ledger',today,name(p.feed_name,'Feed purchase'),Math.round(pounds*100)/100+' lb remaining in this purchase · verify physical stock',r.id);
  }
 }
 return out.sort((a,b)=>a.date.localeCompare(b.date)||a.kind.localeCompare(b.kind)||a.id.localeCompare(b.id));
}
if(typeof module==='object'&&module.exports)module.exports={calculate,shift,localDay};
if(!root.document)return;
const doc=root.document;
function boot(){
 const target=doc.getElementById('commandCenter');if(!target||doc.getElementById('fv526Assistant'))return;
 const section=doc.createElement('section');section.id='fv526Assistant';section.className='card';section.hidden=true;
 const node=(tag,value,parent=section)=>{const e=doc.createElement(tag);if(value!==undefined)e.textContent=value;parent.append(e);return e;};
 node('h3','🌿 Smart Farm Assistant');node('p','Upcoming and overdue reminders from saved farm records. Read-only; nothing is changed.');
 const settings=node('div');settings.style.cssText='display:flex;flex-wrap:wrap;align-items:end;gap:10px';
 const l=node('label','Look ahead',settings),pick=node('select',undefined,l);for(const x of [3,7,14,30]){const o=node('option',x+' days',pick);o.value=x;}pick.value='7';
 const fl=node('label','Low feed per purchase (lb)',settings),limit=node('input',undefined,fl);limit.type='number';limit.min='0';limit.step='1';limit.value='5';
 const button=node('button','Refresh reminders',settings);button.type='button';
 const status=node('p','');status.setAttribute('role','status');const list=node('div');list.style.cssText='max-height:480px;overflow:auto;display:grid;gap:8px';
 const notice=node('p','Chore overdue window: 14 days. Feed ledger is not physical stock. No background/push notifications in this release.');notice.className='muted';
 const anchor=target.querySelector('h2');if(anchor)anchor.after(section);else target.prepend(section);
 let identity='',token=0,rows=null,loadedAt=0,wasVisible=false;
 function bridge(){const b=root.__fvBreedingResultsBridge?.();return b?.api&&b?.ctx?.farm_id&&b?.me?.id?b:null;}
 function key(b){return b?String(b.ctx.farm_id)+'|'+String(b.me.id):'';}
 function clear(msg){token++;rows=null;loadedAt=0;list.replaceChildren();status.textContent=msg;button.disabled=false;}
 function draw(){if(!rows)return;list.replaceChildren();let alerts;
  try{if(limit.value.trim()==='')throw Error('Enter a feed threshold.');alerts=calculate(rows,localDay(),Number(pick.value),Number(limit.value));}catch(e){status.textContent=e.message;return;}
  const overdue=alerts.filter(a=>a.days<0).length,today=alerts.filter(a=>a.days===0).length;
  status.textContent=alerts.length+' reminders · '+overdue+' overdue · '+today+' today · refreshed '+new Date(loadedAt).toLocaleTimeString();
  if(!alerts.length)node('p','No matching reminders in this period.',list);
  for(const a of alerts.slice(0,120)){const card=node('div',undefined,list);card.className='card';card.style.cssText='margin:0;border-left:4px solid '+(a.days<0?'#a94b3d':a.days===0?'#b88831':'#46714d');node('strong',a.kind+' · '+a.title,card);node('p',a.date+' · '+(a.days<0?Math.abs(a.days)+' day(s) overdue':a.days===0?'Today':'In '+a.days+' day(s)')+' · '+a.detail,card);}
  if(alerts.length>120)node('p','Showing first 120 reminders. Shorten look-ahead to narrow the list.',list);
 }
 async function refresh(){const b=bridge(),id=key(b);if(!id)return;clear('Loading saved reminders…');const t=token;button.disabled=true;
  try{const auth=await b.api.auth.getUser();if(auth.error||auth.data?.user?.id!==b.me.id)throw Error('Session could not be verified. Sign in again.');
   const loaded=[];for(let offset=0;offset<20000;offset+=500){if(t!==token||key(bridge())!==id)return;const q=await b.api.from('farm_records').select('id,record_type,payload,created_at').eq('farm_id',b.ctx.farm_id).in('record_type',['hatch','health','chore','feed']).order('id').range(offset,offset+499);if(q.error)throw q.error;loaded.push(...(q.data||[]));if((q.data||[]).length<500)break;if(offset===19500)throw Error('Reminder scan limit reached.');}
   if(t!==token||key(bridge())!==id)return;rows=loaded;loadedAt=Date.now();draw();
  }catch(e){if(t===token){rows=null;list.replaceChildren();status.textContent='Unable to load reminders: '+String(e?.message||e);}}finally{if(t===token)button.disabled=false;}}
 button.addEventListener('click',refresh);pick.addEventListener('change',draw);limit.addEventListener('change',draw);
 function sync(){const b=bridge(),id=key(b);if(id!==identity){identity=id;clear(id?'Refresh reminders to load your farm.':'');wasVisible=false;}section.hidden=!id;const visible=!!id&&target.getClientRects().length>0;if(visible&&!wasVisible&&!button.disabled){refresh();}wasVisible=visible;}
 root.setInterval(sync,600);sync();
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(typeof window==='undefined'?globalThis:window);
