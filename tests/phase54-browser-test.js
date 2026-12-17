'use strict';
window.addEventListener('DOMContentLoaded',async()=>{
const f=window.fixture,$=x=>document.getElementById('fv54'+x),res=document.getElementById('qa-result');
const checks=[],assert=(v,s)=>{if(!v)throw Error(s);checks.push(s)},wait=async(fn,s)=>{for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,20))}throw Error('Timed out: '+s+'; '+$('Status').textContent)};
const loaded=()=>$('Status').textContent.includes('Last refreshed');
const select=(id,value)=>{$(id).value=value;$(id).dispatchEvent(new Event('change'))};
try{
await wait(loaded,'initial load'); const a=$('Agenda'),grid=$('Grid');
assert(a.textContent.includes('Fixture feed flock')&&a.textContent.includes('Fixture private pickup')&&a.textContent.includes('Fixture incubation'),'today agenda shows real source calculation and pickup');
assert(!a.textContent.includes('Fixture completed chore')&&!a.textContent.includes('Fixture paid and collected')&&!a.textContent.includes('Fixture other farm')&&!a.textContent.includes('Fixture other pickup'),'closed and cross-farm records excluded');
assert($('Overdue').textContent.includes('Fixture overdue latch')&&$('Undated').textContent.includes('Fixture missing date'),'overdue and missing dates');
assert(grid.querySelector('[aria-current=date][aria-pressed=true]'),'today selected');
assert(grid.scrollWidth<=grid.clientWidth+1,'calendar grid fits viewport');
assert(document.documentElement.scrollWidth<=window.innerWidth+1,'page fits viewport');
select('Filter','pickup');assert(a.textContent.includes('Fixture private pickup')&&!a.textContent.includes('Fixture feed flock'),'pickup filter');
a.querySelector('button').click();assert(f.navigated==='salesPanel','pickup navigates to sales');
select('Filter','chore');a.querySelector('button').click();assert(f.navigated==='fvChoresPanel','chore navigates to source');
select('Filter','all');select('View','month');assert($('AgendaTitle').textContent.includes('agenda'),'whole month agenda');
const old=$('Month').value;$('Next').click();assert($('Month').value!==old,'month navigation');$('Today').click();assert($('Month').value===old,'today returns to current month');
grid.querySelector('[aria-current=date]').click();assert($('View').value==='day','selecting a day returns to day agenda');
f.failPickup=true;$('Refresh').click();await wait(loaded,'partial failure');assert($('Status').textContent.includes('Pickup information unavailable')&&a.textContent.includes('Fixture feed flock')&&!a.textContent.includes('Fixture private pickup'),'partial pickup error preserves chores without stale data');
f.failPickup=false;f.delay=true;$('Refresh').click();f.user='member';f.manager=false;f.activeFarm=f.farmB;window.fv54CalendarSync();assert(!a.textContent.includes('Fixture private pickup'),'account switch immediately clears private data');await wait(loaded,'member load');
assert(a.textContent.includes('Fixture other farm')&&!a.textContent.includes('Fixture feed flock')&&!a.textContent.includes('Fixture private pickup'),'member sees only current farm');
assert($('PickupOption').disabled&&$('UndatedBox').hidden&&!f.calls.some(c=>c.user==='member'&&c.table==='fv_sales_reservations'),'member never reads reservations');
f.user=null;window.fv54CalendarSync();assert($('CalendarPanel').hidden&&!a.textContent.includes('Fixture other farm'),'logout clears calendar');
res.textContent='PASS: '+checks.join(' | ');res.setAttribute('data-qa-result','pass');
}catch(e){res.textContent='FAIL: '+e.message+' | '+checks.join(' | ');res.setAttribute('data-qa-result','fail')}
});
