const {notificationCapability,requestDevicePermission,showTestNotification}=require('../smart-farm-assistant.js');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
(async()=>{
 let permission='default',prompts=0,delivered=[],active=true,scope='https://example.test/FlockVault-Testing/',current=true;
 const env={isSecureContext:true,location:{href:scope+'?v=530'},Notification:{get permission(){return permission},requestPermission(){prompts++;permission='granted';return Promise.resolve(permission)}},navigator:{serviceWorker:{getRegistration:async()=>({active,scope,async showNotification(title,opts){delivered.push({title,opts})}})}}};
 assert.equal(notificationCapability({}), 'unavailable');assert.equal(notificationCapability(env),'default');assert.equal(prompts,0);
 await assert.rejects(showTestNotification(env,()=>true));assert.equal(delivered.length,0);
 assert.equal(await requestDevicePermission(env),'granted');assert.equal(prompts,1);
 await requestDevicePermission(env);assert.equal(prompts,1);await showTestNotification(env,()=>current);
 assert.equal(delivered.length,1);assert.equal(delivered[0].title,'FlockVault BETA · Test notification');assert.deepEqual(delivered[0].opts.data,{fv530Test:true});
 scope='https://example.test/FlockVault-Web/';await assert.rejects(showTestNotification(env,()=>true));scope='https://example.test/FlockVault-Testing/';
 active=false;await assert.rejects(showTestNotification(env,()=>true));active=true;current=false;await assert.rejects(showTestNotification(env,()=>current));current=true;
 env.navigator.serviceWorker.getRegistration=async()=>{current=false;return {active:true,scope,showNotification:async()=>{throw Error('must not deliver')}}};await assert.rejects(showTestNotification(env,()=>current),/Account changed/);
 permission='denied';assert.equal(await requestDevicePermission(env),'denied');assert.equal(prompts,1);assert.equal(delivered.length,1);
 // Verify click routing is limited to this worker's scope and the test tag.
 const listeners={},focused=[],opened=[];const self={location:{origin:'https://example.test'},registration:{scope},addEventListener:(k,f)=>listeners[k]=f,clients:{matchAll:async()=>[{url:'https://example.test/FlockVault-Web/',focus:async()=>focused.push('wrong')},{url:scope+'?v=530',focus:async()=>focused.push('correct')}],openWindow:async u=>opened.push(u)}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../service-worker.js'),'utf8'),{self,URL,console});
 let closed=0,pending;const e={notification:{tag:'flockvault-530-test',data:{fv530Test:true},close(){closed++}},waitUntil(p){pending=p}};
 listeners.notificationclick(e);await pending;assert.deepEqual(focused,['correct']);assert.equal(closed,1);assert.equal(opened.length,0);
 self.clients.matchAll=async()=>[];listeners.notificationclick(e);await pending;assert.deepEqual(opened,[scope]);
 e.notification.tag='unknown';listeners.notificationclick(e);assert.equal(closed,2);
 console.log('PASS: explicit permission, no unauthorized test, correct worker scope, account change, privacy-safe payload, scoped click routing.');
})().catch(e=>{console.error(e);process.exitCode=1});
