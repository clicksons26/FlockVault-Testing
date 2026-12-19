const fs=require('fs'),assert=require('assert/strict');
const html=fs.readFileSync('index.html','utf8');
const scripts=['phase414-egg-season','fv483split','fv46script'].map(id=>{const m=html.match(new RegExp('<script id="'+id+'">([\\s\\S]*?)<\\/script>'));assert(m,id);return m[1]});
const clean=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<\/body>\s*<\/html>\s*$/i,'');
fs.writeFileSync('tests/phase552-egg-fixture.generated.html',clean+'<pre id="qa-result">Running</pre><script src="phase552-mock.js"></script><script src="../quick-log.js"></script><script>'+scripts.join('</script><script>')+'</script><script src="phase552-egg-browser.js"></script></body></html>');
