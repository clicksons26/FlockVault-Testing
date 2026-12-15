const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'..','recovery.js'),'utf8');
const key='fv-beta-recovery-v1', base='https://clicksons26.github.io/FlockVault-Testing/recover.html';
const state=new Map([['fv-testing-family-session-v1','original farm token']]); const calls=[];
function local(){return new Proxy({getItem:k=>state.get(k)??null,setItem:(k,v)=>state.set(k,String(v)),removeItem:k=>state.delete(k)},{ownKeys:()=>[...state.keys()],getOwnPropertyDescriptor:()=>({enumerable:true,configurable:true})})}
function field(){return {hidden:true,value:'',disabled:false,textContent:'',classList:{toggle(){}},events:{},validity:'',setCustomValidity(v){this.validity=v},focus(){},reportValidity(){return true},addEventListener(t,fn){this.events[t]=fn},querySelector(){return this.button??=(field())},reset(){}}}
async function load(href, {foreign=false}={}){
 const fields=Object.fromEntries(['request','change','status','email','password','confirm'].map(k=>[k,field()]));
 fields.change.reportValidity=()=>!fields.confirm.validity;
 let ready, verified=false, cleanURL=null;
 const doc={getElementById:id=>fields[id],addEventListener:(type,fn)=>{assert.equal(type,'DOMContentLoaded');ready=fn}};
 const supabase={createClient(endpoint,anon,{auth}){assert.equal(auth.flowType,'pkce');assert.equal(auth.detectSessionInUrl,false);
  const s=auth.storage,k=auth.storageKey;return {auth:{
   async resetPasswordForEmail(email,{redirectTo}){calls.push(['reset',email,redirectTo]);s.setItem(k+'-code-verifier','verify/recovery');s.setItem(k+'-flow-testflow-code-verifier','verify/recovery');return {error:null}},
   async exchangeCodeForSession(code,opts){calls.push(['exchange',code,opts]);if(code!=='ok')return {error:{}};verified=true;s.setItem(k,'isolated recovery token');assert(!state.has(k));return {data:{session:{token:'token'},user:{id:'id',email:foreign?'wrong@example.invalid':'founder@example.invalid'},redirectType:'recovery'},error:null}},
   async getUser(){return {data:{user:{id:verified?'id':'wrong'}},error:null}},
   async updateUser({password}){assert(verified);calls.push(['update',password.length]);return {data:{user:{id:'id'}},error:null}},
   async signOut(opts){calls.push(['logout',opts.scope]);s.removeItem(k)}
  }}}
 };
 vm.runInNewContext(source,{URL,location:{href},history:{replaceState(_a,_b,p){cleanURL=p}},document:doc,window:{supabase},localStorage:local(),crypto:{randomUUID:()=>Math.random().toString(36).slice(2)},Date,console});
 await ready();return {fields,cleanURL};
}
const submit=f=>f.events.submit({preventDefault(){}});
(async()=>{
 let a=await load(base+'?attempt=bogus&code=ok');
 assert.equal(a.fields.change.hidden,true);assert.equal(calls.length,0);assert.equal(a.cleanURL,'/FlockVault-Testing/recover.html');
 a=await load(base);a.fields.email.value='founder@example.invalid';await submit(a.fields.request);
 const redirect=calls.at(-1)[2];assert(redirect.startsWith(base+'?attempt='));
 let b=await load(redirect+'&code=ok&sb_flow_id=testflow');assert.equal(b.fields.change.hidden,false);assert.equal(calls.at(-1)[2].flowId,'testflow');assert(!state.has(key));
 b.fields.password.value='StrongMockPw2026';b.fields.confirm.value='DifferentMockPw2026';await submit(b.fields.change);assert.equal(calls.at(-1)[0],'exchange');
 b.fields.confirm.value=b.fields.password.value;await submit(b.fields.change);assert.equal(calls.at(-1)[1],'local');assert.match(b.fields.status.textContent,/Password updated/);assert.equal(state.get('fv-testing-family-session-v1'),'original farm token');assert(!state.has(key+'-pending'));
 b=await load(redirect+'&code=ok&sb_flow_id=testflow');assert.equal(b.fields.change.hidden,true);
 a=await load(base);a.fields.email.value='founder@example.invalid';await submit(a.fields.request);
 b=await load(calls.at(-1)[2]+'&code=ok&sb_flow_id=testflow',{foreign:true});assert.equal(b.fields.change.hidden,true);assert.match(b.fields.status.textContent,/expired or cannot be verified/);
 b=await load(base+'#access_token=unwanted&type=recovery');assert.equal(b.fields.change.hidden,true);assert.match(b.fields.status.textContent,/could not be verified/);
 console.log('PASS: mocked isolated PKCE request/callback, no cross-account recovery, wrong-browser and replay rejection, URL scrub, password match, temporary tokens, local recovery logout, existing farm session preserved.');
})().catch(e=>{console.error(e);process.exit(1)})
