(async()=>{const $=id=>document.getElementById(id),wait=ms=>new Promise(r=>setTimeout(r,ms)),assert=(x,m)=>{if(!x)throw Error(m)};try{
await wait(600);
const panel=$('fvPersonalPlannerPanel');assert(!panel.getClientRects().length,'planner visible on dashboard');
window.fv46Navigate('fvPersonalPlannerPanel');await wait(1200);
assert(panel.getClientRects().length>0,'planner not reachable');assert(panel.textContent.includes('Personal QA task')&&!panel.textContent.includes('Other private QA task'),'record scope');
assert([...document.querySelectorAll('#fv46sub button')].some(b=>b.textContent==='Personal planner'),'missing navigation link');
assert(panel.scrollWidth<=panel.clientWidth+3,'planner horizontal overflow');
[...panel.querySelectorAll('button')].find(b=>b.textContent==='+ Add appointment').click();await wait(100);
const form=panel.querySelector('form');assert(!form.hidden&&form.getClientRects().length>0,'appointment form hidden');
assert(form.scrollWidth<=form.clientWidth+3,'appointment form overflow');
assert([...form.querySelectorAll('input')].some(x=>x.type==='date')&&[...form.querySelectorAll('input')].some(x=>x.type==='time'),'missing date/time fields');
window.__qaBridge={...window.__qaBridge,ctx:{farm_id:'other',role:'owner'},me:{id:'other-user'}};await wait(1000);
window.fv46Navigate('fvPersonalPlannerPanel');await wait(1000);
assert(panel.textContent.includes('Other private QA task')&&!panel.textContent.includes('Personal QA task')&&form.hidden,'stale account data');
assert(qaWrites.length===0,'farm writes during planner navigation');
document.body.dataset.qaResult='pass';$('qa-result').textContent='PASS: personal planner menu, default view, responsive form, account isolation, zero farm writes';
}catch(e){document.body.dataset.qaResult='fail';$('qa-result').textContent='FAIL: '+e.stack;}})();
