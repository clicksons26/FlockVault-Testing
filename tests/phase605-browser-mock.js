const qaAppearanceFrom=window.__qaBridge.api.from;
window.qaPreferences=[];window.qaPrefWrites=0;window.qaPrefDelay=0;
window.__qaBridge.api.from=function(table){
 if(table!=='fv_dashboard_preferences')return qaAppearanceFrom.call(this,table);
 let filters=[],action='read',patch;const q={select(){return q},eq(k,v){filters.push([k,v]);return q},insert(v){action='insert';patch=v;return q},update(v){action='update';patch=v;return q},
 async maybeSingle(){if(!filters.some(([k,v])=>k==='user_id'&&v===window.__qaBridge.me.id))throw Error('unscoped preferences');const data=qaPreferences.find(r=>filters.every(([k,v])=>r[k]===v));return new Promise(resolve=>setTimeout(()=>resolve({data:data?structuredClone(data):null}),qaPrefDelay));},
 async single(){if(action==='insert'){if(patch.user_id!==window.__qaBridge.me.id||qaPreferences.some(r=>r.user_id===patch.user_id))return {error:'wrong owner or duplicate'};const r={...structuredClone(patch),version:1};qaPreferences.push(r);qaPrefWrites++;return {data:r};}
 if(action==='update'){if(Object.hasOwn(patch,'user_id')||!filters.some(([k,v])=>k==='user_id'&&v===window.__qaBridge.me.id)||!filters.some(([k])=>k==='version'))throw Error('unscoped update');const r=qaPreferences.find(r=>filters.every(([k,v])=>r[k]===v));if(!r)return {error:'conflict'};Object.assign(r,structuredClone(patch));qaPrefWrites++;return {data:r};}throw Error('unexpected action');}
 };return q;
};
