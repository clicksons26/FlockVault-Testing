'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),h=fs.readFileSync(path.join(root,'index.html'),'utf8');
const panel=h.match(/<section id="fv543Trades"[\s\S]*?<\/section>/)?.[0];
assert(panel&&h.includes('window.fvInitTradeCenter')&&h.includes('fvTradeCenter?.sync()')&&h.includes('src="./trade-center.js"'));
const css=h.match(/<style>[\s\S]*?<\/style>/)?.[0]||'';
fs.writeFileSync(path.join(__dirname,'phase543-trade-fixture.generated.html'),`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'none';">${css}<style>body{padding:8px}main{max-width:100%}</style><title>Isolated trade UI QA</title></head><body><main>${panel}</main><pre id="qa-result">RUNNING</pre><script src="../trade-center.js"></script><script src="./phase543-trade-browser.js"></script></body></html>`);
