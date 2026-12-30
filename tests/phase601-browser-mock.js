document.getElementById('commandCenter').classList.remove('hidden');
window.__qaBridge.api.auth={getUser:async()=>({data:{user:{id:window.__qaBridge.me.id}}})};
const qaBaseFrom=window.__qaBridge.api.from;
window.qaPlannerDay=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
window.qaPlannerDate=qaPlannerDay.year+'-'+qaPlannerDay.month+'-'+qaPlannerDay.day;
const plannerRecord=(id,user_id,title)=>({id,user_id,kind:'task',title,start_date:qaPlannerDate,start_time:'08:00:00',repeat_rule:'daily',end_date:null,notes:'QA synthetic',completed_dates:[],archived_at:null,version:1});
const qaPlannerRows=[plannerRecord('qa-a','user','Personal QA task'),plannerRecord('qa-b','other-user','Other private QA task')];
window.__qaBridge.api.from=function(table){
 if(table!=='fv_personal_planner')return qaBaseFrom.call(this,table);
 let filters=[];const q={select(){return q},eq(k,v){filters.push([k,v]);return q},order(){return q},async range(){if(!filters.some(([k,v])=>k==='user_id'&&v===window.__qaBridge.me.id))throw Error('missing scope');return {data:qaPlannerRows.filter(r=>filters.every(([k,v])=>r[k]===v))}},insert(){throw Error('unexpected insert')},update(){throw Error('unexpected update')}};return q;
};
