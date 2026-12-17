'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const panel=html.match(/<section class="panel fv46off" id="fv54CalendarPanel"[\s\S]*?<\/section>/)?.[0];
assert(panel,'Calendar panel is integrated');
assert(html.includes('window.fv54CalendarSync?.()')&&html.includes('src="./farm-calendar.js"'));
assert(html.includes("['fv54CalendarPanel','Farm calendar']"));
const css=html.match(/<style>[\s\S]*?<\/style>/)?.[0]||'';
fs.writeFileSync(path.join(__dirname,'phase54-calendar-fixture.generated.html'),`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'none';"><title>Isolated calendar QA</title>${css}<style>body{padding:10px;margin:0}main{max-width:100%}</style></head><body><main>${panel.replace('panel fv46off','panel')}</main><pre id="qa-result">RUNNING</pre><script src="./phase54-mock-browser.js"></script><script src="../smart-farm-assistant.js"></script><script src="../reservations-center.js"></script><script src="../farm-calendar.js"></script><script src="./phase54-browser-test.js"></script></body></html>`);
