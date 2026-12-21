import {createClient} from "npm:@supabase/supabase-js@2.49.4";
import {defaults,validateSettings,planSchedules} from "./schedule.mjs";
const origin="https://clicksons26.github.io",url=Deno.env.get("SUPABASE_URL")||"";
if(url!=="https://tyvyujedkecxdqdbuoii.supabase.co")throw Error("BETA only.");
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store","Content-Type":"application/json","Vary":"Origin"};
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers});
const uuid=(x:unknown)=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const admin=createClient(url,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
async function readAll(makeQuery:()=>any){
 const rows=[];
 for(let start=0;start<20000;start+=500){const q=await makeQuery().order("id").range(start,start+499);if(q.error||!Array.isArray(q.data))throw Error("Read failed");rows.push(...q.data);if(q.data.length<500)return rows;}
 throw Error("Preview scan limit reached.");
}
Deno.serve(async(req)=>{
 if(req.headers.get("origin")&&req.headers.get("origin")!==origin)return reply(403,{error:"Origin not allowed."});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,{error:"POST required."});
 try{
  const jwt=req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if(!jwt)return reply(401,{error:"Sign in to BETA."});
  const {data,error}=await admin.auth.getUser(jwt);
  if(error||!data.user)return reply(401,{error:"Sign in to BETA."});
  const uid=data.user.id;
  const raw=await req.text();if(raw.length>1024)return reply(413,{error:"Invalid request."});
  let body;try{body=JSON.parse(raw);}catch{return reply(400,{error:"Invalid request."});}
  if(body?.accountId!==uid||!uuid(body?.farmId))return reply(403,{error:"Account or farm changed."});
  const client=createClient(url,Deno.env.get("SUPABASE_ANON_KEY")!,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:"Bearer "+jwt}}});
  const member=await client.from("farm_members").select("farm_id").eq("user_id",uid).eq("farm_id",body.farmId).maybeSingle();
  if(member.error||!member.data)return reply(403,{error:"BETA farm membership required."});
  const prefs=await admin.from("fv_notification_preferences").select("settings").eq("user_id",uid).maybeSingle();
  if(prefs.error)throw Error("Preferences unavailable");
  const settings=validateSettings(prefs.data?.settings||defaults);
  const [farmRows,familyRows]=await Promise.all([
   readAll(()=>client.from("farm_records").select("id,payload,created_at").eq("farm_id",body.farmId).eq("record_type","hatch")),
   readAll(()=>client.from("fv_family_records").select("id,kind,parent_id,label,entry_date,detail,archived_at").eq("user_id",uid))
  ]);
  const check=await client.from("farm_members").select("farm_id").eq("user_id",uid).eq("farm_id",body.farmId).maybeSingle();
  if(check.error||!check.data)return reply(403,{error:"BETA farm membership changed."});
  return reply(200,planSchedules({farmRows,familyRows,settings}));
 }catch{return reply(503,{error:"Schedule preview unavailable. No notification was sent."});}
});
