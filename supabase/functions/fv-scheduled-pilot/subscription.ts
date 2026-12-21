const allowedHosts = new Set(["fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com"]);
export function isWnsHost(host:string){return /^wns[0-9]+(?:-[a-z0-9]+)*\.notify\.windows\.com$/.test(host);}
type Subscription = { endpoint:string; keys:{p256dh:string;auth:string} };
export function subscriptionOf(value:unknown): Subscription | null {
 const s=value as Partial<Subscription>;
 if(!s || typeof s.endpoint!=="string" || s.endpoint.length>2048 || !s.keys) return null;
 let u:URL;
 try { u=new URL(s.endpoint); } catch { return null; }
 if(u.protocol!=="https:" || (!allowedHosts.has(u.hostname) && !isWnsHost(u.hostname)) || u.port || u.username || u.password || u.hash || u.pathname==="/") return null;
 if(isWnsHost(u.hostname) && !/^\/w\/?$/.test(u.pathname)) return null;
 if(u.hostname==="fcm.googleapis.com" && !u.pathname.startsWith("/fcm/send/")) return null;
 if(u.hostname==="updates.push.services.mozilla.com" && !u.pathname.startsWith("/wpush/")) return null;
 if(typeof s.keys.p256dh!=="string" || !/^[A-Za-z0-9_-]{87}$/.test(s.keys.p256dh) || typeof s.keys.auth!=="string" || !/^[A-Za-z0-9_-]{22}$/.test(s.keys.auth)) return null;
 return {endpoint:u.href,keys:{p256dh:s.keys.p256dh,auth:s.keys.auth}};
}
