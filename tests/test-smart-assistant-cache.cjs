const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const listeners={},stored=new Map();let offline=false,requests=0;
const self={location:{origin:'https://example.test'},addEventListener:(name,fn)=>listeners[name]=fn};
const caches={open:async()=>({match:async key=>stored.get(key),put:async(key,res)=>stored.set(key,res)})};
const response=()=>({ok:true,version:529,clone(){return this}});
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../service-worker.js'),'utf8'),{self,caches,URL,console,fetch:async(req,opt)=>{requests++;assert.equal(opt.cache,'no-cache');if(offline)throw Error('Offline');return response();}});
async function request(){let result;listeners.fetch({request:{method:'GET',url:'https://example.test/FlockVault-Testing/smart-farm-assistant.js'},respondWith:p=>result=p});return result;}
(async()=>{assert.equal((await request()).version,529);assert.equal(stored.get('./smart-farm-assistant.js').version,529);offline=true;assert.equal((await request()).version,529);assert.equal(requests,2);console.log('PASS: assistant script network-first update and offline fallback.');})().catch(e=>{console.error(e);process.exitCode=1});
