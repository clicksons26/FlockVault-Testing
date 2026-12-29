import {createClient} from "npm:@supabase/supabase-js@2.49.4";
import {choreTestCandidate,readChoreTestRows} from "./chore.mjs";
import {subscriptionOf} from "./subscription.ts";
const project="tyvyujedkecxdqdbuoii",url=Deno.env.get("SUPABASE_URL")||"";
if(url!=="https://"+project+".supabase.co")throw Error("BETA only.");
const admin=createClient(url,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
const origin="https://clicksons26.github.io";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store","Content-Type":"application/json","Vary":"Origin"};
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers});
const uuid=(v:unknown)=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const publicFields="id,state,due_at,expires_at,updated_at,chore_test";
const publicJob=(j:any)=>j?{id:j.id,state:j.state,due_at:j.due_at,expires_at:j.expires_at,updated_at:j.updated_at,chore_test:!!j.chore_test}:null;
async function endpointHash(endpoint:string){
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(endpoint));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}
function verifiedSession(jwt:string,uid:string){
 // Only called after getUser verifies the JWT; never trust unverified claims.
 try{const part=jwt.split(".")[1].replace(/-/g,"+").replace(/_/g,"/");const claims=JSON.parse(atob(part.padEnd(Math.ceil(part.length/4)*4,"=")));return claims.sub===uid&&uuid(claims.session_id)?claims.session_id:null;}catch{return null;}
}
Deno.serve(async(req)=>{
 if(req.headers.get("origin")&&req.headers.get("origin")!==origin)return reply(403,{error:"Origin not allowed."});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,{error:"POST required."});
 try{
  const jwt=req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];if(!jwt)return reply(401,{error:"Sign in again."});
  const {data,error}=await admin.auth.getUser(jwt);if(error||!data.user)return reply(401,{error:"Sign in again."});
  const uid=data.user.id,sid=verifiedSession(jwt,uid);if(!sid)return reply(401,{error:"Session could not be verified."});
  const raw=await req.text();if(raw.length>8192)return reply(413,{error:"Request too large."});
  let body;try{body=JSON.parse(raw);}catch{return reply(400,{error:"Invalid request."});}
  if(body?.accountId!==uid)return reply(403,{error:"Account changed."});
  const scope=()=>admin.from("fv_pilot_jobs").select(publicFields).eq("user_id",uid).eq("session_id",sid);
  const cancel=()=>admin.from("fv_pilot_jobs").update({state:"canceled",token_hash:null,updated_at:new Date().toISOString()}).eq("user_id",uid).eq("session_id",sid).in("state",["pending","offered"]);
  if(body.action==="cancel-session"){
   const q=await cancel();if(q.error)throw Error("Cancel failed");
   return reply(200,{canceled:true});
  }
  if(!uuid(body.farmId))return reply(400,{error:"Choose a farm."});
  const member=await admin.from("farm_members").select("farm_id").eq("user_id",uid).eq("farm_id",body.farmId).maybeSingle();
  // Cancellation is permitted even after farm access is removed.
  if(body.action==="cancel"){
   if(!uuid(body.id))return reply(400,{error:"Invalid test id."});
   const q=await cancel().eq("farm_id",body.farmId).eq("id",body.id);if(q.error)throw Error("Cancel failed");
   const check=await scope().eq("farm_id",body.farmId).eq("id",body.id).maybeSingle();
   if(check.error)throw Error("Status failed");return reply(200,{job:publicJob(check.data)});
  }
  if(member.error||!member.data)return reply(403,{error:"BETA farm membership required."});
  if(body.action==="status"){
   const q=await scope().eq("farm_id",body.farmId).order("created_at",{ascending:false}).limit(1).maybeSingle();
   if(q.error)throw Error("Status failed");return reply(200,{job:publicJob(q.data)});
  }
  if(!["queue","queue-chore"].includes(body.action)||body.consent!==true||!uuid(body.id))return reply(400,{error:"Explicit consent and a test id are required."});
  const sub=subscriptionOf(body.subscription);if(!sub)return reply(400,{error:"Unsupported or invalid device subscription."});
  if(body.action==="queue-chore"){
   if(!uuid(body.choreId)||typeof body.eventDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(body.eventDate)||typeof body.sendAt!=="string"||body.sendAt.length!==24)return reply(400,{error:"Choose a saved upcoming chore."});
   const pref=await admin.from("fv_notification_preferences").select("settings").eq("user_id",uid).maybeSingle();
   if(pref.error)throw Error("Settings unavailable");
   if(!pref.data?.settings?.enabled||pref.data.settings.categories?.chores!==true)return reply(409,{error:"Save enabled future reminders and the daily chores category first."});
   const client=createClient(url,Deno.env.get("SUPABASE_ANON_KEY")!,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:"Bearer "+jwt}}});
   const rows=await readChoreTestRows(client,body.farmId,body.choreId,body.eventDate);
   const candidate=choreTestCandidate(rows,pref.data.settings,body.choreId,body.eventDate,body.sendAt);
   if(!candidate)return reply(409,{error:"Chore changed, is completed, falls in quiet hours, or is not 3–60 minutes away. Refresh the preview."});
   const result=await admin.rpc("fv592_queue_chore",{p_id:body.id,p_user:uid,p_farm:body.farmId,p_session:sid,p_hash:await endpointHash(sub.endpoint),p_p256dh:sub.keys.p256dh,p_auth:sub.keys.auth,p_chore:body.choreId,p_day:body.eventDate,p_due:body.sendAt,p_expected:rows[0].payload,p_preferences:pref.data.settings});
   if(result.error)throw Error("Queue failed");
   if(!result.data)return reply(409,{error:"Connect this device, choose an untested occurrence, or wait five minutes after the last test."});
   return reply(202,{job:publicJob(result.data)});
  }
  const result=await admin.rpc("fv_pilot_queue",{p_id:body.id,p_user:uid,p_farm:body.farmId,p_session:sid,p_hash:await endpointHash(sub.endpoint),p_p256dh:sub.keys.p256dh,p_auth:sub.keys.auth});
  if(result.error)throw Error("Queue failed");
  if(!result.data)return reply(409,{error:"Connect this device first, or wait five minutes between scheduled tests."});
  return reply(202,{job:result.data});
 }catch{return reply(503,{error:"Scheduled test service unavailable. Check the test status before retrying."});}
});
