/* Phase 60.6 — account-private favorites, appearance and overview layout. */
(function(root){
'use strict';
const TABLE='fv_dashboard_preferences';
const FARM=['chores','hatches','projects'],PRIVATE=['appointments','tasks','bills'],IDS=[...FARM,...PRIVATE];
const LABELS={chores:'Today’s farm chores',hatches:'Hatches & lockdowns',projects:'Project deadlines',appointments:'Appointments',tasks:'Personal tasks',bills:'Household bills'};
const THEMES={forest:{label:'Forest (original)',color:'#345d43'},copper:{label:'Copper barnwood',color:'#9b5438'},slate:{label:'Slate gray',color:'#475569'},blue:{label:'Blue sky',color:'#306a90'},lavender:{label:'Lavender',color:'#78589a'},rose:{label:'Dusty rose',color:'#986078'},custom:{label:'Custom color',color:'#345d43'}};
const FAVORITES=Object.freeze({"eggs":["🥚","Egg collection","fv483EggPage",false],"incubators":["🐣","Incubators","fv461Panel",false],"chores":["📋","Daily chores","fvChoresPanel",false],"flock":["🐓","Flock & pens","viewer",false],"batches":["🐥","Manage batches","incManagePanel",false],"nursery":["🪺","Nursery","nurseryPanel",false],"calendar":["📅","Farm calendar","fv54CalendarPanel",false],"quicklog":["✍️","Quick log","fv551QuickPanel",true],"profiles":["🐔","Edit bird profiles","fvRenameBirdPanel",true],"register":["➕","Register bird","registrationPanel",true],"breeding":["🧬","Breeding planner","fv571Panel",true],"feed":["🌾","Feed inventory","fv547FeedPanel",true],"tasks":["✅","Farm tasks","fv550TaskPanel",true],"sales":["💵","Sales","salesPanel",true],"pets":["🐾","Farm & Family","fvFamilyCenterPanel",false],"projects":["🛠️","Farm projects","fvFarmProjectsPanel",false],"personal":["🗓️","Personal planner","fvPersonalPlannerPanel",false],"household":["🏠","Household planner","fvHouseholdPlannerPanel",false],"notifications":["🔔","Notifications","fv593NotificationPanel",false]}),FAVORITE_IDS=Object.keys(FAVORITES),DEFAULT_FAVORITES=["eggs","incubators","chores","flock"],MAX_FAVORITES=8;
const WEEKLY_SECTIONS=Object.freeze({eggs:'Egg collection',hatches:'Hatches & lockdowns',feed:'Feed usage',finance:'Farm sales & expenses',chores:'Chores'});
const WEEKLY_IDS=Object.keys(WEEKLY_SECTIONS);
const defaults=()=>({theme:'forest',accent:'#345d43',density:'comfortable',farm_order:[...FARM],private_order:[...PRIVATE],hidden_cards:[],favorites:[...DEFAULT_FAVORITES],weekly_sections:[...WEEKLY_IDS]});
const hex=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
const validOrder=(list,keys)=>Array.isArray(list)&&list.length===keys.length&&new Set(list).size===keys.length&&list.every(x=>keys.includes(x));
function validate(p){
 if(!p||!Object.hasOwn(THEMES,p.theme)||!hex(p.accent)||!['comfortable','compact'].includes(p.density)||!validOrder(p.farm_order,FARM)||!validOrder(p.private_order,PRIVATE)||!Array.isArray(p.hidden_cards)||p.hidden_cards.length>6||p.hidden_cards.some(x=>!IDS.includes(x)))throw Error('Invalid appearance preferences.');
 const favorites=p.favorites===undefined?[...DEFAULT_FAVORITES]:p.favorites;
 if(!Array.isArray(favorites)||favorites.length>MAX_FAVORITES||new Set(favorites).size!==favorites.length||favorites.some(x=>!FAVORITE_IDS.includes(x)))throw Error('Invalid favorite shortcuts.');
 const sections=p.weekly_sections===undefined?[...WEEKLY_IDS]:p.weekly_sections;
 if(!Array.isArray(sections)||sections.length>WEEKLY_IDS.length||new Set(sections).size!==sections.length||sections.some(x=>!WEEKLY_IDS.includes(x)))throw Error('Invalid weekly sections.');
 return {theme:p.theme,accent:p.accent.toLowerCase(),density:p.density,farm_order:[...p.farm_order],private_order:[...p.private_order],hidden_cards:[...new Set(p.hidden_cards)],favorites:[...favorites],weekly_sections:[...sections]};
}
function move(p,group,id,direction){const v=validate(p);if(!['farm_order','private_order'].includes(group)||![-1,1].includes(direction))throw Error('Invalid card move');const a=v[group],i=a.indexOf(id),j=i+direction;if(i>=0&&j>=0&&j<a.length)[a[i],a[j]]=[a[j],a[i]];return v;}
function toggle(p,id,shown){const v=validate(p);if(!IDS.includes(id))throw Error('Invalid card');const h=new Set(v.hidden_cards);if(shown)h.delete(id);else h.add(id);v.hidden_cards=[...h];return v;}
function editFavorite(p,id,action){const v=validate(p);if(!FAVORITE_IDS.includes(id))throw Error('Unknown shortcut');const a=v.favorites,i=a.indexOf(id);
 if(action==='add'){if(i<0&&a.length<MAX_FAVORITES)a.push(id);}
 else if(action==='remove'){if(i>=0)a.splice(i,1);}
 else if(action==='up'||action==='down'){const j=i+(action==='up'?-1:1);if(i>=0&&j>=0&&j<a.length)[a[i],a[j]]=[a[j],a[i]];}
 else throw Error('Invalid shortcut action');return v;}
function favoriteAllowed(id,s,has){return !!s&&FAVORITE_IDS.includes(id)&&(!FAVORITES[id][3]||s.manager===true)&&has(FAVORITES[id][2]);}
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const toHex=a=>'#'+a.map(x=>Math.round(x).toString(16).padStart(2,'0')).join('');
const mix=(a,b,t)=>toHex(rgb(a).map((x,i)=>x*(1-t)+rgb(b)[i]*t));
const luminance=h=>rgb(h).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0);
const whiteContrast=h=>1.05/(luminance(h)+.05);
function palette(p){const v=validate(p),raw=v.theme==='custom'?v.accent:THEMES[v.theme].color;let accent=raw;for(let i=0;i<20&&whiteContrast(accent)<4.8;i++)accent=mix(accent,'#000000',.12);if(whiteContrast(accent)<4.8)accent='#222222';return {accent,nav:mix(accent,'#000000',.24),selected:mix(raw,'#ffffff',.82),background:mix(raw,'#ffffff',.94),surface:mix(raw,'#ffffff',.975),border:mix(raw,'#ffffff',.76)};}
const CSS=`
body[data-fv605-theme]{background:var(--fv605-background)!important}
body[data-fv605-theme] #fvAccountBar,body[data-fv605-theme] #fv46nav,body[data-fv605-theme] header{background:var(--fv605-nav)!important;color:#fff!important}
body[data-fv605-theme] #fv46nav button,body[data-fv605-theme] #fvDailyOverviewPanel button:not(.secondary){background:var(--fv605-accent)!important;color:#fff!important}
body[data-fv605-theme] #fv46nav button[aria-current=true],body[data-fv605-theme] #fvAccountBar button{background:var(--fv605-selected)!important;color:#202020!important}
body[data-fv605-theme] #fvDailyOverviewPanel .card{background:var(--fv605-surface)!important;border-color:var(--fv605-border)!important}
body[data-fv605-theme] #fvDailyOverviewPanel .fv604-entry{border-color:var(--fv605-border)!important}
body[data-fv605-theme] #fvDailyOverviewPanel button.secondary{background:var(--fv605-selected)!important;color:#202020!important}
#fvDailyOverviewPanel[data-fv605-density=compact] .fv604-card{padding:9px;gap:3px}
#fvDailyOverviewPanel[data-fv605-density=compact] .fv604-entry{padding:5px 0}
#fvDailyOverviewPanel[data-fv605-density=compact] .fv604-grid{gap:7px}
#fvDailyOverviewPanel .fv605-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:10px;align-items:end}
#fvDailyOverviewPanel .fv605-grid label{min-width:0}
#fvDailyOverviewPanel .fv605-grid select,#fvDailyOverviewPanel .fv605-grid input{width:100%;min-width:0}
#fvDailyOverviewPanel .fv605-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:6px 0;border-top:1px solid #d8dfd5;min-width:0}
#fvDailyOverviewPanel .fv605-row label{display:flex;align-items:center;gap:6px;flex:1 1 155px;margin:4px 0;font-weight:600;overflow-wrap:anywhere}
#fvDailyOverviewPanel .fv605-row label input{width:auto;margin:0}
#fvDailyOverviewPanel .fv605-row button{margin:0;padding:7px 10px;max-width:100%}
#fvDailyOverviewPanel .fv605-pane{min-width:0;overflow-wrap:anywhere}
#fvDailyOverviewPanel .fv605-pane button{white-space:normal}
#fvDailyOverviewPanel .fv605-swatches{display:flex;flex-wrap:wrap;gap:5px;margin:8px 0}
#fvDailyOverviewPanel .fv605-swatch{height:19px;width:29px;border-radius:4px;border:1px solid #777}
#fvDailyOverviewPanel .fv605-prefstatus{overflow-wrap:anywhere}
.fv606-favorites{min-width:0;margin:12px 0;padding:14px}
.fv606-favorites[hidden]{display:none!important}
.fv606-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px}
.fv606-top h3{margin:0}
.fv606-shortcuts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,138px),1fr));gap:8px}
.fv606-shortcuts button{min-height:46px;white-space:normal;overflow-wrap:anywhere;margin:0;padding:10px 8px;font-weight:600}
.fv606-add{display:flex;align-items:end;gap:8px;flex-wrap:wrap}
.fv606-add label{flex:1 1 180px;min-width:0}
.fv606-add select{width:100%;min-width:0}
.fv606-selected .fv605-row span{flex:1 1 150px;min-width:0}
body[data-fv605-theme] .fv606-favorites{background:var(--fv605-surface)!important;border-color:var(--fv605-border)!important}
body[data-fv605-theme] .fv606-shortcuts button{background:var(--fv605-accent)!important;color:#fff!important}
body[data-fv605-theme] .fv606-top button{background:var(--fv605-selected)!important;color:#202020!important}
`;
function applyTheme(doc,panel,p){
 if(!doc.body)return;const v=validate(p),body=doc.body;
 panel.setAttribute('data-fv605-density',v.density);
 if(v.theme==='forest'){body.removeAttribute('data-fv605-theme');for(const k of ['accent','nav','selected','background','surface','border'])body.style.removeProperty('--fv605-'+k);return;}
 const colors=palette(v);body.setAttribute('data-fv605-theme',v.theme);for(const [k,val] of Object.entries(colors))body.style.setProperty('--fv605-'+k,val);
}
function mount(doc,panel,actions,session,onChange,navigate){
 const node=(tag,value,parent=panel)=>{const el=doc.createElement(tag);if(value!==undefined)el.textContent=String(value);parent.append(el);return el;};
 const button=(label,parent,fn,secondary=false)=>{const el=node('button',label,parent);el.type='button';if(secondary)el.className='secondary';el.addEventListener('click',fn);return el;};
 const field=(name,tag,parent,type)=>{const label=node('label',name,parent),el=node(tag,undefined,label);if(type)el.type=type;return el;};
 const opts=(el,values)=>{for(const [v,l] of values){const o=node('option',l,el);o.value=v;}};
 if(!doc.getElementById('fv605Style')){const style=doc.createElement('style');style.id='fv605Style';style.textContent=CSS;doc.head.append(style);}
 const launch=button('Customize dashboard',actions,()=>open());
 const savedStatus=node('span','',actions);savedStatus.className='muted';savedStatus.setAttribute('role','status');
 const bars=[];
 function makeBar(host,main=false){if(!host)return;const bar=doc.createElement('section');bar.className='card fv606-favorites';bar.hidden=true;bar.setAttribute('aria-label','Favorite shortcuts');if(main)host.prepend(bar);else actions.before(bar);
  const top=node('div',undefined,bar);top.className='fv606-top';node('h3','⭐ Favorites',top);const edit=button('Edit favorites',top,()=>editFavorites(),true);
  const grid=node('div',undefined,bar);grid.className='fv606-shortcuts';bars.push({bar,grid,edit});}
 makeBar(panel);makeBar(doc.getElementById('commandCenter'),true);
 const pane=node('section',undefined,panel);pane.className='card fv605-pane';pane.hidden=true;
 // Place settings above the overview cards.
 actions.after(pane);
 node('h3','Customize your dashboard',pane);node('p','Preview changes, then save them to your account. Card order stays separate for farm and private records. Color changes apply to the app shell, menu and Daily Overview.',pane).className='muted';
 const fields=node('div',undefined,pane);fields.className='fv605-grid';
 const theme=field('Color theme','select',fields);opts(theme,Object.entries(THEMES).map(([k,v])=>[k,v.label]));
 const accent=field('Choose custom color','input',fields,'color');
 const density=field('Card spacing','select',fields);opts(density,[['comfortable','Comfortable'],['compact','Compact']]);
 const swatches=node('div',undefined,pane);swatches.className='fv605-swatches';swatches.setAttribute('aria-label','Preview palette');
 const farm=node('div',undefined,pane),priv=node('div',undefined,pane);
 const favoriteHost=node('section',undefined,pane);favoriteHost.className='fv606-editor';node('h4','Favorite shortcuts',favoriteHost);
 const favoriteHint=node('p','',favoriteHost);favoriteHint.className='muted';
 const favoriteSelected=node('div',undefined,favoriteHost);favoriteSelected.className='fv606-selected';
 const addRow=node('div',undefined,favoriteHost);addRow.className='fv606-add';
 const favoriteSelect=field('Add a favorite','select',addRow);
 const favoriteAdd=button('Add favorite',addRow,()=>{const id=favoriteSelect.value;if(!draft||busy||!loaded||!allowed(id))return;draft=editFavorite(draft,id,'add');draw();preview();},true);
 const weeklyHost=node('section',undefined,pane);weeklyHost.className='fv607-custom';node('h4','Weekly Farm Summary',weeklyHost);
 const weeklyOptions=node('div',undefined,weeklyHost);weeklyOptions.className='fv605-grid';
 const weeklyChecks=WEEKLY_IDS.map(id=>{const label=node('label',undefined,weeklyOptions),check=node('input',undefined,label);check.type='checkbox';check.style.width='auto';check.setAttribute('aria-label','Show weekly '+WEEKLY_SECTIONS[id]);node('span',' '+WEEKLY_SECTIONS[id],label);check.addEventListener('change',()=>{if(!draft||busy||!loaded)return;const set=new Set(draft.weekly_sections);if(check.checked)set.add(id);else set.delete(id);draft=validate({...draft,weekly_sections:WEEKLY_IDS.filter(x=>set.has(x))});preview();});return [id,check];});
 const action=node('div',undefined,pane);action.className='fv604-actions';const save=button('Save preferences',action,()=>savePrefs()),cancel=button('Cancel changes',action,()=>close(true),true),resetBtn=button('Reset defaults',action,()=>{draft=defaults();draw();preview();},true),retry=button('Reload preferences',action,()=>load(),true);
 const notice=node('p','',pane);notice.className='fv605-prefstatus';notice.setAttribute('role','status');
 let key='',api=null,epoch=0,busy=false,loaded=false,version=null,saved=defaults(),draft=null;
 function current(s,t){const now=session();return !!now&&s.key===key&&now.key===key&&s.api===api&&now.api===api&&epoch===t;}
 function effective(){return draft||saved;}
 const allowed=id=>favoriteAllowed(id,session(),target=>!!doc.getElementById(target));
 function editFavorites(){const s=session();if(!s||s.key!==key||s.api!==api||busy)return;if(!panel.getClientRects().length)navigate?.('fvDailyOverviewPanel');open();favoriteHost.scrollIntoView?.({block:'start'});}
 function follow(id){const s=session();if(!s||s.key!==key||s.api!==api||!allowed(id))return;navigate?.(FAVORITES[id][2]);}
 function drawBars(){const s=session(),signed=!!s&&s.key===key&&s.api===api;for(const {bar,grid,edit} of bars){bar.hidden=!signed;grid.replaceChildren();edit.disabled=!signed||busy;if(!signed)continue;
  const ids=effective().favorites.filter(allowed);for(const id of ids){const [icon,label]=FAVORITES[id];const b=button(icon+' '+label,grid,()=>follow(id));b.dataset.favorite=id;b.setAttribute('aria-label',label);}
  if(!ids.length)node('p','No pinned shortcuts. Use Edit favorites to add one.',grid).className='muted';
 }}
 function preview(){applyTheme(doc,panel,effective());drawBars();onChange();}
 function controls(){const active=!!key&&loaded&&!busy&&!!draft;launch.disabled=!key||busy;save.disabled=!active;resetBtn.disabled=!active;cancel.disabled=busy;retry.disabled=!key||busy;for(const x of [theme,accent,density])x.disabled=!active;accent.parentElement.hidden=theme.value!=='custom';for(const x of [...farm.querySelectorAll('button,input'),...priv.querySelectorAll('button,input')])if(x.dataset.edge!=='true')x.disabled=!active;for(const x of favoriteSelected.querySelectorAll('button'))x.disabled=!active||x.dataset.edge==='true';favoriteSelect.disabled=!active||draft.favorites.length>=MAX_FAVORITES||favoriteSelect.options.length===0;favoriteAdd.disabled=favoriteSelect.disabled;for(const {edit} of bars)edit.disabled=!key||busy;weeklyHost.hidden=session()?.manager!==true;for(const [,check] of weeklyChecks)check.disabled=!active||weeklyHost.hidden;}
 function close(redraw){draft=null;pane.hidden=true;notice.textContent='';if(redraw)preview();controls();}
 function open(){if(!key||busy)return;savedStatus.textContent='';pane.hidden=false;draft=validate(saved);draw();notice.textContent=loaded?'Unsaved preview. Select Save preferences to keep changes.':'Preferences not loaded. Use Reload preferences to try again.';preview();controls();}
 function drawGroup(host,heading,group){host.replaceChildren();node('h4',heading,host);const list=draft[group];
  list.forEach((id,i)=>{const row=node('div',undefined,host);row.className='fv605-row';const label=node('label',undefined,row),check=node('input',undefined,label);check.type='checkbox';check.checked=!draft.hidden_cards.includes(id);check.setAttribute('aria-label','Show '+LABELS[id]);node('span',LABELS[id],label);check.addEventListener('change',()=>{draft=toggle(draft,id,check.checked);preview();});const up=button('↑ Up',row,()=>{draft=move(draft,group,id,-1);draw();preview();},true),down=button('↓ Down',row,()=>{draft=move(draft,group,id,1);draw();preview();},true);up.setAttribute('aria-label','Move '+LABELS[id]+' up');down.setAttribute('aria-label','Move '+LABELS[id]+' down');up.dataset.edge=String(i===0);down.dataset.edge=String(i===list.length-1);up.disabled=i===0;down.disabled=i===list.length-1;});
 }
 function drawFavorites(){favoriteSelected.replaceChildren();favoriteHint.textContent=draft.favorites.length+' of '+MAX_FAVORITES+' pinned. Shortcuts open existing pages; unavailable sections stay hidden.';
  draft.favorites.forEach((id,i)=>{const row=node('div',undefined,favoriteSelected);row.className='fv605-row';const [icon,label]=FAVORITES[id];node('span',icon+' '+label+(allowed(id)?'':' (unavailable)'),row);
   for(const [op,title,edge] of [['up','↑ Up',i===0],['down','↓ Down',i===draft.favorites.length-1],['remove','Remove',false]]){const b=button(title,row,()=>{draft=editFavorite(draft,id,op);draw();preview();},true);b.dataset.edge=String(edge);b.setAttribute('aria-label',op==='remove'?'Remove favorite '+label:'Move favorite '+label+' '+op);}
  });favoriteSelect.replaceChildren();opts(favoriteSelect,FAVORITE_IDS.filter(id=>allowed(id)&&!draft.favorites.includes(id)).map(id=>[id,FAVORITES[id][1]]));
 }
 function draw(){if(!draft)return;drawFavorites();for(const [id,check] of weeklyChecks)check.checked=draft.weekly_sections.includes(id);theme.value=draft.theme;accent.value=draft.accent;density.value=draft.density;drawGroup(farm,'Farm cards','farm_order');drawGroup(priv,'Private cards','private_order');swatches.replaceChildren();for(const v of Object.values(palette(draft)).slice(0,4)){const s=node('span',undefined,swatches);s.className='fv605-swatch';s.style.background=v;}controls();}
 function change(){if(!loaded||busy||!draft)return;try{draft=validate({...draft,theme:theme.value,accent:accent.value,density:density.value});draw();preview();notice.textContent='Unsaved preview.';}catch{notice.textContent='Choose a valid theme and color.';}}
 theme.addEventListener('change',change);accent.addEventListener('input',change);density.addEventListener('change',change);
 async function verified(s,t){const {data,error}=await s.api.auth.getUser();if(!current(s,t)||error||data?.user?.id!==s.uid)throw Error('Account not verified');}
 async function load(){const s=session();if(!s||s.key!==key||s.api!==api||busy)return;const t=++epoch;busy=true;loaded=false;notice.textContent='Loading your preferences…';controls();
  try{await verified(s,t);const {data,error}=await s.api.from(TABLE).select('user_id,theme,accent,density,farm_order,private_order,hidden_cards,favorites,weekly_sections,version').eq('user_id',s.uid).maybeSingle();if(!current(s,t))return;if(error||data&&(data.user_id!==s.uid||!Number.isInteger(data.version)))throw Error('Preference scope changed');saved=data?validate(data):defaults();version=data?.version??null;loaded=true;if(!pane.hidden)draft=validate(saved);notice.textContent=data?'Saved preferences loaded.':'Original layout loaded. Save to customize.';draw();preview();}
  catch{if(current(s,t)){saved=defaults();draft=pane.hidden?null:defaults();version=null;notice.textContent='Unable to load preferences. Reload before saving.';draw();preview();}}
  finally{if(current(s,t)){busy=false;controls();}}
 }
 async function savePrefs(){
  const s=session();if(!s||s.key!==key||s.api!==api||busy||!loaded||!draft)return;
  const t=++epoch,v=validate(draft),old=version;busy=true;notice.textContent='Saving preferences…';controls();
  try{
   await verified(s,t);if(!current(s,t))return;
   let q=old===null?s.api.from(TABLE).insert({...v,user_id:s.uid}):s.api.from(TABLE).update({...v,version:old+1,updated_at:new Date().toISOString()}).eq('user_id',s.uid).eq('version',old);
   const {data,error}=await q.select('user_id,theme,accent,density,farm_order,private_order,hidden_cards,favorites,weekly_sections,version').single();
   if(!current(s,t))return;if(error||data?.user_id!==s.uid||data?.version!==(old===null?1:old+1))throw Error('Save not confirmed');
   saved=validate(data);version=data.version;draft=null;pane.hidden=true;preview();savedStatus.textContent='Preferences saved.';notice.textContent='';
  }catch{if(current(s,t)){loaded=false;notice.textContent='Save not confirmed. Reload preferences before retrying.';}}
  finally{if(current(s,t)){busy=false;controls();}}
 }
 function sync(s,shown){
  const next=s?.key||'',c=s?.api||null;
  if(next!==key||c!==api){epoch++;key=next;api=c;loaded=false;busy=false;version=null;saved=defaults();draft=null;pane.hidden=true;notice.textContent='';savedStatus.textContent='';preview();if(s)void load();}
  if(!shown&&!pane.hidden&&!busy)close(true);
  controls();
 }
 return {sync,layout:()=>validate(effective()),openWeekly:()=>{if(session()?.manager!==true)return;open();weeklyHost.scrollIntoView?.({block:'start'});}};
}
if(typeof module==='object'&&module.exports)module.exports={defaults,validate,move,toggle,palette,whiteContrast,mount,applyTheme,IDS,FARM,PRIVATE,FAVORITES,DEFAULT_FAVORITES,MAX_FAVORITES,editFavorite,favoriteAllowed,WEEKLY_IDS};
if(root.document)root.fv605DashboardPreferences=Object.freeze({mount,defaults});
})(typeof window==='undefined'?globalThis:window);
