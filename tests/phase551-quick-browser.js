(async()=>{
 const $=id=>document.getElementById(id),assert=(ok,m)=>{if(!ok)throw Error(m)};
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 const btn=id=>document.querySelector('#fv551Actions [data-fv551-action="'+id+'"]');
 let writes=0,scrolled=null;const scroll=Element.prototype.scrollIntoView;Element.prototype.scrollIntoView=function(...args){scrolled=this;return scroll.apply(this,args);};
 document.addEventListener('submit',e=>{writes++;e.preventDefault();},true);
 document.addEventListener('click',e=>{if(e.target.closest('button[id*="Save"],button[id*="save"]'))writes++;},true);
 try{
  assert(!$('fv551Nav').hidden&&!$('fv551Dashboard').hidden,'Owner shortcuts hidden');
  assert($('fv551DashActions').querySelectorAll('button').length===4,'Dashboard shortcuts missing');
  $('fv551Nav').click();assert(!$('fv551QuickPanel').classList.contains('fv46off'),'Persistent Quick Log navigation failed');
  assert($('fv551Actions').querySelectorAll('button').length===__quickExpected.length,'Actions missing');
  $('fv551Search').value='incubator reading';$('fv551Search').dispatchEvent(new Event('input'));assert($('fv551Actions').querySelectorAll('button').length===1&&btn('hatch-reading'),'Search inaccurate');
  $('fv551Search').value='not a real action';$('fv551Search').dispatchEvent(new Event('input'));assert($('fv551Actions').querySelectorAll('button').length===0&&$('fv551Status').textContent.includes('No matching'),'Empty state missing');
  $('fv551Search').value='';$('fv551Search').dispatchEvent(new Event('input'));
  const value=$('sType').value;
  for(const a of __quickExpected){
   const split=$('fv483EggPage'),isEgg=a.id==='egg'||a.id==='offline-eggs';
   const panel=isEgg&&split?.contains($(a.anchor))?split:$(a.panel),anchor=a.anchor?$(a.anchor):panel;
   assert(panel&&anchor&&panel.contains(anchor),'Wrong source form: '+a.id);
   $('fv551Nav').click();assert(btn(a.id),'Missing shortcut '+a.id);
   btn(a.id).click();
   assert(!panel.classList.contains('fv46off'),'Wrong destination: '+a.id);
   assert($('fv551QuickPanel').classList.contains('fv46off'),'Quick panel did not close');
   await delay(45);
   if(isEgg){assert(scrolled&&scrolled.contains(anchor),'Egg shortcut did not land at original field: '+a.id);if(a.id==='offline-eggs'&&anchor.closest('details'))assert(anchor.closest('details').open,'Offline queue stayed collapsed');}
  }
  $('fv551Nav').click();btn('sales').click();await delay(80);
  assert(scrolled&&scrolled.contains($('sType')),'Did not land at original sale form (last '+(scrolled?.id||scrolled?.tagName||'none')+', panel '+getComputedStyle($('salesPanel')).display+', input '+getComputedStyle($('sType')).display+')');
  assert($('sType').value===value&&writes===0,'A shortcut edited or saved a record');
  $('fv551Nav').click();const previous=btn('sales');window.__qaBridge.manager=false;window.__qaBridge.ctx.role='member';await delay(500);
  assert($('fv551Nav').hidden&&$('fv551QuickPanel').hidden&&$('fv551Dashboard').hidden,'Member shortcuts exposed');
  previous.click();assert($('salesPanel').classList.contains('fv46off'),'Stale private shortcut bypassed roles');
  window.__qaBridge={ctx:{farm_id:'new',role:'owner'},me:{id:'newUser'},manager:true};await delay(500);
  assert(!$('fv551Nav').hidden,'Next owner session failed');$('fv551Nav').click();assert($('fv551Search').value==='','Search was not reset on new farm');
  window.__qaBridge=null;await delay(500);assert($('fv551Nav').hidden&&$('fv551QuickPanel').hidden&&$('fv551Dashboard').hidden,'Sign-out did not clear shortcut access');
  $('qa-result').textContent='PASS: '+($('fv483EggPage')?'split egg page':'original egg page')+'; actual navigation, '+__quickExpected.length+' source forms, dashboard shortcuts, search, direct form landing, no save or input changes, role/session protection';document.body.dataset.qaResult='pass';
 }catch(e){$('qa-result').textContent='FAIL: '+e.stack;document.body.dataset.qaResult='fail';}
})();
