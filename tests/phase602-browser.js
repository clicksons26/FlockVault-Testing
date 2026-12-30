(async()=>{const $=id=>document.getElementById(id),wait=ms=>new Promise(r=>setTimeout(r,ms)),assert=(x,m)=>{if(!x)throw Error(m)};try{
await wait(600);
const panel=$('fvFarmProjectsPanel');assert(!panel.getClientRects().length,'projects visible on dashboard');
window.fv46Navigate('fvFarmProjectsPanel');await wait(1200);
assert(panel.getClientRects().length>0,'projects not reachable');assert(panel.textContent.includes('QA pen project')&&!panel.textContent.includes('Other farm project'),'farm scope');
assert([...document.querySelectorAll('#fv46sub button')].some(b=>b.textContent==='Farm projects'),'missing navigation link');
assert(panel.scrollWidth<=panel.clientWidth+3,'project horizontal overflow');
[...panel.querySelectorAll('button')].find(b=>b.textContent==='+ New project').click();await wait(100);
const form=panel.querySelector('form');assert(!form.hidden&&form.getClientRects().length>0,'new project form hidden');assert(form.scrollWidth<=form.clientWidth+3,'project form overflow');assert(form.querySelectorAll('textarea').length===3,'missing checklist fields');
window.__qaBridge={...window.__qaBridge,ctx:{farm_id:'other',role:'member'},me:{id:'other-user'},manager:false};await wait(1000);
window.fv46Navigate('fvFarmProjectsPanel');await wait(1000);assert(panel.textContent.includes('Other farm project')&&!panel.textContent.includes('QA pen project')&&form.hidden,'stale farm data');
const create=[...panel.querySelectorAll('button')].find(b=>b.textContent==='+ New project');assert(create.disabled&&!([...panel.querySelectorAll('button')].some(b=>b.textContent==='Edit project')),'member write controls');
assert(qaWrites.length===0,'farm writes during project navigation');
document.body.dataset.qaResult='pass';$('qa-result').textContent='PASS: farm projects menu, responsive form, member read-only, farm isolation, zero ledger writes';
}catch(e){document.body.dataset.qaResult='fail';$('qa-result').textContent='FAIL: '+e.stack;}})();
