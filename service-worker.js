/* FlockVault offline app-shell cache v1. This does NOT queue or sync farm records. */
const CACHE = 'fv-testing-shell-v1-615-bulk-bird-editor-6142-shared-bird-editor-6141-cleanup-edit-614-cleanup-613-data-health-612-smart-search-611-dashboard-cleanup-610-dashboard-navigation-609-farm-goals-608-monthly-farm-review-607-weekly-farm-summary-606-favorite-shortcuts-605-custom-dashboard-604-daily-overview-603-household-planner-602-farm-projects-601-private-planner-593-notifications-center-5921-bird-profile-sync-592-timed-chore-pilot-591-chore-alert-times-588-next-season-planning-587-season-next-steps-586-goal-progress-review-585-nursery-readiness-584-incubation-workload-family564-reptiles-5832-saved-incubation-list-5831-all-incubations-583-breeding-calendar-582-readiness-581-breeding-alerts-580-hub-579-season-report-578-candidates-577-lineage-5762-manual-pen-5761-existing-register-576-traceability-575-season-targets-574-performance-573-breeding-group-lifecycle-572-5711-5634a-vet-rehearsal-5633b-scheduled-pilot-5622-puppy-history';
const CORE = ['./','./index.html','./founding-flock.js','./feedback-center.js','./smart-farm-assistant.js','./sales-center.js','./trade-center.js','./egg-inventory.js','./acquisitions.js','./production-center.js','./feed-center.js','./health-center.js','./recovery-center.js','./task-center.js','./quick-log.js','./reservations-center.js','./backup-center.js','./farm-calendar.js','./family-center.js','./personal-planner.js','./farm-projects.js','./household-planner.js','./dashboard-preferences.js','./weekly-farm-summary.js','./daily-overview.js','./smart-search.js','./farm-data-health.js','./bird-profile-editor.js','./bulk-bird-editor.js','./growout-center.js','./breeding-planner.js','./manifest.webmanifest','./icons/flockvault-192.png','./icons/flockvault-512.png','./assets/founding-tribute.png','./assets/founding-roosters.png','./assets/colt-ford-dashboard.png'];
const SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(CORE);try{await cache.add(new Request(SUPABASE_CDN,{mode:'cors'}));}catch(e){console.warn('Optional CDN caching failed',e);}await self.skipWaiting();})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith('fv-testing-shell-')&&k!==CACHE).map(k=>caches.delete(k)));await self.clients.claim();})()));
self.addEventListener('fetch',event=>{const req=event.request;if(req.method!=='GET')return;const url=new URL(req.url);if(url.origin===self.location.origin){if(url.pathname.endsWith('/recover.html')||url.pathname.endsWith('/recovery.js'))return;if(url.pathname.endsWith('/smart-farm-assistant.js')){event.respondWith((async()=>{const cache=await caches.open(CACHE);try{const res=await fetch(req,{cache:'no-cache'});if(res.ok){try{await cache.put('./smart-farm-assistant.js',res.clone());}catch(e){console.warn('Assistant cache write failed',e);}return res;}return (await cache.match('./smart-farm-assistant.js'))||res;}catch(e){const hit=await cache.match('./smart-farm-assistant.js');if(hit)return hit;throw e;}})());return;}if(req.mode==='navigate'){if(url.searchParams.get('founding-flock')==='confirm')return;event.respondWith(fetch(req).then(res=>{if(res.ok){const clone=res.clone();caches.open(CACHE).then(c=>c.put('./index.html',clone));}return res;}).catch(()=>caches.open(CACHE).then(c=>c.match('./index.html'))));return;}event.respondWith(caches.open(CACHE).then(c=>c.match(req)).then(hit=>hit||fetch(req).then(res=>{if(res.ok){const clone=res.clone();caches.open(CACHE).then(c=>c.put(req,clone));}return res;})));return;}if(url.href===SUPABASE_CDN){event.respondWith(caches.open(CACHE).then(c=>c.match(req)).then(hit=>hit||fetch(req).then(res=>{if(res.ok){const clone=res.clone();caches.open(CACHE).then(c=>c.put(req,clone));}return res;})));}});

