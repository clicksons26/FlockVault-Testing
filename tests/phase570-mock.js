const ago=n=>{const d=new Date();d.setDate(d.getDate()-n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
window.qaRows=[
 {id:'pen',farm_id:'farm',record_type:'pen',payload:{name:'Copper pen'}},
 {id:'group',farm_id:'farm',record_type:'hatch',payload:{nursery_group:true,name:'Copper hatch',species:'Chicken',hatch_date:ago(100),hatched_count:12,brooder_pen_id:'pen'}},
 {id:'bird-a',farm_id:'farm',record_type:'bird',payload:{name:'Copper Roo',id:'BCM-1',breed:'BCM',type:'Chicken',sex:'Roo/Male',pen:'pen',hatch_date:ago(130)}},
 {id:'bird-b',farm_id:'farm',record_type:'bird',payload:{name:'Copper baby',type:'Chicken',nursery_group_id:'group'}},
 {id:'bird-c',farm_id:'farm',record_type:'bird',payload:{name:'Duck unknown',type:'Duck'}},
 {id:'sold',farm_id:'farm',record_type:'bird',payload:{name:'Sold bird',status:'sold',hatch_date:ago(200)}},
 {id:'other',farm_id:'other',record_type:'bird',payload:{name:'Other farm bird',hatch_date:ago(200)}}];
window.qaReads=[];window.qaWrites=0;window.qaDelay=0;
const api={from(table){if(table!=='farm_records')throw Error('unexpected table');let farm,types;const q={select(){return q},eq(k,v){if(k==='farm_id')farm=v;return q},in(k,v){if(k==='record_type')types=v;return q},order(){return q},range(i,j){qaReads.push({farm,types});const result=qaRows.filter(r=>r.farm_id===farm&&types.includes(r.record_type)).slice(i,j+1);return new Promise(resolve=>setTimeout(()=>resolve({data:result}),qaDelay))},insert(){qaWrites++;throw Error('Unexpected write')},update(){qaWrites++;throw Error('Unexpected write')},delete(){qaWrites++;throw Error('Unexpected write')}};return q;}};
window.__qaBridge={api,ctx:{farm_id:'farm',role:'owner'},me:{id:'user'},manager:true};window.__fvBreedingResultsBridge=()=>window.__qaBridge;document.getElementById('viewer').classList.remove('hidden');
