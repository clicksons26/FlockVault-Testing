const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'..','recovery.js'),'utf8');
const calls=[];
function field(){return {hidden:true,value:'',disabled:false,textContent:'',classList:{toggle(){}},events:{},validity:'',setCustomValidity(v){this.validity=v},focus(){},reportValidity(){return true},addEventListener(t,fn){this.events[t]=fn},querySelector(){return this.button??=(field())},reset(){}}}
function load(href='https://clicksons26.github.io/FlockVault-Testing/recover.html'){
 const fields=Object.fromEntries(['request','verify','change','status','email','code','haveCode','back','verifyEmail','password','confirm'].map(k=>[k,field()]));
 fields.change.reportValidity=()=>!fields.confirm.validity;
 let ready, verified=false, cleanURL=null;
 const doc={getElementById:id=>fields[id],addEventListener:(t,fn)=>{assert.equal(t,'DOMContentLoaded');ready=fn}};
 const sdk={createClient(endpoint,anon,{auth}){assert.equal(auth.persistSession,false);assert.equal(auth.detectSessionInUrl,false);assert.equal(auth.storageKey,'fv-beta-recovery-otp-v1');
  return {auth:{
   async resetPasswordForEmail(email){calls.push(['reset',email]);return {error:null}},
   async verifyOtp(args){assert.equal(args.type,'recovery');calls.push(['verify',args.email,args.token]);if(args.token==='111111')return {error:{status:403}};verified=true;return {data:{session:{token:'isolated'},user:{id:'1',email:args.token==='999999'?'wrong@example.invalid':args.email}}}},
   async getUser(){return {data:{user:{id:verified?'1':'wrong'}},error:null}},
   async updateUser({password}){assert(verified);calls.push(['update',password.length]);return {data:{user:{id:'1'}},error:null}},
   async signOut({scope}){calls.push(['logout',scope]);verified=false;}
  }}
 }};
 vm.runInNewContext(source,{URL,location:{href},history:{replaceState(_a,_b,p){cleanURL=p}},document:doc,window:{supabase:sdk},console});
 ready();return {fields,cleanURL};
}
const submit=f=>f.events.submit({preventDefault(){}});
(async()=>{
 let {fields:f,cleanURL}=load('https://clicksons26.github.io/FlockVault-Testing/recover.html?code=old#access_token=obsolete');
 assert.equal(cleanURL,'/FlockVault-Testing/recover.html');assert.match(f.status.textContent,/Old reset links/);assert.equal(f.change.hidden,true);
 f.email.value='Founder@example.invalid';await submit(f.request);assert.deepEqual(calls.at(-1),['reset','founder@example.invalid']);assert.equal(f.verify.hidden,false);
 f.code.value='111111';await submit(f.verify);assert.equal(f.change.hidden,true);assert.match(f.status.textContent,/incorrect or expired/);
 f.code.value='999999';await submit(f.verify);assert.equal(f.change.hidden,true);assert.deepEqual(calls.at(-1),['logout','local']);
 f.code.value='123456';await submit(f.verify);assert.equal(f.change.hidden,false);assert.deepEqual(calls.at(-1),['verify','founder@example.invalid','123456']);
 f.password.value='NewMockPassword2026';f.confirm.value='WrongPassword';await submit(f.change);assert.equal(calls.at(-1)[0],'verify');
 f.confirm.value=f.password.value;await submit(f.change);assert.deepEqual(calls.at(-1),['logout','local']);assert.match(f.status.textContent,/Password updated/);
 const count=calls.length;await submit(f.change);assert.equal(calls.length,count);
 f=load().fields;f.email.value='founder@example.invalid';f.haveCode.events.click();assert.equal(f.verify.hidden,false);assert.equal(calls.length,count);
 console.log('PASS: mocked recovery OTP request, incorrect code refusal, wrong-account session rejected, recovery-only verification, password matching, isolated session sign-out, old link erased and ignored, and existing code entry.');
})().catch(e=>{console.error(e);process.exit(1)})
