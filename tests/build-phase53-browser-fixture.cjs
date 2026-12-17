// Test-only page assembled from the exact integrated app's UI fragments.
// Contains no app login code, real keys, network connector or production data.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
function section(id){const tag=[...html.matchAll(/<section\b[^>]*>/gi)].find(m=>new RegExp('\\bid="'+id+'"').test(m[0]));if(!tag)throw Error('Missing '+id);const from=tag.index, re=/<\/?section\b[^>]*>/gi;re.lastIndex=from;let depth=0,m;while((m=re.exec(html))){depth+=m[0].startsWith('</')?-1:1;if(depth===0)return html.slice(from,re.lastIndex)}throw Error('Unclosed '+id)}
const baseStyle=html.match(/<style>([\s\S]*?)<\/style>/)?.[1]||'';
const fixture='<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Synthetic Phase 53 browser QA</title><style>'+baseStyle+'\nbody{padding:8px}#qa-result{white-space:pre-wrap}</style></head><body><main>'+section('salesPanel').replace('class="panel hidden"','class="panel"')+section('fvBackupPanel')+'</main><pre id="qa-result">RUNNING</pre><script src="/sales-center.js"></script><script src="/reservations-center.js"></script><script src="/backup-center.js"></script><script src="/tests/phase53-browser-flow.js"></script></body></html>';
fs.writeFileSync(path.join(root,'tests','phase53-browser-fixture.generated.html'),fixture);
