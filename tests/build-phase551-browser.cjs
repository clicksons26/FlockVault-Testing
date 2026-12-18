const fs=require('node:fs'),assert=require('node:assert/strict'),{actions}=require('../quick-log.js');
const html=fs.readFileSync('index.html','utf8'),nav=html.match(/<script id="fv46script">([\s\S]*?)<\/script>/)?.[1],actualSplit=html.match(/<script id="fv483split">([\s\S]*?)<\/script>/)?.[1];
assert(nav&&nav.includes('fvInitQuickLog?.(bridge)'));assert(html.includes("['fv551QuickPanel','Quick log']"));
const stripped=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<\/body>\s*<\/html>\s*$/i,'');
for(const a of actions){assert(stripped.includes('id="'+a.panel+'"'),a.panel);if(a.anchor)assert(stripped.includes('id="'+a.anchor+'"'),a.anchor);}
function write(file,split,realNav){
 const setup='window.__qaBridge={ctx:{farm_id:"farm",role:"owner"},me:{id:"user"},manager:true};window.__fvBreedingResultsBridge=()=>window.__qaBridge;document.getElementById("viewer").classList.remove("hidden");for(const id of new Set(__quickExpected.map(a=>a.panel).concat(["commandCenter","careManager","receiptManager"])))document.getElementById(id)?.classList.remove("hidden");';
 fs.writeFileSync('tests/'+file,stripped+'<pre id="qa-result">Running</pre><script>window.__quickExpected='+JSON.stringify(actions)+';</script><script src="../quick-log.js"></script><script>'+setup+'\n'+(split||'')+'</script><script>'+realNav+'</script><script src="phase551-quick-browser.js"></script></body></html>');
}
write('phase551-quick-fixture.generated.html',actualSplit,nav);
if(!actualSplit){
 // Exercise BETA's original layout AND the LIVE-style relocation of the real egg controls.
 const synthetic=`(()=>{const $=id=>document.getElementById(id),page=document.createElement('section');page.id='fv483EggPage';page.className='panel fv46off';$('fvBreedingPanel').before(page);page.append($('fv414Pair').closest('.card'));const detail=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Offline egg collection';detail.append(summary,$('fv438Panel'));page.append(detail);})();`;
 const splitNav=nav.replace("Hatching:[","Hatching:[['fv483EggPage','Egg Collection'],");assert(splitNav!==nav);
 write('phase551-quick-split-fixture.generated.html',synthetic,splitNav);
}
