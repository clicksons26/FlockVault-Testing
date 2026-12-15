'use strict';
window.fvInitFeedback = readAccount => {
  const project = 'https://tyvyujedkecxdqdbuoii.supabase.co';
  const version = '52.1-feedback-dev (51.0.2-T base)';
  const styles = document.createElement('style');
  styles.textContent = `
    #fvFeedbackButton{position:fixed;right:12px;bottom:max(76px,calc(env(safe-area-inset-bottom) + 12px));z-index:1001;width:auto;max-width:calc(100vw - 24px);padding:11px 16px;border-radius:28px;background:#1c5839;color:white;border:1px solid #bad6b9;box-shadow:0 3px 14px #0004;font-weight:700}
    #fvFeedbackButton[hidden],#fvFeedbackDialog [hidden]{display:none!important}
    #fvFeedbackDialog{width:min(520px,calc(100vw - 24px));max-height:calc(100dvh - 32px);overflow:auto;box-sizing:border-box;padding:20px;border:1px solid #78947b;border-radius:18px;color:#183b29;background:#fff;box-shadow:0 12px 35px #0005}
    #fvFeedbackDialog::backdrop{background:#102a1f99}
    #fvFeedbackDialog h2,#fvFeedbackDialog h3{margin:0 0 10px}
    #fvFeedbackDialog button{width:auto;min-height:42px;padding:9px 12px}
    #fvFeedbackDialog label{display:block;margin:12px 0 4px;font-weight:700}
    #fvFeedbackDialog select,#fvFeedbackDialog textarea{display:block;width:100%;box-sizing:border-box;font:inherit}
    #fvFeedbackDialog textarea{min-height:110px}
    #fvFeedbackDialog fieldset{border:0;padding:0;margin:0;min-inline-size:0}
    #fvFeedbackDialog nav{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}
    #fvFeedbackDialog .feedback-head{display:flex;align-items:start;justify-content:space-between;gap:8px}
    #fvFeedbackDialog .feedback-card{padding:12px;margin:10px 0;border:1px solid #cad9c9;border-radius:10px;overflow-wrap:anywhere}
    #fvFeedbackDialog .feedback-description{white-space:pre-wrap}
    #fvFeedbackDialog .feedback-critical{color:#a22525;font-weight:700}
    #fvFeedbackDialog .feedback-muted{color:#53655a;font-size:13px}
    #fvFeedbackDialog .feedback-error{color:#a22525}
    #fvFeedbackDialog .feedback-pages{display:flex;align-items:center;justify-content:space-between;gap:6px}
  `;
  document.head.append(styles);
  const button = document.createElement('button');
  button.id = 'fvFeedbackButton';
  button.type = 'button';
  button.textContent = '💬 Feedback';
  button.hidden = true;
  document.body.append(button);
  const dialog = document.createElement('dialog');
  dialog.id = 'fvFeedbackDialog';
  dialog.setAttribute('aria-labelledby','fvFeedbackTitle');
  // All markup is static; report contents are rendered using textContent.
  dialog.innerHTML = `<div class="feedback-head"><h2 id="fvFeedbackTitle">Help us grow</h2><button type="button" id="fvFeedbackClose" aria-label="Close feedback">✕</button></div>
  <p class="feedback-muted">Tell Samantha what is working and what would make FlockVault easier to use.</p>
  <nav aria-label="Feedback views">
    <button type="button" id="fvFeedbackNew">Send feedback</button>
    <button type="button" id="fvFeedbackMine">My reports</button>
    <button type="button" id="fvFeedbackInbox" hidden>Admin inbox</button>
  </nav>
  <form id="fvFeedbackForm">
    <fieldset id="fvFeedbackFields">
      <label for="fvFeedbackKind">What would you like to share?</label>
      <select id="fvFeedbackKind" required><option value="bug">🐛 Report a bug</option><option value="idea">💡 Suggest a feature</option><option value="improvement">🛠 Improve something</option><option value="praise">💚 Something I love</option></select>
      <label for="fvFeedbackFeature">Which part of FlockVault?</label>
      <select id="fvFeedbackFeature" required></select>
      <div id="fvFeedbackSeverityWrap"><label for="fvFeedbackSeverity">How serious is it?</label><select id="fvFeedbackSeverity"><option value="minor">Minor inconvenience</option><option value="difficult">Makes my work difficult</option><option value="blocked">Prevents me completing a task</option><option value="data_loss">Missing or lost farm data</option></select></div>
      <label for="fvFeedbackDescription">Tell us what happened or what could be better</label>
      <textarea id="fvFeedbackDescription" required minlength="5" maxlength="3000" placeholder="What were you trying to do? What would help?"></textarea>
      <p class="feedback-muted">Your account email, app version, device type and submission time accompany your report. Do not include passwords, private financial details, or other sensitive records.</p>
      <button id="fvFeedbackSubmit" type="submit">Send to Samantha</button>
    </fieldset>
    <p id="fvFeedbackFormStatus" role="status" aria-live="polite"></p>
  </form>
  <section id="fvFeedbackList" hidden>
    <div class="feedback-head"><h3 id="fvFeedbackListTitle">My reports</h3><button id="fvFeedbackRefresh" type="button">Refresh</button></div>
    <div id="fvFeedbackFilterWrap" hidden><label for="fvFeedbackFilter">Filter by status</label><select id="fvFeedbackFilter"><option value="received">New reports</option><option value="">All statuses</option><option value="review">Under review</option><option value="progress">In progress</option><option value="resolved">Resolved</option></select></div>
    <p id="fvFeedbackListStatus" role="status" aria-live="polite"></p>
    <div id="fvFeedbackRows"></div>
    <div class="feedback-pages"><button type="button" id="fvFeedbackPrev">Previous</button><span id="fvFeedbackPage"></span><button type="button" id="fvFeedbackNext">Next</button></div>
  </section>`;
  document.body.append(dialog);
  const $ = id => dialog.querySelector('#' + id);
  const features = ['Dashboard','Flock & pens','Register / edit birds','Egg collection','Incubation','Hatch results','Nursery & brooders','Breeding','Feed & inventory','Sales & expenses','Photos & receipts','Daily chores','Backup & reports','Account & login','Other'];
  for (const feature of features) $('fvFeedbackFeature').add(new Option(feature,feature));
  const statusNames = {received:'Received',review:'Under review',progress:'In progress',resolved:'Resolved'};
  const kindNames = {bug:'Bug',idea:'Feature suggestion',improvement:'Improvement',praise:'Positive feedback'};
  const severityNames = {minor:'Minor',difficult:'Difficult',blocked:'Task blocked',data_loss:'Potential data loss'};
  let snapshot = null, admin = false, mode = 'new', page = 0, listRequest = 0, pending = null, sending = false, lastPoll = 0;
  function account() {
    const a = readAccount();
    return a?.api?.supabaseUrl === project && a?.ctx?.farm_id && a?.me?.id ? a : null;
  }
  function same(a) {
    const now = account();
    return !!a && !!now && now.api === a.api && now.me.id === a.me.id && now.ctx.farm_id === a.ctx.farm_id;
  }
  function status(id,text,error=false) { const el=$(id); el.textContent=text; el.className=error?'feedback-error':''; }
  function add(parent,tag,value,className) {
    const el=document.createElement(tag); el.textContent=value; if(className)el.className=className; parent.append(el); return el;
  }
  function toggleSeverity() {
    const bug=$('fvFeedbackKind').value==='bug';
    $('fvFeedbackSeverityWrap').hidden=!bug;
    $('fvFeedbackSeverity').disabled=!bug;
  }
  function deviceType() {
    const ua=navigator.userAgent || '';
    if(/iPad|Tablet|Android(?!.*Mobile)/i.test(ua) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1))return 'tablet';
    if(/Mobi|iPhone/i.test(ua))return 'phone';
    return 'desktop';
  }
  function chooseFeature() {
    const current=document.querySelector('#fv46sub [aria-current="true"]')?.textContent || '';
    const match=features.find(f=>f.toLowerCase()===current.trim().toLowerCase());
    if(match) $('fvFeedbackFeature').value=match;
  }
  function reset() {
    listRequest++; admin=false; mode='new'; page=0; pending=null;
    $('fvFeedbackForm').reset(); toggleSeverity(); $('fvFeedbackRows').replaceChildren();
    $('fvFeedbackInbox').hidden=true; $('fvFeedbackFields').disabled=false;
    status('fvFeedbackFormStatus',''); status('fvFeedbackListStatus','');
    button.textContent='💬 Feedback';
    if(dialog.open)dialog.close();
  }
  async function checkAdmin(a) {
    try {
      const {data,error}=await a.api.rpc('fv_feedback_is_admin');
      if(!same(a)||snapshot?.me.id!==a.me.id)return;
      admin=!error && data===true;
      $('fvFeedbackInbox').hidden=!admin;
      if(!admin){button.textContent='💬 Feedback';if(mode==='admin'&&dialog.open)show('mine');return;}
      const {count,error:ce}=await a.api.from('fv_feedback').select('id',{head:true,count:'exact'}).eq('status','received');
      if(same(a)&&admin)button.textContent=!ce&&count>0?'💬 Feedback · '+count+' new':'💬 Feedback';
    } catch {
      if(same(a)){admin=false;$('fvFeedbackInbox').hidden=true;button.textContent='💬 Feedback';}
    }
  }
  function sync() {
    const a=account(), changed=!snapshot!==!a || (a && (snapshot?.api!==a.api || snapshot?.me.id!==a.me.id || snapshot?.ctx.farm_id!==a.ctx.farm_id));
    if(changed){reset();snapshot=a;lastPoll=0;}
    button.hidden=!a;
    if(a && (Date.now()-lastPoll>60000)){lastPoll=Date.now();void checkAdmin(a);}
  }
  function show(next) {
    if(next==='admin' && !admin)return;
    mode=next; page=0; listRequest++;
    $('fvFeedbackForm').hidden=next!=='new';
    $('fvFeedbackList').hidden=next==='new';
    if(next==='new'){chooseFeature();return;}
    $('fvFeedbackListTitle').textContent=next==='admin'?'Founding Flock inbox':'My reports';
    $('fvFeedbackFilterWrap').hidden=next!=='admin';
    void loadList();
  }
  async function loadList() {
    const a=account(), m=mode, p=page, request=++listRequest;
    if(!a || m==='new' || (m==='admin'&&!admin))return;
    const active=()=>same(a) && mode===m && request===listRequest && dialog.open;
    const root=$('fvFeedbackRows');root.replaceChildren();
    $('fvFeedbackPrev').disabled=true;$('fvFeedbackNext').disabled=true;
    $('fvFeedbackPage').textContent='Page '+(p+1);
    status('fvFeedbackListStatus','Loading reports…');
    try {
      let q=a.api.from('fv_feedback').select('id,author_id,author_email,kind,feature,severity,description,app_version,device_type,created_at,status,admin_reply,updated_at');
      if(m==='mine')q=q.eq('author_id',a.me.id);
      else if($('fvFeedbackFilter').value)q=q.eq('status',$('fvFeedbackFilter').value);
      const {data,error}=await q.order('created_at',{ascending:false}).order('id',{ascending:false}).range(p*20,p*20+20);
      if(!active())return;
      if(error)throw error;
      const rows=(data||[]).slice(0,20);
      // Data-loss reports appear first within each fetched page.
      rows.sort((x,y)=>Number(y.severity==='data_loss')-Number(x.severity==='data_loss'));
      status('fvFeedbackListStatus',rows.length?rows.length+' report(s) on this page.':'No reports here yet.');
      $('fvFeedbackPrev').disabled=p===0;$('fvFeedbackNext').disabled=(data||[]).length<=20;
      for(const r of rows){
        const card=document.createElement('article'); card.className='feedback-card';root.append(card);
        add(card,'h3',kindNames[r.kind]+' · '+r.feature);
        add(card,'p',statusNames[r.status]||r.status);
        if(r.severity)add(card,'p',severityNames[r.severity]||r.severity,r.severity==='data_loss'?'feedback-critical':'feedback-muted');
        if(m==='admin')add(card,'p',r.author_email||'Account '+r.author_id,'feedback-muted');
        add(card,'p',new Date(r.created_at).toLocaleString()+' · '+r.device_type+' · '+r.app_version,'feedback-muted');
        add(card,'p',r.description,'feedback-description');
        if(r.admin_reply)add(card,'p','Samantha: '+r.admin_reply,'feedback-description');
        if(m==='admin'&&admin)renderReply(card,r,a);
      }
    }catch{
      if(active())status('fvFeedbackListStatus','Reports could not load. Try refreshing when connected, or ask the administrator if feedback has been enabled.',true);
    }
  }
  function renderReply(card,row,a) {
    const label=add(card,'label','Status');
    const select=document.createElement('select');select.id='fvs-'+row.id;label.htmlFor=select.id;
    for(const key of Object.keys(statusNames))select.add(new Option(statusNames[key],key));
    select.value=row.status;card.append(select);
    const replyLabel=add(card,'label','Reply to tester');
    const reply=document.createElement('textarea');reply.id='fvr-'+row.id;replyLabel.htmlFor=reply.id;reply.maxLength=2000;reply.value=row.admin_reply||'';card.append(reply);
    const save=add(card,'button','Save response');save.type='button';
    const state=add(card,'p','');state.setAttribute('role','status');
    save.onclick=async()=>{
      if(!same(a)||!admin||save.disabled)return;
      save.disabled=true;state.textContent='Saving…';
      try{
        const {data,error}=await a.api.rpc('fv_update_feedback',{p_id:row.id,p_status:select.value,p_reply:reply.value.trim()});
        if(!same(a)||!admin)return;
        if(error||data!==row.id)throw error||Error('Not confirmed');
        state.textContent='Saved.';void checkAdmin(a);void loadList();
      }catch{if(same(a))state.textContent='Response was not confirmed. Refresh and try again.';}
      finally{save.disabled=false;}
    };
  }
  $('fvFeedbackKind').onchange=toggleSeverity;
  $('fvFeedbackForm').addEventListener('submit',async e=>{
    e.preventDefault();
    const a=account(), form=$('fvFeedbackForm');
    if(!a || sending || !form.reportValidity())return;
    const description=$('fvFeedbackDescription').value.trim();
    if(description.length<5){status('fvFeedbackFormStatus','Enter at least five characters.',true);return;}
    const payload={p_kind:$('fvFeedbackKind').value,p_feature:$('fvFeedbackFeature').value,p_severity:$('fvFeedbackKind').value==='bug'?$('fvFeedbackSeverity').value:null,p_description:description,p_app_version:version,p_device_type:deviceType()};
    // Keep a single ID for an unchanged report across network retries.
    const signature=JSON.stringify(payload);
    if(!pending||pending.signature!==signature)pending={signature,id:crypto.randomUUID()};
    const id=pending.id;
    sending=true;$('fvFeedbackFields').disabled=true;status('fvFeedbackFormStatus','Sending feedback…');
    try{
      const {data,error}=await a.api.rpc('fv_submit_feedback',{p_id:id,...payload});
      if(!same(a))return;
      if(error||data!==id)throw error||Error('Not confirmed');
      form.reset();toggleSeverity();pending=null;status('fvFeedbackFormStatus','Thank you! Your feedback was received. You can follow its status in My reports.');
      if(admin)void checkAdmin(a);
    }catch{
      if(same(a))status('fvFeedbackFormStatus','Your report was not confirmed. Keep your text and try again when connected. If the service is unavailable, check My reports before editing and resubmitting.',true);
    }finally{
      sending=false;if(same(a)){$('fvFeedbackFields').disabled=false;toggleSeverity();}
    }
  });
  $('fvFeedbackClose').onclick=()=>dialog.close();
  $('fvFeedbackNew').onclick=()=>show('new');
  $('fvFeedbackMine').onclick=()=>show('mine');
  $('fvFeedbackInbox').onclick=()=>show('admin');
  $('fvFeedbackRefresh').onclick=()=>{const a=account();if(a)void checkAdmin(a);void loadList();};
  $('fvFeedbackFilter').onchange=()=>{page=0;void loadList();};
  $('fvFeedbackPrev').onclick=()=>{if(page>0){page--;void loadList();}};
  $('fvFeedbackNext').onclick=()=>{page++;void loadList();};
  button.onclick=()=>{sync();if(!account())return;if(!dialog.open)dialog.showModal();show('new');void checkAdmin(account());};
  dialog.addEventListener('close',()=>{listRequest++;});
  toggleSeverity();sync();setInterval(sync,15000);
  return sync;
};
