'use strict';
(function () {
  const MAX_QTY=100000, MAX_PRICE=999999999, MAX_ROWS=10000;
  const kinds=new Set(['bird','eggs','other']);
  const fields='id,farm_id,name,category,pack_qty,pack_label,price_cents,notes,archived,created_at,updated_at';
  function int(value,min,max){
    if(typeof value==='string'&&!/^\d+$/.test(value))return null;
    if(typeof value!=='string'&&typeof value!=='number')return null;
    const n=Number(value);return Number.isSafeInteger(n)&&n>=min&&n<=max?n:null;
  }
  function cents(value,legacy=false){
    if(typeof value!=='string'&&typeof value!=='number')return null;
    let v=String(value).trim();
    if(legacy){if(!/^\$?\s*(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(v))return null;v=v.replace(/^\$\s*/,'').replace(/,/g,'');}
    const m=/^(\d+)(?:\.(\d{1,2}))?$/.exec(v);if(!m)return null;
    const amount=Number(m[1])*100+Number((m[2]||'').padEnd(2,'0'));
    return Number.isSafeInteger(amount)&&amount>=0?amount:null;
  }
  function validateItem(v){
    const name=String(v.name||'').trim(),category=v.category,pack_label=String(v.pack_label||'').trim(),notes=String(v.notes||'').trim();
    const pack_qty=int(v.pack_qty,1,MAX_QTY),price_cents=cents(v.price);
    if(!name||name.length>120||!kinds.has(category)||!pack_label||pack_label.length>40||pack_qty===null||price_cents===null||price_cents<1||price_cents>MAX_PRICE||notes.length>500)throw Error('Enter a product name, valid category, whole-number pieces per pack, pack label, and positive price (two decimal places maximum).');
    return {name,category,pack_qty,pack_label,price_cents,notes};
  }
  function quote(item,packCount){
    if(!item||item.archived||!kinds.has(item.category))throw Error('Choose an active catalog item.');
    const n=int(packCount,1,MAX_QTY),q=int(item.pack_qty,1,MAX_QTY),p=int(item.price_cents,1,MAX_PRICE);
    if(n===null||q===null||p===null||n*q>MAX_QTY)throw Error('Enter a whole number of packs (maximum 100,000 total pieces).');
    const quantity=n*q,amount=n*p;
    if(!Number.isSafeInteger(amount))throw Error('Sale total exceeds the supported amount.');
    return {quantity,amount_cents:amount,sale_type:item.category==='bird'?(quantity===1?'single':'group'):item.category,description:String(item.name).slice(0,160),pack_count:n};
  }
  function flag(v){return v===true||v===1||v==='1'||typeof v==='string'&&v.trim().toLowerCase()==='true'}
  function validDate(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v}
  function summarize(rows,month){
    if(!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month))throw Error('Choose a valid sales month.');
    let amount=0,count=0,birds=0,eggs=0,invalidAmount=0,invalidDate=0,invalidQty=0,unclassified=0;
    for(const r of rows){
      const p=r.payload||{};
      if(p.transaction_kind==='trade'||flag(p.is_test)||flag(p.voided)||flag(p.is_voided)||p._fv_trashed_at)continue;
      const date=p.sale_date||p.date;
      if(!validDate(date)){invalidDate++;continue}
      if(date.slice(0,7)!==month)continue;
      count++;
      const a=p.amount_cents==null?cents(p.total_amount??p.amount,true):int(p.amount_cents,0,Number.MAX_SAFE_INTEGER);
      if(a===null||!Number.isSafeInteger(amount+a))invalidAmount++;else amount+=a;
      const k=p.sale_type;
      if(k==='single'||k==='group'||k==='eggs'){
        const qty=int(p.quantity,1,MAX_QTY);
        if(qty===null)invalidQty++;else if(k==='eggs')eggs+=qty;else birds+=qty;
      }else if(k!=='other')unclassified++;
    }
    return {amount_cents:amount,count,birds,eggs,invalidAmount,invalidDate,invalidQty,unclassified};
  }
  const currency=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100);
  function localDay(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
  function initialize(getContext){
    const $=id=>document.getElementById(id),root=$('fv53SalesCenter');
    if(!root)return null;
    let identity='', catalog=[], sales=[], catalogReady=false, salesReady=false, editing=null, busy=false,catalogGen=0,salesGen=0,quoteItem=null;
    const say=(id,message,error=false)=>{const e=$(id);e.textContent=message;e.classList.toggle('fv53-error',error)};
    const make=(tag,value)=>{const e=document.createElement(tag);e.textContent=value;return e};
    const match=b=>!!(b?.api&&b?.ctx?.farm_id&&b?.me?.id&&b.manager===true);
    const sig=b=>match(b)?b.ctx.farm_id+':'+b.me.id:'';
    const current=b=>match(b)&&sig(b)===identity&&sig(getContext())===identity&&getContext()?.api===b.api;
    function clearForm(){
      editing=null;$('fv53CatalogForm').reset();$('fv53PackQty').value='1';$('fv53PackLabel').value='each';$('fv53Cancel').hidden=true;$('fv53Save').textContent='Save catalog item';
    }
    function controls(){
      $('fv53Save').disabled=busy||!catalogReady;
      $('fv53Cancel').disabled=busy;
      $('fv53QuoteItem').disabled=!catalogReady||busy;
      $('fv53QuotePacks').disabled=!catalogReady||busy;
      $('fv53ShowArchived').disabled=!catalogReady||busy;
      $('fv53Refresh').disabled=busy;
    }
    function renderSales(){
      for(const id of ['fv53Income','fv53Count','fv53BirdQty','fv53EggQty'])$(id).textContent='—';
      if(!salesReady)return;
      try{
        const r=summarize(sales,$('fv53Month').value);
        $('fv53Income').textContent=currency(r.amount_cents);
        $('fv53Count').textContent=String(r.count);$('fv53BirdQty').textContent=String(r.birds);$('fv53EggQty').textContent=String(r.eggs);
        const issues=[];if(r.invalidAmount)issues.push(r.invalidAmount+' monthly sale(s) have an invalid or missing amount');if(r.invalidDate)issues.push(r.invalidDate+' sale(s) have missing/invalid dates and cannot be assigned to a month');if(r.invalidQty)issues.push(r.invalidQty+' sale(s) have an invalid quantity');if(r.unclassified)issues.push(r.unclassified+' legacy sale(s) have no recognized type');
        say('fv53SalesStatus','Actual non-voided, non-trashed sales only. Gross income, not profit. '+(issues.length?'Incomplete totals: '+issues.join('; ')+'.':''),issues.length>0);
      }catch(e){say('fv53SalesStatus',e.message,true)}
    }
    function renderQuote(){
      quoteItem=null;$('fv53Fill').disabled=true;
      const item=catalog.find(r=>r.id===$('fv53QuoteItem').value&&!r.archived);
      if(!catalogReady||!item){say('fv53Quote','Choose a product to calculate the sale total.');return}
      try{const q=quote(item,$('fv53QuotePacks').value);quoteItem={item,q};say('fv53Quote',q.pack_count+' × '+item.pack_label+' · '+q.quantity+' total pieces · '+currency(q.amount_cents));$('fv53Fill').disabled=busy}
      catch(e){say('fv53Quote',e.message,true)}
    }
    function renderCatalog(){
      const list=$('fv53CatalogRows'),select=$('fv53QuoteItem'),old=select.value;
      list.replaceChildren();select.replaceChildren();
      const placeholder=make('option','Choose a catalog item');placeholder.value='';select.append(placeholder);
      const active=catalog.filter(r=>!r.archived).sort((a,b)=>a.name.localeCompare(b.name));
      for(const r of active){const o=make('option',r.name+' · '+currency(Number(r.price_cents))+' / '+r.pack_label);o.value=r.id;select.append(o)}
      select.value=active.some(r=>r.id===old)?old:'';
      const display=catalog.filter(r=>$('fv53ShowArchived').checked||!r.archived).sort((a,b)=>a.name.localeCompare(b.name));
      if(catalogReady&&!display.length)list.append(make('p','No catalog items yet. Add your first price above.'));
      for(const r of display){
        const card=make('div','');card.className='fv53-item';
        const title=make('p',r.name+(r.archived?' · Archived':''));title.className='fv53-item-title';card.append(title,make('p',currency(Number(r.price_cents))+' / '+r.pack_label+' · '+r.pack_qty+' piece(s) per pack'));
        if(r.notes)card.append(make('p',r.notes));
        const actions=make('div','');actions.className='fv53-actions';
        const button=(label,fn)=>{const e=make('button',label);e.type='button';e.className='secondary';e.disabled=busy;e.onclick=fn;actions.append(e)};
        if(!r.archived){
          button('Prepare sale',()=>{$('fv53QuoteItem').value=r.id;$('fv53QuotePacks').value='1';renderQuote();$('fv53QuoteItem').focus()});
          button('Edit price / product',()=>{if(busy)return;editing=r;$('fv53Name').value=r.name;$('fv53Category').value=r.category;$('fv53PackQty').value=r.pack_qty;$('fv53PackLabel').value=r.pack_label;$('fv53Price').value=(Number(r.price_cents)/100).toFixed(2);$('fv53Notes').value=r.notes||'';$('fv53Save').textContent='Save changes';$('fv53Cancel').hidden=false;$('fv53Name').focus()});
        }
        button(r.archived?'Restore':'Archive',()=>archive(r));
        card.append(actions);list.append(card);
      }
      controls();renderQuote();
    }
    async function pageAll(b,table,columns,filter){
      const rows=[];
      for(let offset=0;offset<=MAX_ROWS;offset+=500){
        let q=b.api.from(table).select(columns).eq('farm_id',b.ctx.farm_id);
        if(filter)q=filter(q);
        const {data,error}=await q.order('id',{ascending:true}).range(offset,offset+499);
        if(error)throw error;if(!current(b))throw Error('Farm session changed.');
        if(!Array.isArray(data))throw Error('Unexpected database response.');
        rows.push(...data);
        if(rows.length>MAX_ROWS)throw Error('Too many records for a reliable summary. Contact support.');
        if(data.length<500)return rows;
      }
      throw Error('Record limit reached. Contact support.');
    }
    async function refreshSales(){
      const b=getContext();if(!current(b))return;
      const generation=++salesGen;
      salesReady=false;sales=[];renderSales();say('fv53SalesStatus','Loading recorded sales…');
      try{
        const rows=await pageAll(b,'farm_records','id,payload',q=>q.eq('record_type','sale'));
        if(!current(b)||generation!==salesGen)return;sales=rows;salesReady=true;renderSales();
      }catch(e){if(current(b)&&generation===salesGen)say('fv53SalesStatus','Could not load sales: '+(e.message||'Please refresh.'),true)}
    }
    async function refreshCatalog(){
      const b=getContext();if(!current(b))return;
      const generation=++catalogGen;catalogReady=false;catalog=[];renderCatalog();say('fv53CatalogStatus','Loading your pricing catalog…');
      try{
        const rows=await pageAll(b,'fv_sales_catalog',fields);
        if(!current(b)||generation!==catalogGen)return;catalog=rows;catalogReady=true;renderCatalog();say('fv53CatalogStatus',rows.filter(r=>!r.archived).length+' active catalog item(s).');
      }catch(e){if(current(b)&&generation===catalogGen)say('fv53CatalogStatus','Pricing catalog unavailable. Refresh or contact support. '+(e.code==='42P01'||e.code==='PGRST205'?'Database setup is not installed.':''),true)}
    }
    function resetScope(){
      ++catalogGen;++salesGen;catalog=[];sales=[];catalogReady=false;salesReady=false;busy=false;quoteItem=null;clearForm();
      $('fv53QuotePacks').value='1';$('fv53ShowArchived').checked=false;$('fv53QuoteItem').value='';$('fv53Month').value=localDay().slice(0,7);
      say('fv53CatalogStatus','');say('fv53SalesStatus','Sign in to load recorded sales.');renderCatalog();renderSales();
    }
    function sync(){
      const b=getContext(),next=sig(b);
      if(next===identity){root.hidden=!next;return}
      const hadSession=!!identity;identity=next;resetScope();root.hidden=!next;
      if(hadSession){for(const id of ['sDescription','sBuyer','sNotes','sAmount'])if($(id))$(id).value='';if($('sBirdIds'))$('sBirdIds').selectedIndex=-1;if($('sQuantity'))$('sQuantity').value='1';}
      if(next){void refreshSales();void refreshCatalog()}
    }
    async function save(event){
      event.preventDefault();const b=getContext();if(!current(b)||busy||!catalogReady)return;
      let payload;try{payload=validateItem({name:$('fv53Name').value,category:$('fv53Category').value,pack_qty:$('fv53PackQty').value,pack_label:$('fv53PackLabel').value,price:$('fv53Price').value,notes:$('fv53Notes').value})}
      catch(e){say('fv53CatalogStatus',e.message,true);return}
      const edit=editing;busy=true;renderCatalog();say('fv53CatalogStatus','Saving catalog item…');
      try{
        let q=b.api.from('fv_sales_catalog');
        q=edit?q.update(payload).eq('farm_id',b.ctx.farm_id).eq('id',edit.id).eq('updated_at',edit.updated_at):q.insert({...payload,farm_id:b.ctx.farm_id});
        const {data,error}=await q.select(fields).maybeSingle();
        if(error)throw error;if(!data)throw Error('Item changed or is unavailable. Refresh before retrying.');
        if(!current(b))return;clearForm();await refreshCatalog();if(current(b)&&catalogReady)say('fv53CatalogStatus','Catalog item saved. No sale or inventory change.');
      }catch(e){if(current(b))say('fv53CatalogStatus','Could not save item: '+(e.message||'Please retry.'),true)}
      finally{if(current(b)){busy=false;renderCatalog()}}
    }
    async function archive(row){
      const b=getContext();if(!current(b)||busy||!catalogReady)return;
      if(!row.archived&&!window.confirm('Archive “'+row.name+'”? Existing sales will not change. You can restore this item anytime.'))return;
      busy=true;renderCatalog();
      try{
        const {data,error}=await b.api.from('fv_sales_catalog').update({archived:!row.archived}).eq('farm_id',b.ctx.farm_id).eq('id',row.id).eq('updated_at',row.updated_at).select(fields).maybeSingle();
        if(error)throw error;if(!data)throw Error('Item changed or is unavailable. Refresh before retrying.');
        if(!current(b))return;if(editing?.id===row.id)clearForm();await refreshCatalog();if(current(b)&&catalogReady)say('fv53CatalogStatus',row.archived?'Item restored.':'Item archived. Existing sales unchanged.');
      }catch(e){if(current(b))say('fv53CatalogStatus','Could not update item: '+(e.message||'Please retry.'),true)}
      finally{if(current(b)){busy=false;renderCatalog()}}
    }
    function fill(){
      const b=getContext();if(!current(b)||busy||!catalogReady||!quoteItem)return;
      const q=quoteItem.q;
      if($('sDescription').value.trim()||$('sAmount').value||$('sBirdIds').selectedOptions.length){
        if(!window.confirm('Replace the product, quantity, amount and selected birds in the current sale draft?'))return;
      }
      $('sDescription').value=q.description;$('sQuantity').value=String(q.quantity);$('sAmount').value=(q.amount_cents/100).toFixed(2);$('sType').value=q.sale_type;$('sBirdIds').selectedIndex=-1;
      if(!$('sDate').value)$('sDate').value=localDay();
      for(const id of ['sType','sQuantity','sBirdIds'])$(id).dispatchEvent(new Event('change',{bubbles:true}));
      say('fv53Quote','Sale form filled: '+q.quantity+' piece(s), '+currency(q.amount_cents)+'. Review, then save only if the transaction has occurred.');
      $('sDescription').focus();$('sDescription').scrollIntoView?.({block:'center',behavior:'smooth'});
    }
    $('fv53Month').value=localDay().slice(0,7);$('fv53Month').addEventListener('change',renderSales);
    $('fv53Refresh').onclick=()=>{sync();if(identity&&!busy)void Promise.all([refreshSales(),refreshCatalog()])};
    $('fv53CatalogForm').addEventListener('submit',save);
    $('fv53Cancel').onclick=()=>{if(!busy)clearForm()};
    $('fv53ShowArchived').addEventListener('change',renderCatalog);
    $('fv53QuoteItem').addEventListener('change',renderQuote);$('fv53QuotePacks').addEventListener('input',renderQuote);
    $('fv53Fill').onclick=fill;controls();sync();
    return {sync,refreshSales};
  }
  if(typeof window!=='undefined')window.fvInitSalesCenter=initialize;
  if(typeof module!=='undefined'&&module.exports)module.exports={validateItem,quote,summarize,cents,int};
})();
