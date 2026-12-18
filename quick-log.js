(function(root){
'use strict';
// Navigation only. Every actual save, validation and permission check remains in the original module.
const actions=[
 ['egg','Daily care','Collect eggs','fvBreedingPanel','fv414Pair','Actual daily collection for a registered breeding pair or group.'],
 ['chores','Daily care','Daily chore checklist','fvChoresPanel','fchDate','Mark completed chores in the existing checklist.'],
 ['feed-use','Daily care','Log feed used','financePanel','fv444Purchase','Choose the purchase and pen; record pounds actually used.'],
 ['health','Daily care','Health or treatment','fv548HealthPanel','fv548Bird','Record an actual symptom, injury, observation or treatment.'],
 ['recovery-check','Daily care','Recovery check-in','fv549RecoveryPanel','fv549EventCase','Open an existing case to record an actual event.'],
 ['brooder','Daily care','Brooder care','carePanel','careSubject','Record a group or chick care entry.'],
 ['feed-purchase','Daily care','Feed purchase','financePanel','fv444Feed','Record a purchase in the feed stock ledger.'],
 ['offline-eggs','Daily care','Offline egg draft','fvBreedingPanel','fv438Pair','Use only when needed; never log the same collection twice.'],
 ['egg-movement','Daily care','Egg inventory movement','fv544EggPanel','fv544Direction','Only unrecorded stock movements, not duplicate collections.'],
 ['hatch-reading','Hatching','Incubator reading / candling','incubationPanel','incBatch','Record actual temperature, humidity or candling observations.'],
 ['hatch-batch','Hatching','Set a new egg batch','incubationPanel','incName','Register the eggs actually set.'],
 ['hatch-results','Hatching','Hatch result','hatchResultsPanel','hrBatch','Finalize the actual hatch outcome.'],
 ['bird','Flock','Register a bird','registrationPanel','bId','Register one actual bird.'],
 ['isolation','Flock','Start quarantine / recovery','fv549RecoveryPanel','fv549StartBird','Record an actual isolation or recovery case.'],
 ['loss','Flock','Record flock loss','loss454','lossLoad','Load registered birds or use the existing group-loss form.'],
 ['sales','Business','Completed direct sale','salesPanel','sType','Only completed actual sales; reservations use pickup instead.'],
 ['reservation','Business','New reservation','salesPanel','fv532OrderForm','Create a customer reservation.'],
 ['pickup','Business','Complete a reserved pickup','salesPanel','fv532Filter','Find the reserved order; record the actual pickup.'],
 ['trade','Business','Completed trade','salesPanel','fv543Date','Log the actual exchange, not a placeholder sale.'],
 ['acquisition','Business','Record items received','fv545AcquisitionPanel','fv545Kind','Record a purchase or gift that actually arrived.'],
 ['receipt','Business','Add a receipt','receiptVault','rDate','Log an actual receipt and its farm/personal classification.']
].map(([id,group,label,panel,anchor,detail])=>Object.freeze({id,group,label,panel,anchor,detail}));
const favorites=['egg','chores','feed-use','health'];
function init(getBridge){
 const $=id=>root.document.getElementById(id),panel=$('fv551QuickPanel'),nav=$('fv551Nav'),dash=$('fv551Dashboard');
 if(!panel||!nav||!dash)return null;
 const view=$('fv551Actions'),search=$('fv551Search'),message=$('fv551Status'),dashActions=$('fv551DashActions');
 let scope='',signed=false;
 const current=()=>{const b=getBridge();return signed&&b?.manager===true&&b?.ctx?.farm_id&&b?.me?.id?String(b.ctx.farm_id)+'|'+String(b.me.id):'';};
 const active=()=>!!scope&&scope===current();
 const say=s=>{message.textContent=s;};
 function destination(a){
  // LIVE's Phase 48.3 layout moves the original egg fields into its own page at runtime.
  const anchor=a.anchor?$(a.anchor):null,eggPage=$('fv483EggPage');
  return (a.id==='egg'||a.id==='offline-eggs')&&anchor&&eggPage?.contains(anchor)?eggPage:$(a.panel);
 }
 function move(a){
  if(!active())return false;
  const dest=destination(a),anchor=a.anchor?$(a.anchor):dest;
  if(!dest||!anchor||!dest.contains(anchor)||typeof root.fv46Navigate!=='function'){
   say('This shortcut is unavailable. Use the regular farm menu.');return false;
  }
  const session=scope;
  root.fv46Navigate(dest.id);
  if(!active()||scope!==session)return true;
  if(a.id==='offline-eggs'){const disclosure=anchor.closest('details');if(disclosure&&dest.contains(disclosure))disclosure.open=true;}
  // The original navigator toggles panel visibility synchronously. Check the current scope again before touching the destination.
  if(!active()||scope!==session||!dest.getClientRects().length)return true;
   const target=anchor.getClientRects().length?(anchor.closest('label')||anchor):dest;
   if(!target.getClientRects().length)return true;
   const menu=$('fv46nav'),m=menu?.getBoundingClientRect(),t=target.getBoundingClientRect();
   const overlap=m&&m.width>0&&m.left<t.right&&m.right>t.left;
   const margin=target.style.scrollMarginTop;
   if(overlap)target.style.scrollMarginTop=Math.max(0,m.height+12)+'px';
   const oldTab=target.getAttribute('tabindex');
   if(oldTab===null)target.setAttribute('tabindex','-1');
   target.focus({preventScroll:true});
   target.scrollIntoView({block:'start',behavior:'auto'});
   if(oldTab===null)target.removeAttribute('tabindex');
   target.style.scrollMarginTop=margin;
  return true;
 }
 function open(){if(active())root.fv46Navigate?.('fv551QuickPanel');}
 function makeButton(parent,a,compact=false){
  const button=root.document.createElement('button');button.type='button';button.dataset.fv551Action=a.id;button.className='fv551-action secondary';
  const label=root.document.createElement('strong');label.textContent=a.label;button.append(label);
  if(!compact){const d=root.document.createElement('small');d.textContent=a.id==='egg'&&destination(a)?.id==='fv483EggPage'&&$('fv484Breed')?'Record actual eggs collected from a pen or breeding pair.':a.detail;button.append(d);}
  button.onclick=()=>move(a);parent.append(button);
 }
 function render(){
  view.replaceChildren();
  const q=search.value.trim().toLowerCase(),matches=actions.filter(a=>[a.label,a.group,a.detail].some(s=>s.toLowerCase().includes(q)));
  for(const group of ['Daily care','Hatching','Flock','Business']){
   const rows=matches.filter(a=>a.group===group);if(!rows.length)continue;
   const section=root.document.createElement('div');section.className='fv551-category';
   const h=root.document.createElement('h3');h.textContent=group;section.append(h);
   const grid=root.document.createElement('div');grid.className='fv551-grid';for(const a of rows)makeButton(grid,a);
   section.append(grid);view.append(section);
  }
  say(matches.length?matches.length+' available action'+(matches.length===1?'':'s'):'No matching actions. Try a different search.');
 }
 function sync(isSigned){
  signed=!!isSigned;const next=current();panel.hidden=nav.hidden=dash.hidden=!next;
  if(next!==scope){scope=next;search.value='';render();if(!next)say('');}
 }
 nav.onclick=open;$('fv551All').onclick=open;search.oninput=render;
 for(const id of favorites)makeButton(dashActions,actions.find(a=>a.id===id),true);
 render();sync(false);return {sync,move};
}
if(typeof module!=='undefined')module.exports={actions,init};else root.fvInitQuickLog=init;
})(typeof window==='undefined'?globalThis:window);
