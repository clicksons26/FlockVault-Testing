'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const full=fs.readFileSync('index.html','utf8'),nav=full.match(/<script id="fv46script">([\s\S]*?)<\/script>/)?.[1],split=full.match(/<script id="fv483split">([\s\S]*?)<\/script>/)?.[1];assert(nav&&split&&full.includes('farm-data-health.js'));
const clean=full.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<\/body>\s*<\/html>\s*$/i,'');
fs.writeFileSync('tests/phase613-data-health-fixture.generated.html',clean+'<pre id="qa-result">Running</pre><script src="../breeding-planner.js"></script><script src="phase571-mock.js"></script><script>'+split+'</script><script>'+nav+'</script><script src="../farm-data-health.js"></script><script src="phase613-browser.js"></script></body></html>');
