(async()=>{const $=id=>document.getElementById(id),wait=ms=>new Promise(r=>setTimeout(r,ms)),assert=(x,m)=>{if(!x)throw Error(m)};try{
await wait(600);
const panel=$('fvHouseholdPlannerPanel');assert(!panel.getClientRects().length,'household visible on dashboard');
window.fv46Navigate('fvHouseholdPlannerPanel');await wait(1200);
assert(panel.getClientRects().length>0,'household not reachable');assert(panel.textContent.includes('QA private bill')&&!panel.textContent.includes('Other private bill'),'account scope');
assert([...document.querySelectorAll('#fv46sub button')].some(b=>b.textContent==='Household planner'),'missing navigation link');
assert(panel.scrollWidth<=panel.clientWidth+3,'household horizontal overflow');
const click=label=>[...panel.querySelectorAll('button')].find(b=>b.textContent===label).click();
click('+ Add bill');await wait(100);const form=panel.querySelector('form');assert(!form.hidden&&form.getClientRects().length>0,'bill form hidden');assert(form.scrollWidth<=form.clientWidth+3,'bill form overflow');assert([...form.querySelectorAll('input')].some(x=>x.type==='number'&&x.getClientRects().length),'amount missing');
click('Cancel');click('+ Add shopping item');await wait(100);assert(!form.hidden&&form.getClientRects().length>0,'shopping form hidden');assert(![...form.querySelectorAll('input')].some(x=>x.type==='number'&&x.getClientRects().length),'bill-only amount visible in shopping');assert(form.scrollWidth<=form.clientWidth+3,'shopping form overflow');
window.__qaBridge={...window.__qaBridge,ctx:{farm_id:'other',role:'member'},me:{id:'other-user'},manager:false};await wait(1000);window.fv46Navigate('fvHouseholdPlannerPanel');await wait(1000);assert(panel.textContent.includes('Other private bill')&&!panel.textContent.includes('QA private bill')&&form.hidden,'stale account data');
assert(![...panel.querySelectorAll('button')].find(b=>b.textContent==='+ Add bill').disabled,'private planner unavailable to member account');
assert(qaWrites.length===0,'farm writes during household navigation');
document.body.dataset.qaResult='pass';$('qa-result').textContent='PASS: household menu, responsive bill and shopping forms, account isolation, zero farm writes';
}catch(e){document.body.dataset.qaResult='fail';$('qa-result').textContent='FAIL: '+e.stack;}})();
