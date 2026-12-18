(function(root){
'use strict';
const whole=(v,min=0)=>/^\d{1,7}$/.test(String(v))&&Number(v)>=min&&Number(v)<=1000000;
const localDay=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const stateLabel={include:'Counted',exclude:'Excluded',review:'Needs review',invalid:'Correct original record',duplicate:'Duplicate — excluded',void:'Voided'};
function init(getBridge){
 const $=id=>document.getElementById(id);
 const panel=$('fv544EggPanel');if(!panel)return;
 let scope=null,data=null,serial=0,busy=false,request=null;
 const bridge=()=>{const b=getBridge();return b?.api&&b?.ctx?.farm_id&&b?.me?.id&&b.manager?b:null};
 const same=b=>{const v=bridge();return !!v&&v.api===b.api&&v.ctx.farm_id===b.ctx.farm_id&&v.me.id===b.me.id};
 const status=(s)=>{$('fv544Status').textContent=s};
 function reset(){serial++;scope=null;data=null;request=null;busy=false;for(const id of ['fv544Summary','fv544Movements','fv544History'])$(id).hidden=true;$('fv544CountSave').disabled=true;for(const id of ['fv544CountQty','fv544CountReason','fv544MoveQty','fv544MoveReason'])$(id).value='';$('fv544Rows').replaceChildren();$('fv544MoveDate').value=localDay();status('Refresh egg inventory.');}
 function sync(){const b=bridge();if(!b){panel.hidden=true;if(scope)reset();return;}panel.hidden=false;if(!scope||!same(scope)){reset();scope=b;}}
 function rowText(parent,tag,content){const e=document.createElement(tag);e.textContent=content;parent.append(e);return e;}
 function render(){
  const a=data?.anchor;for(const id of ['fv544Summary','fv544Movements','fv544History'])$(id).hidden=!a;
  $('fv544CountTitle').textContent=a?'Reconcile with a new physical count':'Start with a physical count';
  $('fv544CountHelp').textContent=a?'Only recount when you have physically counted available eggs. This starts a new baseline and keeps prior history in the farm backup.':'Count only eggs actually on hand. Earlier records are already reflected in the count and will not be added again.';
  $('fv544CountSave').disabled=busy||!data;$('fv544MoveSave').disabled=busy||!a;
  if(!a)return;
  $('fv544Balance').textContent=data.balance<0?'Recount needed':String(data.balance);
  $('fv544Totals').textContent='Starting count: '+a.quantity+' ('+a.date+') · Added: '+data.in_qty+' · Removed: '+data.out_qty;
  $('fv544Warning').textContent=[data.balance<0?'Calculated balance '+data.balance+'. Stock cannot be negative; check movements and physically recount.':'',data.pending?data.pending+' record(s) need review; not included in available eggs.':''].filter(Boolean).join(' ');
  const area=$('fv544Rows');area.replaceChildren();const filter=$('fv544Filter').value;
  const entries=[...(data.entries||[])].sort((x,y)=>String(y.date||'').localeCompare(String(x.date||'')));
  for(const r of entries){
   if(filter==='review'&&!['review','invalid'].includes(r.state)||filter==='include'&&r.state!=='include'||filter==='exclude'&&!['exclude','duplicate','void'].includes(r.state))continue;
   const box=document.createElement('div');box.className='card';rowText(box,'strong',r.label||r.kind);rowText(box,'p',(r.date||'Date unknown')+' · +'+r.in_qty+' / −'+r.out_qty+' · '+(stateLabel[r.state]||r.state));
   if(r.reviewable){
    for(const [mode,label] of [['include','Count in inventory'],['exclude','Leave out of inventory']]){
     if(r.state===mode)continue;const btn=rowText(box,'button',label);btn.type='button';btn.disabled=busy;
     btn.onclick=()=>{const reason=window.prompt('Why should this record be '+(mode==='include'?'counted':'excluded')+'?');if(reason?.trim())void action('review',{source_id:r.id,mode,reason:reason.trim()});};
    }
   }
   if(r.kind==='manual'&&r.state==='include'){const btn=rowText(box,'button','Void manual movement');btn.type='button';btn.disabled=busy;btn.onclick=()=>{const reason=window.prompt('Why is this movement incorrect?');if(reason?.trim())void action('void',{source_id:r.id,reason:reason.trim()});};}
   area.append(box);
  }
  if(!area.children.length)rowText(area,'p','No matching egg movements.');
 }
 async function refresh(){sync();const b=scope;if(!b)return;const n=++serial;status('Refreshing egg inventory…');try{const res=await b.api.rpc('fv544_egg_stock_snapshot',{p_farm:b.ctx.farm_id});if(!same(b)||n!==serial)return;if(res.error)throw res.error;data=res.data;render();status('Egg inventory up to date.');}catch(e){if(same(b)&&n===serial){data=null;render();status('Could not load egg inventory: '+(e.message||e));}}}
 async function action(kind,details){sync();const b=scope;if(!b||busy||!data)return;const payload={...details,expected_anchor:data.anchor?.id||null};const key=JSON.stringify([kind,payload]);if(!request||request.key!==key)request={key,id:crypto.randomUUID()};const id=request.id;busy=true;render();status('Saving egg inventory…');
  try{const auth=await b.api.auth.getUser();if(!same(b))return;if(auth.error||auth.data?.user?.id!==b.me.id)throw Error('Sign in again before saving.');const res=await b.api.rpc('fv544_egg_stock_action',{p_farm:b.ctx.farm_id,p_action:kind,p_request:id,p_data:payload});if(!same(b))return;if(res.error)throw res.error;request=null;if(kind==='count'){ $('fv544CountQty').value='';$('fv544CountReason').value='';}else if(kind==='movement'){$('fv544MoveQty').value='';$('fv544MoveReason').value='';}await refresh();}
  catch(e){if(same(b))status('Save not confirmed: '+(e.message||e)+'. Refresh before changing the request.');}
  finally{if(same(b)){busy=false;render();}}
 }
 $('fv544Refresh').onclick=()=>void refresh();$('fv544Filter').onchange=render;
 $('fv544CountSave').onclick=()=>{const qty=$('fv544CountQty').value,reason=$('fv544CountReason').value.trim();if(!whole(qty)||data?.anchor&&!reason){status('Enter a whole egg count and a reason when recounting.');return;}if(confirm('Save '+qty+' eggs as your actual physical count today? Earlier records will not be added again.'))void action('count',{quantity:Number(qty),date:localDay(),reason});};
 $('fv544MoveSave').onclick=()=>{const qty=$('fv544MoveQty').value,date=$('fv544MoveDate').value,reason=$('fv544MoveReason').value.trim();if(!whole(qty,1)||!reason||!date||date>localDay()){status('Enter a positive whole quantity, actual date and reason.');return;}void action('movement',{quantity:Number(qty),date,reason,direction:$('fv544Direction').value});};
 root.fv544EggRefresh=refresh;sync();return {sync,refresh};
}
if(typeof module!=='undefined')module.exports={whole,localDay,init};else root.fvInitEggStock=init;
})(typeof window==='undefined'?globalThis:window);
