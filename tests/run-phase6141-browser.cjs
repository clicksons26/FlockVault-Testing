'use strict';
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const base='http://127.0.0.1:8765/tests/';
(async()=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'fv612-chrome-'));
 const chrome=spawn(process.env.FV_CHROMIUM||'google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
 let log='',spawnError;chrome.stderr.on('data',d=>{log=(log+d).slice(-5000)});chrome.on('error',e=>{spawnError=e});
 let ws;
 try{
  const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(portFile);i++){if(spawnError||chrome.exitCode!==null)throw Error('Chrome launch failed: '+(spawnError||chrome.exitCode));await delay(150);}
  assert.ok(fs.existsSync(portFile),'Chrome did not open debugging port');
  const port=fs.readFileSync(portFile,'utf8').split('\n')[0];
  const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();const tab=tabs.find(t=>t.type==='page');assert.ok(tab,'No Chrome page');ws=new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})});
  let id=0;const pending=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){const {resolve,reject}=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(m.error.message)):resolve(m.result);}});
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}));setTimeout(()=>{if(pending.delete(n))reject(Error('CDP timeout '+method));},10000).unref()});
  await cdp('Page.enable');await cdp('Runtime.enable');
  for(const fixture of ['phase6141-edit-fixture.generated.html','phase614-cleanup-fixture.generated.html','phase613-data-health-fixture.generated.html','phase612-search-fixture.generated.html','phase611-cleanup-fixture.generated.html','phase610-navigation-fixture.generated.html']){
   for(const [w,h] of [[1280,900],[390,844]]){
    await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
    await cdp('Page.navigate',{url:base+fixture+'?size='+w});let found=null;
    for(let i=0;i<350;i++){await delay(100);const r=await cdp('Runtime.evaluate',{expression:'JSON.stringify({url:location.href, result:document.body?.dataset.qaResult || document.documentElement.dataset.qaResult, message:document.getElementById("qa-result")?.textContent})',returnByValue:true}).catch(()=>null);if(r?.result?.value){const value=JSON.parse(r.result.value);if(value.url.includes(fixture+'?size='+w)&&['pass','fail'].includes(value.result)&&value.message){found=value;break;}}}
    console.log(fixture,w,found?.message||'No QA result');assert.ok(found?.result==='pass','Browser check failed: '+JSON.stringify(found));
   }
  }
 }catch(e){console.error(log);throw e;}finally{ws?.close();chrome.kill('SIGTERM');setTimeout(()=>{try{fs.rmSync(profile,{recursive:true,force:true})}catch{}},500).unref()}
})().catch(e=>{console.error(e);process.exitCode=1});
