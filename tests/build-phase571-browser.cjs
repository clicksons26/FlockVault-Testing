const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8'),nav=html.match(/<script id="fv46script">([\s\S]*?)<\/script>/)?.[1],split=html.match(/<script id="fv483split">([\s\S]*?)<\/script>/)?.[1];assert(nav&&nav.includes('fvInitBreedingPlanner?.(bridge)'));assert(html.includes('id="fv571Panel"')&&html.includes('id="fv570Panel"'));
const clean=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<\/body>\s*<\/html>\s*$/i,'');
fs.writeFileSync('tests/phase571-breeding-fixture.generated.html',clean+'<pre id="qa-result">Running</pre><script src="../breeding-planner.js"></script><script src="phase571-mock.js"></script><script>'+split+'</script><script>'+nav+'</script><script src="phase571-browser.js"></script></body></html>');
