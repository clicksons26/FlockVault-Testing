import {createClient} from "npm:@supabase/supabase-js@2.49.4";
import {defaults,validateSettings,planSchedules,centralInstant} from "./schedule.mjs";
const url=Deno.env.get("SUPABASE_URL")||"";
if(url!=="https://tyvyujedkecxdqdbuoii.supabase.co")throw Error("BETA only.");
const admin=createClient(url,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
const origin="https://clicksons26.github.io";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store","Content-Type":"application/json","Vary":"Origin"};
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers});
const uuid=(v:unknown)=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const fields="id,state,due_at,appointment_at,planned_send_at,lead_hours,checked_at";
function verifiedSession(jwt:string,uid:string){
 try{const part=jwt.split(".")[1].replace(/-/g,"+").replace(/_/g,"/");const claims=JSON.parse(atob(part.padEnd(Math.ceil(part.length/4)*4,"=")));return claims.sub===uid&&uuid(claims.session_id)?claims.session_id:null;}catch{return null;}
}
export function nextVet(rows:any[],settings:any,now=Date.now()){
 const pets=rows.filter(r=>r.kind==="pet"&&!r.archived_at&&uuid(r.id));
 const choices=[];
 for(const pet of pets){
  const subset=[pet,...rows.filter(r=>r.kind==="event"&&r.parent_id===pet.id&&r.detail?.event_type==="Vet visit")];
  const plan=planSchedules({farmRows:[],familyRows:subset,settings,now,days:30});
  for(const item of plan.items){
   if(item.category!=="vet")continue;
   const appointment=centralInstant(item.eventDate,item.eventTime);
   if(appointment===null||appointment<=now)continue;
   choices.push({subjectId:pet.id,sendAt:item.sendAt,appointmentAt:new Date(appointment).toISOString(),leadHours:item.leadHours});
  }
 }
 return choices.sort((a,b)=>a.sendAt.localeCompare(b.sendAt)||a.subjectId.localeCompare(b.subjectId))[0]||null;
}
async function readAll(client:any,uid:string){
 const rows=[];
 for(let start=0;start<20000;start+=500){
  const q=await client.from("fv_family_records").select("id,kind,parent_id,label,entry_date,detail,archived_at").eq("user_id",uid).in("kind",["pet","event"]).order("id").range(start,start+499);
  if(q.error||!Array.isArray(q.data))throw Error("Read failed");rows.push(...q.data);if(q.data.length<500)return rows;
 }
 throw Error("Rehearsal scan limit reached.");
}
Deno.serve(async(req)=>{
 if(req.headers.get("origin")&&req.headers.get("origin")!==origin)return reply(403,{error:"Origin not allowed."});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,{error:"POST required."});
 try{
  const jwt=req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];if(!jwt)return reply(401,{error:"Sign in to BETA."});
  const {data,error}=await admin.auth.getUser(jwt);if(error||!data.user)return reply(401,{error:"Sign in to BETA."});
  const uid=data.user.id,sid=verifiedSession(jwt,uid);if(!sid)return reply(401,{error:"Session could not be verified."});
  const raw=await req.text();if(raw.length>1024)return reply(413,{error:"Invalid request."});let body;
  try{body=JSON.parse(raw);}catch{return reply(400,{error:"Invalid request."});}
  if(body?.accountId!==uid||!uuid(body.farmId))return reply(403,{error:"Account or farm changed."});
  const scope=()=>admin.from("fv_vet_rehearsals").select(fields).eq("user_id",uid).eq("session_id",sid).eq("farm_id",body.farmId);
  if(body.action==="cancel"){
   if(!uuid(body.id))return reply(400,{error:"Invalid rehearsal id."});
   const canceled=await admin.from("fv_vet_rehearsals").update({state:"canceled",checked_at:new Date().toISOString()}).eq("user_id",uid).eq("session_id",sid).eq("farm_id",body.farmId).eq("id",body.id).eq("state","pending");
   if(canceled.error)throw Error("Cancel failed");
   const q=await scope().eq("id",body.id).maybeSingle();if(q.error)throw Error("Status failed");return reply(200,{job:q.data});
  }
  const member=await admin.from("farm_members").select("farm_id").eq("user_id",uid).eq("farm_id",body.farmId).maybeSingle();
  if(member.error||!member.data)return reply(403,{error:"BETA farm membership required."});
  if(body.action==="status"){const q=await scope().order("created_at",{ascending:false}).limit(1).maybeSingle();if(q.error)throw Error("Status failed");return reply(200,{job:q.data});}
  if(body.action!=="queue"||body.consent!==true)return reply(400,{error:"Explicit rehearsal consent required."});
  const pref=await admin.from("fv_notification_preferences").select("settings").eq("user_id",uid).maybeSingle();if(pref.error)throw Error("Preferences unavailable");
  const settings=validateSettings(pref.data?.settings||defaults);
  const client=createClient(url,Deno.env.get("SUPABASE_ANON_KEY")!,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:"Bearer "+jwt}}});
  const rows=await readAll(client,uid);const first=nextVet(rows,settings);
  if(!first)return reply(409,{error:"No upcoming timed vet alert in the next 30 days. Save a future vet appointment with a date and time in BETA; the veterinary category must be selected."});
  // Snapshot and recalculate; only the signed-in user's RLS-visible pet and vet records.
  const snap=await client.rpc("fv_vet_rehearsal_snapshot",{p_user:uid,p_subject:first.subjectId});
  if(snap.error||!Array.isArray(snap.data?.records)||typeof snap.data.hash!=="string"||!(/^[0-9a-f]{64}$/.test(snap.data.hash)))throw Error("Source snapshot unavailable");
  const choice=nextVet(snap.data.records,settings);if(!choice||choice.subjectId!==first.subjectId)return reply(409,{error:"Appointment changed. Reload and try again."});
  const q=await admin.rpc("fv_vet_rehearsal_queue",{p_user:uid,p_farm:body.farmId,p_session:sid,p_subject:choice.subjectId,p_hash:snap.data.hash,p_settings:pref.data?.settings??null,p_appointment:choice.appointmentAt,p_send:choice.sendAt,p_lead:choice.leadHours});
  if(q.error)throw Error("Queue failed");if(!q.data)return reply(409,{error:"A rehearsal is already pending, or wait two minutes before repeating."});
  return reply(202,{job:q.data});
 }catch{return reply(503,{error:"Vet alert rehearsal unavailable. No notification was sent."});}
});
