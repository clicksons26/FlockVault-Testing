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
const reminderDefaults={"enabled":false,"categories":{"lockdown":true,"hatch":true,"vet":true,"medications":true,"puppy":true,"chores":true,"feed":true,"overdue":true,"personal":true,"bills":true},"lockdownDays":3,"vetHoursFirst":24,"vetHoursSecond":2,"billsDays":3,"morning":"07:00","quietStart":"21:00","quietEnd":"05:00","timezone":"America/Chicago"};
function validSettings(input:unknown){
 const s=input as Record<string,unknown>;
 if(!s||typeof s!=="object"||Array.isArray(s)||typeof s.enabled!=="boolean"||s.timezone!=="America/Chicago")return null;
 const c=s.categories as Record<string,unknown>;
 const names=Object.keys(reminderDefaults.categories);
 if(!c||typeof c!=="object"||Array.isArray(c)||names.some(k=>typeof c[k]!=="boolean"))return null;
 const num=(v:unknown,min:number,max:number)=>typeof v==="number"&&Number.isInteger(v)&&v>=min&&v<=max;
 const clock=(v:unknown)=>typeof v==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
 if(!num(s.lockdownDays,1,7)||!num(s.vetHoursFirst,1,168)||!num(s.vetHoursSecond,0,24)||Number(s.vetHoursFirst)<=Number(s.vetHoursSecond)||!num(s.billsDays,1,14)||!clock(s.morning)||!clock(s.quietStart)||!clock(s.quietEnd)||s.quietStart===s.quietEnd)return null;
 return {enabled:s.enabled,categories:Object.fromEntries(names.map(k=>[k,c[k]])),lockdownDays:s.lockdownDays,vetHoursFirst:s.vetHoursFirst,vetHoursSecond:s.vetHoursSecond,billsDays:s.billsDays,morning:s.morning,quietStart:s.quietStart,quietEnd:s.quietEnd,timezone:"America/Chicago"};
}
async function listSettings(uid:string){
 const prefs=await admin.from("fv_notification_preferences").select("settings,updated_at").eq("user_id",uid).maybeSingle();
 const devices=await admin.from("fv_notification_devices").select("id,label,created_at,updated_at").eq("user_id",uid).order("created_at");
 if(prefs.error||devices.error)throw new Error("Settings unavailable.");
 const settings=prefs.data?validSettings(prefs.data.settings):reminderDefaults;
 if(!settings)throw new Error("Saved settings invalid.");
 return {settings,saved:!!prefs.data,devices:devices.data||[],schedulerActive:false};
}
async function endpointHash(endpoint:string){
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(endpoint));
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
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
  // All settings/device actions bind the browser's expected account to the verified JWT.
  if(["settings","save-settings","enroll-device","remove-device"].includes(body?.action)){
   if(body.accountId!==uid) return reply(403,{error:"Account changed. Reopen your notification settings."});
   if(body.action==="settings") return reply(200,await listSettings(uid));
   if(body.action==="save-settings"){
    const settings=validSettings(body.settings);
    if(!settings) return reply(400,{error:"Check reminder timing and quiet hours."});
    const saved=await admin.from("fv_notification_preferences").upsert({user_id:uid,settings,updated_at:new Date().toISOString()},{onConflict:"user_id"});
    if(saved.error)throw new Error("Settings save unavailable.");
    return reply(200,await listSettings(uid));
   }
   if(body.action==="enroll-device"){
    const sub=subscriptionOf(body.subscription);
    const label=typeof body.label==="string"?body.label.trim():"";
    if(!sub||!label||label.length>60||/[\x00-\x1f\x7f]/.test(label))return reply(400,{error:"Enter a device name and use a supported push subscription."});
    const enrolled=await admin.rpc("fv_enroll_notification_device",{p_user_id:uid,p_hash:await endpointHash(sub.endpoint),p_endpoint:sub.endpoint,p_p256dh:sub.keys.p256dh,p_auth_key:sub.keys.auth,p_label:label});
    if(enrolled.error)throw new Error("Device enrollment unavailable.");
    if(!enrolled.data)return reply(409,{error:"This device belongs to a different account or your 10-device limit was reached. Remove an enrolled device first."});
    return reply(200,{...(await listSettings(uid)),enrolledId:enrolled.data});
   }
   if(typeof body.deviceId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.deviceId))return reply(400,{error:"Invalid device."});
   const removed=await admin.from("fv_notification_devices").delete().eq("user_id",uid).eq("id",body.deviceId);
   if(removed.error)throw new Error("Device removal unavailable.");
   return reply(200,await listSettings(uid));
  }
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
