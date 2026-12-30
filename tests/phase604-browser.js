(async()=>{const $=id=>document.getElementById(id),wait=ms=>new Promise(r=>setTimeout(r,ms)),assert=(x,m)=>{if(!x)throw Error(m)};try{
await wait(650);
const panel=$('fvDailyOverviewPanel');assert(panel&&!panel.getClientRects().length,'daily overview visible on dashboard');
window.fv46Navigate('fvDailyOverviewPanel');await wait(1500);
assert(panel.getClientRects().length>0,'overview not reachable');assert([...document.querySelectorAll('#fv46sub button')].some(b=>b.textContent==='Daily overview'),'missing menu link');
assert(panel.textContent.includes('QA farm chore')&&panel.textContent.includes('QA farm project')&&panel.textContent.includes('QA private bill')&&panel.textContent.includes('QA private appointment'),'missing saved source records');
assert(!panel.textContent.includes('Other private bill')&&!panel.textContent.includes('Other farm chore'),'out-of-scope data');
assert(panel.scrollWidth<=panel.clientWidth+3,'overview horizontal overflow');
const click=label=>[...panel.querySelectorAll('button')].find(b=>b.textContent===label).click();click('Hide private details');await wait(100);assert(!panel.textContent.includes('QA private bill')&&panel.textContent.includes('QA farm project'),'private toggle');click('Show private details');await wait(100);assert(panel.textContent.includes('QA private bill'),'private show');
click('Open personal planner');await wait(350);assert($('fvPersonalPlannerPanel').getClientRects().length>0&&!panel.getClientRects().length,'source navigation');window.fv46Navigate('fvDailyOverviewPanel');await wait(700);
window.__qaBridge={...window.__qaBridge,ctx:{farm_id:'other',role:'member'},me:{id:'other-user'},manager:false};await wait(1100);window.fv46Navigate('fvDailyOverviewPanel');await wait(700);assert(panel.textContent.includes('Other private bill')&&panel.textContent.includes('Other farm project')&&!panel.textContent.includes('QA private bill')&&!panel.textContent.includes('QA farm project'),'stale account / farm data');
assert(qaWrites.length===0,'unexpected write');
document.body.dataset.qaResult='pass';$('qa-result').textContent='PASS: Daily overview navigation, source cards, private visibility, responsive layout, account/farm isolation, zero farm writes';
}catch(e){document.body.dataset.qaResult='fail';$('qa-result').textContent='FAIL: '+e.stack;}})();
