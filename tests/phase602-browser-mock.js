document.getElementById('commandCenter').classList.remove('hidden');
window.__qaBridge.api.auth={getUser:async()=>({data:{user:{id:window.__qaBridge.me.id}}})};
const qaBaseProjectFrom=window.__qaBridge.api.from;
const projectRecord=(id,farm_id,title)=>({id,farm_id,created_by:'user',kind:'project',title,category:'pens',status:'planned',due_date:'2027-01-07',assigned_to:'',budget_estimate:125,notes:'Synthetic QA only',steps:[{label:'Set posts',done:true}],materials:[{label:'Wire',done:false}],archived_at:null,version:1});
const qaProjectRows=[projectRecord('qa-a','farm','QA pen project'),projectRecord('qa-b','other','Other farm project')];
window.__qaBridge.api.from=function(table){
 if(table!=='fv_farm_projects')return qaBaseProjectFrom.call(this,table);
 let filters=[];const q={select(){return q},eq(k,v){filters.push([k,v]);return q},order(){return q},async range(){if(!filters.some(([k,v])=>k==='farm_id'&&v===window.__qaBridge.ctx.farm_id))throw Error('missing farm scope');return {data:qaProjectRows.filter(r=>filters.every(([k,v])=>r[k]===v))}},insert(){throw Error('unexpected insert')},update(){throw Error('unexpected update')}};return q;
};
