import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import webpush from "npm:web-push@3.6.7";

const origin = "https://clicksons26.github.io";
const project = "tyvyujedkecxdqdbuoii";
const url = Deno.env.get("SUPABASE_URL") || "";
if (url !== "https://" + project + ".supabase.co") throw new Error("BETA project required.");
const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {auth:{persistSession:false,autoRefreshToken:false}});
const headers = {
  "Access-Control-Allow-Origin":origin,
  "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods":"POST, OPTIONS",
  "Cache-Control":"no-store",
  "Content-Type":"application/json",
  "Vary":"Origin"
};
const reply = (status:number, data:unknown) => new Response(JSON.stringify(data),{status,headers});
const allowedHosts = new Set(["fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com"]);
function isWnsHost(host:string){return /^wns[0-9]+(?:-[a-z0-9]+)*\.notify\.windows\.com$/.test(host);}
type Subscription = { endpoint:string; keys:{p256dh:string;auth:string} };
function subscriptionOf(value:unknown): Subscription | null {
 const s=value as Partial<Subscription>;
 if(!s || typeof s.endpoint!=="string" || s.endpoint.length>2048 || !s.keys) return null;
 let u:URL;
 try { u=new URL(s.endpoint); } catch { return null; }
 if(u.protocol!=="https:" || (!allowedHosts.has(u.hostname) && !isWnsHost(u.hostname)) || u.port || u.username || u.password || u.hash || u.pathname==="/") return null;
 if(isWnsHost(u.hostname) && !/^\/w\/?$/.test(u.pathname)) return null;
 if(u.hostname==="fcm.googleapis.com" && !u.pathname.startsWith("/fcm/send/")) return null;
 if(u.hostname==="updates.push.services.mozilla.com" && !u.pathname.startsWith("/wpush/")) return null;
 if(typeof s.keys.p256dh!=="string" || !/^[A-Za-z0-9_-]{87}$/.test(s.keys.p256dh) || typeof s.keys.auth!=="string" || !/^[A-Za-z0-9_-]{22}$/.test(s.keys.auth)) return null;
 return {endpoint:u.href,keys:{p256dh:s.keys.p256dh,auth:s.keys.auth}};
}
async function keys(){
 let existing=await admin.from("fv_push_test_key").select("public_key,private_key").eq("id",true).maybeSingle();
 if(existing.error) throw new Error("Key storage unavailable.");
 if(!existing.data){
  const generated=webpush.generateVAPIDKeys();
  const insert=await admin.from("fv_push_test_key").upsert({id:true,public_key:generated.publicKey,private_key:generated.privateKey},{onConflict:"id",ignoreDuplicates:true});
  if(insert.error) throw new Error("Key setup unavailable.");
  existing=await admin.from("fv_push_test_key").select("public_key,private_key").eq("id",true).single();
  if(existing.error||!existing.data) throw new Error("Key storage unavailable.");
 }
 return {publicKey:existing.data.public_key,privateKey:existing.data.private_key};
}
async function deliver(userId:string,requestId:string,sub:Subscription,key:{publicKey:string;privateKey:string}){
 await new Promise(r=>setTimeout(r,15000));
 let state="failed";
 try {
  // Cancel when farm access was removed while the test was waiting.
  const membership=await admin.from("farm_members").select("user_id").eq("user_id",userId).limit(1);
  if(!membership.error && membership.data?.length) {
   await webpush.sendNotification(sub,JSON.stringify({type:"fv5631-background-test"}),{
    TTL:60,urgency:"normal",timeout:10000,
    ...(isWnsHost(new URL(sub.endpoint).hostname)?{headers:{"X-WNS-Type":"wns/raw"}}:{}),
    vapidDetails:{subject:"https://clicksons26.github.io/FlockVault-Testing/",publicKey:key.publicKey,privateKey:key.privateKey}
   });
   state="accepted";
  }
 } catch(e) { const status=(e as {statusCode?:number})?.statusCode; if(status===404||status===410) state="expired"; }
 // Do not log device endpoints, private keys or user tokens.
 await admin.from("fv_push_test_attempt").update({state}).eq("user_id",userId).eq("request_id",requestId);
}
Deno.serve(async(req)=>{
 if(req.headers.get("origin") && req.headers.get("origin")!==origin) return reply(403,{error:"Origin not allowed."});
 if(req.method==="OPTIONS") return new Response(null,{status:204,headers});
 if(req.method!=="POST") return reply(405,{error:"POST required."});
 try{
  const jwt=req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if(!jwt) return reply(401,{error:"Sign in to BETA."});
  const {data,error}=await admin.auth.getUser(jwt);
  if(error||!data.user) return reply(401,{error:"Sign in to BETA."});
  const uid=data.user.id;
  const member=await admin.from("farm_members").select("user_id").eq("user_id",uid).limit(1);
  if(member.error || !member.data?.length) return reply(403,{error:"BETA farm membership required."});
  const length=Number(req.headers.get("content-length")||"0");
  if(length>8192) return reply(413,{error:"Request too large."});
  const raw=await req.text();
  if(raw.length>8192) return reply(413,{error:"Request too large."});
  let body;try{body=JSON.parse(raw);}catch{return reply(400,{error:"Invalid request."});}
  if(body?.action==="key") return reply(200,{publicKey:(await keys()).publicKey});
  if(body?.action==="status"){
   const result=await admin.from("fv_push_test_attempt").select("state,requested_at").eq("user_id",uid).maybeSingle();
   if(result.error) throw new Error("Status unavailable.");
   return reply(200,{state:result.data?.state||"none",requestedAt:result.data?.requested_at||null});
  }
  if(body?.action!=="test") return reply(400,{error:"Unknown action."});
  const sub=subscriptionOf(body.subscription);
  if(!sub) return reply(400,{error:"Unsupported or invalid push subscription."});
  const key=await keys();
  const requestId=crypto.randomUUID();
  const claim=await admin.rpc("fv_claim_push_test",{p_user_id:uid,p_request_id:requestId});
  if(claim.error) throw new Error("Test could not be queued.");
  if(claim.data!==true) return reply(429,{error:"Wait two minutes between background tests."});
  EdgeRuntime.waitUntil(deliver(uid,requestId,sub,key).catch(()=>{/* Never log credentials or endpoints. */}));
  return reply(202,{state:"queued",delaySeconds:15});
 }catch{return reply(503,{error:"Background test service unavailable."});}
});
