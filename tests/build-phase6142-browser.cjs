'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const full=fs.readFileSync('index.html','utf8'),nav=full.match(/<script id="fv46script">([\s\S]*?)<\/script>/)?.[1],split=full.match(/<script id="fv483split">([\s\S]*?)<\/script>/)?.[1];assert(nav&&split&&full.includes('bird-profile-editor.js'));
const a=full.indexOf('function fvBirdEditableCard(card,r){'),b=full.indexOf('\nasync function fvBirdTrashList',a);assert(a>0&&b>a);
const actual=full.slice(a,b);
const harness="(()=>{let manager=true;const text=(p,t,v)=>{const e=document.createElement(t);e.textContent=v;p.append(e);return e;},fvStatus=r=>r.payload.status||'active',soldBird=r=>fvStatus(r)==='sold',fvArchivedStatuses=new Set(['deceased','inactive']);"+actual+"\nwindow.qaMakeFlockCard=(r)=>{const c=document.createElement('div');c.className='card';c.dataset.fv612Record=r.id;document.getElementById('birds').append(c);fvBirdEditableCard(c,r);return c;};})();";
const clean=full.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<\/body>\s*<\/html>\s*$/i,'');
fs.writeFileSync('tests/phase6142-bird-editor-fixture.generated.html',clean+'<pre id="qa-result">Running</pre><script src="../breeding-planner.js"></script><script src="phase571-mock.js"></script><script>'+split+'</script><script>'+nav+'</script><script>'+harness+'</script><script src="../bird-profile-editor.js"></script><script src="phase6142-browser.js"></script></body></html>');
