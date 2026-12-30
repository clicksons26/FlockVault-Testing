document.getElementById('commandCenter').classList.remove('hidden');
window.__qaBridge.api.auth={getUser:async()=>({data:{user:{id:window.__qaBridge.me.id}}})};
const qaBaseDailyFrom=window.__qaBridge.api.from;
const parts604=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
const date604=parts604.year+'-'+parts604.month+'-'+parts604.day;
qaRows.push({id:'qa-chore-a',farm_id:'farm',record_type:'hatch',payload:{fv_chore_definition:true,title:'QA farm chore',frequency:'daily',start_date:date604}},{id:'qa-chore-b',farm_id:'other',record_type:'hatch',payload:{fv_chore_definition:true,title:'Other farm chore',frequency:'daily',start_date:date604}});
const qaDailyRows={
 fv_farm_projects:[{id:'proj1',farm_id:'farm',title:'QA farm project',status:'planned',due_date:date604},{id:'proj2',farm_id:'other',title:'Other farm project',status:'planned',due_date:date604}],
 fv_personal_planner:[{id:'app1',user_id:'user',title:'QA private appointment',kind:'appointment',start_date:date604,repeat_rule:'once',completed_dates:[]},{id:'app2',user_id:'other-user',title:'Other private appointment',kind:'appointment',start_date:date604,repeat_rule:'once',completed_dates:[]}],
 fv_household_planner:[{id:'bill1',user_id:'user',title:'QA private bill',kind:'bill',start_date:date604,repeat_rule:'once',paid_dates:[],amount_cents:1234},{id:'bill2',user_id:'other-user',title:'Other private bill',kind:'bill',start_date:date604,repeat_rule:'once',paid_dates:[],amount_cents:null}]
};
window.__qaBridge.api.from=function(table){
 if(!qaDailyRows[table])return qaBaseDailyFrom.call(this,table);
 let filters=[];const q={select(){return q},eq(k,v){filters.push([k,v]);return q},order(){return q},async range(){const expected=table==='fv_farm_projects'?['farm_id',window.__qaBridge.ctx.farm_id]:['user_id',window.__qaBridge.me.id];if(!filters.some(([k,v])=>k===expected[0]&&v===expected[1]))throw Error('missing daily scope');return {data:qaDailyRows[table].filter(r=>filters.every(([k,v])=>r[k]===v))}},insert(){throw Error('unexpected insert')},update(){throw Error('unexpected update')}};return q;
};
