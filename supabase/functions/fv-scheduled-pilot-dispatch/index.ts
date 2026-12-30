// Untrusted wake-up by job ID only. The BETA cron must already have offered the due job.
// No dispatch request can specify a destination or message; service-only atomic claim retrieves enrollment.
import {createClient} from "npm:@supabase/supabase-js@2.49.4";
import webpush from "npm:web-push@3.6.7";
import {choreTestCandidate,fingerprint} from "./chore.mjs";
import {subscriptionOf,isWnsHost} from "./subscription.ts";
const project="tyvyujedkecxdqdbuoii",url=Deno.env.get("SUPABASE_URL")||"";
if(url!=="https://"+project+".supabase.co")throw Error("BETA only.");
const admin=createClient(url,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:{"Cache-Control":"no-store","Content-Type":"application/json"}});
const uuid=(v:unknown)=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
Deno.serve(async(req)=>{
 if(req.method!=="POST")return reply(405,{error:"POST required."});
 try{
  const raw=await req.text();if(raw.length>512)return reply(413,{error:"Invalid request."});
  let body;try{body=JSON.parse(raw);}catch{return reply(400,{error:"Invalid request."});}
  if(!uuid(body?.id))return reply(403,{error:"Invalid job."});
  const claim=await admin.rpc("fv_pilot_take_offered",{p_id:body.id});
  if(claim.error)return reply(503,{error:"Claim unavailable."});
  if(!Array.isArray(claim.data)||claim.data.length!==1)return reply(403,{error:"No offered job."});
  const d=claim.data[0];
  let state="failed";
  try{
   const sub=subscriptionOf({endpoint:d.endpoint,keys:{p256dh:d.p256dh,auth:d.auth_key}});
   const keys=await admin.from("fv_push_test_key").select("public_key,private_key").eq("id",true).single();
   // The job's metadata is service-only. A missing/invalid row fails closed.
   const job=await admin.from("fv_pilot_jobs").select("id,state,due_at,expires_at,chore_test").eq("id",body.id).eq("state","sending").maybeSingle();
   if(job.error||!job.data)throw Error("Job unavailable");
   const chore=job.data.chore_test;
   let valid=true;
   if(chore){
    valid=false;
    if(sub&&uuid(chore.id)&&typeof chore.date==="string"&&await fingerprint(d.endpoint,d.p256dh,d.auth_key)===chore.fingerprint){
     const pref=await admin.from("fv_notification_preferences").select("settings").eq("user_id",d.user_id).maybeSingle();
     if(pref.error)throw Error("Preferences unavailable");
     const snap=await admin.rpc("fv592_read_chore_for_dispatch",{p_id:body.id});
     if(snap.error)throw Error("Chore recheck unavailable");
     const rows=Array.isArray(snap.data)?snap.data:[];
     valid=!!choreTestCandidate(rows,pref.data?.settings,chore.id,chore.date,new Date(job.data.due_at).toISOString(),Date.now(),true);
    }
   }
   // Recheck current enrollment and membership immediately before any external send.
   const device=await admin.from("fv_notification_devices").select("id").eq("id",d.device_id).eq("user_id",d.user_id).eq("endpoint",d.endpoint).eq("p256dh",d.p256dh).eq("auth_key",d.auth_key).maybeSingle();
   const member=await admin.from("farm_members").select("farm_id").eq("farm_id",d.farm_id).eq("user_id",d.user_id).maybeSingle();
   if(!valid||!device.data||device.error||!member.data||member.error||Date.parse(job.data.expires_at)<=Date.now())state="canceled";
   else if(sub&&!keys.error&&keys.data){
    // Deliberately no private content and no retries after ambiguous provider outcomes.
    await webpush.sendNotification(sub,JSON.stringify({type:chore?"fv592-chore-test":"fv5633b-scheduled-test",id:body.id}),{
     TTL:chore?Math.max(0,Math.min(60,Math.floor((Date.parse(job.data.expires_at)-Date.now())/1000))):60,urgency:"normal",timeout:10000,
     ...(isWnsHost(new URL(sub.endpoint).hostname)?{headers:{"X-WNS-Type":"wns/raw"}}:{}),
     vapidDetails:{subject:"https://clicksons26.github.io/FlockVault-Testing/",publicKey:keys.data.public_key,privateKey:keys.data.private_key}
    });
    state="accepted";
   }
  }catch(e){
   const status=(e as {statusCode?:number})?.statusCode;
   state=status===404||status===410?"expired":status?"failed":"uncertain";
   // An expired provider subscription is disabled, but only if credentials still match.
   if(state==="expired")await admin.from("fv_notification_devices").delete().eq("id",d.device_id).eq("user_id",d.user_id).eq("endpoint",d.endpoint).eq("p256dh",d.p256dh).eq("auth_key",d.auth_key);
  }
  const updated=await admin.from("fv_pilot_jobs").update({state,updated_at:new Date().toISOString()}).eq("id",body.id).eq("state","sending");
  return updated.error?reply(503,{error:"Status unavailable."}):reply(200,{state});
 }catch{return reply(503,{error:"Dispatch unavailable."});}
});
