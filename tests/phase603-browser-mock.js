document.getElementById('commandCenter').classList.remove('hidden');
window.__qaBridge.api.auth={getUser:async()=>({data:{user:{id:window.__qaBridge.me.id}}})};
const qaBaseHouseholdFrom=window.__qaBridge.api.from;
const parts603=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
const date603=parts603.year+'-'+parts603.month+'-'+parts603.day;
const householdRecord=(id,user_id,title)=>({id,user_id,kind:'bill',title,amount_cents:12500,start_date:date603,repeat_rule:'monthly',end_date:null,paid_dates:[],quantity:'',purchased:false,notes:'Synthetic QA only',archived_at:null,version:1});
const qaHouseholdRows=[householdRecord('qa-a','user','QA private bill'),householdRecord('qa-b','other-user','Other private bill')];
window.__qaBridge.api.from=function(table){
 if(table!=='fv_household_planner')return qaBaseHouseholdFrom.call(this,table);
 let filters=[];const q={select(){return q},eq(k,v){filters.push([k,v]);return q},order(){return q},async range(){if(!filters.some(([k,v])=>k==='user_id'&&v===window.__qaBridge.me.id))throw Error('missing private scope');return {data:qaHouseholdRows.filter(r=>filters.every(([k,v])=>r[k]===v))}},insert(){throw Error('unexpected insert')},update(){throw Error('unexpected update')}};return q;
};