/* Version handshake prevents queueing while an older worker is still installed. */
self.addEventListener('message',event=>{
 if(event.data?.type==='fv5633b-check-ready'&&new URL(self.registration.scope).pathname.toLowerCase()==='/flockvault-testing/'&&event.ports?.[0])event.ports[0].postMessage({type:'fv5633b-ready'});
 if(event.data?.type==='fv592-check-ready'&&new URL(self.registration.scope).pathname.toLowerCase()==='/flockvault-testing/'&&event.ports?.[0])event.ports[0].postMessage({type:'fv592-ready'});
});
/* Phase 56.3.1: a transport-only BETA test. Accept only a fixed marker, never display remote text or links. */
self.addEventListener('push',event=>{
 let data;try{data=event.data?.json();}catch{return;}
 const pilot=data?.type==='fv5633b-scheduled-test'&&typeof data.id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.id);
 const chore=data?.type==='fv592-chore-test'&&typeof data.id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.id);
 if(data?.type!=='fv5631-background-test'&&!pilot&&!chore)return;
 const scope=new URL(self.registration.scope);
 if(scope.pathname.toLowerCase()!=='/flockvault-testing/')return;
 if(chore){
  event.waitUntil(self.registration.showNotification('FlockVault BETA · Chore reminder test',{body:'A saved chore reminder is due. Open FlockVault to review it.',tag:'flockvault-592-chore-test-'+data.id,icon:new URL('icons/flockvault-192.png',scope).href,data:{fv592Test:true}}));return;
 }
 if(pilot){
  event.waitUntil(self.registration.showNotification('FlockVault BETA · Scheduled test',{
   body:'Your device received a scheduled server notification. No farm details were included.',
   tag:'flockvault-5633b-scheduled-test-'+data.id,icon:new URL('icons/flockvault-192.png',scope).href,data:{fv5633bTest:true}
  }));return;
 }
 event.waitUntil(self.registration.showNotification('FlockVault BETA · Background test',{
  body:'Your device received a server-sent FlockVault test notification.',
  tag:'flockvault-5631-background-test',
  icon:new URL('icons/flockvault-192.png',scope).href,
  data:{fv5631Test:true}
 }));
});
/* Scope-safe clicks for both the existing local test and the background test. */
self.addEventListener('notificationclick',event=>{
 const local=event.notification.tag==='flockvault-530-test'&&event.notification.data?.fv530Test===true;
 const background=event.notification.tag==='flockvault-5631-background-test'&&event.notification.data?.fv5631Test===true&&new URL(self.registration.scope).pathname.toLowerCase()==='/flockvault-testing/';
 const pilot=event.notification.data?.fv5633bTest===true&&/^flockvault-5633b-scheduled-test-[0-9a-f-]{36}$/i.test(event.notification.tag)&&new URL(self.registration.scope).pathname.toLowerCase()==='/flockvault-testing/';
 const chore=event.notification.data?.fv592Test===true&&/^flockvault-592-chore-test-[0-9a-f-]{36}$/i.test(event.notification.tag)&&new URL(self.registration.scope).pathname.toLowerCase()==='/flockvault-testing/';
 if(!local&&!background&&!pilot&&!chore)return;
 event.notification.close();
 event.waitUntil((async()=>{
  const scope=new URL(self.registration.scope);
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:false});
  for(const client of windows){const u=new URL(client.url);if(u.origin===scope.origin&&u.pathname.startsWith(scope.pathname)&&typeof client.focus==='function'){try{await client.focus();return;}catch(e){/* Try next scoped client. */}}}
  if(typeof self.clients.openWindow==='function')await self.clients.openWindow(scope.href);
 })());
});
